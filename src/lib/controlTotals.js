// ─────────────────────────────────────────────────────────────────────────────
// ACCURACY CONTROL TOTALS — the trust layer's THIRD NET (O59 / launch-gate #1).
//
// O60 catches MISSING documents; O49 catches UNSURE classifications. Neither
// catches a CONFIDENTLY-WRONG booking — a high-confidence entry posted to the
// WRONG account (the Riverside "sales-tax-into-revenue" class). This net does:
// independent cross-foots where two figures derived DIFFERENT ways must tie, and
// any mismatch is an ACCURACY FLAG surfaced to the CPA review queue (O50).
//
// Every figure is derived from GL TRUTH (reports.js), never a denormalized flag
// (CLAUDE.md §9). Pure + testable — the app passes in the flattened ledger, the
// reconciliations, the intake rows, and the resolved account codes.
// ─────────────────────────────────────────────────────────────────────────────

import {
  glAccountBalance, computeAR, computeAP, trialBalance, isLiveEntry,
} from "./reports.js";
import { fmtMoney } from "./format.js";
import { owedAccount } from "./reconcile.js";
import { isCancelledOrCancelling } from "./gl.js";

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const glIsRevenueCode = (c) => String(c || "")[0] === "4";
const baseEntryId = (id) => String(id == null ? "" : id).split("_")[0];

// Sum the captured sales tax across live REVENUE-bearing entries — ONCE per entry
// (multi-line rows share one import_metadata). This is INDEPENDENT of how the tax
// was booked, so if the tax leg was mis-posted to revenue, this still reports the
// tax the invoice charged while the GL Sales-Tax-Payable shows short → a mismatch.
//
// ★★★ "REVENUE-BEARING" WAS IN THE COMMENT AND NOT IN THE CODE. `glIsRevenueCode` sat one
// line above, defined and CALLED BY NOTHING, so every entry was counted — including
// PURCHASE invoices. Sales Tax Payable is a liability for tax we COLLECT ON OUR OWN SALES
// and remit; tax we pay a SUPPLIER is part of that expense and is owed to nobody. So on a
// month of bills and no sales the check could only ever fail, and it is `severity: high`:
// live, "$14.80 charged vs $0.00 owed" on books that were entirely correct, degrading the
// trust panel and blocking a clean sign-off.
//
// ★ THAT IS THE DANGEROUS DIRECTION FOR A GUARD (079/C291): failing to catch a problem is
// the obvious failure; firing on good work is the one that trains people to ignore it.
function taxChargedOnInvoices(invoices = []) {
  // An entry is revenue-bearing if ANY of its rows carries a 4xxx code. A sales-tax
  // invoice is Dr A/R / Cr Revenue / Cr Sales Tax Payable, so it arrives as several
  // expanded rows sharing one base id — the revenue leg may not be the row we are
  // looking at when we first see the tax figure.
  const revenueBearing = new Set();
  for (const i of invoices) {
    if (!isLiveEntry(i)) continue;
    if (glIsRevenueCode(i && i.gl_code)) revenueBearing.add(baseEntryId(i.id));
  }
  const seen = new Set();
  let total = 0;
  for (const i of invoices) {
    // ★ C617 — A VOIDED INVOICE CHARGED NO TAX. A void is a dated correction: the original stays
    // posted (with `reversed_by`) and a mirror entry cancels it, so Sales Tax Payable nets to
    // zero — but this still counted the original's tax figure. One voided taxed invoice left
    // the check failing (HIGH, blocking sign-off) forever, on books that were right.
    if (!isLiveEntry(i) || isCancelledOrCancelling(i)) continue;
    const tax = Number(i && i.import_metadata && i.import_metadata.tax_amount) || 0;
    if (tax <= 0) continue;
    const base = baseEntryId(i.id);
    if (!revenueBearing.has(base)) continue;   // tax we PAID is not tax we OWE
    if (seen.has(base)) continue;              // one tax figure per journal entry
    seen.add(base);
    total += tax;
  }
  return r2(total);
}

// One control-total check. `ties` when the two independently-derived figures agree
// within tolerance. `severity: "high"` because a non-tie means the books are wrong.
function check(key, label, a, aLabel, b, bLabel, { tolerance = 0.02, ...extra } = {}) {
  const diff = r2(Number(a) - Number(b));
  return {
    key, label, severity: "high",
    a: r2(a), aLabel, b: r2(b), bLabel, diff, tolerance,
    ties: Math.abs(diff) <= tolerance,
    ...extra,
  };
}

// Build the accuracy flag surfaced to the O50 queue for a non-tying control.
//
// ★★★ O134 — NOT EVERY CONTROL TOTAL COMPARES MONEY, AND THIS FORMATTED ALL OF THEM AS IF
// IT DID. `docs_recorded` compares COUNTS, so 28 documents rendered as "$28.00" on the one
// screen whose whole job is to name what is wrong — a figure with a currency symbol on it
// that no amount of money anywhere in the check could produce. `unit` defaults to "money",
// so the five money checks keep their exact wording and only a check that says otherwise
// reads differently.
function toAccuracyFlag(c) {
  return {
    kind: "accuracy",
    key: c.key,
    severity: "high",
    title: c.label,
    // Plain-English, no debit/credit jargon (Cardinal Principle).
    description: describeMismatch(c),
    a: c.a, b: c.b, diff: c.diff, amount: Math.abs(c.diff),
    ...(c.unit ? { unit: c.unit } : {}),
    ...(c.recId ? { reconciliation_id: c.recId } : {}),
  };
}
const money = (n) => fmtMoney(n);   // canonical magnitude cents (guard-compliant)
const plural = (noun, n) => (Math.abs(n) === 1 ? noun : `${noun}s`);

// The sentence is derived from the FIGURES, never composed alongside them (§9). A count
// check gets a sentence built for counts rather than the money sentence with the currency
// stripped off — "off by 1" is a magnitude, and what a reader needs is which population is
// short and by how many.
function describeMismatch(c) {
  if (c.unit === "count") {
    const noun = c.noun || "item";
    const n = Math.round(Math.abs(c.diff));
    return `${n} of ${Math.round(c.a)} ${plural(noun, c.a)} ${n === 1 ? "has" : "have"} no ${c.countedThing || "entry"} behind ${n === 1 ? "it" : "them"}.`;
  }
  return `These should match but don't: ${c.aLabel} is ${money(c.a)}, ${c.bLabel} is ${money(c.b)} — off by ${money(Math.abs(c.diff))}.`;
}

// ── THE CONTROL TOTALS ───────────────────────────────────────────────────────
// Returns { checks[], failed[], flags[], allTie }. `codes` = resolved account codes
// (from getAccountByRole): { ar, ap, salesTax }.
export function computeControlTotals({
  invoices = [], reconciliations = [], intakeRows = [],
  codes = {}, now = new Date(), bankAccounts = [],
} = {}) {
  const live = (invoices || []).filter(isLiveEntry);
  const checks = [];

  // 1. AR sub-ledger (sum of open receivables) === GL Accounts Receivable balance.
  if (codes.ar) {
    const arSub = computeAR(invoices, { now, arCode: codes.ar }).total;   // C496 — the A/R-leg rule, so the sub-ledger and the GL count the same universe
    const arGl = glAccountBalance(codes.ar, invoices);
    checks.push(check("ar_tie", "Money owed to you (receivables)", arSub, "sum of open invoices", arGl, "receivables account balance"));
  }

  // 2. AP sub-ledger (sum of open bills) === GL Accounts Payable balance.
  if (codes.ap) {
    // ★ THE CODE IS PASSED SO BOTH SIDES COUNT THE SAME UNIVERSE. Without it the sub-ledger
    // omits a capitalized purchase on terms that the GL balance includes, and the check
    // fires on correct books — the C305/C291 direction, a guard firing on good work.
    const apSub = computeAP(invoices, { now, apCode: codes.ap }).total;
    const apGl = glAccountBalance(codes.ap, invoices);
    checks.push(check("ap_tie", "Money you owe (payables)", apSub, "sum of open bills", apGl, "payables account balance"));
  }

  // 3. Trial balance: total debits === total credits (the fundamental tie-out).
  const tb = trialBalance(invoices);
  checks.push(check("trial_balance", "Books balance (every entry has two equal sides)", tb.totalDebit, "total on one side", tb.totalCredit, "total on the other", { tolerance: 0.005 }));

  // 3b. ★★★ C547 — EVERY LINE'S CATEGORY IS ONE WE CAN ACTUALLY READ. A line whose account
  // does not resolve (deleted, or — the O139 case `091` closes — belonging to another company)
  // used to borrow the other leg's account and cancel itself out: the money left the P&L, took
  // the real leg's balance with it, and the trial balance still read "balanced, difference
  // $0.00". Every other check here compares two figures, so NONE of them can see a line that
  // left both sides at once. This one counts the lines themselves — the only shape that can.
  const unresolved = live.filter((i) => i && i.account_unresolved).length;
  checks.push(check("lines_have_a_category", "Every transaction has a category we can read",
    0, "transactions with no readable category", unresolved, "found", { tolerance: 0, unit: "count" }));

  // 4. Sales tax: tax the invoices charged === GL Sales-Tax-Payable balance.
  //    THE Riverside catch — tax booked into revenue leaves the liability short.
  //    (Holds until sales-tax remittance ships (O6); a remittance lowers the GL, so
  //    once remittance exists this becomes charged − remitted. Noted.)
  if (codes.salesTax) {
    const taxCharged = taxChargedOnInvoices(live);
    const taxGl = glAccountBalance(codes.salesTax, invoices);
    checks.push(check("sales_tax_tie", "Sales tax set aside", taxCharged, "tax charged on invoices", taxGl, "sales tax owed (liability)"));
  }

  // 5. Cash cleared === bank-reconciled cleared total (for each REAL, verified reconciliation
  //    — a $0-unverified phantom must not feed a vacuous 0===0 tie into the trust layer).
  for (const rec of reconciliations || []) {
    if (!isVerifiedReconciliation(rec)) continue;
    const books = Number(rec.books_balance) || 0;
    const stmt = Number(rec.statement_balance) || 0;
    // NET the bank side by the SAME reconcileDifference identity the completion bar uses (O83
    // Feb — C183 fixed this netting in the completion bar; this is the second consumer that
    // missed it). The reconciled books equal: statement + Σ(outstanding book items, cash-signed)
    // − Σ(unmatched bank lines). An outstanding check (money out, not yet cleared) is stored with
    // a NEGATIVE `signed`, so a rec with a $275 uncashed check reconciles (20,614.40 − 275 =
    // 20,339.40) instead of false-failing "off by $275" and blocking the sign-off.
    const outSigned = (rec.outstanding_books || []).reduce((s, o) => s + (Number(o && o.signed) || 0), 0);
    // ★ C715 — the SAME identity as the completion bar, all of it: a line the reviewer chose to
    // IGNORE is out of the difference there (ReconView), so it is out here; and on a credit card or
    // loan both balances count what's OWED, so the items move the other way (C669). Without both, a
    // card reconciled to $0 with a $200 uncleared charge "failed by $400", forever — the figures are
    // frozen on the record — blocking every month's sign-off.
    const unmatchedBankSigned = (rec.unmatched_bank || []).filter((t) => t && !t._ignored).reduce((s, t) => s + (Number(t && t.amount) || 0), 0);
    const acct = (bankAccounts || []).find((b) => b && String(b.id) === String(rec.account_id));
    const liability = owedAccount(acct);   // the reconcile screen's own rule (C670): by the ledger code
    const expectedBooks = r2(stmt + (liability ? -1 : 1) * (outSigned - unmatchedBankSigned));
    const label = `Bank match — ${rec.account_name || "account"}${rec.period_end ? ` (through ${rec.period_end})` : ""}`;
    const bankLabel = outSigned !== 0 ? "your bank balance after checks that haven't cleared" : "the bank statement";
    checks.push(check("cash_recon", label, books, "your books", expectedBooks, bankLabel, { recId: rec.id }));
  }

  // 6. Documents recorded (O60 intake) === journal entries created for them. A doc
  //    marked RECORDED that has NO linked entry is a false-success (claimed booked,
  //    nothing posted). Compares recorded count vs recorded-with-an-entry count.
  const recorded = (intakeRows || []).filter((r) => r && r.status === "recorded");
  const recordedWithEntry = recorded.filter((r) => Array.isArray(r.journal_entry_ids) && r.journal_entry_ids.length > 0);
  if (recorded.length) {
    // ★ `unit: "count"` — these are DOCUMENTS, not dollars. Without it `toAccuracyFlag`
    // rendered 28 documents as "$28.00" (O134).
    checks.push(check("docs_recorded", "Every document marked booked has an entry", recorded.length, "documents booked", recordedWithEntry.length, "with an entry behind them", { tolerance: 0, unit: "count", noun: "document", countedThing: "entry" }));
  }

  const failed = checks.filter((c) => !c.ties);
  return { checks, failed, flags: failed.map(toAccuracyFlag), allTie: failed.length === 0 };
}

// ── SIGN-OFF EVALUATION (O50 attestation gate) ───────────────────────────────
// A CPA can mark a period "reviewed" ONLY when all three nets are clear:
//   completeness (O60) — no dropped/stuck documents,
//   confidence (O49)   — no unresolved low-confidence flags,
//   accuracy (this net)— every control total ties.
// Returns { ok, blockers:[{ net, reason }] }. If ANY net is unresolved, sign-off is
// BLOCKED with the reason — never a green light on unverified books.
export function evaluateSignOff({ controlTotals = { failed: [], allTie: true }, openConfidenceFlags = [], droppedDocs = [], unknownDocs = [] } = {}) {
  const blockers = [];
  const dropped = (droppedDocs || []).length;
  const unknown = (unknownDocs || []).filter((d) => d && !d.posted).length;
  if (dropped + unknown > 0) {
    blockers.push({ net: "completeness", reason: `${dropped + unknown} document${dropped + unknown === 1 ? "" : "s"} not yet accounted for` });
  }
  const flags = (openConfidenceFlags || []).length;
  if (flags > 0) {
    blockers.push({ net: "confidence", reason: `${flags} transaction${flags === 1 ? "" : "s"} still awaiting review` });
  }
  const failed = (controlTotals.failed || []);
  if (failed.length > 0) {
    blockers.push({ net: "accuracy", reason: `${failed.length} check${failed.length === 1 ? "" : "s"} that should match don't: ${failed.map((f) => f.label).join("; ")}` });
  }
  return { ok: blockers.length === 0, blockers };
}

// ── BANK-MATCH FRESHNESS (the SINGLE source for "are the books matched to the bank?") ────
// The control-totals `cash_recon` check only compares reconciliations that EXIST and are
// complete — so a company that has NEVER reconciled (or hasn't in a long time) produces no
// FAILED check and reads as "clear." That's a blind spot: absent reconciliation ≠ reconciled.
// This derives the SAME "matched / not matched" signal the dashboard bank-match reminder uses,
// as ONE pure function both surfaces call — so the owner panel and the dashboard alert can
// never contradict. "Matched" = a completed reconciliation exists AND is recent (≤ staleDays);
// never-reconciled (days === null) or stale counts as NOT matched. Only relevant once there are
// real books (a non-voided entry), so a brand-new empty company isn't nagged.
// A REAL, human-completed reconciliation with a VERIFIED bank ending balance — the ONE
// predicate every "is this period actually reconciled?" surface shares (the sign-off gate,
// bank-match freshness, and the cash-recon control) so a phantom can't feed any of them.
// Verified = status 'complete' AND (a non-zero statement balance OR an explicitly-confirmed
// $0, `statement_balance_verified`). Excludes 'open' (in-progress), 'import_snapshot' (the
// upload auto-record), and unverified-$0 mis-completes (O83).
export function isVerifiedReconciliation(rec) {
  if (!rec || String(rec.status) !== "complete") return false;
  return Math.abs(Number(rec.statement_balance) || 0) > 0 || rec.statement_balance_verified === true;
}

// ★ C798 — A CONNECTED BANK IS MATCHED BY ITS SYNC (operator: "it is still showing that it isn't matched to the bank …
// wouldn't the sync have access to all of the historical statements so this shouldn't really ever pop up if they have
// sync on?"). When every bank account the books actually use is fed by a connection that synced in the last few days
// (`liveAccountIds`), there is no statement to drop: the bank sends every line and its balance, and anything not yet in
// the books is a question on Home. An account the books use that ISN'T connected still asks for its statement.
export function bankMatchStatus({ reconciliations = [], invoices = [], now = new Date(), staleDays = 35, checked = true, bankAccounts = [], liveAccountIds = null } = {}) {
  // C455 — O98 on the bank-match reminder: a FAILED reconciliations read is `[]`, the same
  // value as a company never matched, and the reminder would say "haven't been matched to
  // your bank" over a query that never ran. `checked: false` returns not-overdue and says so.
  if (!checked) return { overdue: false, days: null, hasBooks: (invoices || []).some((i) => i && i.status !== "voided"), everReconciled: false, lastCompletedAt: null, unchecked: true };
  const completed = (reconciliations || []).filter(isVerifiedReconciliation);
  let lastCompletedAt = null;
  for (const r of completed) {
    const t = r.completed_at;
    if (t && (lastCompletedAt === null || String(t) > String(lastCompletedAt))) lastCompletedAt = t;
  }
  const days = lastCompletedAt ? Math.floor((+new Date(now) - +new Date(lastCompletedAt)) / 86400000) : null;
  const hasBooks = (invoices || []).some((i) => i && i.status !== "voided");
  const everReconciled = completed.length > 0;
  const overdue = hasBooks && (days === null || days > staleDays);   // == the dashboard reminder's condition
  // C800 — `live` whenever every account the books use is fed by a fresh connection (Reports says so too), not only
  // when a reminder would otherwise have fired
  if (liveAccountIds && liveAccountIds.size) {
    const used = new Set();
    for (const i of invoices || []) { if (!i || i.status === "voided" || i.deleted_at) continue; used.add(String(i.gl_code)); used.add(String(i.secondary_gl_code)); }
    const inUse = (bankAccounts || []).filter((b) => b && b.gl_code && used.has(String(b.gl_code)));
    if (inUse.length && inUse.every((b) => liveAccountIds.has(String(b.id)))) return { overdue: false, days, hasBooks, everReconciled, lastCompletedAt, live: true };
  }
  return { overdue, days, hasBooks, everReconciled, lastCompletedAt };
}

// ── NON-VACUOUS READINESS PRECONDITIONS (O83) ─────────────────────────────────
// The four nets are all "zero failures" checks — on a period with NOTHING in it they
// trivially pass (zero-of-zero reads as "clean"), which is the same false-green bug
// class the owner TrustPanel fixed. Attestation must therefore ALSO require that there
// is something to attest. These are checked BEFORE the nets; each is only enforced when
// the caller supplies the signal (null/undefined = "not evaluated" → skipped, so the
// existing four-net callers/tests are unaffected). Blockers carry net:"readiness".
//   • setupComplete           — the company's required setup is done (same signal as the
//                               home checklist / TrustPanel neutral guard: onboardingSteps).
//   • openingEntered          — opening balances have been posted (a real starting position).
//   • entriesInPeriodCount     — ≥1 booked transaction dated within the sign-off period.
//   • hasReconForPeriod        — a bank reconciliation record covers the period.
function readinessBlockers({ setupComplete, openingEntered, entriesInPeriodCount, hasReconForPeriod, activityAfterPeriod = false }) {
  const out = [];
  if (setupComplete === false) out.push({ net: "readiness", reason: "company setup isn't finished yet — complete the setup checklist first" });
  if (openingEntered === false) out.push({ net: "readiness", reason: "opening balances haven't been entered — there's no starting position to review" });
  // ★ C715 — A QUIET MONTH. Nothing booked used to block forever — and since months are signed in
  // order, a month with no activity stopped every later one (a solo owner had no way past it).
  // Nothing booked while the books carry on AFTER it is a quiet month: signable, nothing to reconcile.
  // Nothing booked and nothing after it is still "not started" — signing would lock a month whose
  // statements simply haven't been uploaded yet.
  const empty = entriesInPeriodCount != null && Number(entriesInPeriodCount) <= 0;
  if (empty && !activityAfterPeriod) out.push({ net: "readiness", reason: "no transactions are booked in this period yet — upload its statements first" });
  if (hasReconForPeriod === false && !(empty && activityAfterPeriod)) out.push({ net: "readiness", reason: "this period hasn't been reconciled to the bank yet — every account with activity this month needs its statement matched" });
  return out;
}

// Count of LIVE booked entries dated within a YYYY-MM period. Pure.
export function bookedEntriesInPeriod(invoices = [], period = "") {
  const p = String(period || "");
  if (!/^\d{4}-\d{2}$/.test(p)) return 0;
  return (invoices || []).filter((i) => isLiveEntry(i) && String(i.date || "").slice(0, 7) === p).length;
}

// Does a REAL, human-completed reconciliation cover the sign-off period? (O83) A record
// counts ONLY when it is (a) status 'complete' — excludes 'open' (in-progress) and the
// import-time 'import_snapshot' auto-record; AND (b) has a VERIFIED bank ending balance —
// either a non-zero statement balance, OR an explicitly-confirmed $0 (empty/closed account,
// `statement_balance_verified = true`). This excludes the vacuous unverified-$0 phantoms
// auto-created at import while still letting a genuinely-empty account be reconciled. Merely
// uploading a statement must NOT satisfy the "period reconciled" precondition. Pure; the
// [period_start, period_end] span must bracket the YYYY-MM month.
// ★ C629 — `accountId`: a month reconciled for ONE account is not reconciled for another. Month-only,
// reconciling checking for March made a savings statement for March read "already reconciled", so
// the pipeline never checked the savings balance at all.
// ★ C715 — EVERY ACCOUNT, THE WHOLE MONTH. Overlap was enough: an Oct 15–Nov 14 statement
// "reconciled" all of October and all of November, and reconciling checking satisfied a month whose
// credit card (its own account since C713) was never matched. Each account with activity in the
// month must have verified reconciliations whose periods together cover the month's first to last
// day. A record with no stated start or end is read as open on that side (older records).
export function periodReconciledForAccounts(reconciliations = [], period = "", accountIds = []) {
  const p = String(period || "");
  if (!/^\d{4}-\d{2}$/.test(p)) return false;
  const [y, m] = p.split("-").map(Number);
  const first = `${p}-01`, last = `${p}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
  const ids = (accountIds || []).map(String);
  if (!ids.length) return reconciliationCoversPeriod(reconciliations, period);
  const nextDay = (d) => { const t = new Date(`${d}T12:00:00`); t.setDate(t.getDate() + 1); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
  return ids.every((id) => {
    const spans = (reconciliations || []).filter((r) => isVerifiedReconciliation(r) && String(r.account_id) === id)
      .map((r) => [String(r.period_start || "0000-01-01").slice(0, 10), String(r.period_end || "9999-12-31").slice(0, 10)])
      .sort((a, b) => a[0].localeCompare(b[0]));
    let reach = first;   // covered up to (not including) `reach`
    for (const [s, e] of spans) { if (s > reach) break; if (e >= reach) reach = nextDay(e); if (reach > last) return true; }
    return reach > last;
  });
}
export function reconciliationCoversPeriod(reconciliations = [], period = "", { accountId = null } = {}) {
  const p = String(period || "");
  if (!/^\d{4}-\d{2}$/.test(p)) return false;
  return (reconciliations || []).some((r) => {
    if (!isVerifiedReconciliation(r)) return false;                // real completion + verified balance only
    if (accountId != null && r.account_id != null && String(r.account_id) !== String(accountId)) return false;
    const s = String(r.period_start || "").slice(0, 7);
    const e = String(r.period_end || "").slice(0, 7);
    if (!s && !e) return false;
    return (!s || s <= p) && (!e || e >= p);   // the span brackets the month
  });
}

// ── SIGN-OFF READINESS — the authoritative "can this period be attested?" gate ────────────
// The FOUR nets (completeness / confidence / accuracy / bank-match), PLUS the non-vacuous
// preconditions above so a period with nothing to check reads as "not ready", not "clean".
// One pure function so the write path (signOffPeriod) and the CPA UI can't gate differently.
// Returns { ok, blockers:[{net, reason}] }. CPA-side, so blocker reasons may use accounting terms.
export function signOffReadiness({ controlTotals = { failed: [], allTie: true }, openConfidenceFlags = [], droppedDocs = [], unknownDocs = [], bankMatch = { overdue: false, days: null }, setupComplete = null, openingEntered = null, entriesInPeriodCount = null, hasReconForPeriod = null, openHighAnomaliesInPeriod = 0,
  heldCount = 0, exceptionsInPeriod = 0, activityAfterPeriod = false, previousUnsigned = null, periodNotOver = false } = {}) {
  // Preconditions FIRST — the non-vacuous gate.
  const blockers = readinessBlockers({ setupComplete, openingEntered, entriesInPeriodCount, hasReconForPeriod, activityAfterPeriod });
  // ★ C715 — what the audit found the gate ignored:
  if (periodNotOver) blockers.push({ net: "readiness", reason: "this month isn't over yet — sign it off once it has ended and its statements are in" });
  if (previousUnsigned) blockers.push({ net: "readiness", reason: `${previousUnsigned} isn't signed off yet — months are signed in order, so the review covers everything before it` });
  if (Number(heldCount) > 0) blockers.push({ net: "completeness", reason: `${heldCount} document${heldCount === 1 ? " is" : "s are"} held out of the books (waiting on a decision) — decide ${heldCount === 1 ? "it" : "them"} first` });
  if (Number(exceptionsInPeriod) > 0) blockers.push({ net: "bank_lines", reason: `${exceptionsInPeriod} bank line${exceptionsInPeriod === 1 ? "" : "s"} in this month couldn't be added or matched — sort ${exceptionsInPeriod === 1 ? "it" : "them"} out first` });
  const evalr = evaluateSignOff({ controlTotals, openConfidenceFlags, droppedDocs, unknownDocs });
  blockers.push(...evalr.blockers);
  if (bankMatch && bankMatch.overdue) {
    blockers.push({ net: "bank", reason: `the bank isn't reconciled yet${bankMatch.days != null ? ` (${bankMatch.days} days)` : ""} — match the latest statement first` });
  }
  // Open HIGH anomalies whose entries fall in THIS period block attestation (O83) — you can't
  // honestly attest a period with unusual activity nobody reviewed. Only HIGH-in-period gate;
  // medium/low anomalies surface in the CPA queue but never block. Overridable via the normal
  // override flow (the reason + these blockers are recorded in blockers_snapshot).
  const anomCount = Math.max(0, Number(openHighAnomaliesInPeriod) || 0);
  if (anomCount > 0) {
    blockers.push({ net: "anomaly", reason: `unusual activity in this period hasn't been reviewed (${anomCount} flagged) — resolve or dismiss ${anomCount === 1 ? "it" : "them"} first` });
  }
  return { ok: blockers.length === 0, blockers };
}
