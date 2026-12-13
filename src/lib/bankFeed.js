// ═════════════════════════════════════════════════════════════════════════════
// C782 — BANK AND CARD CONNECTIONS: THE APP'S PURE PART.
//
// What the bank sends is turned into exactly what an uploaded statement becomes — dated lines with a
// signed amount (+ in, − out) — and handed to the SAME path (`handleBankFile` with `feed`): categorise,
// rules, "Were these personal?", matching against open bills and invoices, the never-twice check, the
// statement record. There is no second booking path to keep in step.
//
// ★ NEVER TWICE, TWO WAYS. Each line the bank sends is stored once (unique provider id, migration 104)
// and handed over once (`status` new → handed). A connection and an uploaded statement can still cover
// the same days; the existing date | amount | direction check marks those lines already booked.
// ═════════════════════════════════════════════════════════════════════════════
import { isBeforeCutoff } from "./openingBalances.js";
import { unsortedSplit } from "./unsorted.js";   // C823

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
import { bankCategoryLabel } from "./bankCategories.js";
import { ymdLocal, fmtDate, fmtMoney } from "./format.js";   // C829; C840
const digits = (s) => String(s || "").replace(/\D/g, "");

// The company account a bank account should feed: one already set up with the same last four digits
// and the same kind (a card to a card, a bank account to a bank account). Null → create one.
export function matchBankAccount(feedAcct = {}, bankAccounts = []) {
  const mask = digits(feedAcct.mask);
  if (!mask) return null;
  const isCard = feedAcct.kind === "credit_card";
  return (bankAccounts || []).find((b) => b && b.id && b.id !== "default" && digits(b.last4) === mask && (b.type === "credit_card") === isCard) || null;
}

// The name a new company account gets: "Chase Checking ••1234".
export function feedAccountName(feedAcct = {}, institution = "") {
  const base = String(feedAcct.name || "Account").trim();
  const inst = String(institution || "").trim();
  const named = inst && !base.toLowerCase().includes(inst.toLowerCase()) ? `${inst} ${base}` : base;
  return feedAcct.mask ? `${named} ••${feedAcct.mask}` : named;
}

// The 'new' lines, grouped into one batch per company account, oldest first. A line from a bank account
// nobody has linked yet waits; a line dated before the books' start (cutoff) is skipped — the starting
// balance already covers it. Returns { groups, skipIds }.
export function feedGroups({ lines = [], connections = [], cutoffDate = null } = {}) {
  const byFeedAcct = new Map();
  for (const c of connections || []) {
    if (!c || c.status === "disconnected") continue;
    for (const a of c.accounts || []) if (a && a.bank_account_id && a.kind) byFeedAcct.set(`${c.id}|${a.feed_account_id}`, { connection: c, account: a });
  }
  const groups = new Map(), skipIds = [];
  for (const l of lines || []) {
    if (!l || l.status !== "new") continue;
    const hit = byFeedAcct.get(`${l.connection_id}|${l.feed_account_id}`);
    if (!hit) continue;
    if (cutoffDate && isBeforeCutoff(l.date, cutoffDate)) { skipIds.push(l.id); continue; }
    if (hit.account.from_date && String(l.date) < String(hit.account.from_date)) { skipIds.push(l.id); continue; }   // C818 — before where this connection begins
    const key = String(hit.account.bank_account_id);
    if (!groups.has(key)) groups.set(key, { bankAccountId: key, connectionId: hit.connection.id, institution: hit.connection.institution_name || "", feedAccount: hit.account, lines: [] });
    groups.get(key).lines.push(l);
  }
  for (const g of groups.values()) g.lines.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.feed_txn_id).localeCompare(String(b.feed_txn_id)));
  return { groups: [...groups.values()], skipIds };
}

// The lines in the shape the statement reader produces.
export function feedRawTxns(lines = []) {
  return (lines || []).map((l) => {
    const amount = round2(l.amount);
    return { date: String(l.date), description: l.description || l.merchant || "Bank transaction", amount, type: amount < 0 ? "debit" : "credit", balance: null, feed_txn_id: l.feed_txn_id,
      bank_category: l.category_detailed || null, bank_category_confidence: l.category_confidence || null,   // C789
      ...bankHintFields(l) };   // C798
  });
}
// ★ C798 — what the bank knows beyond the name, as plain fields the categoriser reads (TRANSACTIONS JSON) and the
// app's own checks use: the bank's cleaned merchant name, its category in words with how sure it is, who was paid
// and what kind of party that is, their website, online vs in store, and the bank's original wording.
export function bankHintFields(l = {}) {
  const h = (l && l.hints) || {};
  const label = bankCategoryLabel(l.category_detailed);
  const out = {
    merchant: l.merchant || null,
    bank_says: label ? `${label}${l.category_confidence ? ` (${String(l.category_confidence).toLowerCase().replace(/_/g, " ")} confidence)` : ""}` : null,
    counterparty: h.counterparty || null,
    counterparty_type: h.counterparty_type || null,
    website: h.website || null,
    channel: h.channel || null,
    original_description: h.original || null,
    check_number: h.check || null,
  };
  for (const k of Object.keys(out)) if (out[k] == null) delete out[k];
  if (l.hints) out.bank_hints = l.hints;
  return out;
}

// The starting balance the FIRST batch from a bank account implies: today's balance less everything in
// the batch. Only for a bank account (a card's "balance" is what is owed — set by hand), only the first
// time, and only as a PROPOSAL the owner confirms (the statement path never books an opening silently).
export function feedOpening(group = {}) {
  const a = group.feedAccount || {};
  if (a.kind === "credit_card" || a.opening_given || a.current == null) return null;
  const sum = (group.lines || []).reduce((s, l) => s + (Number(l.amount) || 0), 0);
  return round2(Number(a.current) - sum);
}

// ★★ C815 — A BIG FIRST PULL IS TAKEN IN A PIECE AT A TIME. The first real card's 297 lines went in as ONE piece: four
// minutes of AI work in the browser, all-or-nothing, so a laptop going to sleep at minute three threw it all away and
// every retry started from zero (four tries overnight, none finished). Now an account's lines go in pieces of about 40
// — each one taken in and marked as taken before the next — so an interruption costs at most one piece and the next
// try carries on. A piece never splits a DATE: the never-twice check (date · amount · direction) would read a line
// on the same day as one booked in the previous piece as already in the books.
export const FEED_PIECE = 40;
export function feedPieces(lines = [], size = FEED_PIECE) {
  const out = [];
  let cur = [];
  for (const l of lines || []) {
    if (cur.length >= size && String(cur[cur.length - 1].date) !== String(l.date)) { out.push(cur); cur = []; }
    cur.push(l);
  }
  if (cur.length) out.push(cur);
  return out;
}

// A CSV of exactly what the bank sent — stored in Documents as the record behind the entries.
const csvCell = (v) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function feedCsv(rawTxns = []) {
  return ["Date,Description,Amount", ...(rawTxns || []).map((t) => [t.date, t.description, round2(t.amount).toFixed(2)].map(csvCell).join(","))].join("\n");
}
export function feedFileName(group = {}) {
  const ls = group.lines || [];
  const from = ls.length ? ls[0].date : "", to = ls.length ? ls[ls.length - 1].date : "";
  const who = feedAccountName(group.feedAccount, group.institution).replace(/[\\/:*?"<>|]/g, "");
  return `${who} — bank connection ${from}${to && to !== from ? ` to ${to}` : ""}.csv`;
}

// Sync again? Not more than every few hours on its own (the owner can always tap "Sync now").
// ★ C810 — except in a connection's first day: a bank can take hours to send its older history, so a new
// connection is checked again every half hour (whenever Shadow is opened) until it is a day old.
export const AUTO_SYNC_HOURS = 6;
export const NEW_CONNECTION_HOURS = 24;
export const NEW_CONNECTION_SYNC_MINUTES = 30;
export function syncDue(connections = [], now = Date.now(), hours = AUTO_SYNC_HOURS) {
  return (connections || []).some((c) => {
    if (!c || c.status !== "active") return false;
    if (!c.last_synced_at) return true;
    const since = now - Date.parse(c.last_synced_at);
    const young = c.created_at && now - Date.parse(c.created_at) < NEW_CONNECTION_HOURS * 3600000;
    return since >= (young ? NEW_CONNECTION_SYNC_MINUTES * 60000 : hours * 3600000);
  });
}

// ═════════════════════════════════════════════════════════════════════════════
// ★★ C810 — WHAT THE SYNC IS DOING, ON SCREEN (operator, 2026-12-01: "we should maybe put a progress bar or something
// if that is even possible?" — after connecting a real card showed its balance and no transactions). Plaid sends the
// balance at once and the transactions when the bank is ready, which on a new connection can be minutes. So:
//   · ★ C814: the count moves while the AI works out what each charge is (per batch of 80) — it used to move only
//     when a whole account finished, so one card's 297 lines sat at "0 of 297" and then jumped.
//   · right after connecting, Shadow keeps asking every 20 seconds for up to 10 minutes (it used to ask twice, at
//     2 and 30 seconds, then not again for 6 hours) and shows the steps: connected ✓ → waiting for the bank →
//     adding them to your books (a real count: "60 of 142") → sorting → done;
//   · a "Sync now" shows the same stages on one line, with the bar.
// A bank gives no percentage while it prepares, so that step says "usually 1–5 minutes" instead of faking one.
// ═════════════════════════════════════════════════════════════════════════════
export const FIRST_PULL_EVERY_MS = 20000;
export const FIRST_PULL_FOR_MS = 10 * 60000;
// After one check of the first pull: keep going, done (something came in), or stop waiting (it's been 10 minutes).
export function firstPullNext({ startedAt, now = Date.now(), received = 0 }) {
  if (received > 0) return "done";
  if (now - startedAt >= FIRST_PULL_FOR_MS) return "timeout";
  return "again";
}

export const SYNC_PROGRESS_COPY = {
  connected: (inst) => `Connected to ${inst || "your bank"}`,
  waiting: (inst) => `Waiting for ${inst || "your bank"} to send your transactions`,
  waitingNote: "The first time, banks usually take 1–5 minutes. You can keep using Shadow — they'll come in by themselves.",
  read: "Working out what each charge is",
  bring: "Adding them to your books",
  sort: "Final checks",
  asking: (inst) => `Asking ${inst || "your bank"} for anything new…`,
  reading: (done, total) => `Working out what each charge is — ${done} of ${total}…`,
  bringing: (done, total) => (total ? `Adding ${done} of ${total} to your books…` : "Adding them to your books…"),
  sorting: "Final checks…",
  count: (done, total) => `${done} of ${total}`,
  done: (n) => `Done — ${n} transaction${n === 1 ? "" : "s"} in.`,
  doneNote: "Your bank can keep sending older history for a few hours; it comes in by itself whenever you open Shadow, or tap Sync now.",
  timeout: (inst) => `Nothing from ${inst || "your bank"} yet.`,
  timeoutNote: "The first time, some banks take a few hours. Shadow checks again whenever you open it — or tap Sync now later.",
  dismiss: "Got it",
};

const pct = (done, total) => (total > 0 ? Math.max(0, Math.min(100, Math.round((done / total) * 100))) : null);

// progress = { first, institution, stage: "waiting"|"ask"|"bring"|"sort"|"done"|"timeout", done, total, received }
// → what to draw: the steps (first pull), the one line (a Sync now), the bar (a % or null = still working, no %),
//   and the closing message.
export function syncProgressView(progress) {
  if (!progress || !progress.stage) return null;
  const { first, institution, stage, done = 0, total = 0, received = 0 } = progress;
  const C = SYNC_PROGRESS_COPY;
  const finished = stage === "done" || stage === "timeout";
  const bar = finished ? null : { pct: stage === "read" || (stage === "bring" && total) ? pct(done, total) : null };
  const final = stage === "done" ? { tone: "ok", title: C.done(received), note: first ? C.doneNote : null }
    : stage === "timeout" ? { tone: "wait", title: C.timeout(institution), note: C.timeoutNote } : null;
  if (!first) {
    const line = stage === "read" ? C.reading(done, total) : stage === "bring" ? C.bringing(done, total) : stage === "sort" ? C.sorting : C.asking(institution);
    return { kind: "line", line, bar, final };
  }
  const order = ["waiting", "read", "bring", "sort"];
  const at = finished ? (stage === "done" ? 4 : 0) : Math.max(0, order.indexOf(stage === "ask" ? "waiting" : stage));
  const stateOf = (i) => (i < at ? "done" : i === at && !finished ? "active" : stage === "timeout" && i === 0 ? "waiting" : "todo");
  const steps = [
    { key: "connected", label: C.connected(institution), state: "done" },
    { key: "waiting", label: C.waiting(institution), state: stateOf(0), note: stateOf(0) === "active" ? C.waitingNote : null },
    { key: "read", label: C.read, state: stateOf(1), detail: stage === "read" && total ? C.count(done, total) : null },
    { key: "bring", label: C.bring, state: stateOf(2) },
    { key: "sort", label: C.sort, state: stateOf(3) },
  ];
  return { kind: "steps", steps, bar, final };
}

// ★ C784 — a connection that is on (not disconnected) and feeds at least one company account.
export function hasLiveBankConnection(connections = []) {
  return (connections || []).some((c) => c && c.status !== "disconnected" && (c.accounts || []).some((a) => a && a.kind && a.bank_account_id));
}

// ★ C784 — the company accounts a live connection feeds, as bank_account ids (the books' coverage
// treats each as continuously covered: a connection is a statement that never ends).
export function connectedAccountIds(connections = []) {
  const out = new Set();
  for (const c of connections || []) if (c && c.status !== "disconnected") for (const a of c.accounts || []) if (a && a.kind && a.bank_account_id) out.add(String(a.bank_account_id));
  return out;
}

// ★ C798 — the company accounts fed by a connection that is working and synced in the last few days: the sync is
// their bank match (no statement to ask for).
export function freshlySyncedAccountIds(connections = [], now = Date.now(), days = 3) {
  const out = new Set();
  for (const c of connections || []) {
    if (!c || c.status !== "active" || !c.last_synced_at || now - Date.parse(c.last_synced_at) > days * 86400000) continue;
    for (const a of c.accounts || []) if (a && a.kind && a.bank_account_id) out.add(String(a.bank_account_id));
  }
  return out;
}

// ★ C784 — "what your bank says", for Home: each connected account's balance as the bank last reported
// it. A card's balance is what is owed. Read from the connection (refreshed on every sync), never typed.
export function bankSaysLines(connections = [], bankAccounts = []) {
  const name = (a) => (bankAccounts || []).find((b) => String(b.id) === String(a.bank_account_id))?.name || `${a.name || "Account"}${a.mask ? ` ••${a.mask}` : ""}`;
  const out = [];
  for (const c of connections || []) {
    if (!c || c.status === "disconnected") continue;
    for (const a of c.accounts || []) {
      if (!a || !a.kind || a.current == null) continue;
      out.push({ key: `${c.id}|${a.feed_account_id}`, name: name(a), amount: Number(a.current), owed: a.kind === "credit_card", asOf: a.balance_at || c.last_synced_at || null, needsReauth: c.status === "needs_reauth" });
    }
  }
  return out;
}

// ★★ C796 — THE STARTING BALANCE OF A CONNECTED ACCOUNT, FROM THE BANK (operator: "confirm starting balances is
// still appearing — should that really be the case when we have the bank synced?"). The bank says what the account
// holds TODAY and sends every transaction since the start; so the starting balance is today's balance less everything
// that came in, plus everything that went out (lines are stored money-in positive). For a card the bank's balance is
// what is OWED, so the sign turns: owed at the start = owed today + money in (payments) - money out (charges).
// Read from the stored lines (handed or still waiting — booked or not), so it is right whatever is still being
// answered. Waits while lines are still being taken in, or while a fed account has no balance yet.
// -> { asOf, balances {gl_code: amount}, accounts:[{ name, amount, owed }] } | null.
//
// ★★★ C811 — AND IT WAITS FOR THE HISTORY. The first real connection (U.S. Bank, 2026-12-01) set the start date to
// TODAY 0.3 s after connecting — before the first sync had asked the bank for anything — so the 297 transactions that
// arrived a moment later were all "before the start" and set aside. With no start date chosen yet, an account that
// has sent no lines is only taken as genuinely empty once it has been synced AND the connection is a day old.
export const BANK_OPENING_WAIT_HOURS = 24;
export function bankOpeningPlan({ connections = [], lines = [], bankAccounts = [], cutoffDate = null, today = null, now = Date.now() } = {}) {
  const fed = [];
  for (const c of connections || []) {
    if (!c || c.status === "disconnected") continue;
    for (const a of c.accounts || []) if (a && a.kind && a.bank_account_id) fed.push({ c, a });
  }
  if (!fed.length || fed.some((x) => x.a.current == null)) return null;
  if ((lines || []).some((l) => l && l.status === "new")) return null;   // still being taken in
  // C817 — with a start date chosen too: the owner can now pick one BEFORE connecting, and the balance at that date
  // still needs the lines since it, which haven't arrived yet
  for (const x of fed) {
    const sent = (lines || []).some((l) => l && l.connection_id === x.c.id && String(l.feed_account_id) === String(x.a.feed_account_id));
    const young = !x.c.created_at || now - Date.parse(x.c.created_at) < BANK_OPENING_WAIT_HOURS * 3600000;
    if (!sent && (!x.c.last_synced_at || young)) return null;   // the bank may not have sent its history yet
  }
  const of = (x) => (lines || []).filter((l) => l && l.connection_id === x.c.id && String(l.feed_account_id) === String(x.a.feed_account_id)
    && (l.status === "handed" || l.status === "new") && (!cutoffDate || String(l.date) >= String(cutoffDate)));
  const dates = fed.flatMap((x) => of(x).map((l) => String(l.date))).sort();
  const asOf = cutoffDate || dates[0] || today;
  if (!asOf) return null;
  const balances = {}, accounts = [];
  for (const x of fed) {
    const ba = (bankAccounts || []).find((b) => String(b.id) === String(x.a.bank_account_id));
    if (!ba || !ba.gl_code) continue;
    const moved = of(x).reduce((s, l) => s + (Number(l.amount) || 0), 0);
    const owed = x.a.kind === "credit_card";
    const amount = round2(owed ? Number(x.a.current) + moved : Number(x.a.current) - moved);
    balances[String(ba.gl_code)] = round2((balances[String(ba.gl_code)] || 0) + amount);
    accounts.push({ name: feedAccountName(x.a, x.c.institution_name), amount, owed });
  }
  return accounts.length ? { asOf, balances, accounts } : null;
}
const fmtAmt = (n) => `${n < 0 ? "-" : ""}$${Math.abs(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// ★★ C811 — REPAIR: a start date the BANK chose (the race above) that left the bank's own history set aside.
// Only when (1) the audit trail says the current start date came from the bank, (2) lines dated before it were set
// aside, and (3) nothing but the starting entry is in the books — a company with real activity is left for a person.
// Moves the start back to the earliest set-aside line and recomputes the starting balances from all of them.
// -> { asOf, balances, accounts, lineIds } | null.
export function bankOpeningRepairPlan({ connections = [], skipped = [], bankAccounts = [], cutoffDate = null, bankSetCutoff = null, ownerChoseCutoff = null, entries = [] } = {}) {
  if (!cutoffDate || !bankSetCutoff || String(bankSetCutoff) !== String(cutoffDate)) return null;
  if (ownerChoseCutoff && String(ownerChoseCutoff) === String(cutoffDate)) return null;   // C817 — "Bring in from…" was the owner's choice
  const live = (e) => e && e.status !== "voided" && e.status !== "deleted" && !e.deleted_at;
  if ((entries || []).some((e) => live(e) && e.source !== "opening_balance")) return null;
  const fedKeys = new Set();
  for (const c of connections || []) if (c && c.status !== "disconnected") for (const a of c.accounts || []) if (a && a.kind && a.bank_account_id) fedKeys.add(`${c.id}|${a.feed_account_id}`);
  const mine = (skipped || []).filter((l) => l && l.status === "skipped" && String(l.date) < String(cutoffDate) && fedKeys.has(`${l.connection_id}|${l.feed_account_id}`));
  if (!mine.length) return null;
  const plan = bankOpeningPlan({ connections, lines: mine.map((l) => ({ ...l, status: "handed" })), bankAccounts, cutoffDate: null });
  if (!plan) return null;
  return { ...plan, lineIds: mine.map((l) => l.id) };
}

// ═════════════════════════════════════════════════════════════════════════════
// ★★ C817 — "BRING IN TRANSACTIONS FROM…" (operator, 2026-12-01: "Is there any way to choose which months sync in for
// the first sync?" → "yes build the from-when choice"). Before the first connection — while the books have no start
// date yet — the owner picks how far back: the start of this year, the last 3 or 6 months, or everything the bank
// will send. That date becomes the books' start date (anything earlier is set aside), and the connection asks the bank
// for that much history. Only choices the bank-feed service can reach are offered (`maxDays` from its status; 180
// before C817's redeploy). Pure.
// ═════════════════════════════════════════════════════════════════════════════
export const BANK_DAYS_DEFAULT = 180;
const pad2 = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;   // d is a UTC calendar day, built from one
const parseDay = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const nice = (s) => { const d = parseDay(s); return d ? `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}` : ""; };
export const daysSince = (from, today) => { const a = parseDay(from), b = parseDay(today); return a && b ? Math.round((b - a) / 86400000) : null; };
// → [{ key, label, from }] — earliest last; the default first.
// ★ C818 — with books already started (`floor` = the start date) only dates on or after it are offered, beginning with
// the start date itself; with QuickBooks history in the books (`qboThrough` = its last date) the first and default
// choice is the day after it, so the bank picks up exactly where QuickBooks stops.
export function fromChoices(today, maxDays = BANK_DAYS_DEFAULT, { floor = null, qboThrough = null } = {}) {
  const t = parseDay(today);
  if (!t) return [];
  const dayAfter = (s) => { const d = parseDay(s); return d ? ymd(new Date(d.getTime() + 86400000)) : null; };
  const monthStart = (back) => ymd(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - back, 1)));
  const all = ymd(new Date(t.getTime() - Number(maxDays) * 86400000));
  const raw = [
    ...(qboThrough && dayAfter(qboThrough) ? [{ key: "qbo", from: dayAfter(qboThrough), label: "Where your QuickBooks history ends" }] : []),
    ...(floor ? [{ key: "start", from: String(floor).slice(0, 10), label: "Since your books start" }] : []),
    { key: "year", from: `${t.getUTCFullYear()}-01-01`, label: `The start of ${t.getUTCFullYear()}` },
    { key: "m6", from: monthStart(5), label: "The last 6 months" },
    { key: "m3", from: monthStart(2), label: "The last 3 months" },
    { key: "all", from: all, label: `Everything your bank will send (about ${Math.round(Number(maxDays) / 30.4)} months)` },
    // ★ C818 — "only bring in the current month or even just future months": for someone whose history is already
    // somewhere else (QuickBooks, an accountant's books) and who wants the bank only from now on
    { key: "month", from: monthStart(0), label: "Just this month" },
    { key: "today", from: ymd(t), label: "Only new ones, from today on" },
  ];
  const seen = new Set(), out = [];
  for (const c of raw) {
    const d = daysSince(c.from, today);
    if (d == null || d < 0 || d > Number(maxDays) || seen.has(c.from)) continue;
    if (floor && c.from < String(floor).slice(0, 10)) continue;   // never before the books' start date
    seen.add(c.from); out.push({ ...c, label: `${c.label} — from ${nice(c.from)}` });
  }
  return out;
}
// How many days of history to ask the bank for: back to the date, a week's margin, within what the service allows.
export function daysToRequest(from, today, maxDays = BANK_DAYS_DEFAULT) {
  const d = daysSince(from, today);
  if (d == null) return null;
  return Math.min(Number(maxDays), Math.max(30, d + 7));
}
// The last day of QuickBooks history in the books (live imported rows), or null.
export function qboThroughDate(entries = []) {
  let last = null;
  for (const e of entries || []) if (e && e.source === "qbo_import" && !e.deleted_at && e.status !== "voided" && e.date && (!last || String(e.date) > last)) last = String(e.date).slice(0, 10);
  return last;
}
export const FROM_COPY = {
  title: "Bring in transactions from",
  qboNote: (d) => `Your QuickBooks history runs to ${d}. Starting the day after means nothing is brought in twice.`,
  sub: "Anything earlier stays out of your books. Most people start at the beginning of the year, so the year's taxes are complete.",
};
// Kept between "Connect" and the bank's own sign-in page (a phone's big-bank sign-in reloads the page — C807), as
// "companyId|date|time" — for this company, within the hour.
export const BANK_FROM_KEY = "sc.bankFrom";
export const keepFrom = (companyId, from, now = Date.now()) => `${companyId}|${from}|${now}`;
export function storedFrom(raw, companyId, now = Date.now()) {
  const [cid, from, at] = String(raw || "").split("|");
  return cid && cid === String(companyId) && /^\d{4}-\d{2}-\d{2}$/.test(from || "") && now - Number(at) < 3600000 ? from : null;
}

export const BANK_OPENING_COPY = {
  redone: (n, asOf) => `We moved your start date back to ${asOf} so your bank's history counts — ${n} transaction${n === 1 ? " is" : "s are"} coming into your books now.`,
  set: (accounts = []) => `Starting balances set from your bank — ${accounts.map((a) => `${a.name}: ${fmtAmt(a.amount)}${a.owed ? " owed" : ""}`).join(", ")}.`,
};

// ★ C795 — the balance each company account's bank reported, for accounts a live connection feeds:
// bank_account_id → { amount, institution, owed }. Settings shows it (read-only) instead of a typed balance.
export function connectedBalances(connections = []) {
  const out = new Map();
  for (const c of connections || []) {
    if (!c || c.status === "disconnected") continue;
    for (const a of c.accounts || []) {
      if (!a || !a.kind || !a.bank_account_id || a.current == null) continue;
      out.set(String(a.bank_account_id), { amount: Number(a.current), institution: c.institution_name || "your bank", owed: a.kind === "credit_card" });
    }
  }
  return out;
}
// The company's accounts with the bank's own balance in place of a typed one, where a connection feeds them.
export function withBankBalances(bankAccounts = [], connections = []) {
  const live = connectedBalances(connections);
  return (bankAccounts || []).map((b) => (b && live.has(String(b.id)) ? { ...b, current_balance: live.get(String(b.id)).amount } : b));
}

// ★ C795 — the Home bank card, grouped by bank: each connection (its bank's name, status, last sync)
// with the accounts it brings in, balances as the bank last reported them (a card's is what is owed).
export function homeBankGroups(connections = []) {
  const out = [];
  for (const c of connections || []) {
    if (!c || c.status === "disconnected") continue;
    const accounts = (c.accounts || []).filter((a) => a && a.kind).map((a) => ({
      key: `${c.id}|${a.feed_account_id}`, name: a.name || "Account", mask: a.mask || null, kind: a.kind, bankAccountId: a.bank_account_id ? String(a.bank_account_id) : null,
      amount: a.current == null ? null : Number(a.current), owed: a.kind === "credit_card",
    }));
    out.push({ id: c.id, institution: c.institution_name || "Your bank", status: c.status, lastSynced: c.last_synced_at || null, accounts });
  }
  return out;
}

// ★ C784 — what came in, per connection, so the owner can see a sync worked: received from the bank,
// and how many of those are still waiting for a look (the statement exceptions for its accounts).
export function feedLineCounts(lines = [], exceptions = [], connections = []) {
  const out = {};
  for (const c of connections || []) {
    if (!c) continue;
    const mine = (lines || []).filter((l) => l && l.connection_id === c.id && (l.status === "handed" || l.status === "new"));
    const accts = new Set((c.accounts || []).map((a) => a && a.bank_account_id).filter(Boolean).map(String));
    const waiting = (exceptions || []).filter((e) => e && e.kind === "line" && accts.has(String(e.bank_account_id))).length;
    const dates = mine.map((l) => String(l.date)).sort();
    out[c.id] = { received: mine.length, waiting, since: dates[0] || null };
  }
  return out;
}

export const BANK_FEED_COPY = {
  title: "Connected banks and cards",
  sub: "Connect once and new transactions come in by themselves every day — no statements to upload. It's read-only: we can see transactions and balances, and nothing can move money. You sign in to your bank in Plaid's own window; we never see your password.",
  connect: "Connect a bank or card",
  connecting: "Connecting…",
  oauthLost: "Your bank sent you back, but we couldn't pick up where you left off — tap \"Connect a bank or card\" to try again.",   // C807
  syncNow: "Sync now",
  syncing: "Syncing…",
  reconnect: "Sign in again",
  disconnect: "Disconnect",
  disconnectConfirm: (inst) => `Disconnect ${inst || "this bank"}? New transactions stop coming in. Everything already in your books stays.`,
  lastSynced: (when) => (when ? `Last synced ${when}` : "Not synced yet"),
  needsReauth: (inst) => `${inst || "Your bank"} needs you to sign in again before new transactions can come in.`,
  homeReauth: (inst) => `Your ${inst || "bank"} connection needs you to sign in again`,
  connected: (inst, n) => `Connected ${inst || "your bank"} — ${n} account${n === 1 ? "" : "s"}. New transactions will come in by themselves.`,
  removedAfter: (n) => `Your bank took back ${n} transaction${n === 1 ? "" : "s"} that ${n === 1 ? "is" : "are"} already in your books — have a look in Transactions.`,
  viewOnly: "Only the owner or an admin can connect or disconnect a bank.",
  bankSays: "What your bank says",
  counts: ({ received, waiting, since }, fmtSince = (d) => d) => `${received} transaction${received === 1 ? "" : "s"} received${since ? ` since ${fmtSince(since)}` : ""}${waiting ? ` · ${waiting} waiting for a look` : " · all in your books"}`,
};

// ═════════════════════════════════════════════════════════════════════════════
// ★★★ C820 — EVERY CONNECTED ACCOUNT IS CHECKED AGAINST WHAT THE BANK SAYS IT HOLDS (operator, 2026-12-01: "how can we be
// sure that nothing is missed or duplicated during these syncs? I'm worried because there are potentially 2 at times
// (QBO and bank)"). Until now a connection that had synced in the last three days COUNTED as matched (C798) — the
// sync's recency stood in for proof. The proof is arithmetic: the books' balance for the account, plus what the bank
// sent that is still waiting on a question, must equal the balance the bank reports. Money booked twice pushes the
// books past the bank; money missed leaves them short. Either way the figure says so, by how much, and which way.
//   checking/savings: bank = books + (waiting money in − waiting money out)
//   card (what is owed): bank = books − (waiting money in − waiting money out)   [a charge raises what is owed]
// A bank can include charges still PENDING in its balance (posted lines only come through), so a small gap for a few
// days can be that — said in the words, never hidden. No starting balance for the account yet → nothing to compare.
// Pure. → [{ bankAccountId, name, kind, bankSays, books, waiting, expected, diff, status: "match"|"off"|"not_started" }]
// ═════════════════════════════════════════════════════════════════════════════
const r2c = (n) => Math.round((Number(n) || 0) * 100) / 100;
export function bankTieOut({ connections = [], bankAccounts = [], balanceOf = () => 0, hasOpening = () => true, feedLines = [], heldLines = [] } = {}) {
  const out = [];
  for (const c of connections || []) {
    if (!c || c.status === "disconnected") continue;
    for (const a of c.accounts || []) {
      if (!a || !a.kind || !a.bank_account_id || a.current == null) continue;
      const ba = (bankAccounts || []).find((b) => String(b.id) === String(a.bank_account_id));
      if (!ba || !ba.gl_code) continue;
      const owed = a.kind === "credit_card";
      // C823 — a held line already PARKED in the books ("Not sorted yet") is in the balance; only the rest is waiting outside
      const held = (heldLines || []).filter((l) => l && l.kind === "line" && String(l.bank_account_id) === String(ba.id));
      const waitingNet = r2c(
        (feedLines || []).filter((l) => l && l.status === "new" && l.connection_id === c.id && String(l.feed_account_id) === String(a.feed_account_id)).reduce((s, l) => s + (Number(l.amount) || 0), 0)
        + held.filter((l) => !l.parked).reduce((s, l) => s + (Number(l.amount) || 0), 0));
      const split = unsortedSplit(held);   // what still needs sorting, by direction (parked or not)
      const books = r2c(balanceOf(String(ba.gl_code)));
      const bankSays = r2c(a.current);
      const expected = r2c(owed ? books - waitingNet : books + waitingNet);
      const diff = r2c(bankSays - expected);
      const started = hasOpening(String(ba.gl_code));
      // ★★ C829 — WHAT THE MATCH PROVES. The starting balance is worked out from the bank's own history (C796), so a
      // match at the moment of connecting agrees by construction; from then on every new transaction must keep the
      // books equal to the bank's balance. `checkedSince` is that day; `historyFrom` the earliest transaction the bank
      // sent — anything before `checkedSince` came from the bank but has not been checked against a statement.
      const createdMs = Date.parse(c.created_at || "");
      const checkedSince = Number.isFinite(createdMs) ? ymdLocal(new Date(createdMs)) : null;
      const mine = (feedLines || []).filter((l) => l && l.connection_id === c.id && String(l.feed_account_id) === String(a.feed_account_id) && l.status !== "removed" && /^\d{4}-\d{2}-\d{2}$/.test(String(l.date || "")));
      const historyFrom = mine.length ? mine.map((l) => String(l.date)).sort()[0] : null;
      out.push({ bankAccountId: String(ba.id), name: feedAccountName(a, c.institution_name), kind: a.kind, owed, bankSays, books, waiting: waitingNet, expected, diff, checkedSince, historyFrom,
        unsortedIn: split.paymentsIn, unsortedOut: split.chargesOut, unsortedInCount: split.nIn, unsortedOutCount: split.nOut,
        status: !started ? "not_started" : Math.abs(diff) < 0.01 ? "match" : "off" });
    }
  }
  return out;
}
// Which way it's off, in words. For a card, the books owing MORE than the bank means more charges in the books.
export function tieOutLean(t = {}) {
  if (!t || t.status !== "off") return null;
  return t.diff < 0 ? "more" : "less";   // diff = bank − books (with what's waiting): below zero, the books carry more (owed or held)
}
export const TIE_OUT_COPY = {
  // ★ C844 (operator: "make sure it's clear that it's matching the live balances vs … statements") — the two green
  // lines under a card read as a pair: "Live balance: …" (what the bank says now) and "Last monthly statement (date): …"
  match: (t = {}) => `✓ Live balance: ${fmtMoney(t.bankSays)}${t.owed ? " owed" : ""} — matches your books`,
  off: (amt) => `Your books differ from the bank by ${amt}`,
  notStarted: "Set a starting balance to check this against your bank",
  more: "Your books show more than the bank — something may be counted twice. The possible doubles are listed.",
  less: "Your books show less than the bank — something may be missing, or a charge may still be pending at the bank (pending ones come in once they post).",
  doubles: "Possible doubles",
  // ★★ C829 — said under a match, so it claims exactly what is proven: checked against the bank since connecting.
  // ★ C843 (operator: "do we want that on there?") — the earlier caveat ("transactions from … haven't been checked
  // against a statement") is gone: the owner can do nothing with it, it reads as "something may be wrong", and once a
  // card's monthly statement matches it is no longer true. Home drops this line entirely under a statement match.
  checkedSince: ({ checkedSince } = {}) => (checkedSince ? `Checked against your bank since ${fmtDate(checkedSince)}.` : null),
};

// ═════════════════════════════════════════════════════════════════════════════
// ★★★ C840 — EACH CONNECTED CARD AGAINST ITS LAST MONTHLY STATEMENT. The live check above proves the books agree with
// the card's balance TODAY; the card company's statement proves them on a closing date, every month, and covers the
// history from before the card was connected. The arithmetic is the live check's, as of the statement's date:
//   statement (owed) = books owed on that date − (what's still waiting, dated on or before it: money in − money out)
// Statuses: "match" | "off" | "before_books" (the statement closed before the books start — the next one is checked)
// | "not_started" (no starting balance) | "needs_consent" (the owner can allow it, one tap) | "unsupported" (the card
// company doesn't share it). A card with no statement read yet gets no row. Pure.
// ═════════════════════════════════════════════════════════════════════════════
export function cardStatementChecks({ connections = [], bankAccounts = [], balanceAsOf = () => 0, hasOpening = () => true, cutoffDate = null, feedLines = [], heldLines = [] } = {}) {
  const out = [];
  for (const c of connections || []) {
    if (!c || c.status === "disconnected") continue;
    for (const a of c.accounts || []) {
      if (!a || a.kind !== "credit_card" || !a.bank_account_id) continue;
      const ba = (bankAccounts || []).find((b) => String(b.id) === String(a.bank_account_id));
      if (!ba || !ba.gl_code) continue;
      const base = { bankAccountId: String(ba.id), connectionId: c.id, name: feedAccountName(a, c.institution_name) };
      // C842 — not switched on at Plaid; C843 — not_ready: approved, but the card company hasn't sent a statement yet
      if (a.statement_status === "needs_consent" || a.statement_status === "unsupported" || a.statement_status === "not_enabled" || a.statement_status === "not_ready") {
        if (!a.statement_date) { out.push({ ...base, status: a.statement_status }); continue; }
      }
      if (!a.statement_date || a.statement_balance == null) continue;
      const date = String(a.statement_date);
      const statement = r2c(a.statement_balance);
      const row = { ...base, date, statement };
      if (!hasOpening(String(ba.gl_code))) { out.push({ ...row, status: "not_started" }); continue; }
      if (cutoffDate && date < String(cutoffDate)) { out.push({ ...row, status: "before_books" }); continue; }
      const onOrBefore = (l) => /^\d{4}-\d{2}-\d{2}$/.test(String(l.date || "")) && String(l.date) <= date;
      const waiting = r2c(
        (feedLines || []).filter((l) => l && l.status === "new" && l.connection_id === c.id && String(l.feed_account_id) === String(a.feed_account_id) && onOrBefore(l)).reduce((s, l) => s + (Number(l.amount) || 0), 0)
        + (heldLines || []).filter((l) => l && l.kind === "line" && !l.parked && String(l.bank_account_id) === String(ba.id) && onOrBefore(l)).reduce((s, l) => s + (Number(l.amount) || 0), 0));
      const books = r2c(balanceAsOf(String(ba.gl_code), date));
      const expected = r2c(books - waiting);
      const diff = r2c(statement - expected);
      out.push({ ...row, books, waiting, expected, diff, status: Math.abs(diff) < 0.01 ? "match" : "off" });
    }
  }
  return out;
}

// The owner's words for each card's statement check — every figure read from the check (§9).
export const CARD_STATEMENT_COPY = {
  match: (c) => `✓ Last monthly statement (${fmtDate(c.date)}): ${fmtMoney(c.statement)} owed — matches your books`,   // C844
  off: (c) => `Your last statement (${fmtDate(c.date)}) says ${fmtMoney(c.statement)} owed, but your books say ${fmtMoney(c.expected)} on that date — ${fmtMoney(Math.abs(c.diff))} apart. Our team is looking into it.`,
  beforeBooks: (c) => `Your last statement (${fmtDate(c.date)}) closed before your books start — the next one will be checked.`,
  // ★ C843 — a real button, and the sentence says what it costs ("one approval"), not the button's name again
  needsConsent: "Also check this card against its monthly statement — it takes one approval in Plaid's window.",
  allow: "Turn on statement checks",
  unsupported: "This card company doesn't share its monthly statement with us, so this card is checked against its live balance only.",
  // ★ C842 — Plaid refused the permission (not switched on for us yet): said, never a window that can't grant it
  notEnabled: "Statement checks aren't switched on for us at Plaid yet, so this card is checked against its live balance only.",
  tryAgain: "Try again",
  notReady: "Statement checks are on — this card will be checked against its monthly statement once the card company sends it (usually within a day).",   // C843
  refusedNow: "Plaid isn't allowing statement checks for us yet — nothing was changed. This card is still checked against its live balance.",
  closedEarly: "Nothing changed — the Plaid window closed before it finished, so statement checks are still off.",
  reauthClosed: (inst) => `Nothing changed — the window closed before it finished, so ${inst || "your bank"} still needs you to sign in again.`,
};

// ★ C820 — when the books show more than the bank: entries on this account with the same amount within a few days of
// each other — the likeliest doubles (a QuickBooks row and a bank line, or a statement uploaded twice). Newest first.
export function possibleDoubles(entries = [], glCode, { days = 10, max = 6 } = {}) {
  const live = (entries || []).filter((e) => e && !e.deleted_at && e.status !== "voided" && e.status !== "deleted" && !String(e.id).includes("_")
    && e.source !== "opening_balance" && (String(e.secondary_gl_code) === String(glCode) || String(e.gl_code) === String(glCode)));
  const byAmt = new Map();
  for (const e of live) { const k = Math.round(Math.abs(Number(e.amount) || 0) * 100); if (!byAmt.has(k)) byAmt.set(k, []); byAmt.get(k).push(e); }
  const pairs = [];
  for (const list of byAmt.values()) {
    if (list.length < 2) continue;
    list.sort((x, y) => String(x.date).localeCompare(String(y.date)));
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1], b = list[i];
      const gap = Math.abs((Date.parse(b.date) - Date.parse(a.date)) / 86400000);
      if (Number.isFinite(gap) && gap <= days && (a.debit_credit === b.debit_credit)) pairs.push({ a, b, amount: Math.abs(Number(a.amount) || 0), mixed: a.source !== b.source });
    }
  }
  return pairs.sort((x, y) => Number(y.mixed) - Number(x.mixed) || String(y.b.date).localeCompare(String(x.b.date))).slice(0, max);
}

// ★ C820 — the accounts that count as matched to the bank: synced in the last few days AND agreeing with it (was: synced).
export function matchedConnectedIds(connections = [], tieOut = [], now = Date.now()) {
  const ok = new Set((tieOut || []).filter((t) => t && t.status === "match").map((t) => String(t.bankAccountId)));
  return new Set([...freshlySyncedAccountIds(connections, now)].filter((id) => ok.has(String(id))));
}
