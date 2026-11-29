// ═════════════════════════════════════════════════════════════════════════════
// ★ C789 — THE BANK'S OWN CATEGORY (Plaid's `personal_finance_category`), USED.
//
// Plaid labels every transaction ("FOOD_AND_DRINK_FAST_FOOD", "RENT_AND_UTILITIES_TELEPHONE",
// "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS"…) with a confidence level. Two uses:
//   1. FILING the long tail our own merchant list (C787) doesn't know — but ONLY where the label says
//      what kind of business spending it is, and only when Plaid is HIGH or VERY_HIGH confidence.
//   2. TELLING the owner (and the AI) what the bank calls a line they're asked about — "Your bank calls
//      it: gyms and fitness centers" — so a follow-up is sharper.
//
// ★ NOT EVERY LABEL FILES. Groceries, clothing, sporting goods, superstores, entertainment, personal
// care, medical, home improvement, rent: the label says what was bought, not whether it was for the
// business — those are still asked (and "Were these personal?" catches the personal-looking ones). A
// wrong label here books silently; a missing one only costs a question. Pure.
// ═════════════════════════════════════════════════════════════════════════════

// Plaid detailed category → the role it files to. Anything absent is asked, never guessed.
export const BANK_CATEGORY_ROLES = {
  FOOD_AND_DRINK_FAST_FOOD: "travel_entertainment",
  FOOD_AND_DRINK_COFFEE: "travel_entertainment",
  FOOD_AND_DRINK_RESTAURANT: "travel_entertainment",
  FOOD_AND_DRINK_OTHER_FOOD_AND_DRINK: "travel_entertainment",
  TRANSPORTATION_TAXIS_AND_RIDE_SHARES: "travel_entertainment",
  TRANSPORTATION_PARKING: "travel_entertainment",
  TRANSPORTATION_TOLLS: "travel_entertainment",
  TRANSPORTATION_GAS: "travel_entertainment",
  TRANSPORTATION_PUBLIC_TRANSIT: "travel_entertainment",
  TRAVEL_FLIGHTS: "travel_entertainment",
  TRAVEL_LODGING: "travel_entertainment",
  TRAVEL_RENTAL_CARS: "travel_entertainment",
  RENT_AND_UTILITIES_GAS_AND_ELECTRICITY: "utilities",
  RENT_AND_UTILITIES_INTERNET_AND_CABLE: "utilities",
  RENT_AND_UTILITIES_TELEPHONE: "utilities",
  RENT_AND_UTILITIES_WATER: "utilities",
  RENT_AND_UTILITIES_SEWAGE_AND_WASTE_MANAGEMENT: "utilities",
  GENERAL_SERVICES_ACCOUNTING_AND_FINANCIAL_PLANNING: "professional_services",
  GENERAL_SERVICES_CONSULTING_AND_LEGAL: "professional_services",
  GENERAL_SERVICES_INSURANCE: "insurance",
  GENERAL_SERVICES_POSTAGE_AND_SHIPPING: "shipping_fulfillment",
  GENERAL_MERCHANDISE_OFFICE_SUPPLIES: "office_supplies",
  GENERAL_MERCHANDISE_ELECTRONICS: "office_supplies",
  BANK_FEES_ATM_FEES: "bank_service_charges",
  BANK_FEES_FOREIGN_TRANSACTION_FEES: "bank_service_charges",
  BANK_FEES_INSUFFICIENT_FUNDS: "bank_service_charges",
  BANK_FEES_OVERDRAFT_FEES: "bank_service_charges",
  BANK_FEES_OTHER_BANK_FEES: "bank_service_charges",
  BANK_FEES_INTEREST_CHARGE: "interest_expense",
};
const SURE = new Set(["VERY_HIGH", "HIGH"]);
const UNSURE = /^71[05]0$/;

const PRIMARIES = ["INCOME", "TRANSFER_IN", "TRANSFER_OUT", "LOAN_PAYMENTS", "BANK_FEES", "ENTERTAINMENT", "FOOD_AND_DRINK", "GENERAL_MERCHANDISE", "HOME_IMPROVEMENT", "MEDICAL", "PERSONAL_CARE", "GENERAL_SERVICES", "GOVERNMENT_AND_NON_PROFIT", "TRANSPORTATION", "TRAVEL", "RENT_AND_UTILITIES"];

// The bank's label in plain words: "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS" → "gyms and fitness centers".
export function bankCategoryLabel(detailed = "") {
  let d = String(detailed || "").toUpperCase().trim();
  if (!d) return null;
  const p = [...PRIMARIES].sort((a, b) => b.length - a.length).find((x) => d.startsWith(`${x}_`));
  if (p) d = d.slice(p.length + 1);
  d = d.replace(/^OTHER_/, "");
  return d.toLowerCase().replace(/_/g, " ").trim() || null;
}

// The role a sure bank label files to, or null.
export function bankCategoryRole(detailed = "", confidence = "") {
  if (!SURE.has(String(confidence || "").toUpperCase())) return null;
  return BANK_CATEGORY_ROLES[String(detailed || "").toUpperCase()] || null;
}

// Lines → those with a sure, business-shaped bank label filed (after rules, the not-P&L hold and the
// merchant list; never over a confident categoriser). `resolve(role)` → { code, name } | null.
export function fileByBankCategory(lines = [], { resolve = () => null, bookFloor = 85, confidence = 88 } = {}) {
  return (lines || []).map((t) => {
    if (!t || t.rule_applied || t.not_pl || t.known_merchant) return t;
    const out = typeof t.money_in === "boolean" ? !t.money_in : Number(t.amount) < 0;
    if (!out) return t;
    const sure = Number(t.confidence) >= bookFloor && t.gl_code && !UNSURE.test(String(t.gl_code)) && !t.needs_review;
    if (sure) return t;
    const role = bankCategoryRole(t.bank_category, t.bank_category_confidence);
    const acct = role ? resolve(role) : null;
    if (!acct || !acct.code) return t;
    const label = bankCategoryLabel(t.bank_category);
    return { ...t, gl_code: String(acct.code), gl_name: acct.name, confidence: Math.max(Number(t.confidence) || 0, confidence), needs_review: false, bank_filed: true,
      reasoning: `Your bank labels it ${label ? `"${label}"` : "this way"} — filed as ${acct.name}.` };
  });
}
