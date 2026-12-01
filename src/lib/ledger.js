// ─────────────────────────────────────────────────────────────────────────────
// Ledger flattening — the SINGLE source of truth for turning journal_entries
// (+ lines + accounts) into the app's flat "invoice" display shape. Used by both
// loadAllData (initial app load) and the AI tool layer (live DB queries) so the
// two can never diverge.
// ─────────────────────────────────────────────────────────────────────────────

import { glIsRevenue, glIsExpense } from "./gl";
import { displayVendorName, vendorGroupKey } from "./vendorIdentity";

const isPLCode = c => c && (glIsRevenue(c) || glIsExpense(c));

// Resolve a flattened invoice row to its PARENT journal_entries.id — the row a
// payment/status UPDATE must target. Multi-line rows have a synthetic id
// `${parentId}_${lineIndex}`; the parent uuid is carried on db_entry_id, with a
// belt-and-suspenders fallback of stripping the line suffix. One bill = one entry
// = one payment_status, so any line of a multi-line entry resolves to the same id.
export function resolveEntryDbId(invoice) {
  if (!invoice) return null;
  if (invoice.db_entry_id != null && invoice.db_entry_id !== "") return String(invoice.db_entry_id);
  const id = String(invoice.id ?? "");
  if (!id) return null;
  // A uuid contains hyphens but no underscores; our synthetic suffix is `_<n>`.
  const us = id.lastIndexOf("_");
  return us > 0 ? id.slice(0, us) : id;
}

export function flattenJournalEntries(entries, chartOfAccounts = []) {
  const mapped = [];
  (entries || []).forEach(e => {
    const lines = e.journal_entry_lines || [];
    // ★★ O125 — TWO QUESTIONS, TWO FIELDS. This was `description.split(" – ")[0]`: an
    // identity decision made in the display layer, by punctuation. It rendered payroll as
    // fifteen separate vendors (the payroll builder uses an EM-dash), split one supplier in
    // two over a trailing full stop, and gave every reversal a vendor of its own.
    //   `vendor`     — the NAME a human reads: original case, punctuation intact.
    //   `vendor_key` — the KEY the system GROUPS by: normalised hard.
    // They have opposite requirements, so deriving one from the other by a split got both
    // wrong. The resolver owns this now (`vendorIdentity.js`); the display layer asks it.
    const vendor = displayVendorName(e.description) || e.description;
    // Null key → callers fall back to the display name. Grouping every unkeyable row
    // together under "" would merge unrelated vendors, which is the one-way door.
    const vendor_key = vendorGroupKey(e.description) || null;
    // Primary P&L line for display (first debit or revenue line)
    const primaryDebit = lines.find(l => l.debit > 0);
    const primaryCredit = lines.find(l => l.credit > 0);

    if (lines.length <= 2) {
      // Simple two-line entry — one invoice row (backward compat).
      // PRIMARY = the P&L (revenue/expense) line when the entry has one, so that
      // revenue/expense ALWAYS lands on `gl_code` where computeRevenue/Expenses read
      // it — never stranded on the offset leg. Without this, a Dr A/R / Cr Revenue
      // (or Dr Deferred Rev / Cr Revenue recognition) entry flattened with the asset/
      // liability debit as primary, so computeRevenue (primary-leg only) missed the
      // revenue while glAccountBalance (both legs) counted it → the two diverged.
      // For balance-sheet-only entries (a payment Dr A/P / Cr Cash, no P&L line) the
      // first debit stays primary, exactly as before.
      const plLine = lines.find(l => (l.debit > 0 || l.credit > 0) && isPLCode(l.accounts?.code));
      const primaryLine = plLine || primaryDebit || primaryCredit;
      const offsetLine = lines.find(l => l !== primaryLine && (l.debit > 0 || l.credit > 0)) || null;
      const primaryIsDebit = (primaryLine?.debit || 0) > 0;
      const primaryCode = primaryLine?.accounts?.code;
      mapped.push({
        id: e.id, vendor, vendor_key, description: e.description,
        // C546 — THE LINE'S OWN DB ID. Without it `persistRecode` could only key a recode on
        // the ENTRY plus a debit/credit filter, so recoding one line of a multi-line bill moved
        // EVERY debit line of that entry to the new account and reported success. §9's own
        // doctrine ("ids reach DB calls only through the line's id") had no id to reach for.
        line_db_id: primaryLine?.id ?? null,
        amount: (primaryIsDebit ? primaryLine?.debit : primaryLine?.credit) || 0,
        // ★★★ THE OFFSET LEG'S OWN AMOUNT. Every consumer used to DERIVE the offset from the
        // primary amount — so a two-line entry that did not balance was made balanced by the
        // flattening, and the discrepancy was discarded before anything could see it. That is
        // why `trial_balance`, billed as "the fundamental tie-out", could not fail on the
        // commonest entry shape in the ledger (C289).
        //
        // ★ Carried, not enforced: for every balanced entry this equals `amount` exactly, so
        // nothing changes. It only differs when an entry is genuinely one-sided — which the
        // write paths prevent, and which a control total exists to catch when they don't.
        secondary_amount: ((offsetLine?.debit || 0) > 0 ? offsetLine?.debit : offsetLine?.credit) || 0,
        date: e.entry_date,
        type: glIsRevenue(primaryCode) ? "revenue" : "expense",
        // ★★★ C547 — A LINE WHOSE ACCOUNT WE CANNOT RESOLVE DOES NOT BORROW THE OTHER LEG'S.
        // This read `primaryCode || offsetLine?.accounts?.code`, so when the join returned no
        // account for the primary line the row silently became the OFFSET's account — both legs
        // then reading the same code, cancelling each other. Demonstrated: an $800 bill whose
        // expense line could not be resolved vanished from expenses AND took its own $800 A/P
        // credit with it (payables read $500 instead of $1,300), while the trial balance
        // reported balanced, difference $0.00. Filling a gap with a fabricated fact is worse
        // than leaving it empty: the money disappears from totals that swear they are complete.
        gl_code: primaryCode ?? null,
        gl_name: primaryLine?.accounts?.name ?? null,
        // Named so a reader can act on it (§9) — `computeControlTotals` counts these.
        ...(primaryLine && !primaryLine.accounts ? { account_unresolved: true } : {}),
        secondary_gl_code: offsetLine?.accounts?.code,
        secondary_gl_name: offsetLine?.accounts?.name,
        debit_credit: primaryIsDebit ? "debit" : "credit",
        project: primaryLine?.project || offsetLine?.project || "General",   // read back the per-line project (retag persistence)
        // ★★ THE ROW CARRIES THE ENTRY'S REAL STATUS. This hardcoded "booked", so a DB-level
        // `status = 'voided'` was invisible to every derivation — net income, GL balances and
        // the trial balance all counted a voided entry. `deleted_at` was carried (C207); this
        // was the other half of the same omission, and it is the shape that guard exists for:
        // a filter is only as good as the field reaching it.
        status: e.status === "voided" ? "voided" : "booked", booked_at: e.created_at, source: e.source,
        payment_status: e.payment_status || "unpaid",
        approval_status: e.approval_status || undefined,
        approved_at: e.approved_at || undefined,
        approved_by: e.approved_by || undefined,
        rejected_at: e.rejected_at || undefined,
        rejection_reason: e.rejection_reason || undefined,
        payment_method_used: e.payment_method || undefined,
        payment_reference: e.payment_reference || undefined,
        payment_notes: e.payment_notes || undefined,
        invoice_number: e.reference_number || null,   // C478 — read back so the duplicate-by-number check sees prior sittings
        paid_at: e.paid_at || undefined,
        due_date: e.due_date || undefined,
        confidence: e.ai_confidence ?? 99,
        reasoning: e.ai_reasoning || null,   // C328: no invented rationale — a payment, a clearing or an opening balance has none, and the screen shows none
        db_entry_id: e.id,
        import_metadata: e.import_metadata || null,   // carries reversal linkage (O8)
        bank_account_id: e.bank_account_id || null,   // C812 — which account it came from
        // O123 — carried so `alreadyReversed`'s liveness filter means something. It tests
        // `!r.deleted_at`, and until now flatten never emitted the field, so that half of
        // the guard was inert: it worked only because `fetchLedgerEntries` filters deleted
        // rows upstream. Anything that ever loads soft-deleted entries into `invoices`
        // (a restore flow, a "show deleted" toggle) would make a soft-deleted reversal
        // count as live and block a legitimate re-void.
        deleted_at: e.deleted_at || null,
      });
    } else {
      // Multi-line entry (lease commencement, payroll, taxed AR invoice, …) — expand
      // each line. For a taxed AR invoice (Dr A/R / Cr Revenue / Cr Sales Tax) the
      // revenue row's `amount` is ex-tax (correct for P&L), but the RECEIVABLE owed is
      // the full A/R debit (incl. tax). Carry that as `ar_amount` on the single revenue
      // row so AR aging/collection/total reflect the full amount while revenue stays
      // ex-tax. Only when there's exactly one revenue credit line (the issued-invoice
      // shape), so multi-revenue-line entries don't over-count.
      const arDef = (chartOfAccounts || []).find(a => a.system_role === "accounts_receivable");
      const arCode = arDef?.code;
      const arDebit = arCode ? lines.filter(l => l.accounts?.code === arCode).reduce((s, l) => s + (l.debit || 0), 0) : 0;
      const revCreditCount = lines.filter(l => l.credit > 0 && String(l.accounts?.code || "")[0] === "4").length;
      const arInvoiceShape = arDebit > 0 && revCreditCount === 1;
      lines.forEach((l, li) => {
        const isDebit = l.debit > 0;
        const amount = isDebit ? l.debit : l.credit;
        if (amount === 0) return;
        const code = l.accounts?.code;
        const acctDef = (chartOfAccounts || []).find(a => a.code === code);
        const isRevenueRow = acctDef?.category === "Revenue";
        mapped.push({
          id: `${e.id}_${li}`, vendor, vendor_key, description: e.description,
          line_db_id: l?.id ?? null,   // C546 — this row IS one line; a recode moves exactly it
          ...(l && !l.accounts ? { account_unresolved: true } : {}),   // C547
          amount,
          // Full receivable owed (incl. tax) for the revenue row of a taxed AR invoice;
          // AR aging/collection/total read this, P&L still reads `amount` (ex-tax).
          ...(isRevenueRow && arInvoiceShape ? { ar_amount: Math.round(arDebit * 100) / 100 } : {}),
          date: e.entry_date,
          type: isRevenueRow ? "revenue" : "expense",
          gl_code: code,
          gl_name: l.accounts?.name,
          secondary_gl_code: isDebit ? primaryCredit?.accounts?.code : primaryDebit?.accounts?.code,
          secondary_gl_name: isDebit ? primaryCredit?.accounts?.name : primaryDebit?.accounts?.name,
          debit_credit: isDebit ? "debit" : "credit",
          project: l.project || "General",   // read back the per-line project (retag persistence)
          // ★★ THE ROW CARRIES THE ENTRY'S REAL STATUS. This hardcoded "booked", so a DB-level
        // `status = 'voided'` was invisible to every derivation — net income, GL balances and
        // the trial balance all counted a voided entry. `deleted_at` was carried (C207); this
        // was the other half of the same omission, and it is the shape that guard exists for:
        // a filter is only as good as the field reaching it.
        status: e.status === "voided" ? "voided" : "booked", booked_at: e.created_at, source: e.source,
          // Read the canonical payment state back (was hardcoded "unpaid" — which
          // silently discarded a saved "paid"/"collected" on every refresh for
          // multi-line bills). Payment state lives on the entry, shared by all lines.
          payment_status: e.payment_status || "unpaid",
          paid_at: e.paid_at || undefined,
          payment_method_used: e.payment_method || undefined,
          due_date: e.due_date || undefined,
          invoice_number: e.reference_number || null,   // C523 — C478 read it back on the simple branch only; a multi-line bill's number was never seen again
          payment_reference: e.payment_reference || undefined,   // C523 — the panel and the Bills screen print these on a paid bill; a multi-line one read "—"
          payment_notes: e.payment_notes || undefined,
          confidence: e.ai_confidence ?? 99,
          reasoning: e.ai_reasoning || null,   // C328: no invented rationale — a payment, a clearing or an opening balance has none, and the screen shows none
          db_entry_id: e.id,
          import_metadata: e.import_metadata || null,   // carries reversal linkage (O8)
          bank_account_id: e.bank_account_id || null,   // C812 — which account it came from
          deleted_at: e.deleted_at || null,   // O123 — see the simple-entry branch above
          balance_sheet_account: ["Assets", "Liabilities", "Equity"].includes(acctDef?.category),
        });
      });
    }
  });
  // ★★ C468 — A REVERSED ORIGINAL IS NOT AN OPEN ITEM. The original of a dated correction
  // stays live (§12 #14: reverse, never delete) and its A/P or A/R leg is cancelled by the
  // reversal's opposite leg — so the GL is right, and every list that derives openness from
  // "has an A/P leg and no paid flag" read the cancelled bill as still owed: Bills to pay,
  // the bank matcher's open universe, the panel's Mark as Paid, and the `ap_tie` control
  // total, which then failed by exactly the corrected amount. The flatten sees the whole
  // ledger, so it can say which originals a live reversal points at; readers treat
  // `reversed_by` the way they treat a settlement. (GL sums are untouched — both entries
  // still count, which is what makes them net to zero.)
  const reversedBy = new Map();
  for (const r of mapped) {
    const rev = r.import_metadata && r.import_metadata.reverses;
    if (rev != null && rev !== "" && r.status !== "voided" && !r.deleted_at) reversedBy.set(String(rev), String(r.db_entry_id || r.id));
  }
  if (reversedBy.size) {
    for (const r of mapped) {
      const by = reversedBy.get(resolveEntryDbId(r));
      if (by) r.reversed_by = by;
    }
  }
  return mapped;
}

// Fetch the FULL company ledger straight from Supabase (RLS-scoped by company_id)
// and flatten it. Used by the AI tools so they always see complete, current data
// regardless of how many transactions exist. Never throws to the caller's flow
// other than via the awaited promise (callers wrap in try/catch).
// Page through ALL posted entries for a company — no cap. Batched via .range()
// with a STABLE order (entry_date desc, then id desc as a unique tiebreaker) so
// pages never overlap or skip. Throws on any page error: a partial ledger must
// never be silently returned as if complete (that's "false emptiness" at scale).
// This is THE ledger fetch — both the app (loadAllData) and the AI path use it,
// so dashboard === AI === reports by construction (no divergent caps).
export async function fetchLedgerEntries(supabase, companyId, { pageSize = 1000 } = {}) {
  if (!supabase || !companyId) return [];
  const all = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("journal_entries")
      .select("*, journal_entry_lines(*, accounts(code,name))")
      .eq("company_id", companyId)        // tenant scope (also enforced by RLS)
      .eq("status", "posted")
      .is("deleted_at", null)
      .order("entry_date", { ascending: false })
      .order("id", { ascending: false })  // unique tiebreaker → stable pagination
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const page = data || [];
    all.push(...page);
    if (page.length < pageSize) break;    // short/empty page → last page reached
  }
  return all;
}

export async function fetchLedger(supabase, companyId, chartOfAccounts = []) {
  if (!supabase || !companyId) return [];
  return flattenJournalEntries(await fetchLedgerEntries(supabase, companyId), chartOfAccounts);
}

// O8 — reversal display index. A GAAP reversal (#14) posts a SEPARATE offsetting entry
// that carries `import_metadata.reverses = <original db id>`; the ORIGINAL stays live
// (audit trail) with no flag of its own. This scans the flattened rows for those
// reversal entries and returns a Map<originalDbId, { date, reversalId }> so the UI can
// mark the original "Reversed · DATE" (display-only — no accounting change). Pure.
export function reversalIndex(invoices) {
  const idx = new Map();
  for (const row of invoices || []) {
    const reverses = row && row.import_metadata && row.import_metadata.reverses;
    if (reverses == null || reverses === "") continue;
    const key = String(reverses);
    // Keep the earliest reversal date if somehow multiple point at one original.
    const prev = idx.get(key);
    if (!prev || (row.date && String(row.date) < String(prev.date))) {
      idx.set(key, { date: row.date || null, reversalId: row.db_entry_id || row.id || null });
    }
  }
  return idx;
}

// Is this flattened row an original that has been reversed? (its db id is a key.)
export function reversalFor(idx, row) {
  if (!idx || !row) return null;
  return idx.get(String(row.db_entry_id || row.id)) || null;
}

// GL-TRUTH idempotency guard for reversal/void (CR-17): is there ALREADY a LIVE
// reversing entry for `origId` in the loaded ledger? Mirrors the depreciation
// auto-post guard — derive "already reversed" from a live JE that references this
// entry, NOT from a flag/metadata write that could silently fail. A repeat void
// must be provably inert, so this must not depend on anything written after the post.
export function alreadyReversed(ledger, origId) {
  const target = String(origId ?? "");
  if (!target) return false;
  return (ledger || []).some(r =>
    r && r.status !== "voided" && !r.deleted_at &&
    r.import_metadata && String(r.import_metadata.reverses ?? "") === target
  );
}
