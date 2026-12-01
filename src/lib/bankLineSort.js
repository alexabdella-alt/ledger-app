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
// from and saves a rule for the vendor, so it is never asked again.
//
// ★★ C786 — THE OWNER ALWAYS ANSWERS (operator: "they should always have to answer unless it's a product
// misunderstanding or accounting question for me specifically"). No hand-off after a week: a line stays
// the owner's until they answer it — or choose "Not sure — ask our team", which marks it `asked_team`
// and only then puts it in the team's queue. Pure.
// ═════════════════════════════════════════════════════════════════════════════
import { ownerAnswerableLines } from "./statementQuestions.js";
import { glIsExpense, glIsRevenue } from "./gl.js";
import { groupSpecialKind } from "./specialLines.js";

export const PERSONAL_CHOICE = "personal";   // money the owner took out — Owner's Draw, never spending
export const LEAVE_CHOICE = "";              // undecided — stays on the owner's list
export const ASK_TEAM_CHOICE = "team";       // the owner asks our team — the only way a line reaches the team's queue
export const ASKED_TEAM_REASON = "asked_team";

const vkey = (s) => String(s || "").toLowerCase().replace(/\d+/g, "").replace(/[^a-z]/g, "");

// The lines to ask the owner about, grouped by vendor, money direction and account; newest group first.
// Each: { key, vendor, moneyIn, accountId, lines, total, count, first, last, guess }.
export function ownerLineGroups(exceptions = [], { chart = [], cardIds = null } = {}) {
  const groups = new Map();
  for (const e of ownerAnswerableLines(exceptions)) {
    const amt = Number(e.amount) || 0;
    if (!amt) continue;
    const moneyIn = amt > 0;
    const vendor = e.vendor || e.description || "Bank transaction";
    const key = `${vkey(vendor) || vendor}|${moneyIn ? "in" : "out"}|${e.bank_account_id ?? ""}`;
    if (!groups.has(key)) groups.set(key, { key, vendor, moneyIn, accountId: e.bank_account_id ?? null, onCard: !!(cardIds && e.bank_account_id != null && cardIds.has(String(e.bank_account_id))), lines: [] });   // C822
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
    const cats = new Map(); for (const l of g.lines) if (l.bank_category) cats.set(String(l.bank_category), (cats.get(String(l.bank_category)) || 0) + 1);
    const bankCategory = [...cats.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;   // C789 — what the bank calls it
    return { ...g, bankCategory, special: groupSpecialKind(g), count: g.lines.length, total: Math.round(g.lines.reduce((s, l) => s + Math.abs(Number(l.amount) || 0), 0) * 100) / 100, first: dates[0] || null, last: dates[dates.length - 1] || null, guess };
  }).sort((a, b) => String(b.last).localeCompare(String(a.last)));
}

// The categories a group can go to: spending categories for money out (plus "personal"), income for money in.
export function categoryChoices(chart = [], moneyIn = false) {
  return (chart || []).filter((a) => a && a.code && (moneyIn ? glIsRevenue : glIsExpense)(String(a.code)) && a.active !== false)
    .map((a) => ({ code: String(a.code), name: a.name }));
}

// What saving writes: per line, the entry to book; per vendor, the rule. `answers`: key → code |
// PERSONAL_CHOICE | LEAVE_CHOICE. Personal needs the Owner's Draw account; without it the group waits.
// C803 — money IN answered "my own money" goes to the owner's contributions (`contributionAccount`); a special
// group (cash, a tax, big equipment — specialLines.js) gets no vendor rule: the next one is asked again.
export function ownerLinePlan(groups = [], answers = {}, { chart = [], drawAccount = null, contributionAccount = null } = {}) {
  const name = (code) => (chart || []).find((a) => String(a.code) === String(code))?.name || null;
  const book = [], rules = [], askTeam = [];
  let left = 0;
  for (const g of groups || []) {
    const a = Object.prototype.hasOwnProperty.call(answers, g.key) ? answers[g.key] : (g.guess || LEAVE_CHOICE);
    if (a === ASK_TEAM_CHOICE) { askTeam.push(...g.lines); continue; }
    let code = null, nm = null;
    if (a === PERSONAL_CHOICE && !g.moneyIn && drawAccount) { code = String(drawAccount.code); nm = drawAccount.name; }
    else if (a === PERSONAL_CHOICE && g.moneyIn && contributionAccount) { code = String(contributionAccount.code); nm = contributionAccount.name; }
    else if (a && a !== PERSONAL_CHOICE && name(a)) { code = String(a); nm = name(a); }
    if (!code) { left += g.count; continue; }
    for (const l of g.lines) book.push({ line: l, group: g, gl_code: code, gl_name: nm });
    if (!g.special) rules.push({ vendor: g.vendor, gl_code: code, gl_name: nm });
  }
  return { book, rules, askTeam, booked: book.length, left };
}

export const OWNER_LINES_COPY = {
  title: (n) => `What ${n === 1 ? "was this" : "were these"} for?`,
  sub: "From your bank. We've picked our best guess for each — change any that are wrong, then save. We'll remember each one, so you're only asked once.",
  ask: "Not sure — ask our team",
  personal: "Personal (money I took out)",
  choose: "Choose…",
  save: (n, t = 0) => (n && t ? `Save — add ${n}, ask our team about ${t}` : n ? `Save — add ${n} to your books` : t ? `Ask our team about ${t}` : "Save"),
  note: "Only use \"ask our team\" if you really don't know what it was — everything else, your answer is what we need.",
  done: (n, t, left) => [n ? `Added ${n} to your books` : null, t ? `asked our team about ${t}` : null, left ? `${left} still waiting for your answer` : null].filter(Boolean).join(" · ") + (n ? ". We'll remember these." : "."),
  waitingSummary: (n) => `${n} bank line${n === 1 ? " is" : "s are"} waiting on the owner's answer — nothing for you unless they ask.`,
  show: "Show them", hide: "Hide them",
};
