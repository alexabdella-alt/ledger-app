// ═════════════════════════════════════════════════════════════════════════════
// ★ C790 — THE OWNER'S QUESTIONS AS A STACK OF CARDS, AND THE BANK SYNC ON HOME (operator, 2026-11-29:
// "every question be like a card (stacked with a nice animation that makes the user feel accomplished
// for answering) … something very satisfying and productive feeling so the user WANTS to do it" and
// "the sync should be prominent and on the main screen along with these cards").
//
// One question at a time, the next ones peeking behind it. Answering one slides it away with a one-line
// receipt of what the answer did; a meter fills with what is ACTUALLY sorted (count and dollars) — never
// a "health" bar: Home already has a real business-health measure, and sorting a coffee charge does not
// make the business healthier. Nothing drains while the owner is away. "Skip for now" sends a card to
// the back; it never blocks. Pure here: the order, the meter, the "synced … ago" line, the words.
// ═════════════════════════════════════════════════════════════════════════════
import { fmtMoney, fmtDate } from "./format.js";
import { SPLIT_COPY } from "./billSplit.js";   // C819
import { sortByUrgency } from "./cardUrgency.js";
import { BANK_CHAT_COPY } from "./bankLineChat.js";

// Open groups in the order they are shown: as they came, except skipped ones go to the back (in the
// order they were skipped). Groups already answered (`doneKeys`) are not shown.
export function stackOrder(groups = [], { skipped = [], doneKeys = [] } = {}) {
  const done = new Set((doneKeys || []).map(String));
  const open = (groups || []).filter((g) => g && !done.has(String(g.key)));
  const skipAt = new Map((skipped || []).map((k, i) => [String(k), i]));
  const fresh = open.filter((g) => !skipAt.has(String(g.key)));
  const later = open.filter((g) => skipAt.has(String(g.key))).sort((a, b) => skipAt.get(String(a.key)) - skipAt.get(String(b.key)));
  return [...fresh, ...later];
}

// ★ C790 (the upload follow-ups too, operator: "put the upload follow-up questions in the stack too") — ONE
// stack for every question the owner is asked on Home: the questions about uploaded documents first (each
// holds a booking until it is answered; the dangerous ones first, C264's urgency order), then the bank
// lines grouped by vendor. A document question is open while it is unresolved — so a booking that is
// refused and puts its card back (C728) shows again; a bank group is open until the owner answers it.
// ★ C796 (operator: "There are some separate questions here — shouldn't we have this in the cards section? Otherwise
// it's just questions all over the screen. Same with the receipts thing below.") — and the rest of what Home asks:
// a charge that repeats every month ("set it up as a regular charge?"), the weekly "were these personal?", and the
// receipts still to add (last: nothing waits on them). One stack, one meter; the waiting list keeps only alerts.
export function homeQuestionItems(clarificationQueue = [], bankGroups = [], { recurring = [], personal = [], receipts = [], accountUse = [], leftOut = [] } = {}) {
  // C812 — "How do you use this account?" first: it decides how that account's charges are filed
  const use = (accountUse || []).filter(Boolean).map((a) => ({ key: `use:${a.id}`, type: "accountUse", acct: a, total: 0, count: 0 }));
  const left = (leftOut || []).length ? [{ key: `leftout:${leftOut.map((p) => p.entryId).join(",")}`, type: "leftOut", items: leftOut, total: leftOut.reduce((t, p) => t + Math.abs(Number(p.amount) || 0), 0), count: leftOut.length }] : [];
  const docs = sortByUrgency((clarificationQueue || []).filter((c) => c && !c.resolved))
    .map((c) => ({ key: `doc:${c.id}`, type: "doc", item: c, total: Math.abs(Number(c.invoice && c.invoice.amount) || 0), count: 1 }));
  const bank = (bankGroups || []).filter(Boolean).map((g) => ({ key: `bank:${g.key}`, type: "bank", g, total: g.total, count: g.count || 1 }));
  const rec = (recurring || []).filter(Boolean).map((r) => ({ key: `recurring:${r.vendorKey || r.id || r.vendor}`, type: "recurring", r, total: 0, count: 0 }));
  const pers = (personal || []).length ? [{ key: `personal:${personal.map((p) => p.entryId).join(",")}`, type: "personal", items: personal, total: personal.reduce((t, p) => t + Math.abs(Number(p.amount) || 0), 0), count: personal.length }] : [];
  const rcpt = (receipts || []).filter(Boolean).map((x) => ({ key: `receipt:${x.entryId}`, type: "receipt", x, total: 0, count: 0 }));
  return [...use, ...docs, ...bank, ...rec, ...pers, ...left, ...rcpt];
}
// The question on a regular-charge card, and on a receipt card.
export function recurringQuestion(r = {}) {
  const flat = Math.abs((Number(r.maxAmount) || 0) - (Number(r.minAmount) || 0)) < 0.5;
  const range = flat ? fmtMoney(r.avgAmount) : `${fmtMoney(r.minAmount)}–${fmtMoney(r.maxAmount)}`;
  return `${r.vendor} has charged you ${range} every month for the last ${r.count} months. Set it up as a regular charge, so it's always expected?`;
}
// C808 — a charge on a receipt card or in "What we just did" carries its date, so two same-vendor,
// same-amount charges (two $500 flights) don't read as one charge shown twice.
export const chargeLabel = (x = {}) => `${x.vendor} · ${fmtMoney(x.amount)}${x.date ? ` · ${fmtDate(x.date, { month: "short", day: "numeric" })}` : ""}`;
export function receiptQuestion(x = {}) {
  return `Do you have the receipt for ${chargeLabel(x)}?`;
}

// What the meter shows: how many are sorted of all there were this visit, and the dollars filed.
// `done` = [{ key, total, count }] (answered this visit); `open` = the groups still waiting.
export function stackMeter(done = [], open = []) {
  const answered = (done || []).length;
  const total = answered + (open || []).length;
  const dollars = (done || []).reduce((s, d) => s + Math.abs(Number(d && d.total) || 0), 0);
  const lines = (done || []).reduce((s, d) => s + (Number(d && d.count) || 1), 0);
  return { answered, total, lines, dollars, pct: total ? Math.round((answered / total) * 100) : 0 };
}

// "just now" / "12 minutes ago" / "3 hours ago" / "yesterday" / "Nov 27" — or null when there is no time.
export function agoText(iso, now = Date.now()) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const mins = Math.max(0, Math.round((now - t) / 60000));
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins} minutes ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  if (hrs < 48) return "yesterday";
  return new Date(t).toLocaleDateString([], { month: "short", day: "numeric" });
}
// "Synced just now" / "Synced 12 minutes ago" / "Synced 3 hours ago" / "Synced yesterday" / "Synced Nov 27".
export function syncedAgo(iso, now = Date.now()) {
  const a = agoText(iso, now);
  return a ? `Synced ${a}` : "Not synced yet";
}
// ★ C795 — the bank card's status: "live" while connections are active and synced in the last day,
// "attention" when one needs a sign-in, "stale" when nothing has synced for a day or more.
export function bankFeedStatus(connections = [], now = Date.now()) {
  const live = (connections || []).filter((c) => c && c.status !== "disconnected");
  if (!live.length) return null;
  if (live.some((c) => c.status === "needs_reauth")) return "attention";
  const last = lastSyncedAt(live);
  if (!last || now - Date.parse(last) > 24 * 3600000) return "stale";
  return "live";
}

// The most recent sync across the live connections.
export function lastSyncedAt(connections = []) {
  let best = null;
  for (const c of connections || []) {
    if (!c || c.status === "disconnected" || !c.last_synced_at) continue;
    if (!best || Date.parse(c.last_synced_at) > Date.parse(best)) best = c.last_synced_at;
  }
  return best;
}

// ★ C793 — what the line under the meter says WHILE an answer saves (never past tense before the books say so),
// and what it says once the save has landed (read from the answer that was saved).
export function savingText(result = {}) {
  if (result.kind === "account") return `Filing it under ${result.name || "that category"}…`;
  if (result.kind === "split") return SPLIT_COPY.saving;   // C819
  if (result.kind === "personal") return result.moneyIn ? "Recording it as money you put in…" : "Recording it as money you took out…";
  return "Sending it to our team…";
}
export function bankOutcomeText(result = {}, count = 1) {
  if (result.kind === "account") return BANK_CHAT_COPY.filed(result.name, count);
  if (result.kind === "split") return SPLIT_COPY.done(result.pct, count);   // C819
  if (result.kind === "personal") return result.moneyIn ? BANK_CHAT_COPY.filedOwnIn(count) : BANK_CHAT_COPY.filedPersonal(count);
  return (result.why && BANK_CHAT_COPY.teamWhy[result.why]) || BANK_CHAT_COPY.sentTeam;
}

export const STACK_COPY = {
  title: (n) => (n === 1 ? "What was this for?" : "What were these for?"),
  titleMixed: (n) => (n === 1 ? "One quick question" : "A few quick questions"),   // when anything but bank lines is in the stack
  recurringYes: "Yes, set it up", recurringNo: "No thanks",
  recurringSaving: (v) => `Setting up ${v}…`, recurringDone: (v) => `Set up — ${v} is now expected every month.`, recurringDeclined: (v) => `Got it — we won't ask about ${v} again.`,
  recurringFailed: "That didn't save — nothing was set up. Please try again.",
  receiptAdd: "Add receipt", receiptNone: "I don't have one",
  receiptSaving: "Saving the receipt…", receiptDone: (v) => `Receipt saved with ${v}.`, receiptWaived: (v) => `Got it — no receipt for ${v}.`,
  receiptFailed: "That receipt didn't save — please try again.",
  personalSaving: "Saving…", personalDone: (n) => (n ? `Sorted — ${n} recorded as personal.` : "Sorted — all kept as business."),
  personalFailed: "That didn't save — nothing was changed. Please try again.",
  sub: "Just tell us in your own words — a few words is plenty. We'll file it and remember it for next time.",
  meter: ({ answered, total }) => `${answered} of ${total} sorted`,
  filed: ({ dollars, lines }) => (lines ? `${fmtMoney(dollars)} filed · ${lines} transaction${lines === 1 ? "" : "s"}` : ""),
  skip: "Skip for now",
  more: (n) => (n > 0 ? `${n} more after this` : "Last one"),
  doneTitle: "You're all caught up",
  doneSub: ({ answered, dollars }) => `${answered === 1 ? "That one's" : `All ${answered} are`} answered${Math.abs(Number(dollars) || 0) >= 0.005 ? ` — ${fmtMoney(dollars)} sorted just now` : ""}. Your numbers below are up to date.`,   // C808 — no "$0.00 sorted" when the answers moved no money (receipts, regular charges)
  docTitle: (inv = {}) => `${inv.vendor || "A document"}${Number(inv.amount) ? ` · ${fmtMoney(Math.abs(Number(inv.amount)))}` : ""}`,
  doneDismiss: "Done",
  saving: "Saving your answer…",
  finishing: "Saving your answers…",
  didNotSave: "That answer didn't save — nothing was filed. Please answer it again.",
  didNotBook: "That didn't go through — nothing was booked. Please try again.",
};

// ★★ C797 — WHAT EACH ANSWER DID, KEPT IN SIGHT (operator: "when the user answers questions have it summarize the
// changes it made for the user to see … sometimes it's hard to see where the expense actually went … it flashes up for
// a sec but it probably should summarize to make sure the user knows where it's going and can tell the bot to change
// it"). Every answer lands in a short log on Home — what it was, and where it went (the sentence is the SAVED outcome,
// §9) — with "Change" opening the assistant on it. Kept on this device for a week (a convenience; the audit trail is the
// record), newest first.
export const ANSWER_LOG_DAYS = 7;
export const ANSWER_LOG_MAX = 40;
export function summaryTitle(it = {}) {
  if (it.type === "bank" && it.g) return `${it.g.vendor || "A bank line"} · ${(it.g.count || 1) > 1 ? `${it.g.count} payments · ` : ""}${fmtMoney(Math.abs(Number(it.g.total) || 0))}`;
  if (it.type === "doc" && it.item) { const inv = it.item.invoice || {}; return `${inv.vendor || "A document"}${Number(inv.amount) ? ` · ${fmtMoney(Math.abs(Number(inv.amount)))}` : ""}`; }
  if (it.type === "recurring" && it.r) return `${it.r.vendor} · every month`;
  if (it.type === "receipt" && it.x) return chargeLabel(it.x);   // C808
  if (it.type === "personal") return `${(it.items || []).length} charge${(it.items || []).length === 1 ? "" : "s"} you sorted`;
  return "An answer";
}
// Which answers can be changed by asking the assistant (where something was filed).
export const CHANGEABLE = new Set(["bank", "doc", "personal"]);
export function answerRecord(it = {}, text = "", now = Date.now()) {
  return { key: String(it.key || ""), type: it.type || null, title: summaryTitle(it), text: String(text || ""), at: now, changeable: CHANGEABLE.has(it.type) };
}
// What the assistant is handed when the owner taps "Change": what it was and where it went, then their words.
export function changePrompt(rec = {}) {
  return `Please change this: ${rec.title} — ${String(rec.text || "").replace(/\s+/g, " ").trim()} It should go to: `;
}
export function addToAnswerLog(log = [], rec, { max = ANSWER_LOG_MAX } = {}) {
  if (!rec || !rec.key) return log || [];
  return [rec, ...(log || []).filter((x) => x && x.key !== rec.key)].slice(0, max);
}
export function freshAnswerLog(log = [], now = Date.now(), days = ANSWER_LOG_DAYS) {
  return (Array.isArray(log) ? log : []).filter((x) => x && x.key && Number.isFinite(Number(x.at)) && now - Number(x.at) <= days * 86400000);
}
export const ANSWER_LOG_COPY = {
  title: "What we just did",
  sub: "Where each answer went. Not right? Tap Change and tell the assistant.",
  subNoChange: "Where each answer went.",   // C808 — only offer "Change" when a row shown has the button
  change: "Change",
  clear: "Clear",
  more: (n) => `Show ${n} more`,
  less: "Show fewer",
};

export const HOME_SYNC_COPY = {
  title: "Your banks and cards",
  live: "Live",
  stale: "Not updated today",
  attention: "Needs you",
  updated: (ago) => (ago ? `Updated ${ago}` : "Not synced yet"),
  readOnly: "Read-only connection through Plaid — nothing can move money, and we never see your password.",
  kind: { checking: "Checking", savings: "Savings", credit_card: "Credit card" },
  connectTitle: "Connect your bank and cards",
  connectSub: "New transactions come in by themselves — no statements to upload. Read-only: nothing can move money, and we never see your password.",
  addAnother: "+ Add another bank or card",
  owed: "owed",
};
