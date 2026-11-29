// ═════════════════════════════════════════════════════════════════════════════
// ★★ C801 — MONEY COMING IN IS NOT ALWAYS INCOME (operator: "why are united airlines transactions coming through as
// revenue?" → "yes build it"). The bank categoriser treats every deposit as a sale. But money back from a business the
// owner PAYS is a refund — it lowers what was spent, it is not income (counting it as income overstates profit and the
// tax estimate, and leaves the spending overstated too). And interest the bank pays is interest income, not sales.
//
// A money-IN line is filed as a REFUND of the spending it came back from when:
//   · it is from a well-known merchant (the merchant list, C787) — an airline, a restaurant, a software company;
//   · its own words say so ("REFUND", "RETURN", "REVERSAL", "MERCHANDISE CREDIT");
//   · the bank labels it with a SPENDING category (a refund carries its purchase's label — C789); or
//   · it is from a vendor this business has paid before (and not a customer of theirs).
// The account is the spending category it came back from (the vendor's own past category first, then the merchant
// list / the bank's label). When it plainly is a refund but the category can't be told, it is ASKED (never guessed
// as income). Money from payment apps and platforms (Stripe, PayPal, Shopify, YouTube…), anything the bank labels
// as income, and a customer's payment stay income. Interest the bank pays goes to Interest Income. A vendor rule the
// owner made always wins. Pure.
// ═════════════════════════════════════════════════════════════════════════════
import { knownMerchant } from "./merchantDirectory.js";
import { bankCategoryRole, bankCategoryLabel } from "./bankCategories.js";

// How a business is PAID — never a refund, whatever else the line says.
export const INCOME_SOURCES = /\b(stripe|square|sq ?\*|paypal|venmo|zelle|cash ?app|shopify|etsy|amazon (payments|mktp|marketplace|seller)|ebay|google|adsense|youtube|patreon|twitch|tiktok|meta pay|facebook pay|instagram|substack|gumroad|kajabi|teachable|podia|thinkific|onlyfans|fanvue|wise|payoneer|deel|upwork|fiverr|toast|clover|mobile deposit|remote deposit|atm deposit|branch deposit|deposit from|ach credit from)\b/i;
const REFUND_WORDS = /\b(refund|refunded|rfnd|return(ed)? (credit|merchandise)?|reversal|reversed|merchandise credit|merch credit|credit adj(ustment)?|purchase return|returned item)\b/i;
const INTEREST_WORDS = /\b(intrst|interest)\b[^\n]*\b(pymt|pymnt|pmt|pmnt|payment|paid|earned|credit|cr)\b|\binterest (earned|paid|payment|income)\b/i;
// The bank's labels for buying something (a refund carries the label of what was bought).
const SPENDING_PRIMARIES = /^(FOOD_AND_DRINK|TRAVEL|TRANSPORTATION|GENERAL_MERCHANDISE|GENERAL_SERVICES|RENT_AND_UTILITIES|ENTERTAINMENT|PERSONAL_CARE|MEDICAL|HOME_IMPROVEMENT|BANK_FEES)_/;
const UNSURE = /^71[05]0$/;
const isExpense = (code) => /^[5-8]\d{3}$/.test(String(code || ""));

// A plain key for matching a vendor's name across lines ("UNITED AIRLINES 0162" ~ "United Airlines").
export function vendorKey(name = "") {
  return String(name || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z ]+/g, " ").replace(/\b(inc|llc|ltd|co|corp|the|com|www)\b/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 3).join(" ");
}
// The vendors this business has paid, by key → the spending category it filed them under (most recent wins),
// and the customers it bills (never treated as a refund source).
export function pastSpending(invoices = [], contacts = []) {
  const vendors = new Map();
  const live = (invoices || []).filter((i) => i && i.status !== "voided" && !i.deleted_at && isExpense(i.gl_code) && !UNSURE.test(String(i.gl_code)) && i.vendor && i.debit_credit !== "credit")
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  for (const i of live) { const k = vendorKey(i.vendor); if (k) vendors.set(k, { code: String(i.gl_code), name: i.gl_name || null }); }
  const customers = new Set((contacts || []).filter((c) => c && (c.type === "customer" || c.type === "both") && c.name).map((c) => vendorKey(c.name)).filter(Boolean));
  return { vendors, customers };
}

const moneyInOf = (t) => (typeof t.money_in === "boolean" ? t.money_in : Number(t.amount) > 0);

// Lines → money-in lines that are refunds (or bank interest) filed as such. `resolve(role)` → { code, name } | null.
export function fileMoneyIn(lines = [], { resolve = () => null, past = { vendors: new Map(), customers: new Set() }, confidence = 88 } = {}) {
  return (lines || []).map((t) => {
    if (!t || t.rule_applied || t.not_pl || !moneyInOf(t)) return t;
    const text = `${t.vendor || ""} ${t.description || ""} ${t.merchant || ""} ${t.counterparty || ""}`;
    const cat = String(t.bank_category || "").toUpperCase();
    // ── interest the bank pays ──
    if (cat === "INCOME_INTEREST_EARNED" || (!INCOME_SOURCES.test(text) && INTEREST_WORDS.test(text))) {
      const acct = resolve("interest_income");
      if (!acct) return t;
      return { ...t, gl_code: String(acct.code), gl_name: acct.name, type: "revenue", confidence: Math.max(Number(t.confidence) || 0, confidence), needs_review: false, interest_income: true,
        reasoning: "Interest your bank paid you — recorded as interest income, not sales." };
    }
    // ── how the business is paid, or what the bank calls income / a transfer / a loan: income, as before ──
    if (INCOME_SOURCES.test(text) || /^(INCOME|TRANSFER_IN|LOAN_PAYMENTS)_/.test(cat) || t.counterparty_type === "income_source" || t.counterparty_type === "payment_app") return t;
    const key = vendorKey(t.vendor || t.merchant || t.description);
    if (key && past.customers && past.customers.has(key)) return t;   // a customer paying is income
    // ── is it a refund, and of what? ──
    const merchant = knownMerchant(text);
    const words = REFUND_WORDS.test(text);
    const spendingLabel = SPENDING_PRIMARIES.test(cat);
    const paidBefore = key && past.vendors ? past.vendors.get(key) : null;
    if (!merchant && !words && !spendingLabel && !paidBefore) return t;
    const acct = paidBefore || (merchant ? (resolve(merchant.role) || (merchant.fallback ? resolve(merchant.fallback) : null)) : null) || (spendingLabel ? (bankCategoryRole(cat, t.bank_category_confidence || "HIGH") ? resolve(bankCategoryRole(cat, t.bank_category_confidence || "HIGH")) : null) : null)
      || (isExpense(t.gl_code) && !UNSURE.test(String(t.gl_code)) ? { code: String(t.gl_code), name: t.gl_name } : null);
    const who = t.vendor || t.merchant || "this vendor";
    if (!acct || !acct.code) {
      // plainly a refund, but of what can't be told: ask — never file it as income
      return { ...t, type: "expense", needs_review: true, confidence: Math.min(Number(t.confidence) || 0, 60), refund: true,
        reasoning: `This looks like money back from ${who}${spendingLabel ? ` (your bank calls it ${bankCategoryLabel(cat)})` : ""} — a refund, not income. Which spending was it for?` };
    }
    return { ...t, gl_code: String(acct.code), gl_name: acct.name, type: "expense", confidence: Math.max(Number(t.confidence) || 0, confidence), needs_review: false, refund: true,
      reasoning: `Money back from ${who} — recorded as a refund of ${acct.name}, not income.` };
  });
}

export const MONEY_IN_COPY = {
  fixed: (n) => `Corrected ${n} deposit${n === 1 ? "" : "s"} that ${n === 1 ? "was" : "were"} counted as income — ${n === 1 ? "it was a refund or bank interest" : "they were refunds or bank interest"}.`,
};
