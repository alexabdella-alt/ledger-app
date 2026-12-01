// ═════════════════════════════════════════════════════════════════════════════
// ★★ C803 — THE BANK LINES A CATEGORISER GETS WRONG BY DEFAULT (operator, 2026-11-29: "are there any other
// similar situations … comb through every type of common transaction" → "yes build 2-7").
//
// The bank categoriser files every line as spending or income. These are the common lines where that is
// wrong, and what each one really is:
//   · a TAX PAYMENT to the IRS or the state —
//       – the owner's own income tax (estimated tax): not a business expense. Recorded as money taken out
//         of the business (Owner's Draw) for a sole proprietor, LLC, partnership or S corporation; as the
//         company's income tax for a C corporation. A federal payment counts toward "paid so far" on Taxes.
//       – sales tax sent to the state: pays down the sales tax the business collected (Sales Tax Payable) —
//         never spending, or expenses are counted twice.
//       – payroll taxes (EFTPS / 941 / the state's withholding or unemployment, "ADP TAX"): pay down the
//         payroll taxes owed (Payroll Taxes Payable) when the books carry them; otherwise payroll tax
//         expense — never net pay.
//     When the words can't tell which (an IRS payment from a business that runs payroll, a payment to the
//     state's revenue department), the owner is ASKED, with one tap for each possibility.
//   · a BIG EQUIPMENT PURCHASE (over $2,500 — the IRS de minimis line, CAPITALIZE_THRESHOLD): asked whether
//     it's equipment used over more than a year; "yes" records it as equipment and spreads its cost.
//   · CARD REWARDS / CASH BACK / statement credits: a discount on what was bought, not income (and not
//     taxed) — recorded against bank and card charges.
//   · CASH: an ATM withdrawal is asked ("what was the cash for?" — usually money for the owner); a cash
//     deposit is asked ("from sales, or your own money?").
// A vendor rule the owner made always wins, and a line already held as a transfer/card payment is left
// alone. Pure.
// ═════════════════════════════════════════════════════════════════════════════
import { fmtMoney } from "./format.js";

const T = (l) => `${l.vendor || ""} ${l.description || ""} ${l.merchant || ""} ${l.counterparty || ""} ${l.original_description || ""}`;
const moneyInOf = (l) => (typeof l.money_in === "boolean" ? l.money_in : Number(l.amount) > 0);
const amt = (l) => Math.abs(Number(l.amount) || 0);

// ── words ──
export const IRS_RE = /\b(irs|usataxpymt|usa ?tax ?pymt|us ?treas(ury)?|u\.s\. treas(ury)?|eftps|internal revenue)\b/i;
export const ESTIMATED_RE = /\b(1040[- ]?es|est(imated)? (income )?tax(es)?|es (pmt|pymt|payment)|estimated payment|indiv(idual)? (income )?tax|ind inc tax|personal income tax|pit (pmt|pymt|payment))\b/i;
export const PAYROLL_TAX_RE = /\b(941|940|payroll tax(es)?|pr tax|adp tax|adp - tax|paychex (tax|taxpay|eib)|gusto tax|intuit payroll tax|qb payroll tax|quickbooks payroll tax|edd|employment dev(elopment)?|unemployment (tax|ins(urance)?)|sui|suta|futa|workforce comm(ission)?|dept of labor|withholding tax|wh tax|state withholding)\b/i;
export const SALES_TAX_RE = /\b(sales (and|&) use|sales tax|use tax|cdtfa|comptroller|board of equalization)\b/i;
export const STATE_TAX_RE = /\b(franchise tax b(oar)?d|ftb|dept\.? of (revenue|taxation)|department of (revenue|taxation)|dept rev|dor|tax(ation)? (and|&) (finance|revenue)|state tax|nys dtf|dtf|revenue (dept|department|agency|cabinet)|tax commission)\b/i;
export const TAX_REFUND_RE = /\b(tax ref(und)?|treas 310|state refund|ftb refund|irs ref(und)?)\b/i;
const TAX_CATEGORY = /^GOVERNMENT_AND_NON_PROFIT_TAX/;
export const REWARD_RE = /\b(cash ?back|rewards?( redemption| credit| deposit)?|redemption credit|points? redemption|statement credit|bonus (credit|reward))\b/i;
export const ATM_OUT_RE = /\b(atm|cash) (withdrawal|withdrwl|withdraw|w\/d|wd|wdl)\b|\bwithdrawal\b[^\n]*\batm\b|\batm\b[^\n]*\b(withdraw|w\/d|wd|wdl)\b|\bcash advance\b/i;
export const CASH_IN_RE = /\b(cash deposit|atm deposit|atm dep|branch deposit|teller deposit|counter deposit|deposit[- ]+cash)\b/i;
const FEE_RE = /\b(fee|charge|surcharge)\b/i;
// equipment you can hold: a camera, a computer, a desk — or a shop that sells mostly that
export const EQUIPMENT_RE = /\b(camera|lens|macbook|imac|mac studio|mac pro|ipad|laptop|computer|desktop|monitor|printer|drone|microphone|mixer|lighting|tripod|gimbal|furniture|desk|chair|forklift|tractor|trailer|machine|equipment|apple store|apple\.com|b ?& ?h photo|bhphoto|adorama|best buy|bestbuy|dell|lenovo|hp store|microsoft store|micro center|newegg|sweetwater|guitar center|ikea|herman miller|steelcase|home depot|lowe'?s|harbor freight|grainger)\b/i;
const EQUIPMENT_CATEGORY = /^(GENERAL_MERCHANDISE_(ELECTRONICS|OFFICE_SUPPLIES)|HOME_IMPROVEMENT_(HARDWARE|FURNITURE))/;
export const CAPITALIZE_ABOVE = 2500;   // the IRS de minimis safe harbor (constants.js CAPITALIZE_THRESHOLD)

// ── what kind of line it is, read from its own words (used again on Home to word the question) ──
export function specialKind(line = {}, { capitalizeAbove = CAPITALIZE_ABOVE, equipmentCodes = [] } = {}) {
  const text = T(line);
  const cat = String(line.bank_category || "").toUpperCase();
  const moneyIn = moneyInOf(line);
  if (moneyIn) {
    if (TAX_REFUND_RE.test(text) || ((IRS_RE.test(text) || STATE_TAX_RE.test(text)) && /\bref|refund|310\b/i.test(text))) return "tax_refund";
    if (REWARD_RE.test(text)) return "reward";
    if (CASH_IN_RE.test(text)) return "cash_in";
    return null;
  }
  if (ATM_OUT_RE.test(text) && !FEE_RE.test(text)) return "atm_out";
  const taxish = TAX_CATEGORY.test(cat) || IRS_RE.test(text) || SALES_TAX_RE.test(text) || PAYROLL_TAX_RE.test(text) || STATE_TAX_RE.test(text) || ESTIMATED_RE.test(text);
  if (taxish && !FEE_RE.test(text)) {
    if (PAYROLL_TAX_RE.test(text)) return "tax_payroll";
    if (SALES_TAX_RE.test(text)) return "tax_sales";
    if (ESTIMATED_RE.test(text)) return IRS_RE.test(text) ? "tax_estimated" : "tax_estimated_state";
    if (IRS_RE.test(text)) return "tax_irs";
    return "tax_state";
  }
  if (amt(line) > capitalizeAbove && (EQUIPMENT_RE.test(text) || EQUIPMENT_CATEGORY.test(cat) || (equipmentCodes || []).map(String).includes(String(line.gl_code || line.ai_gl_code || "")))) return "equipment";
  return null;
}

export const SPECIAL_REASON = {
  estimated: (who, corp) => corp
    ? `A tax payment to ${who} — the company's own income tax, so it's recorded as income tax, not an everyday expense.`
    : `A tax payment to ${who} — your own income tax, so it's recorded as money you took out of the business (not a business expense).`,
  estimatedFederal: " It counts toward what you've paid this year on the Taxes page.",
  sales: (who) => `Sales tax sent to ${who} — it pays down the sales tax you collected from customers, so it isn't spending.`,
  payrollOwed: (who) => `Payroll taxes paid to ${who} — they pay down the payroll taxes your books show as owed, so they aren't new spending.`,
  payrollExpense: (who) => `Payroll taxes paid to ${who} — recorded as payroll taxes (not wages).`,
  reward: "Card rewards or cash back — a discount on what you bought, not income (it isn't taxed). Recorded against bank and card charges.",
  atm: "Cash taken out at an ATM — we can't tell what the cash was for, so we'll ask.",
  cashIn: "Cash deposited — we can't tell whether it came from sales or from you, so we'll ask.",
  equipment: (who, amount) => `A ${amount} purchase at ${who} — if it's equipment you'll use for more than a year, it's recorded as equipment and its cost is spread over its life. We'll ask.`,
  ask: (who) => `A payment to ${who} that looks like a tax — we'll ask which kind, because each is recorded differently.`,
  refund: (who) => `A tax refund from ${who} — not income. We'll ask whose taxes it was for.`,
};

// Lines → lines with the special cases filed or turned into questions.
//   resolve(role) → { code, name } | null
//   legalForm: companies.legal_form ("c_corp" decides corporate income tax)
//   salesTaxOwed / payrollTaxOwed: what the books show as owed now (credit balance of the two liabilities)
//   hasPayroll: the business runs payroll (a liability on the books, or wages booked)
export function fileSpecialLines(lines = [], { resolve = () => null, legalForm = "", salesTaxOwed = 0, payrollTaxOwed = 0, hasPayroll = false, capitalizeAbove = CAPITALIZE_ABOVE, confidence = 92 } = {}) {
  let salesLeft = Math.max(0, Number(salesTaxOwed) || 0);
  let payrollLeft = Math.max(0, Number(payrollTaxOwed) || 0);
  const corp = legalForm === "c_corp";
  const unsure = resolve("uncategorized_expense");
  const officeCodes = [resolve("office_supplies"), resolve("fixed_assets")].filter(Boolean).map((a) => String(a.code));
  const file = (t, acct, reasoning, special) => ({ ...t, gl_code: String(acct.code), gl_name: acct.name, type: moneyInOf(t) ? (/^[4]/.test(String(acct.code)) ? "revenue" : "expense") : "expense",
    confidence: Math.max(Number(t.confidence) || 0, confidence), needs_review: false, special, reasoning });
  const ask = (t, special, reasoning, { keepGuess = false } = {}) => ({ ...t, needs_review: true, confidence: Math.min(Number(t.confidence) || 0, 50), special, reasoning,
    ...(keepGuess || !unsure ? {} : { gl_code: String(unsure.code), gl_name: unsure.name }) });
  return (lines || []).map((t) => {
    if (!t || t.rule_applied || t.not_pl) return t;
    const kind = specialKind(t, { capitalizeAbove, equipmentCodes: officeCodes });
    if (!kind) return t;
    const who = t.merchant || t.vendor || "the tax office";
    const a = amt(t);
    switch (kind) {
      case "reward": {
        const acct = resolve("bank_service_charges");
        return acct ? file(t, acct, SPECIAL_REASON.reward, "reward") : ask(t, "reward", SPECIAL_REASON.reward);
      }
      case "atm_out": return ask(t, "atm_out", SPECIAL_REASON.atm);
      case "cash_in": return ask(t, "cash_in", SPECIAL_REASON.cashIn);
      case "tax_refund": return ask(t, "tax_refund", SPECIAL_REASON.refund(who));
      case "equipment": return ask(t, "equipment", SPECIAL_REASON.equipment(who, fmtMoney(a)), { keepGuess: true });
      case "tax_payroll": {
        const owed = resolve("payroll_taxes_payable");
        if (owed && payrollLeft > 0.5 && a <= payrollLeft + 1) { payrollLeft = Math.max(0, payrollLeft - a); return file(t, owed, SPECIAL_REASON.payrollOwed(who), "payroll_tax"); }
        // No payroll taxes on the books (the payroll service isn't recorded through a register): this debit carries the
        // employees' withheld pay as well as the employer's tax — already filed as wages or payroll tax, it stays.
        const payrollCodes = [resolve("salaries_wages"), resolve("payroll_tax")].filter(Boolean).map((x) => String(x.code));
        if (payrollCodes.includes(String(t.gl_code || ""))) return t;
        const exp = resolve("payroll_tax") || resolve("salaries_wages");
        return exp ? file(t, exp, SPECIAL_REASON.payrollExpense(who), "payroll_tax") : ask(t, "tax_payroll", SPECIAL_REASON.ask(who));
      }
      case "tax_sales": {
        const owed = resolve("sales_tax_payable");
        if (owed && salesLeft > 0.5 && a <= salesLeft + 1) { salesLeft = Math.max(0, salesLeft - a); return file(t, owed, SPECIAL_REASON.sales(who), "sales_tax"); }
        return ask(t, "tax_sales", SPECIAL_REASON.ask(who));
      }
      case "tax_estimated": case "tax_estimated_state": case "tax_irs": {
        // An IRS payment from a business that runs payroll: payroll taxes when it matches what's owed, asked otherwise
        if (kind === "tax_irs" && hasPayroll) {
          const owed = resolve("payroll_taxes_payable");
          if (owed && payrollLeft > 0.5 && Math.abs(a - payrollLeft) <= Math.max(1, payrollLeft * 0.01)) { payrollLeft = 0; return file(t, owed, SPECIAL_REASON.payrollOwed(who), "payroll_tax"); }
          return ask(t, "tax_irs", SPECIAL_REASON.ask(who));
        }
        const acct = corp ? resolve("income_tax_expense") : resolve("owners_draw");
        if (!acct) return ask(t, kind === "tax_estimated_state" ? "tax_state" : "tax_irs", SPECIAL_REASON.ask(who));
        const federal = kind !== "tax_estimated_state";
        return file(t, acct, SPECIAL_REASON.estimated(who, corp) + (federal ? SPECIAL_REASON.estimatedFederal : ""), federal ? "estimated_tax" : "estimated_tax_state");
      }
      default: return ask(t, kind, SPECIAL_REASON.ask(who));   // tax_state: income tax, sales tax, or a fee — asked
    }
  });
}

// ── "Paid so far" on Taxes: the federal tax payments found in the books for a year (the owner's own income
// tax recorded from the bank — Owner's Draw, or a C corporation's income tax), by their words. ──
export function estimatedTaxPaidInBooks(invoices = [], year = new Date().getFullYear(), { codes = [] } = {}) {
  const want = new Set((codes || []).filter(Boolean).map(String));
  if (!want.size) return { total: 0, count: 0 };
  let total = 0, count = 0;
  for (const i of invoices || []) {
    if (!i || i.status === "voided" || i.status === "deleted" || i.deleted_at || String(i.id || "").includes("_")) continue;
    if (!want.has(String(i.gl_code)) || !String(i.date || "").startsWith(String(year))) continue;
    if (i.debit_credit === "credit" || i.money_in === true) continue;
    const text = `${i.vendor || ""} ${i.description || ""}`;
    if (!IRS_RE.test(text) || TAX_REFUND_RE.test(text) || PAYROLL_TAX_RE.test(text)) continue;
    total += Math.abs(Number(i.amount) || 0); count += 1;
  }
  return { total: Math.round(total * 100) / 100, count };
}
// The figure every estimate uses: what the owner typed, or what the bank shows — whichever is higher (never
// both added: a payment typed AND found would count twice; the higher one never claims more was paid).
export const SPECIAL_COPY = {
  fixed: (n) => `Corrected ${n} entr${n === 1 ? "y" : "ies"} — tax payments or card rewards that were counted as everyday spending or income.`,
};
// The line under "Estimated payments already made" on Taxes.
export const TAX_PAID_FOUND_COPY = (found = {}, typed = 0) => {
  const n = Number(found.count) || 0, t = Number(found.total) || 0;
  const head = `We found ${n} federal tax payment${n === 1 ? "" : "s"} from your bank this year (${fmtMoney(t)}).`;
  return t > (Number(typed) || 0) ? `${head} We're using that figure — enter a higher amount above if you've paid more another way.` : `${head} We're using the amount you entered, since it's higher.`;
};
export const effectiveEstPaid = (typed, found) => Math.max(Number(typed) || 0, Number(found) || 0);

// ── The owner's question and its one-tap answers, for a group of waiting lines of one special kind. ──
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || "")); return m ? `${MON[Number(m[2]) - 1]} ${Number(m[3])}` : ""; };
const shortMonth = (d) => { const m = /^(\d{4})-(\d{2})/.exec(String(d || "")); return m ? MON[Number(m[2]) - 1] : ""; };
// ★ C822 — money coming IN on a card's own statement that reads as a payment to it ("PAYMENT THANK YOU", the bank's
// card-payment label): the question is where it came from, not what it was for.
const CARD_PAID_RE = /\b(payment|pymt|thank you|autopay|auto pay|online pmt|mobile pmt)\b/i;
const CARD_PAID_CATEGORY = /CREDIT_CARD_PAYMENT|TRANSFER_IN/;
export function groupSpecialKind(g = {}) {
  if (g.onCard && g.moneyIn && (g.lines || []).length && (g.lines || []).every((l) => CARD_PAID_RE.test(T(l)) || CARD_PAID_CATEGORY.test(String(l.bank_category || "").toUpperCase()))) return "card_paid";
  const kinds = new Set((g.lines || []).map((l) => specialKind({ ...l, money_in: Number(l.amount) > 0, gl_code: l.ai_gl_code })));
  if (kinds.size !== 1) return null;
  const [k] = kinds;
  if (k === "tax_estimated") return "tax_irs";   // asked only when the business has no account to file it to
  return k && k !== "reward" && k !== "tax_payroll" ? k : null;
}
export function specialQuestion(g = {}) {
  const k = g.special;
  if (!k) return null;
  const one = (g.count || 1) === 1;
  const total = fmtMoney(Math.abs(Number(g.total) || 0));
  const when = one && g.first ? ` on ${shortDate(g.first)}` : "";
  const span = !one ? ` (${g.count} ${k === "cash_in" ? "deposits" : k === "atm_out" ? "withdrawals" : "payments"}, ${total}${g.first && g.last && shortMonth(g.first) !== shortMonth(g.last) ? `, ${shortMonth(g.first)} – ${shortMonth(g.last)}` : ""})` : "";
  const who = g.vendor || "them";
  switch (k) {
    case "atm_out": return one ? `What was the ${total} cash you took out${when} for?` : `What was the cash you took out for${span}?`;
    case "card_paid": return one ? `Where did the ${total} card payment${when} come from?` : `Where did your card payments come from${span}?`;   // C822
    case "cash_in": return one ? `Where did the ${total} cash you deposited${when} come from?` : `Where did the cash you deposited come from${span}?`;
    case "equipment": return `Is the ${one ? total : `${g.count} purchases (${total})`} at ${who}${when} equipment you'll use for more than a year — like a camera or a computer?`;
    case "tax_irs": return `Was the ${one ? total : `${g.count} payments (${total})`} to ${who}${when} your own income tax, or payroll taxes?`;
    case "tax_state": case "tax_estimated_state": return `What was the ${one ? total : `${g.count} payments (${total})`} to ${who}${when} — your own income tax, sales tax, or a business tax or fee?`;
    case "tax_sales": return `Was the ${one ? total : `${g.count} payments (${total})`} to ${who}${when} sales tax you collected from customers?`;
    case "tax_refund": return `Was the ${total} tax refund from ${who}${when} for your own taxes, or the business's?`;
    default: return null;
  }
}
const byRole = (chart, role, code) => (chart || []).find((a) => a && a.system_role === role) || (code ? (chart || []).find((a) => a && String(a.code) === code) : null) || null;
const acctResult = (a) => (a ? { kind: "account", code: String(a.code), name: a.name } : null);
// The chips. Each: { key, label, result } — a result answers the card the same way a typed answer does.
export function specialChoices(g = {}, { chart = [], legalForm = "" } = {}) {
  const corp = legalForm === "c_corp";
  const draw = byRole(chart, "owners_draw", "3300"), incomeTax = byRole(chart, "income_tax_expense", "8100");
  const ownTax = corp ? acctResult(incomeTax) : acctResult(draw);
  const salesTax = acctResult(byRole(chart, "sales_tax_payable", "2350"));
  const payroll = acctResult(byRole(chart, "payroll_taxes_payable", "2101"));
  const fixed = byRole(chart, "fixed_assets", "1500");
  const guessAcct = g.guess ? (chart || []).find((a) => String(a.code) === String(g.guess)) : null;
  const sales = guessAcct && /^4/.test(String(guessAcct.code)) ? guessAcct : byRole(chart, "service_revenue", "4100") || byRole(chart, "product_revenue", "4000");
  const supplies = guessAcct && /^[5-8]/.test(String(guessAcct.code)) ? guessAcct : byRole(chart, "office_supplies", "6600");
  const out = [];
  const add = (key, label, result) => { if (result) out.push({ key, label, result }); };
  switch (g.special) {
    case "atm_out": add("me", "It was for me", { kind: "personal" }); break;
    // ★ C822 — from the owner's own money (recorded as money put into the business), or from a business account
    case "card_paid": add("mine", "My personal account", { kind: "personal", moneyIn: true }); add("biz", "A business bank account", acctResult(byRole(chart, "cash", "1000"))); break;
    case "cash_in": add("sales", "Cash from sales", acctResult(sales)); add("mine", "My own money", { kind: "personal", moneyIn: true }); break;
    case "equipment": add("equipment", "Yes — equipment", fixed ? { kind: "account", code: String(fixed.code), name: fixed.name, capitalize: true } : null); add("not", "No — supplies or a one-off cost", acctResult(supplies)); break;
    case "tax_irs": add("own", "My own income tax", ownTax); add("payroll", "Payroll taxes", payroll); break;
    case "tax_state": case "tax_estimated_state": add("own", "My own income tax", ownTax); add("sales", "Sales tax", salesTax); break;
    case "tax_sales": add("sales", "Yes — sales tax I collected", salesTax); break;
    case "tax_refund": add("mine", "My own taxes", corp ? null : { kind: "personal", moneyIn: true }); add("biz", "The business's taxes", corp ? acctResult(incomeTax) : null); break;
    default: break;
  }
  return out;
}
// The accounts a special group may be filed to beyond the usual spending/income ones (the AI may pick them too).
export function specialAccounts(g = {}, { chart = [], legalForm = "" } = {}) {
  return specialChoices(g, { chart, legalForm }).map((c) => c.result).filter((r) => r && r.kind === "account").map((r) => String(r.code));
}
