// ═════════════════════════════════════════════════════════════════════════════
// ★ C788 — "WHAT WAS THIS FOR?" AS A CONVERSATION (operator, 2026-11-29: "have it ask the user 'what is
// this for?' and the user can type in what it is … if that's not enough info the chat asks follow up
// questions … like the CFO is asking them what they spent their money on").
//
// Each vendor group on the owner's list is a short conversation: our question, the owner's words, and —
// only when the words aren't enough — one follow-up at a time. The reading happens in this order:
//   1. the owner's words, read here (no AI): "personal / for me" → money they took out; a plain
//      answer the keyword map knows ("utilities", "a client lunch", "software") → that category;
//   2. otherwise the AI (`converse-bank-line`): an account, "personal", or ONE follow-up question.
// Pure here: the question, the local reading, the AI's context and the reading of its reply.
// ═════════════════════════════════════════════════════════════════════════════
import { fmtMoney } from "./format.js";
import { answerToAccount } from "./clarify.js";
import { notExpenseAnswer, notIncomeAnswer } from "./bookingDirection.js";
import { glIsExpense, glIsRevenue } from "./gl.js";
import { bankCategoryLabel } from "./bankCategories.js";
import { specialQuestion } from "./specialLines.js";
import { readSplitPct } from "./billSplit.js";   // C819

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || "")); return m ? `${MON[Number(m[2]) - 1]} ${Number(m[3])}` : ""; };
const shortMonth = (d) => { const m = /^(\d{4})-(\d{2})/.exec(String(d || "")); return m ? MON[Number(m[2]) - 1] : ""; };

// The CFO's question for a vendor group.
export function bankLineQuestion(g = {}) {
  const special = specialQuestion(g);   // C803 — cash, a tax, big equipment: asked in their own words
  if (special) return special;
  const who = g.vendor || "someone we couldn't name";
  if ((g.count || 1) === 1) {
    const amt = fmtMoney(Math.abs(Number(g.total) || 0));
    const when = g.first ? ` on ${shortDate(g.first)}` : "";
    return g.moneyIn ? `What was the ${amt} that came in from ${who}${when}?` : `What was the ${amt} at ${who}${when} for?`;
  }
  const span = g.first && g.last && shortMonth(g.first) !== shortMonth(g.last) ? `, ${shortMonth(g.first)} – ${shortMonth(g.last)}` : "";
  return g.moneyIn
    ? `What were the ${g.count} payments that came in from ${who} (${fmtMoney(g.total)}${span})?`
    : `What were the ${g.count} payments to ${who} (${fmtMoney(g.total)}${span}) for?`;
}

// ★★ C816 — "SEE ALL 36". A group of many payments to one vendor (36 Ubers) is one question, but the owner may not
// know they were all the same thing (operator: "the user might not know which exactly were for what if there were 36
// of them … maybe we have a button that says 'see details of the 36?'"). The card can open the list — each payment's
// date, amount and the bank's own words — with every one ticked; the answer covers the ticked ones and the rest stay
// on the card, to answer separately. Pure: the list, the subset as a group of its own, and the words.
export const GROUP_DETAIL_MIN = 2;
export function groupLines(g = {}) {
  return [...(g.lines || [])].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).map((l) => ({
    id: String(l.id), date: l.date || null, when: shortDate(l.date), amount: Math.abs(Number(l.amount) || 0),
    words: String(l.description || l.vendor || "").replace(/\s+/g, " ").trim(),
  }));
}
// The ticked payments as a group of their own (same vendor, same key — so the answer is filed the same way).
export function groupSubset(g = {}, ids = null) {
  if (!ids) return g;
  const keep = new Set([...ids].map(String));
  const lines = (g.lines || []).filter((l) => keep.has(String(l.id)));
  if (!lines.length || lines.length === (g.lines || []).length) return g;
  const dates = lines.map((l) => String(l.date || "")).filter(Boolean).sort();
  return { ...g, lines, count: lines.length, total: Math.round(lines.reduce((s, l) => s + Math.abs(Number(l.amount) || 0), 0) * 100) / 100, first: dates[0] || null, last: dates[dates.length - 1] || null };
}
export const GROUP_DETAIL_COPY = {
  seeAll: (n) => `See all ${n} →`,
  hide: "Hide the list",
  hint: "Untick any that were for something else — your answer covers the ticked ones, and the rest stay here to answer next.",
  selected: (n, of) => `${n} of ${of} ticked`,
  all: "Tick all",
  none: "Untick all",
};

const PERSONAL_WORDS = /\b(personal|for me\b|for myself|my own|myself|household|for (my|the) (family|kids|wife|husband|partner|house|home)|not (for )?(the )?business|wasn'?t (for )?(the )?business|groceries for (home|the house))\b/i;

// The owner's words, read without the AI. → { kind: "personal" } | { kind: "account", code, name } |
// { kind: "team", why } (a transfer, card payoff or loan — not spending; our team matches those up) | null.
export function readAnswerLocally(text, g = {}, { getAccountByRole = () => null, rules = [], chart = [], split = false } = {}) {
  const t = String(text || "").trim();
  if (!t) return null;
  const onChart = (code) => (chart || []).find((a) => String(a.code) === String(code)) || null;
  // ★ C819 — "60% business", "half for work", "40% personal": a split, when a rule can hold one. The business part goes to
  // the category the words name, else the group's guess; with neither, the card asks which (kind "split" without a code).
  if (split && !g.moneyIn && !g.special) {
    const pct = readSplitPct(t);
    if (pct) {
      const m = answerToAccount(t, { getAccountByRole, rules, vendor: g.vendor });
      const named = m && m.gl_code ? onChart(m.gl_code) : null;
      const a = named && glIsExpense(String(named.code)) ? named : (g.guess ? onChart(g.guess) : null);
      return a && glIsExpense(String(a.code)) ? { kind: "split", pct, code: String(a.code), name: a.name } : { kind: "split", pct, code: null, name: null };
    }
  }
  if (!g.moneyIn) {
    if (PERSONAL_WORDS.test(t) || notExpenseAnswer(t) === "owner") return { kind: "personal" };
    const other = notExpenseAnswer(t);
    if (other) return { kind: "team", why: other };
    const m = answerToAccount(t, { getAccountByRole, rules, vendor: g.vendor });
    const a = m && m.gl_code ? onChart(m.gl_code) : null;
    if (a && glIsExpense(String(a.code))) return { kind: "account", code: String(a.code), name: a.name };
    return null;
  }
  const notIncome = notIncomeAnswer(t);
  if (notIncome === "owner") return { kind: "personal", moneyIn: true };   // C803 — "my own money": recorded as money you put in
  if (notIncome && notIncome !== "refund") return { kind: "team", why: notIncome };
  // ★ C801 — "a refund for the flight": the spending it came back from, when the words name it plainly
  if (notIncome === "refund" || /\brefund|money back|returned\b/i.test(t)) {
    const m = answerToAccount(t, { getAccountByRole, rules, vendor: g.vendor });
    const a = m && m.gl_code ? onChart(m.gl_code) : null;
    if (a && glIsExpense(String(a.code))) return { kind: "account", code: String(a.code), name: a.name };
  }
  return null;   // money in: what kind of income (or refund) is the AI's to read
}

// What the AI is told: the transaction, then the conversation so far.
export function converseContext(g = {}, thread = []) {
  const head = `${g.moneyIn ? "Money that came IN" : "Money that went OUT"} — ${g.vendor || "unknown"}: ${g.count || 1} payment${(g.count || 1) === 1 ? "" : "s"}, ${fmtMoney(g.total)} in all${g.first ? `, ${g.first}${g.last && g.last !== g.first ? ` to ${g.last}` : ""}` : ""}.`;
  const lines = [];
  const label = bankCategoryLabel(g.bankCategory);
  if (label) lines.push(`The bank labels it: ${label}.`);   // C789
  lines.push(`CFO: ${bankLineQuestion(g)}`);
  for (const x of thread || []) {
    if (x && x.who === "owner") lines.push(`Owner: ${x.text}`);
    else if (x && x.who === "cfo") lines.push(`CFO: ${x.text}`);
  }
  return `${head}\n${lines.join("\n")}`;
}
export function converseChart(chart = [], moneyIn = false, extra = []) {
  const ok = (a) => a && a.code && !/^71[05]0$/.test(String(a.code));
  const line = (a) => `${a.code} - ${a.name}`;
  // C803 — a special group (a tax, big equipment) may also go to the accounts its question names
  const more = (chart || []).filter((a) => ok(a) && (extra || []).map(String).includes(String(a.code)) && !glIsExpense(String(a.code)) && !glIsRevenue(String(a.code))).map(line);
  if (!moneyIn) return [...(chart || []).filter((a) => ok(a) && glIsExpense(String(a.code))).map(line), ...more].join("\n");
  // ★ C801 — money IN is income, or a REFUND of something bought (then it goes back to that spending)
  const income = (chart || []).filter((a) => ok(a) && glIsRevenue(String(a.code))).map(line);
  const refund = (chart || []).filter((a) => ok(a) && glIsExpense(String(a.code))).map((a) => `${line(a)} (a refund of this spending)`);
  return [...income, ...refund, ...more].join("\n");
}

// The AI's reply → the same shapes as the local reading, or { kind: "question", text }. An account that
// isn't on the chart (or of the wrong kind) is not taken — we ask instead of guessing.
export const FALLBACK_QUESTION = "Could you say a little more — what did it get the business?";
export function readConverseReply(parsed, g = {}, { chart = [], extra = [] } = {}) {
  if (!parsed || typeof parsed !== "object") return { kind: "question", text: FALLBACK_QUESTION };
  if (parsed.personal === true && !g.moneyIn) return { kind: "personal" };
  if (parsed.personal === true && (g.special === "cash_in" || g.special === "tax_refund")) return { kind: "personal", moneyIn: true };   // C803 — the owner's own money
  const a = parsed.gl_code != null ? (chart || []).find((c) => String(c.code) === String(parsed.gl_code).trim()) : null;
  if (a && (extra || []).map(String).includes(String(a.code))) return { kind: "account", code: String(a.code), name: a.name, why: parsed.reasoning || null };   // C803
  // C801 — money in may be filed back to a spending account (a refund)
  if (a && (g.moneyIn ? (glIsRevenue(String(a.code)) || glIsExpense(String(a.code))) : glIsExpense(String(a.code))) && !/^71[05]0$/.test(String(a.code))) return { kind: "account", code: String(a.code), name: a.name, why: parsed.reasoning || null };
  const q = typeof parsed.question === "string" ? parsed.question.trim() : "";
  return { kind: "question", text: q && q.length < 240 ? q : FALLBACK_QUESTION };
}

export const BANK_CHAT_COPY = {
  placeholder: "Tell us in your own words — e.g. “last month's electric bill”",
  send: "Send",
  thinking: "Reading that…",
  guess: (name) => `Yes — ${name}`,
  personal: "It was personal",
  askTeam: "Not sure — ask our team",
  filed: (name, n) => `Got it — filed ${n === 1 ? "it" : `all ${n}`} under ${name}. We'll remember this one.`,
  // C824 — "money you took out" read as a cash withdrawal for a purchase like an Xbox charge (operator: "could be confusing
  // to users"); a personal purchase is just personal — it doesn't count as a business cost (the books' Owner's Draw).
  filedPersonal: (n) => `Got it — ${n === 1 ? "marked" : `all ${n} marked`} as personal, so ${n === 1 ? "it doesn't" : "they don't"} count as a business cost.`,
  filedOwnIn: (n) => `Got it — ${n === 1 ? "it's" : `all ${n} are`} recorded as money you put into the business (not income).`,   // C803
  sentTeam: "Sent to our team — we'll sort it out.",
  teamWhy: { card: "That's paying off a card, not new spending — our team will match it up.", loan: "That's a loan payment — our team will split out any interest.", transfer: "That's money moved between your accounts — our team will match it up.", owner: "That's money you put in or took out — our team will record it.", loan_in: "That's loan money — our team will record it.", refund: "A refund — our team will match it to what it refunds." },
  couldNot: "Sorry — I couldn't read that just now. Try again in a moment.",
  bankCalls: (label) => `Your bank calls it: ${label}`,
};
