// ═════════════════════════════════════════════════════════════════════════════
// ★ C785 — "WHAT WERE THESE FOR?": THE OWNER ANSWERS FIRST, OUR TEAM SECOND (operator, 2026-11-29:
// "Owner first, then team").
//
// A bank connection brings in everyday spending in bulk, and at first the app isn't sure about most
// of it (54 of 72 on the first sandbox company). Sending all of that to our team (C739) spends the
// operator's time on things only the owner knows. So: the lines the app couldn't CATEGORISE
// (`low_confidence` — never a line it couldn't match to a bill, C641's rule) go to the owner first, as
// ONE short list on Home, GROUPED BY VENDOR — six McDonald's charges are one answer — with our best
// guess already picked. Saving books each line under the chosen category against the account it came
// from and saves a rule for the vendor, so it is never asked again. A line the owner leaves for a
// week goes to our team (it was always in the team's queue; after the week it is theirs to finish).
// Pure.
// ═════════════════════════════════════════════════════════════════════════════
import { ownerAnswerableLines } from "./statementQuestions.js";
import { glIsExpense, glIsRevenue } from "./gl.js";

export const OWNER_FIRST_DAYS = 7;
export const PERSONAL_CHOICE = "personal";   // money the owner took out — Owner's Draw, never spending
export const LEAVE_CHOICE = "";              // not sure — leave it for our team

const DAY = 86400000;
const vkey = (s) => String(s || "").toLowerCase().replace(/\d+/g, "").replace(/[^a-z]/g, "");

// Still the owner's to answer? Asked less than a week ago (no date → yes: it was just asked).
export function ownerStillAsked(e, now = Date.now(), days = OWNER_FIRST_DAYS) {
  const t = Date.parse(e && e.created_at || "");
  return !Number.isFinite(t) || now - t < days * DAY;
}
export function ownerAskedUntil(e, days = OWNER_FIRST_DAYS) {
  const t = Date.parse(e && e.created_at || "");
  return Number.isFinite(t) ? new Date(t + days * DAY) : null;
}

// The lines to ask the owner about, grouped by vendor, money direction and account; newest group first.
// Each: { key, vendor, moneyIn, accountId, lines, total, count, first, last, guess }.
export function ownerLineGroups(exceptions = [], { now = Date.now(), chart = [] } = {}) {
  const groups = new Map();
  for (const e of ownerAnswerableLines(exceptions)) {
    if (!ownerStillAsked(e, now)) continue;
    const amt = Number(e.amount) || 0;
    if (!amt) continue;
    const moneyIn = amt > 0;
    const vendor = e.vendor || e.description || "Bank transaction";
    const key = `${vkey(vendor) || vendor}|${moneyIn ? "in" : "out"}|${e.bank_account_id ?? ""}`;
    if (!groups.has(key)) groups.set(key, { key, vendor, moneyIn, accountId: e.bank_account_id ?? null, lines: [] });
    groups.get(key).lines.push(e);
  }
  const fits = (code, moneyIn) => (moneyIn ? glIsRevenue : glIsExpense)(String(code || ""));
  const inChart = (code) => (chart || []).some((a) => String(a.code) === String(code));
  return [...groups.values()].map((g) => {
    const dates = g.lines.map((l) => String(l.date || "")).filter(Boolean).sort();
    // the guess most of its lines share, if it is a real category of the right kind (never the "couldn't tell" bucket)
    const votes = new Map();
    for (const l of g.lines) if (l.ai_gl_code && fits(l.ai_gl_code, g.moneyIn) && inChart(l.ai_gl_code) && !/^71[05]0$/.test(String(l.ai_gl_code))) votes.set(String(l.ai_gl_code), (votes.get(String(l.ai_gl_code)) || 0) + 1);
    const guess = [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    return { ...g, count: g.lines.length, total: Math.round(g.lines.reduce((s, l) => s + Math.abs(Number(l.amount) || 0), 0) * 100) / 100, first: dates[0] || null, last: dates[dates.length - 1] || null, guess };
  }).sort((a, b) => String(b.last).localeCompare(String(a.last)));
}

// The categories a group can go to: spending categories for money out (plus "personal"), income for money in.
export function categoryChoices(chart = [], moneyIn = false) {
  return (chart || []).filter((a) => a && a.code && (moneyIn ? glIsRevenue : glIsExpense)(String(a.code)) && a.active !== false)
    .map((a) => ({ code: String(a.code), name: a.name }));
}

// What saving writes: per line, the entry to book; per vendor, the rule. `answers`: key → code |
// PERSONAL_CHOICE | LEAVE_CHOICE. Personal needs the Owner's Draw account; without it the group waits.
export function ownerLinePlan(groups = [], answers = {}, { chart = [], drawAccount = null } = {}) {
  const name = (code) => (chart || []).find((a) => String(a.code) === String(code))?.name || null;
  const book = [], rules = [];
  let left = 0;
  for (const g of groups || []) {
    const a = Object.prototype.hasOwnProperty.call(answers, g.key) ? answers[g.key] : (g.guess || LEAVE_CHOICE);
    let code = null, nm = null;
    if (a === PERSONAL_CHOICE && !g.moneyIn && drawAccount) { code = String(drawAccount.code); nm = drawAccount.name; }
    else if (a && a !== PERSONAL_CHOICE && name(a)) { code = String(a); nm = name(a); }
    if (!code) { left += g.count; continue; }
    for (const l of g.lines) book.push({ line: l, group: g, gl_code: code, gl_name: nm });
    rules.push({ vendor: g.vendor, gl_code: code, gl_name: nm });
  }
  return { book, rules, booked: book.length, left };
}

export const OWNER_LINES_COPY = {
  title: (n) => `What ${n === 1 ? "was this" : "were these"} for?`,
  sub: "From your bank. We've picked our best guess for each — change any that are wrong, then save. We'll remember each one, so you're only asked once.",
  leave: "Not sure — leave it for our team",
  personal: "Personal (money I took out)",
  choose: "Choose…",
  save: (n) => (n ? `Save — add ${n} to your books` : "Save"),
  after: (date) => `Anything you leave goes to our team${date ? ` after ${date}` : " in a week"}.`,
  done: (n, left) => `Added ${n} to your books${left ? ` · ${left} left for our team` : ""}. We'll remember these.`,
  waitingOnOwner: (date) => `Asked the owner — theirs to answer${date ? ` until ${date}` : ""}`,
};
