// ─────────────────────────────────────────────────────────────────────────────
// Bank-import wiring (pure planner). This is the seam that ties MATCHING to BOOKING
// so a matched bank line can never be double-booked. The bug this fixes: matched
// lines were booked as standalone Dr Expense / Cr Cash entries *in addition to* (or
// instead of) the canonical clearing entry, because the "skip matched rows" filter
// keyed off ids that diverged between matching and booking.
//
// Invariants enforced here (GAAP-critical):
//   #1  ONE stable id per parsed line, used for both matching and booking. Callers
//       must assign each parsed line a truthy id BEFORE matching (never the
//       categorizer's id:0, which is falsy and silently regenerates) and pass the
//       same lines in here. We index by those ids.
//   #2  A matched bank line is NEVER booked standalone. Its only GL movement is the
//       clearing entry (AP: Dr A/P / Cr Cash · AR: Dr Cash / Cr A/R). Matched lines
//       are held out of `standalone` whether they cleared or went to review.
//   #3  No silent flag-without-GL. A line "clears" only if buildPaymentEntry would
//       actually post a balanced movement (offset is A/P/Accrued for AP, A/R for AR,
//       amount > 0, cash account known). A match that can't post a clearing entry is
//       routed to manual review — never flag-flipped, never double-booked.
//
// Pure & dependency-light so the wiring is unit-testable end to end (the component
// test couldn't catch a wiring bug — this can). See tests/bankMatch.test.js.
// ─────────────────────────────────────────────────────────────────────────────

import { buildPaymentEntry } from "./payments.js";
import { isCancelledOrCancelling, isSettlementEntry, isLiveSettlement, settledBases, withPaidSoFar, paidByBase, entryBaseOf } from "./gl.js";
import { normalizeName } from "./docDirection.js";
import { NAME_MATCH, nameMatchKind } from "./nameMatch.js";

// ─────────────────────────────────────────────────────────────────────────────
// Deterministic high-confidence matcher (runs BEFORE the LLM pass). Pairs a bank line
// to an open item by NORMALIZED party name (LLC/Inc + parentheticals stripped) + EXACT
// amount. The CLEAR SIDE is keyed on the open item's A/R or A/P OFFSET GL CODE — NOT on
// a `type` string. (The earlier `type === "revenue"/"expense"` filter was the silent
// killer: an item whose flattened/categorized `type` drifted from those exact strings
// vanished from the candidate set, so a payable or a 4100-revenue invoice never matched
// even with an identical name + exact amount. The AR/AP account code is the reliable
// anchor; the bank line's revenue/expense `type` is only a soft direction PREFERENCE,
// relaxed when the line carries no usable hint.) Symmetric across A/R and A/P; each open
// item clears at most once (greedy). Returns autoCleared-shaped records carrying
// bank_txn + bank_txn_id so planBankImport excludes them from standalone booking.
// ─────────────────────────────────────────────────────────────────────────────
export function autoMatchBankLines(parsedTxns = [], openItems = [], { amountTolerance = 0.01, arCode, apCode, trace } = {}) {
  // Robust amount coercion: real AI-categorized amounts can arrive as "$4,500.00" or
  // "4,500" strings; a bare Number() yields NaN → the line is silently skipped → matching
  // collapses to zero. Strip currency/grouping first.
  const num = (v) => { if (v == null) return NaN; const n = Number(String(v).replace(/[$,\s]/g, "")); return Number.isFinite(n) ? Math.abs(n) : NaN; };
  const eq = (a, b) => a != null && b != null && String(a) === String(b);
  // An open item is a RECEIVABLE if its A/R account appears on either leg; PAYABLE if A/P.
  // When the caller supplies the A/R / A/P codes (production), key STRICTLY on them — the
  // reliable anchor, and it excludes prior direct-booked Dr Cash/Cr Rev entries (offset =
  // Cash, not A/R) from being mistaken for open receivables. Only when no codes are given
  // (legacy callers) fall back to the `type` string.
  const itemAR = (i) => arCode != null ? (eq(i.secondary_gl_code, arCode) || eq(i.gl_code, arCode)) : i.type === "revenue";
  const itemAP = (i) => apCode != null ? (eq(i.secondary_gl_code, apCode) || eq(i.gl_code, apCode)) : i.type === "expense";
  const used = new Set();   // an open item may clear only once
  const matches = [];
  const note = (rec) => { if (trace) trace.push(rec); };
  for (const t of parsedTxns || []) {
    const amt = num(t.amount);
    if (!amt) { note({ bank: t.id, vendor: t.vendor, amount: t.amount, matched: false, reason: "unparseable amount" }); continue; }
    const partyNorm = normalizeName(t.vendor || t.description);
    if (!partyNorm || partyNorm.length < 2) { note({ bank: t.id, vendor: t.vendor, amount: amt, matched: false, reason: "no usable party name" }); continue; }
    // Soft direction hint from the bank line's category (deposit→AR, payment→AP). Only a
    // preference: if the hint finds nothing we relax and let the matched item's offset decide.
    const wantsAR = t.type === "revenue";
    const wantsAP = t.type === "expense";
    // Records HOW the winning candidate's name agreed, for the census. Declared here so it
    // is plainly in scope for the closure below rather than relying on hoisting.
    let lastNameMatch = null;
    const matchesItem = (i, respectHint) => {
      if (used.has(String(i.id))) return false;
      const ar = itemAR(i), ap = itemAP(i);
      if (!ar && !ap) return false;                    // only ever clear a real A/R or A/P open item
      if (respectHint && wantsAR && !ar) return false; // a deposit shouldn't pay a bill, and vice-versa
      if (respectHint && wantsAP && !ap) return false;
      // A TAXED A/R invoice's revenue row carries ex-tax `amount` but the bank deposit equals
      // the FULL receivable, exposed as `ar_amount`. Match against ANY known amount.
      // C718 — a part-paid item matches only what is LEFT on it
      const iAmts = (i._paid ? [i.balance_remaining] : [i.ar_amount, i.balance_remaining, i.amount]).map(num).filter(v => v > 0);
      if (!iAmts.some(v => Math.abs(v - amt) <= amountTolerance)) return false;
      const iNorm = normalizeName(i.vendor);
      if (!iNorm || iNorm.length < 2) return false;
      // Substring either direction so a parenthetical/suffix on either side still matches.
      // ★ SAME PREDICATE, NOW REPORTING WHICH KIND OF AGREEMENT IT FOUND. The two rails
      // disagree here — the invoice rail requires exact equality — and the decision to
      // tighten was told to gather its own evidence first. `kind !== NONE` is true in
      // precisely the cases the old inline expression was, so this changes nothing; it
      // only records how much of the loose rule's extra reach is actually being used.
      const kind = nameMatchKind(iNorm, partyNorm);
      if (kind === NAME_MATCH.NONE) return false;
      lastNameMatch = kind;
      return true;
    };
    // Prefer a hint-consistent match; relax to either side only when the line had no hint.
    let cand = (openItems || []).find((i) => matchesItem(i, true));
    if (!cand && !wantsAR && !wantsAP) cand = (openItems || []).find((i) => matchesItem(i, false));
    if (!cand) {
      // Per-line reason for the [bank-match] results log — progressively relax the criteria
      // to pinpoint WHICH one excluded every candidate (so a live miss is self-explaining).
      if (trace) {
        const arap = (openItems || []).filter((i) => itemAR(i) || itemAP(i));
        const unused = arap.filter((i) => !used.has(String(i.id)));
        const amtOk = unused.filter((i) => [i.ar_amount, i.balance_remaining, i.amount].map(num).filter((v) => v > 0).some((v) => Math.abs(v - amt) <= amountTolerance));
        const nameOk = amtOk.filter((i) => { const n = normalizeName(i.vendor); return n && (n === partyNorm || n.includes(partyNorm) || partyNorm.includes(n)); });
        let reason;
        if (arap.length === 0) reason = "no A/R or A/P open items in the candidate set";
        else if (unused.length === 0) reason = "all A/R/A/P candidates already taken by earlier lines";
        else if (amtOk.length === 0) reason = `no candidate amount ≈ ${amt} (open A/R-A/P amounts: ${unused.map((i) => num(i.amount)).join(", ")})`;
        else if (nameOk.length === 0) reason = `amount matched but name "${partyNorm}" ≠ [${amtOk.map((i) => `"${normalizeName(i.vendor)}"`).join(", ")}]`;
        else reason = `name+amount matched ${nameOk.map((i) => i.id).join(",")} but the ${wantsAR ? "deposit→A/R" : wantsAP ? "payment→A/P" : "side"} hint excluded it`;
        note({ bank: t.id, vendor: t.vendor, amount: amt, type: t.type, matched: false, reason });
      }
      continue;
    }
    used.add(String(cand.id));
    const side = itemAR(cand) ? "ar" : "ap";
    note({ bank: t.id, vendor: t.vendor, amount: amt, matched: true, invoiceId: String(cand.id), side });
    matches.push({
      bank_txn_id: t.id,
      bank_txn: t,
      invoice_ids: [String(cand.id)],
      match_type: side === "ar" ? "ar_clear" : "ap_clear",
      confidence: 99,
      amount_matched: amt,
      amount_remaining: 0,
      auto_clear: true,
      deterministic: true,
      // ★ EVIDENCE, NOT BEHAVIOUR: was this match one the strict rule would also have made?
      // A drive that returns no `substring` matches makes tightening the bank rail free.
      name_match: lastNameMatch,
      reasoning: `Exact amount $${amt.toFixed(2)} + party "${cand.vendor}" ≈ "${t.vendor || t.description}" (clears ${side.toUpperCase()})`,
    });
  }
  return matches;
}

// ─────────────────────────────────────────────────────────────────────────────
// Build the OPEN-ITEM candidate set the matcher runs against — from GL TRUTH, not a
// payment_status flag. (The 1-of-3 contamination: the old filter excluded anything
// flagged "collected"/"paid", and the three invoices WITH bank lines carried those flags
// from prior rounds whose clearing JEs were later reversed/soft-deleted — restoring the
// A/R-A/P balance but leaving the stale flag. Only the no-bank-line invoice, never
// matched, kept a clean flag and survived → exactly the live candidates: Array(1).)
//
// An A/R or A/P item is SETTLED only when a LIVE clearing JE links to it
// (import_metadata.payment_for === its entry id). No live link → still open, whatever the
// flag says. This is built BEFORE the current import books anything, so it reflects the
// pristine pre-import ledger. Returns only clearable (A/R / A/P / accrued) items.
// ─────────────────────────────────────────────────────────────────────────────
// A SETTLEMENT/clearing entry pays FOR another entry — a bill payment (Dr A/P / Cr Cash) or
// a collection (Dr Cash / Cr A/R). It carries an A/P or A/R leg but it is NOT an open item;
// it's the entry that CLOSES one, linked to its target via import_metadata.payment_for.
export { isSettlementEntry };   // C528 — one definition, in gl.js, shared with the open lists

export function matchableOpenItems(invoices = [], { arCode, apCode, accruedCode } = {}) {
  const eq = (a, b) => a != null && b != null && String(a) === String(b);
  const codeOnLeg = (i, code) => code != null && (eq(i.secondary_gl_code, code) || eq(i.gl_code, code));
  const isClearable = (i) => codeOnLeg(i, arCode) || codeOnLeg(i, apCode) || codeOnLeg(i, accruedCode);
  // Bills/invoices that a LIVE (non-voided, non-deleted) settlement JE already settled.
  // C599 — a reversed payment settles nothing; C718 — and a part-payment settles only part
  const cleared = settledBases(invoices);
  // "Open" is defined POSITIVELY: a bill/invoice that ESTABLISHES a payable/receivable and has
  // NO settlement linked — NOT "anything carrying an A/P or A/R leg". The O83 Feb bug: January's
  // Dr A/P / Cr Cash payment entries have an A/P leg, so the old filter offered them as "open
  // payables" and February bank debits proposed matches against JANUARY's settled history
  // (Roma Feb ↔ Roma's Jan payment, etc.). A settlement entry is never itself an open item.
  const open = (invoices || []).filter(i =>
    i &&
    isClearable(i) &&
    !isSettlementEntry(i) &&                                       // a payment/collection is never "open"
    !isCancelledOrCancelling(i) &&                                 // C468 — a corrected bill, and the correction itself, are not open
    i.source !== "bank_feed" && i.source !== "bank_statement" && i.source !== "bank_import" &&   // not the bank lines themselves (C531 — stored lines read `bank_import`; the in-session names never survive a reload)
    !i.matched &&                                                  // session optimistic guard
    !cleared.has(String(i.db_entry_id != null ? i.db_entry_id : i.id)));
  // C498 — ONE OPEN ITEM PER ENTRY. A multi-line bill (Dr Food 500 / Dr Freight 20 / Cr A/P 520)
  // or a taxed invoice (Dr A/R 1,299 / Cr Revenue / Cr Sales Tax) flattens to several rows that
  // ALL carry the A/P (A/R) account on a leg, and every one passed the filter above — so the
  // Matching screen listed one $520 bill as three open items totalling $1,040, and the engine
  // could match a $500 ACH to the food line alone. An expanded entry is represented by the row
  // whose PRIMARY account IS the A/R, A/P or accrued leg: that row carries the whole amount.
  const legRow = (i) => eq(i.gl_code, arCode) || eq(i.gl_code, apCode) || eq(i.gl_code, accruedCode);
  const seen = new Set();
  const out = [];
  for (const i of open) {
    if (!String(i.id ?? "").includes("_")) { out.push(i); continue; }   // a simple entry is one row already
    const base = String(i.db_entry_id != null ? i.db_entry_id : String(i.id).split("_")[0]);
    if (seen.has(base)) continue;
    const rep = open.find(r => String(r.db_entry_id != null ? r.db_entry_id : String(r.id).split("_")[0]) === base && legRow(r)) || i;
    seen.add(base); out.push(rep);
  }
  // ★ C718 — a part-paid item is open for what's LEFT (`balance_remaining`), which is all it matches
  return withPaidSoFar(out, invoices).map((i) => (i._paid ? { ...i, balance_remaining: Math.round((Number(i.ar_amount != null ? i.ar_amount : i._entryTotal != null ? i._entryTotal : i.amount) - i._paid) * 100) / 100 } : i));
}

// Resolve an LLM/engine proposal's invoice_ids → the actual open-item objects to DISPLAY as the
// "matching against" counterpart. STRING-normalized: the LLM echoes ids as strings while ledger
// ids may be numbers, and a type-sensitive `.includes` silently returned [] → an empty counterpart
// panel on a 99% proposal (O83 Feb — a user asked to confirm a match against something invisible).
// A proposal whose counterpart can't be resolved must be refused, not shown.
export function resolveMatchedInvoices(invoiceIds = [], openItems = []) {
  const want = new Set((invoiceIds || []).map(String));
  return (openItems || []).filter(i => i && want.has(String(i.id)));
}

// ─────────────────────────────────────────────────────────────────────────────
// PREVIEW = EXECUTOR: derive each bank line's BOOKING FATE from the SAME planBankImport
// result the booking will use, so the review screen shows exactly what will be booked.
// (The drift this fixes: the review table rendered the AI's per-line categorization —
// "Service Revenue", "Professional Services" — for lines that actually book as A/R / A/P
// CLEARINGS, because matching only ran at Book time. A user could distrust or cancel the
// import based on a wrong preview.) Returns { [bankId]: { fate, side, clears…, label } }
// where fate ∈ "clear_ar" | "clear_ap" | "review" | "direct".
// ─────────────────────────────────────────────────────────────────────────────
export function bankLineFates(parsedTxns = [], plan = {}, openItems = []) {
  const fates = {};
  const invById = new Map((openItems || []).map((i) => [String(i.id), i]));
  for (const c of plan.clears || []) {
    const inv = invById.get(String(c.invoiceId));
    fates[String(c.bankId)] = {
      fate: c.side === "ar" ? "clear_ar" : "clear_ap",
      side: c.side,
      clearsInvoiceId: String(c.invoiceId),
      clearsVendor: (inv && inv.vendor) || null,
      clearsAmount: (c.entry && c.entry.amount != null) ? c.entry.amount : (inv && inv.amount) || null,
      label: c.side === "ar"
        ? `Clears A/R — ${(inv && inv.vendor) || "receivable"}`
        : `Clears A/P — ${(inv && inv.vendor) || "payable"}`,
    };
  }
  for (const m of plan.review || []) {
    const bid = (m.bank_txn && m.bank_txn.id != null) ? m.bank_txn.id : m.bank_txn_id;
    if (bid != null && !fates[String(bid)]) fates[String(bid)] = { fate: "review", label: "Needs review (uncertain match)" };
  }
  for (const t of parsedTxns || []) {
    if (!fates[String(t.id)]) fates[String(t.id)] = { fate: "direct", label: null };   // books as categorized
  }
  return fates;
}

// True only for A/R match types ("ar_clear", "partial_ar"). A naive
// `.includes("ar")` is WRONG — "ap_clear" and "partial_ap" both contain "ar".
export function isArMatch(matchType) {
  const t = String(matchType || "");
  return t.startsWith("ar") || t.endsWith("_ar");
}

// Partition parsed bank-review lines by BOOKING STATE for the review UI (O83). Lines the
// dedup guard (markAlreadyBooked) matched to already-booked entries are READ-ONLY — never
// checkable, never "needs review". The rest split into needs-review vs auto-categorized
// ("new to add"). `checkable` is the ONLY set the user may select/book. Drives the summary
// tiles ("N total · A already in your books · B new") and Select All's scope.
export function bankReviewBuckets(lines = []) {
  const all = (lines || []).filter(Boolean);
  const alreadyBooked = all.filter(t => t.already_booked);
  const rest = all.filter(t => !t.already_booked);
  const needsReview = rest.filter(t => t.needs_review);
  const newToBook = rest.filter(t => !t.needs_review);
  return {
    alreadyBooked, needsReview, newToBook,
    checkable: rest,                       // only non-already-booked lines can be selected/booked
    total: all.length,
    alreadyBookedCount: alreadyBooked.length,
    newCount: rest.length,                 // the "New to add" tile (needs-review + auto-categorized)
  };
}

// reconciliations.status CHECK allows ONLY these two values. The bank-upload record
// previously wrote "needs_review" when a proposed match was queued, which VIOLATED the
// CHECK → the insert failed ("couldn't save the reconciliation record"). The review
// count lives separately in bankResult.needsReview, so the record's status maps to
// "open" (not fully reconciled) which is CHECK-allowed.
export const RECON_STATUSES = ["open", "complete"];
export function reconRecordStatus(reviewCount) {
  return Number(reviewCount) > 0 ? "open" : "complete";
}

// Build the invoice-shaped entry for a bank line that books directly (matched no open
// item, OR a proposed match was dismissed). DIRECTION BY TYPE, OFFSET BY ACCOUNT — the
// offset is the GL of the account the statement belongs to (Cash 1000 for a bank
// account, Credit Card Liability 2200 for a card), NOT hardcoded Cash:
//   expense → Dr <gl_code> / Cr <offset>   (debit_credit "debit")
//   revenue → Dr <offset> / Cr <gl_code>   (debit_credit "credit")  ← deposits
// Pure (no id / booked_at — the caller adds those), so it's unit-testable and shared
// by the standalone-book and dismiss-book paths so they can't diverge.
// A stored "reasoning" that's really just PROVENANCE ("Imported from bank statement",
// "Imported from QBO") is NOT a GL-choice rationale — it must be treated as ABSENT so a real
// classification is derived. This is the literal value older bank/QBO entries stored in
// ai_reasoning; matching it here is what lets the detail panel show a real reason at display
// time with no re-upload (the b5f50a0 display-override was a no-op because it delegated back
// to this function, which then echoed the placeholder straight back).
export const PROVENANCE_RE = /^\s*imported (from|via)\b/i;

// The plain-language CLASSIFICATION reason for a bank line — WHY it was booked to this GL
// account (vendor + signal → account), for the transaction-detail "AI reasoning". Prefers the
// categorizer's reasoning; otherwise builds one from the vendor + chosen account. Never the
// provenance ("imported from bank statement"), which is redundant with `source`/the UI.
export function classifyBankReason(txn = {}) {
  const r = txn && txn.reasoning && String(txn.reasoning).trim();
  if (r && !PROVENANCE_RE.test(r)) return r;   // a real reason wins; a provenance placeholder does not
  const acct = txn.gl_name ? `${txn.gl_name}${txn.gl_code ? ` (${txn.gl_code})` : ""}` : (txn.gl_code || "this account");
  const who = txn.vendor || txn.description;
  return who ? `Categorized to ${acct} based on "${who}".` : `Categorized to ${acct}.`;
}

export function buildBankLineEntry(txn, { offsetCode = "1000", offsetName = "Cash" } = {}) {
  const amount = Math.abs(Number(txn && txn.amount) || 0);
  const date = (txn && txn.date) || null;
  const isRevenue = txn && txn.type === "revenue";
  // ★ C630 — THE DIRECTION IS WHICH WAY THE MONEY MOVED (`money_in`, read from the statement), not
  // the category's type. A refund from a supplier is money IN filed under an expense: by type it
  // was booked Dr expense / Cr cash — cash down for money that arrived. Money in credits the
  // category; money out debits it. Rows without `money_in` keep the type rule.
  const moneyIn = txn && typeof txn.money_in === "boolean" ? txn.money_in : isRevenue;
  // The `reasoning` field must explain the GL CLASSIFICATION (why this account), NOT the
  // provenance ("imported from bank statement" — that's already shown via `source`/the UI).
  // Prefer the categorizer's reason; else a real classification fallback (vendor → account).
  return {
    vendor: txn && txn.vendor, description: txn && txn.description, amount, date,
    type: txn && txn.type, project: "General",
    gl_code: txn && txn.gl_code, gl_name: txn && txn.gl_name,
    secondary_gl_code: offsetCode, secondary_gl_name: offsetName,
    debit_credit: moneyIn ? "credit" : "debit",
    confidence: txn && txn.confidence,
    reasoning: classifyBankReason(txn),
    status: "booked", source: "bank_statement",
    ...(!moneyIn && txn && txn.business_pct ? { business_pct: txn.business_pct } : {}),   // C819 — a split rule's business share rides to the booking
    payment_status: "paid", payment_method_used: "bank_transfer",
    matched: true, auto_matched: true, matched_bank_date: date,
    paid_at: date ? new Date(date + "T12:00:00").toISOString() : null,
  };
}

// A proposed match is "cleared" ONLY if every clearing post actually committed a
// journal entry. markBillPaid returns false (no JE) for a local-only / unpersisted id,
// so an empty result set OR any false means nothing (or only part) cleared — the UI
// must NEVER record success or show "payment posted ✓" on a write that didn't happen
// (the false-completeness bug, O69-B; ties O60). Pure so the policy is unit-tested.
export function allClearingsPosted(results) {
  return Array.isArray(results) && results.length > 0 && results.every(Boolean);
}

// A bank debit can legitimately clear an open payable, so bank-account imports run
// AP-matching. A CREDIT-CARD charge CREATES a liability (Dr Expense / Cr 2200) and
// never clears a payable, so card imports skip matching and direct-book (O69-C). A
// missing/unknown account defaults to bank behavior (safe — matching is reviewable).
export function shouldRunApMatching(account) {
  return (account?.type || "checking") !== "credit_card";
}

// parsedTxns : the parsed/categorized bank lines, each with a stable truthy `id`.
// autoCleared, queue : matchRecords from the matching engine. Each carries
//   { bank_txn: {id,date,...}, invoice_ids: [...], match_type: "ap_clear"|"ar_clear"|… }.
// openItems : the live (flattened) ledger rows, to resolve invoice_ids → offset.
// codes : { apCode, accruedCode, arCode, cashCode, cashName } for buildPaymentEntry.
//
// Returns:
//   clears      : [{ bankId, invoiceId, side, date, entry }]  — post via markBillPaid
//   standalone  : parsed lines that matched nothing → book Dr Expense/Cr Cash
//   review      : matchRecords for the manual queue (low-confidence + unclearable)
//   skipped     : matches that should have cleared but couldn't post a GL movement
//   handledBankIds : Set<string> of bank line ids held back from standalone booking
export function planBankImport({ parsedTxns = [], autoCleared = [], queue = [], openItems = [], codes = {} } = {}) {
  const findInv = (id) =>
    (openItems || []).find((i) => String(i.id) === String(id) || String(i.db_entry_id) === String(id));

  const clears = [];
  const review = [...(queue || [])];
  const skipped = [];
  const handledBankIds = new Set();

  for (const m of autoCleared || []) {
    // Side detection MUST be precise: "ap_clear".includes("ar") is true (the "ar" in
    // "cle-ar"!), so a substring test mis-routes every AP match to the AR side and the
    // A/P clearing silently fails to post. Match the A/R type explicitly instead.
    const side = isArMatch(m.match_type) ? "ar" : "ap";
    // Exclusion key for the standalone filter. Prefer the resolved bank_txn object, but
    // FALL BACK to the engine's flat `bank_txn_id` echo so a matched line is held out of
    // standalone booking even when the bank_txn lookup failed (e.g. an id type mismatch in
    // the matching round-trip). Without this fallback a matched line gets booked twice —
    // once as its clearing entry, once as a standalone bank_import entry.
    const bankIdRaw = m.bank_txn?.id ?? m.bank_txn_id;
    const bankId = bankIdRaw != null ? String(bankIdRaw) : null;
    const date = m.bank_txn?.date || null;
    let posted = 0;
    for (const id of m.invoice_ids || []) {
      const inv = findInv(id);
      // #3: a line clears only if a balanced clearing entry would actually post.
      // C718 — a part-paid item clears what's left (the bank line), not its original amount
      const entry = inv ? buildPaymentEntry(inv, side, { ...codes, date, ...(inv._paid && inv.balance_remaining != null ? { amount: inv.balance_remaining } : {}) }) : null;
      if (!entry) { skipped.push({ match: m, invoiceId: String(id), side }); continue; }
      clears.push({ bankId, invoiceId: String(id), side, date, entry });
      posted++;
    }
    // #2: a matched line is never booked standalone — hold its id back regardless of
    // whether the clearing posted.
    if (bankId != null) handledBankIds.add(bankId);
    // Couldn't clear any leg → send the whole match to manual review (not booked).
    if (posted === 0) review.push({ ...m, auto_clear: false });
  }

  // Queued + unclearable matches are held out of standalone booking too (their
  // clearing posts when the user confirms the match).
  for (const m of review) { const bid = m.bank_txn?.id ?? m.bank_txn_id; if (bid != null) handledBankIds.add(String(bid)); }

  const standalone = (parsedTxns || []).filter((t) => !handledBankIds.has(String(t.id)));

  return { clears, standalone, review, skipped, handledBankIds };
}

// ★ C710 — A CONFIRMED MATCH MUST BE FOR THE AMOUNT THAT MOVED. C630 sends a match whose bank
// amount differs from the bill ($980 against $1,000) to a person; confirming it then either set
// an in-memory "partial" flag and dropped the match from the queue (the $980 bank line was never
// booked or cleared, and the flag vanished on reload), or — when the model said nothing remained —
// posted the BILL's $1,000. Partial clearing isn't built, so a mismatch is refused with what to do;
// the match stays in the queue. Returns null when the amounts agree (to the cent).
export function matchAmountProblem(matchRecord = {}, ledger = []) {
  const bank = Math.abs(Number(matchRecord?.bank_txn?.amount) || 0);
  const ids = new Set((matchRecord?.invoice_ids || []).map(String));
  const rows = (ledger || []).filter((r) => r && ids.has(String(r.id)));
  if (!rows.length || !(bank > 0)) return null;
  // ★ C718 — what is still OWED: less anything already paid toward it. A bank amount below it is a
  // PART-payment (recorded, the rest stays owed — on one item only); above it, nothing is matched.
  const paid = paidByBase(ledger);
  const bases = new Set();
  const owed = rows.reduce((s, r) => s + Math.abs(Number(r.ar_amount != null ? r.ar_amount : r._entryTotal != null ? r._entryTotal : r.amount) || 0), 0)
    - rows.reduce((s, r) => { const b = entryBaseOf(r); if (bases.has(b)) return s; bases.add(b); return s + (paid.get(b) || 0); }, 0);
  if (Math.abs(owed - bank) < 0.01) return null;
  const r2 = (v) => Math.round(v * 100) / 100;
  return { bank: r2(bank), owed: r2(owed), partial: bank < owed && ids.size === 1 };
}
