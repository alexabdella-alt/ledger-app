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

// What the meter shows: how many are sorted of all there were this visit, and the dollars filed.
// `done` = [{ key, total, count }] (answered this visit); `open` = the groups still waiting.
export function stackMeter(done = [], open = []) {
  const answered = (done || []).length;
  const total = answered + (open || []).length;
  const dollars = (done || []).reduce((s, d) => s + Math.abs(Number(d && d.total) || 0), 0);
  const lines = (done || []).reduce((s, d) => s + (Number(d && d.count) || 1), 0);
  return { answered, total, lines, dollars, pct: total ? Math.round((answered / total) * 100) : 0 };
}

// "Synced just now" / "Synced 12 minutes ago" / "Synced 3 hours ago" / "Synced yesterday" / "Synced Nov 27".
export function syncedAgo(iso, now = Date.now()) {
  if (!iso) return "Not synced yet";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "Not synced yet";
  const mins = Math.max(0, Math.round((now - t) / 60000));
  if (mins < 2) return "Synced just now";
  if (mins < 60) return `Synced ${mins} minutes ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `Synced ${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  if (hrs < 48) return "Synced yesterday";
  return `Synced ${new Date(t).toLocaleDateString([], { month: "short", day: "numeric" })}`;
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

export const STACK_COPY = {
  title: (n) => (n === 1 ? "What was this for?" : "What were these for?"),
  sub: "Just tell us in your own words — a few words is plenty. We'll file it and remember it for next time.",
  meter: ({ answered, total }) => `${answered} of ${total} sorted`,
  filed: ({ dollars, lines }) => (lines ? `${fmtMoney(dollars)} filed · ${lines} transaction${lines === 1 ? "" : "s"}` : ""),
  skip: "Skip for now",
  more: (n) => (n > 0 ? `${n} more after this` : "Last one"),
  doneTitle: "You're all caught up",
  doneSub: ({ lines, dollars }) => `Every bank transaction is sorted — ${lines} filed (${fmtMoney(dollars)}) just now. Your numbers below are up to date.`,
  doneDismiss: "Done",
};

export const HOME_SYNC_COPY = {
  title: "Your banks and cards",
  connectTitle: "Connect your bank and cards",
  connectSub: "New transactions come in by themselves — no statements to upload. Read-only: nothing can move money, and we never see your password.",
  addAnother: "+ Add another bank or card",
  owed: "owed",
};
