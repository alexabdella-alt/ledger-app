// ════════════════════════════════════════════════════════════════════════════
// C198·1 — STATEMENT LIFECYCLE (§11 ★ O86 findings (i)–(l)).
//
// A statement row had exactly ONE path to 'complete': the reconcile-completion
// sweep (C195(2), `statementsCoveredByReconciliation`). The FIRST-PASS path —
// pipeline runs, a human books the leftover exceptions in Bank Import — never
// re-derived the status, so a statement whose work was fully finished sat at
// 'attention' forever, kept its exception card alive, and told Review about a
// problem the books no longer had (O86 (i)/(j), live: June reached 'complete'
// via reconcile; May's rows still dangle).
//
// This module is the pure decision layer for that lifecycle:
//   (i)  when may a statement advance to 'complete'?      → statementAdvanceStatus
//   (j)  what does a re-upload DO to an existing row?     → planStatementReupload
//   (j)  is the statement ready to reconcile right now?   → statementReadyToReconcile
//   (k)  what should a Review card point at / show?       → statementCardState + …Target
//   (l)  what balance does a session start with?          → prefillEndingBalance
//
// NO new statuses are invented: 'complete' is exactly what the reconcile path
// already writes, and 'superseded' stays C193's. NO I/O — App wraps these.
// ════════════════════════════════════════════════════════════════════════════

// A statement LINE is settled when the ledger already holds it: booked directly,
// matched to a clearing, or recognized as already-booked on a re-upload. 'pending'
// and 'excepted' are the two that still owe a human something.
export const SETTLED_LINE_STATUSES = ["booked", "matched", "already_booked"];
export const isSettledLineStatus = (s) => SETTLED_LINE_STATUSES.includes(String(s || ""));

export function unsettledLineCount(lineStatuses = []) {
  return (lineStatuses || []).filter((s) => !isSettledLineStatus(s)).length;
}

// All settled — with the deliberate empty-case rule: a statement with NO lines is
// NOT "all settled". Zero-of-zero is the vacuous-pass class this codebase keeps
// eliminating (O90); an empty statement is a parse that produced nothing, which is
// a problem to look at, never a completion to celebrate.
export function allLinesSettled(lineStatuses = []) {
  const list = lineStatuses || [];
  return list.length > 0 && unsettledLineCount(list) === 0;
}

// ── (i) MAY THIS STATEMENT ADVANCE? ──────────────────────────────────────────
// Returns 'complete' or null (leave it alone). Advancing requires BOTH:
//   • every line settled (no pending, no excepted), AND
//   • nothing outstanding about the BALANCE — either a completed reconciliation
//     covers the period, or the statement's own ending balance nets against the
//     books. A statement whose lines are all booked but whose ending balance
//     doesn't tie is genuinely still an exception; marking it complete would be a
//     false green on the one surface Review trusts.
// Terminal states are never touched: 'complete' is idempotent, 'superseded' is
// C193's and must not be resurrected.
export function statementAdvanceStatus({ status = null, lineStatuses = [], balanceSettled = true } = {}) {
  const s = String(status || "");
  if (s === "complete" || s === "superseded") return null;
  if (!allLinesSettled(lineStatuses)) return null;
  if (!balanceSettled) return null;
  return "complete";
}

// ── (j) WHAT DOES A RE-UPLOAD DO? ────────────────────────────────────────────
// C193 made a re-upload create a fresh run record and RETIRE the older same-content
// rows. That is right for a FINISHED statement. For a non-complete one it meant the
// re-upload changed nothing anyone could see — the stale 'attention' survived and
// kept lying to Review (O86 (j)).
//
//   existing.status 'complete'   → supersede, exactly as today (regression-locked)
//   existing.status 'superseded' → treat as absent; the newer row owns the story
//   anything else                → RE-EVALUATE against the current ledger
//
// `advanceTo` is what the re-evaluation should write (null = still has open work),
// `offerReconcile` is whether the CPA should be handed a ready session instead of
// being asked for the file a third time.
export function planStatementReupload({ existing = null, lineStatuses = [], balanceSettled = true } = {}) {
  if (!existing || !existing.id) return { action: "new", reevaluate: false, advanceTo: null, offerReconcile: false, unresolved: 0 };
  const status = String(existing.status || "");
  if (status === "superseded") return { action: "new", reevaluate: false, advanceTo: null, offerReconcile: false, unresolved: 0 };
  if (status === "complete") {
    // Unchanged C193 behavior — a finished statement is superseded, never re-run.
    return { action: "supersede", reevaluate: false, advanceTo: null, offerReconcile: false, unresolved: 0 };
  }
  const settled = allLinesSettled(lineStatuses);
  return {
    action: "reevaluate",
    reevaluate: true,
    advanceTo: statementAdvanceStatus({ status, lineStatuses, balanceSettled }),
    // The reconcile offer is about the LINES being done. A balance that doesn't tie
    // is precisely what the reconcile session exists to sort out, so it must not
    // suppress the offer — only the status advance.
    offerReconcile: settled,
    unresolved: unsettledLineCount(lineStatuses),
  };
}

// Does a COMPLETED reconciliation already cover this statement's account + period?
// Mirrors `statementsCoveredByReconciliation`'s containment rule (statement period
// inside the reconciled period), read from the reconciliation side.
export function reconciliationCoversStatement(reconciliations = [], statement = {}) {
  const ps = String(statement && statement.period_start || "");
  const pe = String(statement && statement.period_end || "");
  if (!ps && !pe) return false;
  return (reconciliations || []).some((r) => {
    if (!r || String(r.status) !== "complete") return false;
    const acct = statement && statement.bank_account_id;
    if (acct && r.account_id && String(r.account_id) !== String(acct)) return false;
    const rs = String(r.period_start || ""), re = String(r.period_end || "");
    if (!rs || !re) return false;
    return (!ps || ps >= rs) && (!pe || pe <= re);
  });
}

// ── (j) READY TO RECONCILE ───────────────────────────────────────────────────
// Every line is in the ledger and nobody has reconciled the period yet → the honest
// next step is a reconciliation the system OFFERS, not a third upload it demands.
export function statementReadyToReconcile({ statement = {}, lineStatuses = [], reconciliations = [] } = {}) {
  if (!statement || !statement.id) return false;
  if (String(statement.status) === "superseded") return false;
  if (!allLinesSettled(lineStatuses)) return false;
  return !reconciliationCoversStatement(reconciliations, statement);
}

// ── (k) WHAT THE REVIEW CARD SHOULD BE ───────────────────────────────────────
//   "exception" — real unfinished work (unsettled lines, or a balance that hasn't
//                 been sorted out); render the card.
//   "ready"     — lines all in the ledger, period not reconciled: this is not a
//                 problem, it's an invitation. Render it as "ready to reconcile".
//   "none"      — resolved (reconciled, superseded, or already complete). Render
//                 NOTHING; a card describing a finished state is a lie with a button.
export function statementCardState({ statement = {}, lineStatuses = [], reconciliations = [] } = {}) {
  const status = String(statement && statement.status || "");
  if (!statement || !statement.id) return "none";
  if (status === "superseded" || status === "complete") return "none";
  if (reconciliationCoversStatement(reconciliations, statement)) return "none";
  if (!allLinesSettled(lineStatuses)) return "exception";
  return "ready";
}

// Where a statement-level card must send the reviewer. A LINE-level exception is
// still Bank Import's job (that's where a single line gets categorized and booked).
// A STATEMENT-level one is about the whole period's balance — Bank Import renders an
// EMPTY screen for it once the lines are booked (the live O86 (k) dead end), so it
// goes to Reconcile, carrying the account + period so the session opens on the right
// month instead of making the CPA re-pick it.
export function statementExceptionTarget(item = {}) {
  if (!item || item.kind !== "statement") return { view: "bank" };
  return {
    view: "recon",
    statementId: item.statement_id != null ? String(item.statement_id) : null,
    accountId: item.bank_account_id != null ? String(item.bank_account_id) : null,
    periodStart: item.period_start || null,
    periodEnd: item.period_end || null,
  };
}

// ── (l) ENDING-BALANCE PREFILL ───────────────────────────────────────────────
// The statement's stated ending balance is ALREADY persisted (C185
// `bank_statements.stated_ending_balance`), yet the completion bar made the CPA
// hand-type it (O86 (l)). Prefill it — but ONLY into an empty field. That single
// rule is what keeps it the CPA's independent check: once they type anything, the
// entered value governs and no later prefill may overwrite it.
export function prefillEndingBalance({ statement = null, current = "" } = {}) {
  if (current != null && String(current) !== "") return null;      // an entered value always wins
  const v = statement && statement.stated_ending_balance;
  if (v == null || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return String(n);
}

// The newest LIVE statement for an account + month — what a session should open with.
// Newest wins (a re-upload's row is the current one); superseded rows are invisible.
export function statementForPeriod(statements = [], { accountId = null, periodStart = null, periodEnd = null } = {}) {
  const inWindow = (s) => {
    const ps = String(s.period_start || ""), pe = String(s.period_end || "");
    if (!ps && !pe) return false;
    return (!periodStart || !ps || ps >= String(periodStart)) && (!periodEnd || !pe || pe <= String(periodEnd));
  };
  const matches = (statements || []).filter((s) => {
    if (!s || String(s.status) === "superseded") return false;
    if (accountId && accountId !== "manual" && String(s.bank_account_id) !== String(accountId)) return false;
    return inWindow(s);
  });
  if (!matches.length) return null;
  return matches.slice().sort((a, b) => {
    const t = String(b.created_at || "").localeCompare(String(a.created_at || ""));
    return t !== 0 ? t : String(b.id).localeCompare(String(a.id));
  })[0];
}

// Copy — plain language, no accounting concepts (Cardinal Principle / standing directive).
// ★★ C829 — A STATEMENT SHADOW MADE ITSELF FROM THE BANK CONNECTION. The feed is taken in in pieces of ~40 lines,
// each filed like an uploaded statement (feedFileName) so its CSV is the record behind the entries. Those pieces end
// wherever 40 lines happened to end, so "check it against the bank" asked for a balance on a date no statement
// carries — work nobody could finish, which the live comparison with the bank's balance (C820) already does. They
// get no statement-level card. Their LINES still raise line cards when one needs a person.
export const FEED_STATEMENT_NAME = /— bank connection \d{4}-\d{2}-\d{2}(?: to \d{4}-\d{2}-\d{2})?\.csv$/;
export function isFeedStatement(s = {}) {
  return FEED_STATEMENT_NAME.test(String((s && s.source_filename) || ""));
}

export const READY_TO_RECONCILE_COPY = "Everything on this statement is in your books — the last step is checking it against your bank.";
export const OPEN_RECONCILE_LABEL = "Check it against the bank →";
export const STATEMENT_COMPLETED_AUDIT = "statement_completed_first_pass";

// ════════════════════════════════════════════════════════════════════════════
// C198·2 — THE DROP *IS* THE PIPELINE (§11 ★ O86 (a)).
//
// C186 deferred account binding because a statement's offset account can't be
// read off the file (bank Cash vs card Credit Card), and C197 turned that
// deferral into the client's entire experience: a drop on Home only ever
// STASHED. But the ambiguity that forced the deferral only exists when there is
// something to be ambiguous ABOUT. A company with exactly ONE bank account has
// no choice to make — so the drop can bind it and run the whole pipeline.
//
// DESIGN DECISION (Alex, 2026-08-06): when the pipeline completes and the
// balance ties, the MACHINE completes the reconciliation. Lower tiers have
// reduced or no CPA-review cadence, so the pipeline must function without a CPA
// click. Reconciliation is ARITHMETIC (machine-verifiable); SIGN-OFF is
// JUDGMENT (human, always). C194's gate applies unchanged: a reconciliation row
// may only be created complete when the balance verifiably ties — auto-complete
// converts a PROVEN tie into a record, it never manufactures one.
// ════════════════════════════════════════════════════════════════════════════

// (a1) The account a dropped statement binds to, or null to fall back to the
// stash. EXACTLY one account = no ambiguity = auto-bind. Zero accounts (nothing
// to bind) and 2+ (a real choice only a human can make) both decline. An account
// without an id can't be bound to anything, so it doesn't count.
// ─────────────────────────────────────────────────────────────────────────────
// ★★ RECONCILE SHOULD NOT ASK FOR A STATEMENT IT ALREADY HOLDS.
//
// Opening Reconcile directly presents a CSV drop zone — and the parsed lines, the account,
// the period and the stated ending balance are ALL already in `bank_statements` /
// `bank_statement_lines` from the import. The handover path (`reconcileOffer`, C198·2) knew
// that; the tab itself did not, so a CPA who navigates rather than following the link is
// asked to re-upload a file the system read days ago — and ReconView carries a SECOND CSV
// parser to read it with, which is the two-implementations-of-one-contract shape this
// codebase keeps paying for.
//
// ★ WHAT IT OFFERS AND WHAT IT REFUSES TO OFFER: the newest statement for this account that
// no COMPLETED reconciliation already covers. Offering a covered one would invite somebody
// to redo a month that is finished — and `reconciliationCoversStatement` is the same
// predicate the auto-complete path uses, so the two cannot drift into disagreeing about
// what "already done" means.
//
// Pure. Returns null when there is genuinely nothing to offer, which is the case the upload
// zone is legitimately for.
// ─────────────────────────────────────────────────────────────────────────────
export function statementToOffer({ statements = [], accountId = null, reconciliations = [] } = {}) {
  const candidates = (statements || []).filter((s) => {
    if (!s || String(s.status) === "superseded") return false;
    if (!accountId || accountId === "manual") return false;   // a manual session has no statement
    if (String(s.bank_account_id) !== String(accountId)) return false;
    return !reconciliationCoversStatement(reconciliations, s);
  });
  if (!candidates.length) return null;
  // Newest PERIOD, not newest upload: the month a person means to reconcile next is the
  // latest one they have, regardless of the order the files happened to arrive in.
  return candidates.slice().sort((a, b) => {
    const p = String(b.period_end || "").localeCompare(String(a.period_end || ""));
    return p !== 0 ? p : String(b.created_at || "").localeCompare(String(a.created_at || ""));
  })[0];
}

// The sentence. Names the month and the count, because "use the statement we have" without
// saying WHICH one is asking someone to trust a thing they cannot see.
export function statementOfferCopy({ statement = null, lineCount = null, monthLabelText = null } = {}) {
  if (!statement) return null;
  const when = monthLabelText || statement.period_end || statement.period_start || null;
  const n = Number.isFinite(Number(lineCount)) && Number(lineCount) > 0 ? Number(lineCount) : null;
  // ★ NEVER INVENTS A COUNT. An unknown line count says less rather than guessing — the
  // number is the whole reason to trust the offer.
  return n
    ? `We already have your ${when ? `${when} ` : ""}statement — ${n} transaction${n === 1 ? "" : "s"}, ready to check against your books.`
    : `We already have your ${when ? `${when} ` : ""}statement, ready to check against your books.`;
}

// C458 — ONLY A STORED ACCOUNT MAY BE BOUND. `resetCompanyState` seeds a placeholder
// `{ id: "default", name: "Primary Checking" }` until the company's accounts arrive, and a
// failed `bank_accounts` read leaves it there; `b.id` was truthy for it, so a statement
// dropped in that window auto-bound to an account that does not exist — the lines booked,
// the statement row's insert died on a non-uuid, and no reconciliation could ever follow.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// ★ C708 — A CARD STATEMENT IS NOT FILED INTO CHECKING WITHOUT ASKING. Every new company starts
// with one "Primary Checking", and with exactly one account a dropped statement auto-bound to it —
// so a credit-card statement booked card purchases as money paid from the bank (cash too low, the
// card's debt never recorded). The file's name is the one signal available before reading it.
const CARD_FILE = /\b(amex|american[ _-]?express|visa|mastercard|master[ _-]?card|discover|credit[ _-]?card|card[ _-]?statement|capital[ _-]?one|sapphire|venture|platinum|cc[ _-]?statement)\b/i;
export function looksLikeCardStatementFile(fileName = "") {
  return CARD_FILE.test(String(fileName || "").replace(/[_.-]/g, " "));
}
// ★ C709 — AND BY WHAT'S IN IT. The file name is the only signal before reading; after reading,
// a card statement gives itself away: the payment to the card arrives as "PAYMENT – THANK YOU",
// and cards charge purchase interest and annual fees. A checking statement shows the same payment
// as money OUT to the card company, never "thank you".
const CARD_LINE = /payment\s*[-–—]?\s*thank\s*you|auto\s*-?pay(ment)?\s*[-–—]?\s*thank|interest charge (on|for) purchases|purchase interest charge|annual (membership )?fee|cash advance (fee|interest)|new balance|minimum payment due/i;
export function looksLikeCardStatementContent(transactions = []) {
  return (transactions || []).some((t) => t && CARD_LINE.test(`${t.description || ""} ${t.vendor || ""} ${t.memo || ""}`));
}
export function autoBindAccount(bankAccounts = []) {
  const usable = (bankAccounts || []).filter((b) => b && typeof b.id === "string" && UUID.test(b.id));
  return usable.length === 1 ? usable[0] : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// C587 — WITH MORE THAN ONE ACCOUNT, ASK THE ONE PERSON WHO KNOWS.
// `autoBindAccount` files a dropped statement only when there is exactly one account. With a
// checking account AND a credit card — most businesses — there is a choice, and the choice
// was only offered in Bank Import, a screen an owner cannot open: their statement was
// "saved for your accountant", and a solo owner has none. Which account a statement is from
// is exactly the kind of question only the owner can answer, so Home asks it: one button per
// account. These are the buttons. Fewer than two usable accounts → nothing to ask.
// ─────────────────────────────────────────────────────────────────────────────
const ACCOUNT_KIND = { checking: "checking", savings: "savings", credit_card: "credit card", loan: "loan" };
export function statementAccountChoices(bankAccounts = []) {
  const usable = (bankAccounts || []).filter((b) => b && typeof b.id === "string" && UUID.test(b.id));
  if (usable.length < 2) return [];
  return usable.map((b) => {
    const name = String(b.name || "").trim() || "Unnamed account";
    const last4 = String(b.last4 || "").trim();
    const kind = ACCOUNT_KIND[b.type] || "";
    // The kind is said only when the name does not already say it ("Chase Checking" needs no "· checking").
    const tail = [last4 ? `····${last4}` : "", kind && !name.toLowerCase().includes(kind.split(" ")[0]) ? kind : ""].filter(Boolean).join(" · ");
    return { id: b.id, label: tail ? `${name} (${tail})` : name };
  });
}
// C708 — when the file looks like a card statement and the only account is a bank account
export const cardStatementQuestion = (fileName) =>
  `${fileName ? `“${fileName}”` : "This statement"} looks like a credit card statement, but your only account is a bank account. If it's a card, add the card in Settings → Bank accounts first, then drop it again. If it really is from the bank account, pick it below.`;
export const statementAccountQuestion = (fileName) =>
  `Which account is ${fileName ? `“${fileName}”` : "this statement"} from? Pick one and we'll add it to your books.`;

// (a2) May the machine COMPLETE the reconciliation itself? Every condition must
// hold: all lines in the ledger, the balance verifiably ties, and no completed
// reconciliation already covers the period (never a duplicate record). This is
// deliberately stricter than `statementReadyToReconcile`, which only decides
// whether to OFFER a human session — offering asks, completing asserts.
export function shouldAutoCompleteReconciliation({ statement = {}, lineStatuses = [], reconciliations = [], balanceSettled = false } = {}) {
  if (!balanceSettled) return false;                       // C194: no tie, no row. Absolute.
  return statementReadyToReconcile({ statement, lineStatuses, reconciliations });
}

// (a4) The intake ledger's own advance. A statement whose every line is in the
// ledger has been RECORDED, not merely HELD — the un-narrowed half of O86 (i):
// the intake row was left terminal-but-held forever, so the completeness net kept
// describing finished work as parked. Lines still open → stay HELD (honest).
export function intakeAdvanceFromLines(lineStatuses = []) {
  return allLinesSettled(lineStatuses) ? "recorded" : null;
}

// (a1) OWNER-SEAT NARRATION. What the person who dropped the file is told. No
// workbench concepts, no jargon, no counts of things they don't operate — the
// outcome, in the words they'd use. `reconciled` is the whole point of the
// promise, so it earns the second clause only when it actually happened.
// `reconciled` = the machine completed the check on THIS run. `alreadyReconciled` = it
// didn't, because the month had ALREADY been checked (the coverage decline in
// shouldAutoCompleteReconciliation). Those are different facts and the owner deserves
// the right one: without the second, a clean run onto an already-reconciled month drops
// the tail entirely and undersells to "we filed your paperwork". NEITHER clause is ever
// rendered on a guess — both are passed in only where the coverage fact is actually known.
export function dropZoneOutcomeCopy({ total = 0, booked = 0, exceptions = 0, reconciled = false, alreadyReconciled = false, hasAccountant = true, answerable = null } = {}) {
  const t = Math.max(0, Number(total) || 0);
  const n = Math.max(0, Number(exceptions) || 0);
  const b = Math.max(0, Number(booked) || 0);
  if (!t) return hasAccountant ? "We couldn't find any transactions on that statement — our team will take a look."
    : "We couldn't find any transactions on that statement. Check it's a bank statement — or download it from your bank as a CSV and drop that in.";
  if (n === 0) {
    const tail = reconciled ? ", and everything matches your bank to the penny."
      : alreadyReconciled ? ", and this month was already checked against your bank ✓"
      : ".";
    return `All ${t} transaction${t === 1 ? "" : "s"} from your statement ${t === 1 ? "is" : "are"} in your books${tail}`;
  }
  // C708 — since C641 an owner with no accountant answers these on Home; send them there, not to an invite
  // ★ C713 — only the lines an owner CAN answer are "a quick answer from you": a line that couldn't
  // be matched to a bill, or failed to save, has no card on Home, and promising one was a dead end
  if (!hasAccountant) {
    const a = answerable == null ? n : Math.max(0, Math.min(n, Number(answerable) || 0));
    const rest = n - a;
    const ask = a ? ` ${a} need${a === 1 ? "s" : ""} a quick answer from you — they're at the top of Home.` : "";
    const held = rest ? ` ${rest} couldn't be matched to a bill or saved, and ${rest === 1 ? "is" : "are"} kept for a closer look — our team will finish ${rest === 1 ? "it" : "them"}.` : "";
    return `${b} added to your books.${ask}${held}`;
  }
  return `${b} added to your books — ${n} need${n === 1 ? "s" : ""} a look from our team first.`;
}

// (a3) THE STASH THAT SURVIVES. `pendingImportFile` is in-memory React state, so a
// statement dropped on Home is GONE the moment the user navigates (live loss, O86
// (a)). The durable pointer is the intake row that already exists for every
// arrival (047): status HELD + a stored document_id + this marker. No new table.
export const STASH_DETAIL_MARKER = "statement_waiting";

export function buildStashDetail({ fileName = null } = {}) {
  return `${STASH_DETAIL_MARKER}: ${fileName || "bank statement"} waiting to be added to the books`;
}

// The statements still waiting, newest first — what Bank Import offers to pick up.
// A row only qualifies while it is STILL held: once the pipeline records it the
// status moves to 'recorded' (a4) and it drops out of here by itself.
export function pendingStatementStashes(intakeRows = []) {
  return (intakeRows || [])
    .filter((r) => r && String(r.status) === "held_for_review" && r.document_id
      && String(r.detail || "").includes(STASH_DETAIL_MARKER))
    .slice()
    .sort((a, b) => String(b.received_at || "").localeCompare(String(a.received_at || "")));
}

// ─────────────────────────────────────────────────────────────────────────────
// C588 — A HELD STATEMENT IS ASKED ABOUT AGAIN, FROM THE RECORD.
// C587's question lived in the upload tile, which is this session's memory: reload before
// answering and the statement was still stored and held, with NOTHING on screen saying so —
// for an owner, who cannot open Bank Import, it simply waited forever. The held row is the
// durable fact, so Home reads it: every statement still waiting, with what can be done.
//   · two or more accounts → the same "which account?" buttons;
//   · exactly one          → one button, because there is nothing to choose.
// A statement whose tile is still on screen is left to the tile (one question, not two).
// ─────────────────────────────────────────────────────────────────────────────
export function heldStatementQuestions({ intakeRows = [], bankAccounts = [], uploadQueue = [] } = {}) {
  const onScreen = new Set((uploadQueue || []).map((q) => q && q.intake_id).filter(Boolean).map(String));
  const waiting = pendingStatementStashes(intakeRows).filter((r) => !onScreen.has(String(r.id)));
  if (!waiting.length) return [];
  const choices = statementAccountChoices(bankAccounts);
  const sole = autoBindAccount(bankAccounts);
  if (!choices.length && !sole) return [];                 // no usable account loaded: nothing honest to offer
  return waiting.map((r) => ({
    intakeId: r.id, fileName: r.filename || null,
    mode: choices.length ? "choose" : "add",
    accounts: choices.length ? choices : [{ id: sole.id, label: "Add it to my books" }],
  }));
}
export const heldStatementAddCopy = (fileName) =>
  `You dropped ${fileName ? `“${fileName}”` : "a statement"} and it hasn't been added to your books yet.`;

export const STASH_WAITING_COPY = "You dropped a statement we haven't added yet.";
export const STASH_PICKUP_LABEL = "Pick up where you left off →";
export const AUTO_RECONCILED_AUDIT = "reconciliation_auto_completed";
export function autoReconciledAuditDetail({ monthLabel = null, accountName = null } = {}) {
  return `Checked ${monthLabel || "the period"} against your bank automatically — your statement matched your books exactly${accountName ? ` (${accountName})` : ""}`;
}
