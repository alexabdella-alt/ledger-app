import React from "react";
import Icon from "./Icon";
import { useERP } from "./ERPContext";
import { fmtDate , fmtSignedMoney, todayLocal } from "../lib/format";
import { callAIProxy } from "../lib/ai";
import { draftClientQuestion, answerToAccount, describeBooking, clarificationChips } from "../lib/clarify";
import { alignDirectionToAccount, incomeAccountForAnswer, notIncomeAnswer, NOT_INCOME_COPY, notExpenseAnswer, NOT_EXPENSE_COPY } from "../lib/bookingDirection";
import { glIsRevenue, glIsExpense } from "../lib/gl";
import { makeOneInFlight, makeKeyedInFlight } from "../lib/oneInFlight";
// ★ C728 — ONE BOOKING PER QUESTION, ACROSS EVERY PLACE IT IS SHOWN. The pop-up and the Home list render
// separate cards for the same question, each with its own guard, so an answer pressed in one and again
// in the other booked the invoice twice. Shared by question id, for the whole session: in flight, or done.
const QUESTION_BOOKINGS = makeKeyedInFlight();
const QUESTIONS_BOOKED = new Set();
import { ASK_REASON, MATCH_EXCEPTION_KIND } from "../lib/invoicePayment";
import { rightHalf } from "../lib/vendorIdentity";
import { aiJson } from "../lib/aiJson";
import { sortByUrgency } from "../lib/cardUrgency";
import HeldLinePanel from "./HeldLinePanel";
import { bookedTwinFor } from "../lib/statementQuestions";   // C714

const money = fmtSignedMoney;

// ─────────────────────────────────────────────────────────────────────────────
// Conversational clarification flow.
// Each queued item becomes a chat-style card: a document thumbnail, a plain-English
// recap of what the AI already knows, then one friendly question at a time. After
// the last question we show a summary and a "Confirm & Book" button.
// ─────────────────────────────────────────────────────────────────────────────

// Turn a raw queue item (GL / GAAP / duplicate / AI-question) into a normalized
// conversational session: { kind, knownExcludes, questions[] }.
function deriveSession(item) {
  const inv = item.invoice || {};
  const aiQs = Array.isArray(inv.questions) ? inv.questions : [];

  if (item.gaap) {
    return {
      kind: "gaap",
      questions: [
        // C728 — a document with no readable date is asked its date first (it booked on today's date)
        ...(!inv.date ? [{ field: "date", type: "date", prompt: "What date was this from?", default: todayLocal() }] : []),
        {
        field: "gaap", type: "buttons", prompt: item.question, explanation: item.explanation,
        options: (item.options || []).map(o => ({ label: o.label, value: o })),
      }],
    };
  }

  // ── O114 — THE LIFECYCLE CARD. Two documents, possibly one purchase.
  //
  // ★ COPY STANDARD: the Act 7 payroll refusal cards (2026-08-26). Those state the
  // arithmetic and what the document says and draw NO conclusion about why — no "may be
  // fraudulent", no "appears incorrect". Everything below is checkable: two amounts we
  // hold, one date we hold, one subtraction, and one statement about OUR OWN inability,
  // which is a claim about us rather than about the world.
  //
  // ★★ IT MAY NEVER NAME A CAUSE. A digit-permutation test is what made the Hill Country
  // pair a candidate, but a transposition and a genuine second charge are externally
  // identical — which is precisely what is being asked. The card must never say "this
  // looks like a typo". Candidacy may use the theory; the copy may not.
  if (item.isLifecycle) {
    const ex = item.candidateEntry || {};
    const arr = item.arrival || {};
    const invAmt = Number(inv.amount), exAmt = Number(ex.amount);
    const when = ex.date ? fmtDate(ex.date) : null;
    const raw = rightHalf(ex.description || "") || ex.vendor || null;

    let prompt;
    if (arr.reason === ASK_REASON.RECORD_FAILED) {
      // Says what WE failed to do. It does not describe the books, because the books are
      // not the problem — we are. Reporting this as "more than one payment" was a claim
      // about the ledger that was false, and it hid a real bug for a whole drive.
      prompt = `This invoice from ${inv.vendor} for ${money(invAmt)} matches a payment we already recorded${when ? ` on ${when}` : ""}. We couldn't save the link between them, so we haven't recorded anything.`;
    } else if (arr.reason === ASK_REASON.MULTIPLE_CANDIDATES) {
      prompt = `This invoice from ${inv.vendor} is for ${money(invAmt)}. We recorded more than one payment of that amount. We can't tell which one this invoice belongs to.`;
    } else if (arr.reason === ASK_REASON.IDENTITY_DIFFERS) {
      // Asks about the COMPANY, not the purchase — that IS the uncertainty here, and it
      // makes the answer reusable as a permanent alias (O111) rather than a one-off.
      prompt = `This invoice is from ${inv.vendor} for ${money(invAmt)}.${when ? ` On ${when} we recorded a payment for the same amount` : " We recorded a payment for the same amount"}${raw ? `, and the bank called it "${raw}"` : ""}. We can't tell from the wording whether that's the same company.`;
    } else {
      const gap = Math.abs(exAmt - invAmt);
      const dir = exAmt > invAmt ? "more" : "less";
      prompt = `This invoice from ${inv.vendor} is for ${money(invAmt)}.${when ? ` On ${when} we` : " We"} recorded a payment to ${ex.vendor || inv.vendor} of ${money(exAmt)} — ${money(gap)} ${dir} than the invoice. We can't tell from the documents whether these are the same purchase.`;
    }

    return {
      kind: "lifecycle",
      questions: [{
        field: "lifecycle", type: "buttons", prompt,
        // ★ THE DEFER LEADS, and it is not a courtesy — it is correct ROUTING.
        // This card asks the owner to adjudicate an accounting question. They know
        // whether they ordered flour twice; they do not know what a payable is.
        //
        // The two substantive answers are NOT symmetric, and that asymmetry is why
        // neither may lead: answering "same" wrongly SUPPRESSES a real charge and leaves
        // nothing on any screen, while answering "different" wrongly creates a payable
        // that never clears — which at least surfaces in Payables as money owed to
        // someone already paid. One hides, the other self-reports. Leading with either
        // would nudge a reflexive click into one of those, so the option that leads is
        // the one with no wrong outcome.
        options: [
          { label: "Not sure — set it aside for the Shadow team", value: "defer" },
          { label: "Same purchase — file it with that payment", value: "same" },
          { label: "Different purchase — record it separately", value: "different" },
        ],
      }],
    };
  }

  if (item.isDuplicate) {
    const ex = item.existingInvoice || {};
    const exAmt = Number(ex.amount);
    return {
      kind: "duplicate",
      questions: [{
        field: "duplicate", type: "buttons",
        prompt: `This looks like it might be a duplicate. I found a similar entry${ex.date ? ` from ${fmtDate(ex.date)}` : ""} for ${inv.vendor}${Number.isFinite(exAmt) ? ` — ${money(exAmt)}` : ""}. Is this a new charge or the same one?`,
        options: [
          { label: "New charge — book it", value: "book" },
          { label: "Same invoice — skip it", value: "skip" },
          { label: "Not sure — let me check", value: "unsure" },
        ],
      }],
    };
  }

  // ── DIRECTION-FIRST (revenue vs expense) — a single plain-language question with plain
  // choices (NO account names). Picking "we received it" re-routes to the expense ask. ──
  if (item.directionFirst) {
    return {
      kind: "direction",
      questions: [{
        field: "direction", type: "buttons", prompt: item.question,
        options: (item.options || []).map(o => ({ label: o.label, value: o })),
      }],
    };
  }

  // ── Normal clarification — the AI wasn't confident, so we ask like a person would:
  // one plain-language "what was this for?" question, answered in free text (which maps to an
  // account via answerToAccount) or a plain quick-chip. NO GL-account-category buttons —
  // that's the Cardinal violation this flow removes. Missing hard facts (amount/date/vendor)
  // are asked first. Hard cap at 3 questions. ──
  const pre = [];
  if (!(Number(inv.amount) > 0))
    pre.push({ field: "amount", type: "number", prompt: "I couldn't read the total clearly — what was the amount?", default: inv.amount || "" });
  if (!inv.date)
    pre.push({ field: "date", type: "date", prompt: "What date was this from?", default: todayLocal() });
  if (!inv.vendor || inv.vendor === "Unknown")
    pre.push({ field: "vendor", type: "text", prompt: "Who is this receipt from?", default: inv.vendor === "Unknown" ? "" : (inv.vendor || "") });

  // ★ C357 — A BUTTONS QUESTION WITH NO BUTTONS IS A DEAD CARD. The model is asked for
  // options and usually gives them; when it does not, the card used to render the prompt
  // and nothing to click, and the only way past was "Skip for now". A question without
  // choices is asked in free text instead — the same input the category question uses.
  const aiMapped = aiQs
    .filter(q => (q.field === "business_purpose" || q.field === "personal") && String(q.question || q.prompt || "").trim())
    .map(q => {
      const opts = (Array.isArray(q.options) ? q.options : []).map(o => String(o)).filter(Boolean);
      const prompt = String(q.question || q.prompt).trim();
      return opts.length >= 2
        ? { field: q.field, type: "buttons", prompt, options: opts.map(o => ({ label: o, value: o })) }
        : { field: q.field, type: "freetext", prompt };
    });

  const aiCat = aiQs.find(q => q.field === "category");
  // Never surface raw confidence numbers in the conversational UI.
  const cleanedItemQ = item.question ? item.question.replace(/\(\s*\d+%\s*confident\s*\)/gi, "").replace(/\s{2,}/g, " ").trim() : null;
  const catPrompt = aiCat?.question || cleanedItemQ || draftClientQuestion(inv).question;
  // The booking question is free-text (+ optional plain chips), NOT account buttons.
  const catQ = { field: "category", type: "freetext", prompt: catPrompt };

  let questions = [...pre, ...aiMapped, catQ].slice(0, 3);
  // The category question books the entry, so it must always survive the cap.
  if (!questions.some(q => q.field === "category")) questions = [...questions.slice(0, 2), catQ];

  return { kind: "gl", questions };
}

// C793 — `onPending(true)` when a booking starts (the stack moves on at once), `onPending(false)` if it ended
// without landing (the stack brings the card back, saying so). C790 — `onSettled(text, tone)` / `onSkip()` / `bare`: the owner's Home shows this card inside its stack of
// questions; the stack slides it away with the receipt, owns "Skip for now", and draws the card's frame.
export function ClarificationCard({ item, onSettled, onSkip, onPending, bare = false }) {
  const {
    setClarificationQueue, setInvoices, bookToDb, createOrUpdateContact,
    logAudit, showNotification, applyGaapAnswer, settleClarification, settleStatementLine,
    CHART_OF_ACCOUNTS, addCustomAccount, getAccountByRole, rules, invoices,
  } = useERP();
  // ★ C714 — already in the books from another copy of this statement? Ask before booking it again.
  const twin = React.useMemo(() => bookedTwinFor(item, invoices || []), [item, invoices]);
  const [twinAnswered, setTwinAnswered] = React.useState(false);
  // O75 correction UX — let the user override the fundamental type/direction on ANY
  // clarification (not just the sub-detail), and re-route to type-appropriate questions
  // so we never ask a follow-up (e.g. prepaid period) on top of a wrong premise.
  const [correctedType, setCorrectedType] = React.useState(null);
  const baseInv = item.invoice || {};
  const effType = correctedType || baseInv.type;
  const effItem = React.useMemo(() => {
    // A direction card always re-derives once a direction is picked (even if it matches the
    // AI's guessed type) so "we received it" leaves the direction question and shows the plain
    // expense ask — never loops back on itself.
    if (!correctedType) return item;
    if (correctedType === baseInv.type && !item.directionFirst) return item;
    const isRev = correctedType === "revenue";
    const bankLine = !!item.statementLine && typeof baseInv.money_in === "boolean";   // C641
    // C591 — keep the document's own category when it is already the right kind. "We received
    // it" on a bill the AI had coded to Repairs used to swap that for the FIRST expense
    // category on the chart before asking.
    const own = (isRev ? glIsRevenue : glIsExpense)(String(baseInv.gl_code ?? "")) ? { code: baseInv.gl_code, name: baseInv.gl_name } : null;
    const acct = own || (CHART_OF_ACCOUNTS || []).find(a => a.category === (isRev ? "Revenue" : "Expenses")) || {};
    const effInv = {
      ...baseInv, type: correctedType,
      gl_code: acct.code, gl_name: acct.name,
      // C340 — the OFFSET comes from the company's chart by ROLE (§4), not from "1100"/"2000"
      // typed here. A renumbered A/R or A/P account would have sent every direction answer to
      // a code the company does not have. Found by the jargon guard reading the literal names.
      // C641 — a bank line already moved through its bank account: it keeps that account, and the
      // statement's direction, whichever type the person picks. Only a document goes to owed/to pay.
      ...(bankLine ? {
        secondary_gl_code: baseInv.secondary_gl_code, secondary_gl_name: baseInv.secondary_gl_name,
        debit_credit: baseInv.money_in ? "credit" : "debit",
      } : {
        secondary_gl_code: (getAccountByRole?.(isRev ? "accounts_receivable" : "accounts_payable")?.code) || (isRev ? "1100" : "2000"),
        secondary_gl_name: (getAccountByRole?.(isRev ? "accounts_receivable" : "accounts_payable")?.name) || (isRev ? "Money owed to you" : "Bills to pay"),
        debit_credit: isRev ? "credit" : "debit",
      }),
      questions: [],
    };
    // Drop the old (wrong-premise) framing: no duplicate/gaap branch, ask a fresh,
    // type-correct category question.
    return {
      ...item, invoice: effInv, gaap: undefined, isDuplicate: undefined, existingInvoice: undefined,
      directionFirst: undefined, options: undefined,
      question: draftClientQuestion(effInv).question,
      suggestedCode: effInv.gl_code, suggestedName: effInv.gl_name,
    };
  }, [correctedType, item, baseInv, CHART_OF_ACCOUNTS]);
  const inv = effItem.invoice || {};
  const session = React.useMemo(() => deriveSession(effItem), [effItem]);
  const { kind, questions } = session;

  const [step, setStep] = React.useState(0);
  // When the user flips the type, restart the (now type-correct) questions from the top.
  React.useEffect(() => { setStep(0); }, [correctedType]);
  const [skipped, setSkipped] = React.useState(false);
  const [answers, setAnswers] = React.useState(() => {
    const init = {};
    questions.forEach(q => { if (q.default !== undefined) init[q.field] = q.default; });
    return init;
  });

  // ── Free-text ("describe it in your own words") state ──
  const [freeText, setFreeText] = React.useState("");
  const [interpreting, setInterpreting] = React.useState(false);   // AI thinking
  const [freeError, setFreeError] = React.useState(null);
  // ★ C655 — a bank line that is the owner's money, a card payoff, a transfer or a loan: the card
  // offers the operator's chosen treatment (HeldLinePanel) — from the line's own words, or from
  // what the owner types.
  const [heldKind, setHeldKind] = React.useState(item.heldKind || null);
  // ── Depreciation capture (GAAP capitalize option) — life (yrs) + salvage + in-service ──
  const depOpt = answers.gaap && answers.gaap.depreciate ? answers.gaap : null;
  const [depLifeYears, setDepLifeYears] = React.useState("");
  const [depSalvage, setDepSalvage] = React.useState("0");
  const [depInService, setDepInService] = React.useState("");
  React.useEffect(() => {
    if (depOpt) {
      setDepLifeYears(String(Math.max(1, Math.round((depOpt.usefulLifeMonths || 60) / 12))));   // AI-suggested default, overridable
      setDepInService(inv.date || todayLocal());
      setDepSalvage("0");
    }
  }, [depOpt]);
  // ── Post-booking success state (the booking itself is the confirmation) ──
  const [done, setDone] = React.useState(null);                    // { text, tone } | null
  const removeTimer = React.useRef(null);
  React.useEffect(() => () => { if (removeTimer.current) clearTimeout(removeTimer.current); }, []);

  const removeFromQueue = () => setClarificationQueue(prev => prev.filter(c => c.id !== item.id));
  // Book immediately, then show a brief "✓ Booked" state before the card drops out.
  // Flag the item resolved right away so the badge, the review banner, and the upload
  // queue's "Needs your input" status all update instantly (the card itself lingers a
  // moment to show the success state, then is removed entirely).
  const finishWithSuccess = (text, tone = "success") => {
    setDone({ text, tone });
    setClarificationQueue(prev => prev.map(c => c.id === item.id ? { ...c, resolved: true } : c));
    onSettled?.(text, tone);   // C790
    removeTimer.current = setTimeout(() => removeFromQueue(), 1900);
  };
  // ★ C367 — WRITE FIRST, THEN THE SUCCESS STATE, THEN TELL THE INTAKE ROW. Every booking
  // path here fired `bookToDb` unawaited and showed "✓ Booked" regardless (C194's family,
  // inside the card the owner answers), and none of them told the document's intake row
  // that its question was answered — so the row read "awaiting clarification" forever.
  // C393 — the audit row is written HERE, after the ledger answered. Every caller used to
  // write "invoice_booked" and then call this, so a refused booking (signed month, cutoff,
  // RPC) left a booking in the audit trail that never happened (C240's shape, four times on
  // one card). `audit` is { detail, meta } and is recorded only on a landed id.
  // C401 — ONE BOOKING IN FLIGHT PER CARD. `done` is set only after the write returns, so
  // between the click and the ledger's answer a second click on the same pill called the
  // writer again — two entries for one answer, the O123 double-post shape on the card an
  // owner is most likely to press twice while it "does nothing". The ref is the guard
  // (state lags a render); `busy` disables the controls. (The GAAP path removes the card
  // from the queue before it books, so it cannot be pressed twice; this covers the rest.)
  const [busy, setBusy] = React.useState(false);
  const doneRef = React.useRef(done); doneRef.current = done;
  const gate = React.useRef(null);
  if (!gate.current) gate.current = makeOneInFlight({ onBusy: setBusy, blocked: () => !!doneRef.current });
  const withOneBooking = (fn) => gate.current.run(async () => {
    const key = String(item.id);
    if (QUESTIONS_BOOKED.has(key)) return false;   // C728 — already answered on another card
    onPending?.(true);   // C793
    let r = false;
    try { r = await QUESTION_BOOKINGS.run(key, fn); } finally { if (r !== true) onPending?.(false); }
    if (r === true) QUESTIONS_BOOKED.add(key);
    return r;
  });
  const inFlight = { get current() { return gate.current.isInFlight(); } };
  const bookAnswer = (finalInv, successText, audit = null) => withOneBooking(async () => {
    setInvoices(prev => [finalInv, ...prev]);
    const jeId = await bookToDb(finalInv);   // rolls the row back and says why on a refusal
    if (!jeId) return false;                 // the card stays open — the refusal was said by the writer
    if (audit) logAudit("invoice_booked", audit.detail, null, audit.meta || null);
    if (finalInv._contact) createOrUpdateContact({ ...finalInv._contact, type: finalInv.type === "revenue" ? "customer" : "vendor", gl_code: finalInv.gl_code, gl_name: finalInv.gl_name });
    settleClarification?.(item, { kind: "booked", jeId });
    if (item.statementLine) settleStatementLine?.({ ...item.statementLine, jeId });   // C641; C654 — with the entry written
    finishWithSuccess(successText);
    return true;
  });
  const total = questions.length;
  const atSummary = step >= total;

  const setAnswer = (field, value) => setAnswers(a => ({ ...a, [field]: value }));
  const answerAndAdvance = (field, value) => { setAnswers(a => ({ ...a, [field]: value })); setStep(s => s + 1); };

  const isSelected = (field, opt) => {
    const a = answers[field];
    if (a == null) return false;
    if (field === "category") return a?.code === opt.value?.code;
    if (field === "gaap" || field === "direction") return a?.label === opt.value?.label;
    return a === opt.value;
  };

  // ── Booking ──
  // GAAP keeps a brief one-line summary (financial-statement impact) → confirm.
  // Everything else books on the spot; the success state is the confirmation.
  const finalize = () => {
    if (kind === "gaap") {
      const sel = answers.gaap;
      if (sel && sel.depreciate) {
        const months = Math.max(1, Math.round((parseFloat(depLifeYears) || 5) * 12));
        applyGaapAnswer(item, { ...sel, usefulLifeMonths: months, salvageValue: parseFloat(depSalvage) || 0, inServiceDate: depInService || answers.date || inv.date, ...(answers.date ? { date: answers.date } : {}) });
      } else {
        applyGaapAnswer(item, { ...sel, ...(answers.date ? { date: answers.date } : {}) });   // C728
      }
      onSettled?.("Got it — recorded.", "success");   // C790 — a refused booking puts the card back (C728), and the stack shows it again
      return;
    }
  };

  // A pill answer was clicked. Decide whether to book now or advance a step.
  const onPill = (field, value) => {
    if (done || inFlight.current) return; // already booking (C401)
    if (kind === "gaap") { answerAndAdvance(field, value); return; }       // → summary
    if (kind === "lifecycle") { setAnswer(field, value); resolveLifecycle(value); return; }
    if (kind === "duplicate") { setAnswer(field, value); bookDuplicate(value); return; }
    // Direction choice: "we sent it" books as revenue; "we received it" re-routes to the
    // plain expense question (reuses the O75 type-correction machinery).
    if (field === "direction") {
      setAnswer(field, value);
      if (value?.reroute) { setCorrectedType(value.reroute); return; }
      doBookGl(value); return;
    }
    // gl kind
    if (field === "category") { setAnswer(field, value); doBookGl(value); return; }
    if (field === "business_purpose" || field === "personal") {
      setAnswer(field, value);
      if (isPersonalSkip(field, value)) { rejectPersonal(); return; }
      setStep(s => s + 1); return;
    }
    answerAndAdvance(field, value);
  };

  const isPersonalSkip = (field, value) => {
    const v = String(value || "");
    if (field === "business_purpose") return /personal/i.test(v) && /don'?t|do not|not|skip/i.test(v);
    if (field === "personal") return /^\s*no/i.test(v);
    return false;
  };

  const rejectPersonal = () => {
    logAudit("invoice_rejected", `Skipped (personal): ${inv.vendor} · ${money(inv.amount)} — user marked not a business expense`, inv, null);
    settleClarification?.(item, { kind: "skipped" });
    finishWithSuccess("Skipped — marked personal", "muted");
  };

  // ── O114 — resolving the lifecycle card.
  //
  // ★★ NOTE WHAT THE OLD DUPLICATE CARD DOES BY COMPARISON (bookDuplicate, below):
  // its "Not sure" branch BOOKS the invoice at `confidence: 100` and stamps
  // `approval_status: "flagged"`. But `shouldFlagForReview` keys only on confidence and
  // amount, and 100 is precisely the value that guarantees NO flag — while
  // `duplicate_flag` is read by an unrelated AP screener and by nothing in the review
  // queue. So that option books the expense AND makes it invisible to the queue it
  // claims to route to. This handler books nothing on any path.
  const resolveLifecycle = (value) => {
    const ex = item.candidateEntry || {};
    if (value === "same") {
      // One purchase, already recorded. Post nothing; file the document against it.
      logAudit("invoice_attached",
        `${inv.vendor} · ${money(inv.amount)} — confirmed as the same purchase as the payment on ${ex.date || "an earlier date"}; nothing booked twice`,
        null, { attached_to: String(ex.db_entry_id ?? ex.id ?? ""), exception_kind: MATCH_EXCEPTION_KIND,
                // ★ attests DOCUMENT IDENTITY, never the account (CLAUDE.md §9).
                attests_mapping: false });
      settleClarification?.(item, { kind: "attached", jeId: ex.db_entry_id ?? null });   // C311: an attach is backed by the payment's entry
      finishWithSuccess("Filed with the payment we already recorded", "muted");
    } else if (value === "different") {
      const finalInv = { ...inv, confidence: 100, status: "booked" };
      bookAnswer(finalInv, describeBooking(finalInv), { detail: `${finalInv.vendor} · ${money(finalInv.amount)} → ${finalInv.gl_name} (confirmed — a separate purchase from the payment on ${ex.date || "an earlier date"})`, meta: { vendor: finalInv.vendor, amount: finalInv.amount, date: finalInv.date, gl_code: finalInv.gl_code, gl_name: finalInv.gl_name } });
    } else {
      // ★ DEFER — BOOKS NOTHING, and that is exactly what routes it. Nothing booked
      // leaves the document's intake row at `held_for_review` (App.jsx, the invoice
      // terminal), and HELD rows feed the completeness net into the CPA review queue.
      // A defer that booked would be indistinguishable from an answer.
      logAudit("invoice_deferred",
        `${inv.vendor} · ${money(inv.amount)} — set aside for our team: may be the same purchase as the payment on ${ex.date || "an earlier date"}. Nothing booked.`,
        null, { deferred_against: String(ex.db_entry_id ?? ex.id ?? ""), exception_kind: MATCH_EXCEPTION_KIND });
      settleClarification?.(item, { kind: "deferred" });
      finishWithSuccess("Set aside for our team — nothing booked", "muted");
    }
  };

  const bookDuplicate = (value) => {
    if (value === "skip") {
      // Same invoice — don't book it. Log to the audit trail as duplicate_skipped.
      logAudit("duplicate_skipped", `Skipped duplicate: ${inv.vendor} · ${money(inv.amount)}${inv.date ? ` on ${inv.date}` : ""} — same as an existing entry`, inv, null);
      settleClarification?.(item, { kind: "skipped" });
      finishWithSuccess("Skipped — duplicate", "muted");
    } else if (value === "unsure") {
      // Not sure — book it but flag for review so it surfaces in the review queue.
      const finalInv = { ...inv, confidence: 100, status: "booked", approval_status: "flagged", duplicate_flag: true, duplicate_reason: "Possible duplicate — user wasn't sure" };
      bookAnswer(finalInv, `${describeBooking(finalInv)} Flagged as a possible duplicate.`, { detail: `${finalInv.vendor} · ${money(finalInv.amount)} → ${finalInv.gl_name} (flagged: possible duplicate — needs review)`, meta: { vendor: finalInv.vendor, amount: finalInv.amount, date: finalInv.date, gl_code: finalInv.gl_code, gl_name: finalInv.gl_name } });
    } else {
      // New charge — book it normally.
      const finalInv = { ...inv, confidence: 100, status: "booked" };
      bookAnswer(finalInv, describeBooking(finalInv), { detail: `${finalInv.vendor} · ${money(finalInv.amount)} → ${finalInv.gl_name} (confirmed — different charge)`, meta: { vendor: finalInv.vendor, amount: finalInv.amount, date: finalInv.date, gl_code: finalInv.gl_code, gl_name: finalInv.gl_name } });
    }
  };

  // Book a GL-categorized entry. Shared by the chip/free-text answer path and the
  // AI-interpretation path. When `answer` is given (the owner's own words), we log the
  // structured answer→account learning signal (O64-68) — vendor→GL is folded into the
  // client profile by bookToDb; this captures the plain-language answer that produced it.
  const doBookGl = (chosen, { reasoning, audit = "user confirmed", answer = null } = {}) => {
    const bp = answers.business_purpose;
    const amt = (answers.amount != null && answers.amount !== "") ? (parseFloat(answers.amount) || inv.amount) : inv.amount;
    // C591 — the chosen category decides the side and who owes whom (`bookingDirection.js`).
    // "We sent it" used to change the category and leave `debit_credit` on the AI's first
    // guess: income posted backwards.
    const role = (r, code, name) => { const a = getAccountByRole?.(r); return { code: a?.code || code, name: a?.name || name }; };
    const finalInv = alignDirectionToAccount({
      ...inv,
      amount: amt,
      date: answers.date || inv.date,
      vendor: answers.vendor || inv.vendor,
      gl_code: chosen.code, gl_name: chosen.name,
      confidence: 100, status: "booked", booked_at: new Date().toISOString(),
      ...(chosen.typeOverride || {}),
      ...(reasoning ? { reasoning } : {}),
      ...(answer ? { clarified: true, learned_from_answer: answer } : {}),
    }, { ar: role("accounts_receivable", "1100", "Money owed to you"), ap: role("accounts_payable", "2000", "Bills to pay") });
    if (bp && /project/i.test(bp)) finalInv.notes = (finalInv.notes ? finalInv.notes + " · " : "") + "Project expense";
    if (answers.vendor) finalInv._contact = { ...(inv._contact || {}), name: answers.vendor };
    // Structured learning signal, keyed to the company (O64-68). Captured now; the full
    // learning store (decay curve, cross-vendor generalization) is the O64-68 build.
    // (The answer WAS given whether or not the booking lands, so this one may precede the write.)
    if (answer) logAudit("ai_clarification_learned", `Learned for this business: "${answer}" → ${finalInv.vendor || "vendor"} booked as ${finalInv.gl_name}`, null, { vendor: finalInv.vendor, answer, gl_code: chosen.code, gl_name: chosen.name });
    bookAnswer(finalInv, describeBooking(finalInv), { detail: `${finalInv.vendor} · ${money(finalInv.amount)} → ${chosen.name} (${audit})`, meta: { vendor: finalInv.vendor, amount: finalInv.amount, date: finalInv.date, gl_code: chosen.code, gl_name: chosen.name } });
  };

  // ── Free-text booking ("describe it in your own words") ──
  // Pick a free GL code for a brand-new expense account the user described.
  const pickNewExpenseCode = (suggested) => {
    const used = new Set((CHART_OF_ACCOUNTS || []).map(a => String(a.code)));
    const s = String(suggested || "").trim();
    if (/^[67]\d{3}$/.test(s) && !used.has(s)) return s;
    for (let n = 6510; n <= 6999; n++) if (!used.has(String(n))) return String(n);
    for (let n = 7110; n <= 7999; n++) if (!used.has(String(n))) return String(n);
    return "6999";
  };

  // The answer path. Try the deterministic map FIRST (answerToAccount — a plain answer like
  // "a client meal" or "monthly software" resolves to an account with no AI call), and only
  // fall back to the AI interpreter for answers the keyword map can't place. Chips and the
  // free-text box both route here.
  const submitAnswer = (rawText) => {
    const text = String(rawText != null ? rawText : freeText).trim();
    if (!text || interpreting || done || inFlight.current) return;
    // C591 — an INCOME document's answer is read against income categories. The map below is
    // the expense vocabulary; "a consulting project" would have been booked as income on
    // Professional Services.
    if (inv.type === "revenue") {
      // ★★ C649 — money in that the owner says ISN'T income is never booked as a sale.
      const notIncome = notIncomeAnswer(text);
      if (notIncome) {
        const bankLine = !!item.statementLine && typeof inv.money_in === "boolean";
        if (bankLine && notIncome !== "refund") { setFreeError(null); setHeldKind(notIncome); return; }   // C655
        if (notIncome === "refund" && bankLine) {
          const back = answerToAccount(text, { getAccountByRole, rules, vendor: answers.vendor || inv.vendor });
          if (back && back.gl_code && glIsExpense(String(back.gl_code))) {
            doBookGl({ code: back.gl_code, name: back.gl_name }, { reasoning: `A refund, from what you told us: "${text}".`, audit: "user described", answer: text });
            return;
          }
        }
        setFreeError(NOT_INCOME_COPY[notIncome === "refund" && !bankLine ? "refund_doc" : notIncome]);
        return;
      }
      const inc = incomeAccountForAnswer(text, { getAccountByRole, chart: CHART_OF_ACCOUNTS, fallback: inv });
      if (inc) { doBookGl({ code: inc.gl_code, name: inc.gl_name }, { reasoning: `From what you told us: "${text}".`, audit: "user described", answer: text }); return; }
    }
    const mapped = answerToAccount(text, { getAccountByRole, rules, vendor: answers.vendor || inv.vendor });
    if (mapped && mapped.gl_code) {
      doBookGl({ code: mapped.gl_code, name: mapped.gl_name }, {
        reasoning: `From what you told us: "${text}".`, audit: "user described", answer: text,
      });
      return;
    }
    // ★★ C650 — before the AI (which can only pick or create a spending/income category): an
    // answer that says this isn't spending at all is not recorded as spending.
    const notExpense = notExpenseAnswer(text);
    if (notExpense && !!item.statementLine && typeof inv.money_in === "boolean") { setFreeError(null); setHeldKind(notExpense); return; }   // C655
    if (notExpense) { setFreeError(NOT_EXPENSE_COPY[notExpense]); return; }
    interpretFreeText(text);   // keyword map couldn't place it → let the AI read it
  };

  // C553 — a chip books the account its label describes. Only if that account is on this
  // company's chart; otherwise its words go through the ordinary answer path.
  const tapChip = (chip) => {
    if (interpreting || done || inFlight.current) return;
    const acct = chip && chip.gl_code ? (CHART_OF_ACCOUNTS || []).find(a => String(a.code) === String(chip.gl_code)) : null;
    if (acct) {
      doBookGl({ code: acct.code, name: acct.name }, {
        reasoning: `You confirmed: ${String(chip.label || "").replace(/^It was /, "")}.`, audit: "user confirmed", answer: chip.label,
      });
      return;
    }
    submitAnswer(chip.answer);
  };

  // Send the user's free-text description to the AI, map it to a GL account
  // (creating a new one if nothing fits), then book immediately — no confirm step.
  const interpretFreeText = async (overrideText) => {
    const text = String(overrideText != null ? overrideText : freeText).trim();
    if (!text || interpreting || done || inFlight.current) return;
    setFreeError(null); setInterpreting(true);
    try {
      const coa = (CHART_OF_ACCOUNTS || [])
        .filter(a => a.category === "Expenses" || a.category === "Revenue")
        .map(a => `${a.code} - ${a.name}`).join("\n");
      const vendor = answers.vendor || inv.vendor || "an unknown vendor";
      const amt = (answers.amount != null && answers.amount !== "") ? (parseFloat(answers.amount) || inv.amount) : inv.amount;
      const data = await callAIProxy({
        profile: "interpret-freetext-gl",   // model/max_tokens/system server-owned; vendor + user description + chart via untrusted slots
        slots: {
          CONTEXT: `The user uploaded an invoice from ${vendor} for ${money(amt)}. They described it as: "${text}".`,
          CHART: coa,
        },
        messages: [{
          role: "user",
          content: "Choose the best GL account for the transaction described in the instructions. Return JSON: { gl_code, gl_name, reasoning }.",
        }],
      });
      // The hand-rolled `/\{[\s\S]*\}/` was GREEDY: given a reply containing two objects it
      // spanned from the first "{" to the LAST "}", producing a string that is not JSON at
      // all. `extractFirstJson` walks balanced braces instead.
      const parsed = aiJson(data, null);
      if (!parsed) throw new Error("no account");
      if (!parsed.gl_name) throw new Error("no account");
      let code = String(parsed.gl_code || "").trim();
      let name = String(parsed.gl_name).trim();
      const existing = (CHART_OF_ACCOUNTS || []).find(a => String(a.code) === code);
      if (!!parsed.is_new || !existing) {
        code = pickNewExpenseCode(code);
        const ok = await addCustomAccount({ code, name, category: "Expenses" });
        if (ok === false) throw new Error("account create failed");
      } else {
        name = existing.name; // canonical name
      }
      doBookGl({ code, name }, {
        reasoning: parsed.reasoning || `Booked from description: "${text}"`,
        audit: "user described", answer: text,
      });
      // doBookGl switches the card to its success state; no further updates needed.
    } catch (e) {
      setFreeError("I couldn't read that — try saying it a different way (like “office rent” or “a client lunch”).");
      setInterpreting(false);
    }
  };

  // ── Text helpers ──
  const knownText = () => {
    const asks = f => questions.some(q => q.field === f);
    // ★ C648 — A BANK LINE IS NOT A DOCUMENT. C641's cards opened "I found a receipt from Home
    // Depot" (and, for money in, "an invoice") about a line on a bank statement — a document the
    // owner never uploaded. Say where it came from and which way the money went.
    if (item.statementLine && typeof inv.money_in === "boolean") {
      let b = `Your bank statement shows ${money(inv.amount)} ${inv.money_in ? "coming in from" : "paid to"} ${inv.vendor && inv.vendor !== "Unknown" ? inv.vendor : "someone we couldn't name"}`;
      if (inv.date) b += ` on ${fmtDate(inv.date)}`;
      return b + ".";
    }
    const docNoun = inv.type === "revenue" ? "an invoice" : "a receipt";
    let s = `I found ${docNoun}`;
    if (!asks("vendor") && inv.vendor && inv.vendor !== "Unknown") s += ` from ${inv.vendor}`;
    if (!asks("amount") && Number(inv.amount) > 0) s += ` for ${money(inv.amount)}`;
    if (!asks("date") && inv.date) s += ` on ${fmtDate(inv.date)}`;
    return s + ".";
  };
  const summaryText = () => {
    if (kind === "gaap") return `Got it — I'll handle this as: ${answers.gaap?.label || "your selection"}.`;
    if (kind === "lifecycle") return answers.lifecycle === "same"
      ? "Got it — I'll file this with the payment we already have. Nothing new will be booked."
      : answers.lifecycle === "different"
        ? "Got it — I'll record this as a separate purchase."
        : "Got it — I'll set this aside for our team. Nothing will be booked.";
    if (kind === "duplicate") return answers.duplicate === "skip"
      ? "Got it — I'll skip this duplicate. Nothing will be booked."
      : "Got it — I'll book this as a separate charge.";
    const cat = answers.category;
    const v = answers.vendor || inv.vendor;
    const a = (answers.amount != null && answers.amount !== "") ? (parseFloat(answers.amount) || inv.amount) : inv.amount;
    const d = answers.date || inv.date;
    const noun = inv.type === "revenue" ? "revenue" : "expense";
    return `Got it — I'll book this as a ${money(a)} ${cat?.name || ""} ${noun} from ${v}${d ? ` on ${fmtDate(d)}` : ""}.`;
  };

  // ── Styles ──
  const pill = (selected) => ({
    padding: "9px 16px", borderRadius: 20, fontSize: 14, fontWeight: 500, cursor: "pointer", textAlign: "left",
    background: selected ? "var(--sc-gold)" : "var(--sc-surface)",
    border: `1px solid ${selected ? "var(--sc-gold)" : "var(--sc-border-2)"}`,
    color: selected ? "var(--sc-surface)" : "var(--sc-text-2)",
    transition: "all 0.12s", lineHeight: 1.35,
  });
  const thumb = () => {
    if (item.thumb) return <img src={item.thumb} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
    const glyph = (item.mediaType || "").includes("pdf") ? "" : inv.type === "revenue" ? "" : "";
    return <div style={{ fontSize: 26 }}>{glyph}</div>;
  };

  // ── Booked / done (compact success) state ──
  if (done) {
    const ok = done.tone === "success";
    return (
      <div style={{ background: "var(--sc-surface)", border: `1px solid ${ok ? "var(--sc-success-soft)" : "var(--sc-border)"}`, borderRadius: 12, padding: "12px 16px", marginBottom: 10, display: "flex", alignItems: "center", gap: 10 }} className="sc-card">
        <span style={{ width: 22, height: 22, borderRadius: "50%", background: ok ? "var(--sc-success)" : "var(--sc-text-mut)", color: "var(--sc-on-accent)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, flexShrink: 0 }}>✓</span>
        <span style={{ fontSize: 14, fontWeight: 500, color: "var(--sc-text)" }}>{done.text}</span>
      </div>
    );
  }

  // ── Skipped (compact) state ──
  if (skipped) {
    return (
      <div style={{ background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 12, padding: "12px 16px", marginBottom: 10, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: "var(--sc-warning)", background: "var(--sc-warning-soft)", border: "1px solid var(--sc-warning-soft)", borderRadius: 20, padding: "2px 9px", whiteSpace: "nowrap" }}>Needs info</span>
          <span style={{ fontSize: 13, color: "var(--sc-text-2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{inv.vendor || "Document"}{Number(inv.amount) > 0 ? ` · ${money(inv.amount)}` : ""}</span>
        </div>
        <button onClick={() => setSkipped(false)} style={{ flexShrink: 0, fontSize: 13, fontWeight: 500, color: "var(--sc-gold)", background: "var(--sc-gold-soft)", border: "1px solid var(--sc-gold)", borderRadius: 8, padding: "6px 12px", cursor: "pointer" }}>Resume</button>
      </div>
    );
  }

  const q = questions[step];

  return (
    <div style={bare ? { display: "flex", gap: 16 } : { background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 14, padding: 20, marginBottom: 12, display: "flex", gap: 16 }} className={bare ? undefined : "sc-card"}>
      {/* Thumbnail */}
      <div style={{ width: 72, height: 88, borderRadius: 10, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border)", overflow: "clip", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {thumb()}
      </div>

      {/* Conversation */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* What the AI knows */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
          <span style={{ width: 22, height: 22, borderRadius: 7, background: "linear-gradient(135deg,var(--sc-gold),var(--sc-gold))", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, flexShrink: 0 }}>✦</span>
          <span style={{ fontSize: 13, color: "var(--sc-text-2)" }}>{knownText()}</span>
        </div>

        {twin && !twinAnswered && !done && (
          <div data-booked-twin style={{ margin: "12px 0", padding: "12px 14px", borderRadius: 10, background: "var(--sc-gold-soft)", border: "1px solid var(--sc-gold)", fontSize: 13 }}>
            <div style={{ color: "var(--sc-text)", marginBottom: 8 }}>This looks already recorded — {twin.vendor || "an entry"} on the same day for the same amount, probably from another copy of this statement. Is it the same one?</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button disabled={busy} onClick={() => withOneBooking(async () => {
                const jeId = twin.db_entry_id != null ? twin.db_entry_id : String(twin.id).split("_")[0];
                settleClarification?.(item, { kind: "booked", jeId });
                if (item.statementLine) settleStatementLine?.({ ...item.statementLine, jeId });
                logAudit?.("statement_line_linked_existing", `Linked a statement line to the entry already recorded (${twin.vendor || ""} ${inv.date})`, null, { jeId: String(jeId) });
                finishWithSuccess("Already in your books — linked to it, not added twice.");
                return true;
              })} style={pill(false)}>Yes, it's the same one</button>
              <button disabled={busy} onClick={() => setTwinAnswered(true)} style={pill(false)}>No, it's a separate charge</button>
            </div>
          </div>
        )}
        {twin && !twinAnswered && !done ? null : !atSummary && q ? (
          <>
            {total > 1 && (
              <div style={{ fontSize: 11, color: "var(--sc-text-mut)", fontWeight: 600, letterSpacing: 0.4, margin: "12px 0 6px" }}>QUESTION {step + 1} OF {total}</div>
            )}
            <div style={{ fontSize: 16, fontWeight: 500, color: "var(--sc-text)", margin: total > 1 ? "0 0 12px" : "12px 0", lineHeight: 1.45 }}>{q.prompt}</div>
            {q.explanation && (
              <div style={{ fontSize: 13, color: "var(--sc-gold)", background: "var(--sc-gold-soft)", border: "1px solid var(--sc-gold)", borderRadius: 10, padding: "10px 12px", lineHeight: 1.55, marginBottom: 12 }}>{q.explanation}</div>
            )}

            {q.type === "buttons" && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {q.options.map((opt, oi) => {
                  const sel = isSelected(q.field, opt);
                  return (
                    <button key={oi} onClick={() => onPill(q.field, opt.value)} disabled={busy} style={pill(sel)}
                      onMouseEnter={e => { if (!sel) { e.currentTarget.style.background = "var(--sc-gold-soft)"; e.currentTarget.style.borderColor = "var(--sc-gold)"; } }}
                      onMouseLeave={e => { if (!sel) { e.currentTarget.style.background = "var(--sc-surface)"; e.currentTarget.style.borderColor = "var(--sc-border-2)"; } }}>
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* The ask-path answer: optional plain-language quick-chips (only when the AI has a
                strong human-phrased guess — NEVER account names) + a free-text box. Both route
                through submitAnswer, which maps the answer to an account (answerToAccount) and
                books immediately. No GL-account-category buttons (Cardinal Principle). */}
            {q.type === "freetext" && (
              <div>
                {heldKind && item.statementLine && typeof inv.money_in === "boolean" && !done && (
                  <HeldLinePanel kind={heldKind} item={item} inv={inv} run={withOneBooking} onDone={(text) => finishWithSuccess(text)} />
                )}
                {clarificationChips(inv).length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                    {clarificationChips(inv).map((chip, ci) => (
                      <button key={ci} onClick={() => tapChip(chip)} disabled={interpreting || busy} style={pill(false)}
                        onMouseEnter={e => { e.currentTarget.style.background = "var(--sc-gold-soft)"; e.currentTarget.style.borderColor = "var(--sc-gold)"; }}
                        onMouseLeave={e => { e.currentTarget.style.background = "var(--sc-surface)"; e.currentTarget.style.borderColor = "var(--sc-border-2)"; }}>
                        {chip.label}
                      </button>
                    ))}
                  </div>
                )}
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <input
                    type="text" value={freeText} autoFocus
                    onChange={e => setFreeText(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); submitAnswer(); } }}
                    disabled={interpreting}
                    placeholder="Tell me in your own words — e.g. “lunch with a client”"
                    style={{ flex: "1 1 260px", minWidth: 0, height: 42, boxSizing: "border-box", background: interpreting ? "var(--sc-bg)" : "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 10, padding: "0 14px", fontSize: 14, color: "var(--sc-text)", outline: "none" }} />
                  <button onClick={() => submitAnswer()} disabled={interpreting || busy || !freeText.trim()}
                    style={{ height: 42, padding: "0 16px", borderRadius: 10, fontSize: 14, fontWeight: 600, color: "var(--sc-on-accent)", background: "var(--sc-gold)", border: "none", cursor: (interpreting || !freeText.trim()) ? "default" : "pointer", display: "flex", alignItems: "center", gap: 7, whiteSpace: "nowrap" }}>
                    {interpreting && <span style={{ display: "inline-block", width: 13, height: 13, border: "2px solid rgba(255,255,255,0.5)", borderTopColor: "var(--sc-surface)", borderRadius: "50%", animation: "scSpin 0.7s linear infinite" }} />}
                    {interpreting ? "Booking…" : "Book it →"}
                  </button>
                </div>
                {freeError && <div style={{ fontSize: 13, color: "var(--sc-error)", marginTop: 8 }}>{freeError}</div>}
              </div>
            )}

            {q.type === "number" && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div style={{ position: "relative" }}>
                  <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--sc-text-mut)", fontSize: 18, pointerEvents: "none" }}>$</span>
                  <input type="number" inputMode="decimal" autoFocus value={answers[q.field] ?? ""} onChange={e => setAnswer(q.field, e.target.value)}
                    placeholder="0.00"
                    style={{ width: 200, height: 48, boxSizing: "border-box", background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 10, padding: "0 14px 0 30px", fontSize: 20, fontWeight: 600, color: "var(--sc-text)", outline: "none" }} />
                </div>
                <button disabled={!(answers[q.field] !== "" && answers[q.field] != null)} onClick={() => setStep(s => s + 1)}
                  style={{ height: 48, padding: "0 20px", borderRadius: 10, fontSize: 14, fontWeight: 600, color: "var(--sc-on-accent)", background: (answers[q.field] !== "" && answers[q.field] != null) ? "var(--sc-gold)" : "var(--sc-border)", border: "none", cursor: (answers[q.field] !== "" && answers[q.field] != null) ? "pointer" : "default" }}>Continue →</button>
              </div>
            )}

            {q.type === "date" && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <input type="date" autoFocus value={answers[q.field] || ""} onChange={e => setAnswer(q.field, e.target.value)}
                  style={{ height: 48, boxSizing: "border-box", background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 10, padding: "0 14px", fontSize: 15, color: "var(--sc-text)", outline: "none" }} />
                <button onClick={() => setStep(s => s + 1)} style={{ height: 48, padding: "0 20px", borderRadius: 10, fontSize: 14, fontWeight: 600, color: "var(--sc-on-accent)", background: "var(--sc-gold)", border: "none", cursor: "pointer" }}>Continue →</button>
              </div>
            )}

            {q.type === "text" && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <input type="text" autoFocus value={answers[q.field] ?? ""} onChange={e => setAnswer(q.field, e.target.value)}
                  placeholder="Vendor name"
                  style={{ width: 260, height: 48, boxSizing: "border-box", background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 10, padding: "0 14px", fontSize: 15, color: "var(--sc-text)", outline: "none" }} />
                <button disabled={!String(answers[q.field] || "").trim()} onClick={() => setStep(s => s + 1)}
                  style={{ height: 48, padding: "0 20px", borderRadius: 10, fontSize: 14, fontWeight: 600, color: "var(--sc-on-accent)", background: String(answers[q.field] || "").trim() ? "var(--sc-gold)" : "var(--sc-border)", border: "none", cursor: String(answers[q.field] || "").trim() ? "pointer" : "default" }}>Continue →</button>
              </div>
            )}

            {/* Back + Skip */}
            <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 16 }}>
              {step > 0 && (
                <button onClick={() => setStep(s => s - 1)} style={{ fontSize: 13, color: "var(--sc-text-2)", background: "none", border: "none", cursor: "pointer", padding: 0 }}>← Back</button>
              )}
              <button data-card-skip onClick={() => (onSkip ? onSkip() : setSkipped(true))} style={{ fontSize: 13, color: "var(--sc-text-mut)", background: "none", border: "none", cursor: "pointer", padding: 0 }}>Skip for now</button>
            </div>
          </>
        ) : (
          /* ── Summary (GAAP only — brief, since it has financial-statement impact) ── */
          <>
            <div style={{ fontSize: 16, fontWeight: 500, color: "var(--sc-text)", margin: "12px 0 14px", lineHeight: 1.5, display: "flex", gap: 8, alignItems: "flex-start" }}>
              <span style={{ color: "var(--sc-success)", flexShrink: 0 }}>✓</span><span>{summaryText()}</span>
            </div>
            {depOpt && (
              <div style={{ background: "var(--sc-bg)", border: "1px solid var(--sc-border)", borderRadius: 10, padding: "12px 14px", marginBottom: 14 }}>
                <div style={{ fontSize: 11, letterSpacing: 1, fontWeight: 600, color: "var(--sc-text-2)", marginBottom: 10 }}>SPREADING THE COST OVER TIME</div>
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <label style={{ fontSize: 13, color: "var(--sc-text-2)", display: "flex", flexDirection: "column", gap: 4 }}>
                    Useful life (years)
                    <input type="number" min="1" step="1" value={depLifeYears} onChange={e => setDepLifeYears(e.target.value)}
                      style={{ width: 110, height: 36, borderRadius: 8, border: "1px solid var(--sc-border-2)", padding: "0 10px", fontSize: 14 }} />
                  </label>
                  <label style={{ fontSize: 13, color: "var(--sc-text-2)", display: "flex", flexDirection: "column", gap: 4 }}>
                    Worth at the end ($)
                    <input type="number" min="0" step="0.01" value={depSalvage} onChange={e => setDepSalvage(e.target.value)}
                      style={{ width: 130, height: 36, borderRadius: 8, border: "1px solid var(--sc-border-2)", padding: "0 10px", fontSize: 14 }} />
                  </label>
                  <label style={{ fontSize: 13, color: "var(--sc-text-2)", display: "flex", flexDirection: "column", gap: 4 }}>
                    In-service date
                    <input type="date" value={depInService} onChange={e => setDepInService(e.target.value)}
                      style={{ height: 36, borderRadius: 8, border: "1px solid var(--sc-border-2)", padding: "0 10px", fontSize: 14 }} />
                  </label>
                </div>
                <div style={{ fontSize: 12, color: "var(--sc-text-mut)", marginTop: 8 }}>Life prefilled from the asset type — adjust if needed. Salvage defaults to $0.</div>
              </div>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <button onClick={finalize} style={{ height: 40, padding: "0 20px", borderRadius: 8, fontSize: 14, fontWeight: 600, color: "var(--sc-on-accent)", background: "var(--sc-success)", border: "none", cursor: "pointer" }}>Confirm & Book</button>
              <button onClick={() => setStep(0)} style={{ fontSize: 13, fontWeight: 500, color: "var(--sc-gold)", background: "none", border: "none", cursor: "pointer", padding: 0 }}>Edit</button>
              <button data-card-skip onClick={() => (onSkip ? onSkip() : setSkipped(true))} style={{ fontSize: 13, color: "var(--sc-text-mut)", background: "none", border: "none", cursor: "pointer", padding: 0 }}>Skip for now</button>
            </div>
          </>
        )}

        {/* O75 — type/direction override, consistently available on EVERY clarification.
            Lets the user correct the fundamental classification (not just the sub-detail)
            and re-routes to type-correct questions instead of locking in a wrong premise. */}
        {/* C656 — not on a card payoff, transfer, owner's money or loan: it is neither income nor spending */}
        {!(heldKind && item.statementLine) && <div style={{ marginTop: 16, paddingTop: 12, borderTop: "1px dashed var(--sc-border)", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, color: "var(--sc-text-mut)" }}>Wrong type?</span>
          {/* C648 — the Money page's words */}
          {[["revenue", "This is income"], ["expense", "This is spending"]].map(([t, label]) => {
            const active = effType === t;
            return (
              <button key={t} onClick={() => { if (!active && !done) setCorrectedType(t); }} disabled={active || !!done}
                style={{ fontSize: 12, fontWeight: 600, padding: "5px 11px", borderRadius: 7, cursor: active || done ? "default" : "pointer",
                  background: active ? "var(--sc-gold-soft)" : "transparent", color: active ? "var(--sc-gold)" : "var(--sc-text-2)",
                  border: `1px solid ${active ? "var(--sc-gold-line)" : "var(--sc-border-2)"}` }}>
                {active ? "✓ " : ""}{label}
              </button>
            );
          })}
        </div>}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ★★ THE STEPPER (C374) — THE QUESTIONS COME TO THE OWNER, ONE AT A TIME, IN THE MIDDLE
// OF THE SCREEN. Operator, 2026-09-14: "wasn't there something about having the cards pop
// up in the middle of the screen for the user to click through?" — there was (O120), and
// C264 chose ORDERING over interrupting, on the reasoning that a pop-up per card turns a
// sitting into a gauntlet. The operator's call is the other way, and the two are
// reconciled here rather than traded: the stepper opens ONCE, when a batch has finished and
// questions remain, and walks them in C264's urgency order — one card, "Question k of n",
// Skip for now, Close. Every question can still be answered from the list below it, and
// closing the stepper never loses one (the cards stay; the trust header keeps counting).
//   · it opens only when the upload queue is IDLE — never mid-batch, when the next file may
//     answer the question itself (C310: a card asked before the data that answers it arrived)
//   · it opens once per SET of open cards — a close is remembered for that set; a new card
//     arriving after a close is a new set and opens again
//   · it never auto-opens on a reload with nothing new (the set is what changed, not the tab)
// ─────────────────────────────────────────────────────────────────────────────
export function ClarificationStepper() {
  const { clarificationQueue, uploadQueue } = useERP();
  const open = sortByUrgency((clarificationQueue || []).filter(c => !c.resolved));
  const setKey = open.map(c => String(c.id)).sort().join("|");
  const queueIdle = !(uploadQueue || []).some(q => q && (q.status === "pending" || q.status === "classifying" || q.status === "processing"));
  const [dismissedKey, setDismissedKey] = React.useState(null);
  const [currentId, setCurrentId] = React.useState(null);
  const [visible, setVisible] = React.useState(false);

  // Open when a set exists, the queue is idle, and this set was not closed.
  React.useEffect(() => {
    if (!setKey) { setVisible(false); setCurrentId(null); return; }
    if (queueIdle && dismissedKey !== setKey) setVisible(true);
  }, [setKey, queueIdle, dismissedKey]);

  // "Answer these" on Home's waiting list opens it on demand, even for a set that was closed.
  React.useEffect(() => {
    const onOpen = () => { setDismissedKey(null); setVisible(true); };
    window.addEventListener("sc:open-stepper", onOpen);
    return () => window.removeEventListener("sc:open-stepper", onOpen);
  }, []);

  // Keep a current card; when it resolves, let its "✓" show, then move to the next.
  const current = (clarificationQueue || []).find(c => String(c.id) === String(currentId)) || null;
  React.useEffect(() => {
    if (!visible) return;
    if (current && !current.resolved) return;
    const next = open[0] || null;
    if (!next) return;
    if (!current) { setCurrentId(next.id); return; }
    const t = setTimeout(() => setCurrentId(next.id), 900);
    return () => clearTimeout(t);
  }, [visible, current, open.length, setKey]);

  if (!visible || !current) return null;
  const close = () => { setDismissedKey(setKey); setVisible(false); };
  const skip = () => { const rest = open.filter(c => String(c.id) !== String(current.id)); if (rest.length) setCurrentId(rest[0].id); else close(); };
  return <StepperPanel current={current} open={open} onSkip={skip} onClose={close} />;
}

// The panel itself — kept free of the open/close effects so a test can render it.
export function StepperPanel({ current, open = [], onSkip, onClose }) {
  const idx = Math.max(0, open.findIndex(c => String(c.id) === String(current.id)));
  const total = open.length + (current.resolved ? 1 : 0);
  const close = onClose || (() => {});
  const skip = onSkip || (() => {});
  return (
    <div role="dialog" aria-modal="true" aria-label="A few quick questions" onClick={close}
      style={{ position: "fixed", inset: 0, zIndex: 900, background: "rgba(15,23,42,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={e => e.stopPropagation()} style={{ width: "min(720px, 100%)", maxHeight: "90vh", overflowY: "auto", background: "var(--sc-bg)", borderRadius: 16, boxShadow: "0 24px 64px rgba(0,0,0,0.35)", padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--sc-text-2)" }}>Question {Math.min(idx + 1, total)} of {total}</div>
          <div style={{ display: "flex", gap: 8 }}>
            {!current.resolved && open.length > 1 && (
              <button onClick={skip} style={{ background: "transparent", border: "1px solid var(--sc-border-2)", color: "var(--sc-text-2)", borderRadius: 8, padding: "5px 10px", fontSize: 12, cursor: "pointer" }}>Next question</button>
            )}
            <button onClick={close} aria-label="Close" style={{ background: "transparent", border: "1px solid var(--sc-border-2)", color: "var(--sc-text-2)", borderRadius: 8, padding: "5px 10px", fontSize: 12, cursor: "pointer" }}>Later</button>
          </div>
        </div>
        <ClarificationCard key={current.id} item={current} />
        <div style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 8 }}>Closing this keeps the questions on your Home page — nothing is lost.</div>
      </div>
    </div>
  );
}

export default function ClarificationFlow() {
  const { clarificationQueue } = useERP();
  if (!clarificationQueue || clarificationQueue.length === 0) return null;
  // Count only items still awaiting an answer (resolved ones linger briefly to show
  // their "✓ Booked" success state before they're removed from the queue entirely).
  const pending = clarificationQueue.filter(c => !c.resolved).length;
  return (
    <div id="clarification-section" style={{ marginBottom: 24 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <span style={{ width: 30, height: 30, borderRadius: 9, background: "linear-gradient(135deg,var(--sc-gold),var(--sc-gold))", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, color: "var(--sc-on-accent)", flexShrink: 0 }}>✦</span>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600, color: "var(--sc-text)" }}>A few quick questions</div>
          <div style={{ fontSize: 13, color: "var(--sc-text-2)", marginTop: 1 }}>{pending > 0 ? `${pending} ${pending === 1 ? "item needs" : "items need"} a quick answer before I book ${pending === 1 ? "it" : "them"}.` : "All caught up ✓"}</div>
        </div>
      </div>
      {/* ★ O120 — DANGEROUS FIRST. A stable sort, so two cards of the same urgency stay in
          the order their documents arrived; only the ones whose wrong answer books silently
          wrong move up. Ordering rather than interrupting: a pop-up per card turns the
          sitting this queue exists to enable into a gauntlet. */}
      {sortByUrgency(clarificationQueue).map(item => <ClarificationCard key={item.id} item={item} />)}
    </div>
  );
}
