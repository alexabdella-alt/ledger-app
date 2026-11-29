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
import { fmtMoney } from "./format.js";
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
export function homeQuestionItems(clarificationQueue = [], bankGroups = []) {
  const docs = sortByUrgency((clarificationQueue || []).filter((c) => c && !c.resolved))
    .map((c) => ({ key: `doc:${c.id}`, type: "doc", item: c, total: Math.abs(Number(c.invoice && c.invoice.amount) || 0), count: 1 }));
  const bank = (bankGroups || []).filter(Boolean).map((g) => ({ key: `bank:${g.key}`, type: "bank", g, total: g.total, count: g.count || 1 }));
  return [...docs, ...bank];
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
  if (result.kind === "personal") return "Recording it as money you took out…";
  return "Sending it to our team…";
}
export function bankOutcomeText(result = {}, count = 1) {
  if (result.kind === "account") return BANK_CHAT_COPY.filed(result.name, count);
  if (result.kind === "personal") return BANK_CHAT_COPY.filedPersonal(count);
  return (result.why && BANK_CHAT_COPY.teamWhy[result.why]) || BANK_CHAT_COPY.sentTeam;
}

export const STACK_COPY = {
  title: (n) => (n === 1 ? "What was this for?" : "What were these for?"),
  titleMixed: (n) => (n === 1 ? "One quick question" : "A few quick questions"),   // when a document question is in the stack
  sub: "Just tell us in your own words — a few words is plenty. We'll file it and remember it for next time.",
  meter: ({ answered, total }) => `${answered} of ${total} sorted`,
  filed: ({ dollars, lines }) => (lines ? `${fmtMoney(dollars)} filed · ${lines} transaction${lines === 1 ? "" : "s"}` : ""),
  skip: "Skip for now",
  more: (n) => (n > 0 ? `${n} more after this` : "Last one"),
  doneTitle: "You're all caught up",
  doneSub: ({ answered, dollars }) => `${answered === 1 ? "That one's" : `All ${answered} are`} answered — ${fmtMoney(dollars)} sorted just now. Your numbers below are up to date.`,
  docTitle: (inv = {}) => `${inv.vendor || "A document"}${Number(inv.amount) ? ` · ${fmtMoney(Math.abs(Number(inv.amount)))}` : ""}`,
  doneDismiss: "Done",
  saving: "Saving your answer…",
  finishing: "Saving your answers…",
  didNotSave: "That answer didn't save — nothing was filed. Please answer it again.",
  didNotBook: "That didn't go through — nothing was booked. Please try again.",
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
