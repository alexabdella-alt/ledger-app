// ═════════════════════════════════════════════════════════════════════════════
// ★★ C812 — WHAT EACH ACCOUNT IS USED FOR (operator, 2026-12-01: "some people will use personal accounts or a mix of
// personal and business, some will use business account that is separate … imagine a random spotify charge coming
// through and having it automatically coded as a business expense to entertainment" → "build the personal/business
// thing").
//
// The owner answers once per account (bank_accounts.used_for, migration 108):
//   business  — "Only my business": works as before.
//   mixed     — "Business and personal": a charge that could go either way (Spotify, Amazon, Target, Venmo,
//               restaurants, gas…) is NOT counted as a business expense until the owner says so — it goes on the
//               "What were these for?" list instead of being booked. Clearly-business charges, and vendors the owner
//               has already answered for (a rule), book as usual.
//   personal  — "Mostly personal": the default flips. A charge is recorded as personal (Owner's Draw — money the
//               owner took out, never spending) unless it clearly matches the business: a vendor rule, or software,
//               ads, shipping, professional services, office supplies. Each week a list says "We left these out of
//               your business — tick any that were business".
// Not answered → as before, and Home asks.
//
// ★ WHEN UNSURE, LEAVE IT OUT OF THE BUSINESS. Missing a deduction costs a little tax and is fixed in a tap; claiming
// a personal charge as a business expense is what goes wrong in an audit. Money coming IN is never re-filed here —
// a customer paying into a personal account is still income, so those lines go through the usual path.
// Pure: the choices and words, the per-line rule, the weekly list, and the "not sorted yet" figure.
// ═════════════════════════════════════════════════════════════════════════════
import { personalKind } from "./personalSort.js";
import { glIsExpense, isReversalEntry } from "./gl.js";
import { settlementKind, perEntry } from "./txnPresent.js";
import { daysBetween } from "./toldPurchase.js";
import { fmtMoney } from "./format.js";

export const USES = ["business", "mixed", "personal"];
export const isUse = (u) => USES.includes(u);
export const ACCOUNT_USE_COPY = {
  question: (name) => `How do you use ${name || "this account"}?`,
  sub: "So we know which charges count for the business. You can change it any time in Settings.",
  options: {
    business: { label: "Only my business", hint: "Everything on it is a business cost." },
    mixed: { label: "Business and personal", hint: "We'll ask about charges that could be either." },
    personal: { label: "Mostly personal", hint: "We'll leave charges out of the business unless they're clearly business." },
  },
  short: { business: "Only business", mixed: "Business and personal", personal: "Mostly personal" },
  unset: "Not set",
  saved: (name, use) => `Got it — ${name || "this account"}: ${ACCOUNT_USE_COPY.short[use] || use}.`,
  notReady: "Couldn't save that just yet — the app is being updated. Please try again shortly.",
  refiled: (n) => `${n} earlier charge${n === 1 ? " that" : "s that"} could be personal ${n === 1 ? "was" : "were"} taken out of the business — tick back any that were business on Home.`,
  settingLabel: "Used for",
  saving: "Saving…",
  failed: "That didn't save — please try again.",
};

// The accounts still to ask about: real (not the placeholder), unanswered, the setting saveable (migration 108 —
// `used_for_ready`), and in use — fed by a connection or with something booked from it. First one first.
export function accountsToAsk(bankAccounts = [], { connectedIds = new Set(), invoices = [] } = {}) {
  const used = new Set((invoices || []).map((i) => i && i.bank_account_id).filter(Boolean).map(String));
  return (bankAccounts || []).filter((b) => b && b.id && b.id !== "default" && b.used_for_ready && !isUse(b.used_for)
    && (connectedIds.has(String(b.id)) || used.has(String(b.id))));
}

// ── what could go either way ───────────────────────────────────────────────────
// Words a statement prints for shops and services people use both ways, plus the bank's own categories for the same.
const EITHER_WAY_RE = /\b(amazon|amzn|target|walmart|wal-mart|costco|sam'?s\s*club|best\s*buy|apple\.com|apple\s*store|google\s*\*|venmo|zelle|cash\s*app|square\s*cash|paypal|etsy|ebay|home\s*depot|lowe'?s|ikea|uber|lyft|shell|exxon|chevron|valero|circle\s*k|7-?eleven|wawa|buc-?ee'?s)\b/i;
const EITHER_WAY_CATEGORY = /^(FOOD_AND_DRINK|GENERAL_MERCHANDISE|ENTERTAINMENT|PERSONAL_CARE|MEDICAL|TRANSPORTATION|TRAVEL|RENT_AND_UTILITIES_TELEPHONE|TRANSFER_OUT)/;
// What clearly belongs to a business, by the bank's category.
const BUSINESS_CATEGORY = /(SOFTWARE|ADVERTISING|MARKETING|POSTAGE|SHIPPING|ACCOUNTING|LEGAL|CONSULTING|OFFICE_SUPPLIES|BUSINESS)/;
// …and by the account it was filed to (roles; the caller resolves them to this company's codes).
export const BUSINESS_ROLES = ["technology_software", "marketing_advertising", "shipping_fulfillment", "professional_services", "office_supplies", "merchant_processing_fees", "cogs", "bank_service_charges"];
export const EITHER_WAY_ROLES = ["travel_entertainment"];

const textOf = (t) => `${t.vendor || ""} ${t.description || ""} ${t.merchant || ""} ${t.counterparty || ""}`;
const isOut = (t) => (typeof t.money_in === "boolean" ? !t.money_in : Number(t.amount) < 0);
export function eitherWay(t = {}, { eitherWayCodes = [] } = {}) {
  if (personalKind(textOf(t))) return true;
  if (EITHER_WAY_RE.test(textOf(t))) return true;
  if (EITHER_WAY_CATEGORY.test(String(t.bank_category || ""))) return true;
  return (eitherWayCodes || []).map(String).includes(String(t.gl_code || ""));
}
export function clearlyBusiness(t = {}, { businessCodes = [] } = {}) {
  if (eitherWay(t)) return false;
  if (BUSINESS_CATEGORY.test(String(t.bank_category || ""))) return true;
  return (businessCodes || []).map(String).includes(String(t.gl_code || "")) && !t.needs_review;
}

// ★★ THE PER-LINE RULE, in the bank pipeline right after the other filers (a vendor rule always wins — it is the
// owner's answer). lines → lines.
//   draw = { code, name } — Owner's Draw (without it, "mostly personal" lines are asked instead of guessed)
export function applyAccountUse(lines = [], { use = null, draw = null, businessCodes = [], eitherWayCodes = [] } = {}) {
  if (use !== "mixed" && use !== "personal") return lines;
  return (lines || []).map((t) => {
    if (!t || t.rule_applied || t.not_pl || !isOut(t)) return t;
    if (use === "mixed") {
      if (!eitherWay(t, { eitherWayCodes })) return t;
      return { ...t, needs_review: true, confidence: Math.min(Number(t.confidence) || 0, 40), account_use: "ask",
        reasoning: "This account is used for business and personal, and this could be either — so it isn't counted as a business cost until you say." };
    }
    // personal
    if (clearlyBusiness(t, { businessCodes })) return { ...t, account_use: "business_on_personal" };
    if (!draw || !draw.code) return { ...t, needs_review: true, confidence: Math.min(Number(t.confidence) || 0, 40), account_use: "ask" };
    return { ...t, ai_guess_code: t.gl_code || null, gl_code: String(draw.code), gl_name: draw.name, confidence: 99, needs_review: false, account_use: "personal",
      reasoning: "This account is mostly personal, so this was left out of the business. Tick it on Home if it was a business cost." };
  });
}

// ── "We left these out of your business" — the weekly list for mostly-personal accounts ─────────────────────────
export const LEFT_OUT_SHOW = 15;
export const LEFT_OUT_LOOKBACK_DAYS = 90;
const vkey = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const isLive = (e) => !!e && !e.deleted_at && e.status !== "voided" && e.status !== "deleted";
// Entries on a mostly-personal account recorded as Owner's Draw by that default: from the bank, no rule for the vendor
// (a rule is the owner's own answer), not a transfer/payoff/owner move, in the last 90 days. Newest first.
export function leftOutCandidates({ invoices = [], bankAccounts = [], drawCode = null, rules = [], today = "", lookbackDays = LEFT_OUT_LOOKBACK_DAYS } = {}) {
  if (!drawCode) return [];
  const personalIds = new Set((bankAccounts || []).filter((b) => b && (b.used_for === "personal" || b.used_for === "mixed")).map((b) => String(b.id)));
  if (!personalIds.size) return [];
  const ruled = new Set((rules || []).map((r) => vkey(r && r.vendor)).filter(Boolean));
  const out = [];
  for (const e of perEntry(invoices || [])) {
    if (!isLive(e) || isReversalEntry(e) || e.reversed_by || settlementKind(e)) continue;
    if (e.import_metadata?.kind || e.source === "opening_balance") continue;
    if (String(e.gl_code || "") !== String(drawCode) || !personalIds.has(String(e.bank_account_id || ""))) continue;
    if (ruled.has(vkey(e.vendor))) continue;
    const age = today ? daysBetween(e.date, today) : 0;
    if (age == null || age < 0 || age > lookbackDays) continue;
    out.push({ entry: e, entryId: String(e.db_entry_id ?? e.id), vendor: e.vendor || e.description || "A charge", amount: Math.abs(Number(e.amount) || 0), date: e.date, age });
  }
  return out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
export const leftOutDue = (items = []) => items.length > 0 && (items.length >= 5 || items.some((i) => (i.age || 0) >= 7));

// ★★ REFILING WHAT IS ALREADY BOOKED, once, when the owner answers: charges from this account booked as business
// before the answer are re-read by the same rule — on "mixed" the ones that could be either, on "personal" the ones
// that aren't clearly business — and move to Owner's Draw, where the list above lets them tick back the business
// ones. Never a vendor with a rule (the owner's answer), a signed month (isLocked), a settlement, a reversal or an
// owner move. → entries.
export function refileCandidates({ invoices = [], bankAccountId = null, use = null, rules = [], businessCodes = [], eitherWayCodes = [], drawCode = null, isLocked = () => false, categoryOf = () => null } = {}) {
  if (!bankAccountId || !drawCode || (use !== "mixed" && use !== "personal")) return [];
  const ruled = new Set((rules || []).map((r) => vkey(r && r.vendor)).filter(Boolean));
  const out = [];
  for (const e of perEntry(invoices || [])) {
    if (!isLive(e) || isReversalEntry(e) || e.reversed_by || settlementKind(e)) continue;
    if (e.import_metadata?.kind || e.source === "opening_balance" || e.source === "payroll") continue;
    if (String(e.bank_account_id || "") !== String(bankAccountId)) continue;
    if (!glIsExpense(String(e.gl_code || "")) || e.debit_credit === "credit") continue;
    if (ruled.has(vkey(e.vendor)) || isLocked(e)) continue;
    const line = { vendor: e.vendor, description: e.description, gl_code: e.gl_code, bank_category: categoryOf(String(e.db_entry_id ?? e.id)) };
    if (use === "mixed" ? !eitherWay(line, { eitherWayCodes }) : clearlyBusiness(line, { businessCodes })) continue;
    out.push(e);
  }
  return out;
}

// The business account a ticked line moves to: the categoriser's guess for that line if it is a real spending
// account in this chart (never "Miscellaneous"/"Uncategorized" — that is a guess that it didn't know), else null
// (then the owner is asked what it was for).
export function businessAccountFor(guessCode, { chart = [] } = {}) {
  const c = String(guessCode || "");
  if (!c || !glIsExpense(c) || /^71[05]0$/.test(c)) return null;
  const a = (chart || []).find((x) => String(x.code) === c);
  return a ? { code: c, name: a.name } : null;
}

// The owner's answer to the list: ticked (business) entries move to their business guess — grouped by account so each
// group is one recode — or, with no usable guess, are handed to the assistant to ask what they were for; every vendor
// gets a rule (business → that account; personal → Owner's Draw) so it is never listed again. A vendor answered both
// ways counts as business. → { moves:[{code,name,entries}], unknown:[item], rules:[{vendor,gl_code,gl_name}], business, personal }
export function leftOutPlan(items = [], businessIds = new Set(), { guessOf = () => null, chart = [], draw = null } = {}) {
  const moves = new Map(), unknown = [], biz = new Map(), pers = new Map();
  let business = 0, personal = 0;
  for (const it of items || []) {
    const k = vkey(it.vendor);
    if (businessIds.has(it.entryId)) {
      business++;
      const acct = businessAccountFor(guessOf(it.entryId), { chart });
      if (!acct) { unknown.push(it); continue; }
      if (!moves.has(acct.code)) moves.set(acct.code, { code: acct.code, name: acct.name, entries: [] });
      moves.get(acct.code).entries.push(it.entry);
      if (!biz.has(k)) biz.set(k, { vendor: it.vendor, gl_code: acct.code, gl_name: acct.name });
    } else {
      personal++;
      if (draw && draw.code && !pers.has(k)) pers.set(k, { vendor: it.vendor, gl_code: String(draw.code), gl_name: draw.name });
    }
  }
  const persRules = [...pers.entries()].filter(([k]) => !biz.has(k)).map(([, r]) => r);
  return { moves: [...moves.values()], unknown, rules: [...persRules, ...biz.values()], business, personal };
}
export const leftOutAskText = (items = []) => `These were business costs, not personal — help me file them: ${items.map((i) => `${i.vendor} ${fmtMoney(i.amount)} on ${i.date}`).join("; ")}.`;

export const LEFT_OUT_COPY = {
  title: (n) => `We left ${n} charge${n === 1 ? "" : "s"} out of your business`,
  sub: "These came from an account you use for personal spending too, so we didn't count them as business costs. Tick any that were for the business.",
  apply: (n) => (n ? `Move ${n} to the business` : "None were business"),
  done: (moved) => (moved ? `Moved ${moved} to your business.` : "Got it — they stay personal."),
  ask: "We'll ask what it was for",
};

// ── "$X not sorted yet" — beside the tax estimate ─────────────────────────────────────────────────────────────
// Money OUT waiting on the "What were these for?" list isn't counted as a business cost yet, so the estimate may be
// a little high until it's answered. → { count, amount }
export function unsortedSpending(exceptions = []) {
  const out = (exceptions || []).filter((e) => e && e.kind === "line" && Number(e.amount) < 0);
  return { count: out.length, amount: Math.round(out.reduce((s, e) => s + Math.abs(Number(e.amount) || 0), 0) * 100) / 100 };
}
export const UNSORTED_COPY = {
  line: (n, amt) => `${amt} of spending (${n} charge${n === 1 ? "" : "s"}) isn't sorted yet — it isn't counted as a business cost until you say what it was, so this estimate may be a little high.`,
  go: "Sort them →",
};
