// ★★ C803 — the bank lines a categoriser gets wrong by default: tax payments (own income tax / sales tax / payroll tax),
// card rewards, cash, and big equipment purchases.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileSpecialLines, specialKind, estimatedTaxPaidInBooks, effectiveEstPaid, TAX_PAID_FOUND_COPY, specialQuestion, specialChoices, specialAccounts, groupSpecialKind, SPECIAL_COPY } from "../src/lib/specialLines.js";
import { ownerLineGroups, ownerLinePlan, PERSONAL_CHOICE } from "../src/lib/bankLineSort.js";
import { readAnswerLocally, readConverseReply, converseChart, bankLineQuestion } from "../src/lib/bankLineChat.js";
import { bankOutcomeText, savingText } from "../src/lib/questionStack.js";
import { buildBankLineEntry } from "../src/lib/bankMatch.js";
import { renderViewHtml } from "./helpers/renderView.jsx";
import OwnerBankLines from "../src/components/OwnerBankLines.jsx";

const ROLES = {
  owners_draw: { code: "3300", name: "Owner's Draw / Distributions" }, income_tax_expense: { code: "8100", name: "Income Tax Expense" },
  sales_tax_payable: { code: "2350", name: "Sales Tax Payable" }, payroll_taxes_payable: { code: "2101", name: "Payroll Taxes Payable" },
  payroll_tax: { code: "6010", name: "Payroll Tax Expense" }, bank_service_charges: { code: "6530", name: "Bank Service Charges" },
  uncategorized_expense: { code: "7150", name: "Uncategorized Expense" }, office_supplies: { code: "6600", name: "Office Supplies" }, fixed_assets: { code: "1500", name: "Fixed Assets (Equipment & Furniture)" },
};
const resolve = (r) => ROLES[r] || null;
const OUT = (vendor, amount, extra = {}) => ({ vendor, description: vendor, amount: -Math.abs(amount), money_in: false, gl_code: "6800", gl_name: "Professional Services", type: "expense", confidence: 90, ...extra });
const IN = (vendor, amount, extra = {}) => ({ vendor, description: vendor, amount: Math.abs(amount), money_in: true, gl_code: "4000", gl_name: "Sales", type: "revenue", confidence: 90, ...extra });
const one = (line, ctx = {}) => fileSpecialLines([line], { resolve, ...ctx })[0];

describe("C803 — the owner's own income tax", () => {
  it("★★★ a payment to the IRS from a business without payroll is the owner's tax: Owner's Draw (never an expense) — and it counts as paid", () => {
    const l = one(OUT("IRS USATAXPYMT", 2500));
    expect(l).toMatchObject({ gl_code: "3300", special: "estimated_tax", needs_review: false });
    expect(l.reasoning).toMatch(/your own income tax.*not a business expense.*It counts toward what you've paid this year on the Taxes page/);
    // it books as money out of the business: Dr Owner's Draw / Cr checking
    const e = buildBankLineEntry({ ...l, date: "2026-04-15" }, { offsetCode: "1010", offsetName: "Checking" });
    expect([e.gl_code, e.debit_credit, e.secondary_gl_code]).toEqual(["3300", "debit", "1010"]);
  });
  it("★★ a C corporation's is the company's income tax; a state estimated payment goes the same way (not counted as federal)", () => {
    expect(one(OUT("IRS USATAXPYMT", 2500), { legalForm: "c_corp" })).toMatchObject({ gl_code: "8100", special: "estimated_tax" });
    expect(one(OUT("NYS DTF PIT EST TAX PMT", 900))).toMatchObject({ gl_code: "3300", special: "estimated_tax_state" });
    expect(one(OUT("IRS 1040ES PAYMENT", 900), { hasPayroll: true })).toMatchObject({ gl_code: "3300" });   // its own words say estimated tax
  });
  it("★★★ a business that runs payroll: an IRS payment matching the payroll tax owed pays it; otherwise ASKED (never guessed)", () => {
    expect(one(OUT("IRS USATAXPYMT", 1200), { hasPayroll: true, payrollTaxOwed: 1200 })).toMatchObject({ gl_code: "2101", special: "payroll_tax" });
    const asked = one(OUT("IRS USATAXPYMT", 5000), { hasPayroll: true, payrollTaxOwed: 1200 });
    expect(asked).toMatchObject({ needs_review: true, special: "tax_irs", gl_code: "7150" });   // no misleading guess
    expect(asked.confidence).toBeLessThanOrEqual(50);
  });
});

describe("C803 — sales tax and payroll tax pay down what's owed", () => {
  it("★★★ sales tax sent to the state clears Sales Tax Payable — up to what was collected; beyond that, asked", () => {
    const [a, b] = fileSpecialLines([OUT("CDTFA EPMT", 300), OUT("CDTFA EPMT", 300)], { resolve, salesTaxOwed: 500 });
    expect(a).toMatchObject({ gl_code: "2350", special: "sales_tax", needs_review: false });
    expect(b).toMatchObject({ needs_review: true, special: "tax_sales" });   // only $200 left owed
    expect(one(OUT("TX COMPTROLLER SALES TAX", 80))).toMatchObject({ needs_review: true, special: "tax_sales" });   // nothing collected on the books
  });
  it("★★★ payroll taxes: against Payroll Taxes Payable when owed; otherwise payroll tax expense — never net pay", () => {
    expect(one(OUT("ADP TAX", 900), { payrollTaxOwed: 1000 })).toMatchObject({ gl_code: "2101", special: "payroll_tax" });
    expect(one(OUT("ADP TAX", 900))).toMatchObject({ gl_code: "6010", special: "payroll_tax" });
    expect(one(OUT("EDD EFTPMT", 140))).toMatchObject({ gl_code: "6010" });
    // no payroll taxes on the books: already filed as wages, it stays (the debit carries withheld pay too)
    const wages = OUT("ADP TAX", 900, { gl_code: "6000", gl_name: "Salaries & Wages" });
    expect(fileSpecialLines([wages], { resolve: (r) => (r === "salaries_wages" ? { code: "6000", name: "Salaries & Wages" } : resolve(r)) })[0]).toBe(wages);
    expect(one(OUT("EFTPS 941 DEPOSIT", 700), { payrollTaxOwed: 700 })).toMatchObject({ gl_code: "2101" });
  });
  it("★★ a payment to the state's revenue department, words unclear: asked (income tax, sales tax, or a fee); a convenience fee is left alone", () => {
    expect(one(OUT("CA FRANCHISE TAX BD", 800))).toMatchObject({ needs_review: true, special: "tax_state" });
    expect(one(OUT("DEPT OF REVENUE CONVENIENCE FEE", 3)).special).toBeUndefined();
    expect(one(OUT("Payment", 100, { bank_category: "GOVERNMENT_AND_NON_PROFIT_TAX_PAYMENT" }))).toMatchObject({ needs_review: true, special: "tax_state" });
  });
});

describe("C803 — card rewards, cash and big equipment", () => {
  it("★★★ card rewards and cash back: a discount, not income — recorded against bank and card charges", () => {
    const l = one(IN("CASH BACK REWARD REDEMPTION", 42));
    expect(l).toMatchObject({ gl_code: "6530", type: "expense", special: "reward", needs_review: false });
    const e = buildBankLineEntry({ ...l, date: "2026-05-01" }, { offsetCode: "2200", offsetName: "Card" });
    expect([e.gl_code, e.debit_credit]).toEqual(["6530", "credit"]);   // lowers the charges
    expect(one(IN("AMEX STATEMENT CREDIT", 50))).toMatchObject({ special: "reward" });
  });
  it("★★★ an ATM withdrawal is asked (what was the cash for?) — an ATM fee is not; a cash deposit is asked (sales, or yours?)", () => {
    expect(one(OUT("ATM WITHDRAWAL 1234 MAIN ST", 200))).toMatchObject({ needs_review: true, special: "atm_out", gl_code: "7150" });
    expect(one(OUT("ATM FEE", 3.5)).special).toBeUndefined();
    expect(one(OUT("NON-CHASE ATM WITHDRAWAL FEE", 3.5)).special).toBeUndefined();   // the fee for the withdrawal is a bank charge
    expect(one(IN("ATM DEPOSIT", 500))).toMatchObject({ needs_review: true, special: "cash_in" });
    expect(one(IN("MOBILE DEPOSIT", 500)).special).toBeUndefined();   // a check deposit is how customers pay
  });
  it("★★★ over $2,500 at an equipment shop (or filed as supplies): asked whether it's equipment — the guess kept for 'no'", () => {
    const l = one(OUT("B&H PHOTO 800-606-6969", 3200, { gl_code: "6600", gl_name: "Office Supplies" }));
    expect(l).toMatchObject({ needs_review: true, special: "equipment", gl_code: "6600" });
    expect(one(OUT("B&H PHOTO", 2400)).special).toBeUndefined();                 // at or under $2,500 it's expensed (de minimis)
    expect(one(OUT("Riverside Consulting", 9000)).special).toBeUndefined();      // a big payment that isn't a purchase of things
    expect(one(OUT("Unknown Shop", 3000, { gl_code: "6600" }))).toMatchObject({ special: "equipment" });   // filed as supplies
    expect(one(OUT("Some Store", 3000, { bank_category: "GENERAL_MERCHANDISE_ELECTRONICS" }))).toMatchObject({ special: "equipment" });
  });
  it("★★ a tax refund coming in is asked (whose taxes?) — never income", () => {
    expect(one(IN("IRS TREAS 310 TAX REF", 1200))).toMatchObject({ needs_review: true, special: "tax_refund" });
  });
  it("★ an owner's rule, a held transfer/card payment and ordinary lines are untouched", () => {
    const ruled = OUT("IRS USATAXPYMT", 100, { rule_applied: true }); expect(one(ruled)).toBe(ruled);
    const held = OUT("ATM WITHDRAWAL", 100, { not_pl: "transfer" }); expect(one(held)).toBe(held);
    const plain = OUT("Adobe", 50); expect(one(plain)).toBe(plain);
  });
});

describe("C803 — 'paid so far' on Taxes", () => {
  const books = [
    { id: "a", vendor: "IRS USATAXPYMT", gl_code: "3300", amount: 2500, date: "2026-04-15", debit_credit: "debit" },
    { id: "b", vendor: "IRS USATAXPYMT", gl_code: "3300", amount: 2500, date: "2026-06-15", debit_credit: "debit" },
    { id: "c", vendor: "NYS DTF PIT", gl_code: "3300", amount: 900, date: "2026-04-15", debit_credit: "debit" },     // state: not federal
    { id: "d", vendor: "Owner transfer", gl_code: "3300", amount: 4000, date: "2026-05-01", debit_credit: "debit" }, // a plain draw
    { id: "e", vendor: "IRS USATAXPYMT", gl_code: "3300", amount: 2500, date: "2025-09-15", debit_credit: "debit" }, // last year
    { id: "f", vendor: "IRS USATAXPYMT", gl_code: "3300", amount: 999, date: "2026-07-15", debit_credit: "debit", status: "voided" },
    { id: "g_1", vendor: "IRS USATAXPYMT", gl_code: "3300", amount: 2500, date: "2026-04-15", debit_credit: "debit" },  // a split row of one entry
  ];
  it("★★★ the federal tax payments in the books for the year — and the higher of that and what was typed (never both)", () => {
    expect(estimatedTaxPaidInBooks(books, 2026, { codes: ["3300", "8100"] })).toEqual({ total: 5000, count: 2 });
    expect(estimatedTaxPaidInBooks(books, 2025, { codes: ["3300"] })).toEqual({ total: 2500, count: 1 });
    expect(estimatedTaxPaidInBooks(books, 2026, { codes: [] })).toEqual({ total: 0, count: 0 });
    expect(effectiveEstPaid(3000, 5000)).toBe(5000);
    expect(effectiveEstPaid(7000, 5000)).toBe(7000);
    expect(TAX_PAID_FOUND_COPY({ count: 2, total: 5000 }, 0)).toBe("We found 2 federal tax payments from your bank this year ($5,000.00). We're using that figure — enter a higher amount above if you've paid more another way.");
    expect(TAX_PAID_FOUND_COPY({ count: 1, total: 500 }, 900)).toMatch(/We're using the amount you entered, since it's higher\.$/);
  });
});

const CHART = [
  { code: "1500", name: "Fixed Assets (Equipment & Furniture)", system_role: "fixed_assets" }, { code: "2101", name: "Payroll Taxes Payable", system_role: "payroll_taxes_payable" },
  { code: "2350", name: "Sales Tax Payable", system_role: "sales_tax_payable" }, { code: "3300", name: "Owner's Draw / Distributions", system_role: "owners_draw" },
  { code: "4100", name: "Service Revenue", system_role: "service_revenue" }, { code: "6600", name: "Office Supplies", system_role: "office_supplies" },
  { code: "7150", name: "Uncategorized Expense", system_role: "uncategorized_expense" }, { code: "8100", name: "Income Tax Expense", system_role: "income_tax_expense" },
];
const exc = (id, vendor, amount, extra = {}) => ({ kind: "line", id: `sxl_${id}`, statement_id: "s1", bank_account_id: "b1", vendor, description: vendor, amount, date: "2026-11-08", reason: "low_confidence", ai_gl_code: null, created_at: new Date().toISOString(), ...extra });

describe("C803 — asked in their own words, with a tap for each possibility", () => {
  it("★★★ the questions", () => {
    const q = (lines) => bankLineQuestion(ownerLineGroups(lines, { chart: CHART })[0]);
    expect(q([exc(1, "ATM WITHDRAWAL", -200)])).toBe("What was the $200.00 cash you took out on Nov 8 for?");
    expect(q([exc(1, "ATM DEPOSIT", 500)])).toBe("Where did the $500.00 cash you deposited on Nov 8 come from?");
    expect(q([exc(1, "B&H PHOTO", -3200, { ai_gl_code: "6600" })])).toBe("Is the $3,200.00 at B&H PHOTO on Nov 8 equipment you'll use for more than a year — like a camera or a computer?");
    expect(q([exc(1, "IRS USATAXPYMT", -5000)])).toBe("Was the $5,000.00 to IRS USATAXPYMT on Nov 8 your own income tax, or payroll taxes?");
    expect(q([exc(1, "CA FRANCHISE TAX BD", -800)])).toBe("What was the $800.00 to CA FRANCHISE TAX BD on Nov 8 — your own income tax, sales tax, or a business tax or fee?");
    expect(q([exc(1, "IRS TREAS 310 TAX REF", 1200)])).toBe("Was the $1,200.00 tax refund from IRS TREAS 310 TAX REF on Nov 8 for your own taxes, or the business's?");
    expect(q([exc(1, "Tectra Inc", -500)])).toBe("What was the $500.00 at Tectra Inc on Nov 8 for?");   // ordinary lines unchanged
  });
  it("★★★ the taps: equipment → Fixed Assets (spread); own income tax → Owner's Draw (C corp: income tax); payroll / sales tax → what's owed", () => {
    const g = (lines) => ownerLineGroups(lines, { chart: CHART })[0];
    const eq = specialChoices(g([exc(1, "B&H PHOTO", -3200, { ai_gl_code: "6600" })]), { chart: CHART });
    expect(eq.map((c) => [c.label, c.result.code])).toEqual([["Yes — equipment", "1500"], ["No — supplies or a one-off cost", "6600"]]);
    expect(eq[0].result.capitalize).toBe(true);
    const irs = g([exc(1, "IRS USATAXPYMT", -5000)]);
    expect(specialChoices(irs, { chart: CHART }).map((c) => [c.label, c.result.code])).toEqual([["My own income tax", "3300"], ["Payroll taxes", "2101"]]);
    expect(specialChoices(irs, { chart: CHART, legalForm: "c_corp" })[0].result.code).toBe("8100");
    expect(specialChoices(g([exc(1, "CA FRANCHISE TAX BD", -800)]), { chart: CHART }).map((c) => c.result.code)).toEqual(["3300", "2350"]);
    expect(specialChoices(g([exc(1, "ATM WITHDRAWAL", -200)]), { chart: CHART })).toEqual([{ key: "me", label: "It was for me", result: { kind: "personal" } }]);
    expect(specialChoices(g([exc(1, "ATM DEPOSIT", 500)]), { chart: CHART }).map((c) => c.result)).toEqual([{ kind: "account", code: "4100", name: "Service Revenue" }, { kind: "personal", moneyIn: true }]);
    expect(specialAccounts(irs, { chart: CHART })).toEqual(["3300", "2101"]);
  });
  it("★★ a group mixing kinds, or a card-rewards line, gets the ordinary question", () => {
    expect(groupSpecialKind({ lines: [exc(1, "ATM WITHDRAWAL", -200), exc(2, "ATM WITHDRAWAL", 300)] })).toBeNull();
    expect(groupSpecialKind({ lines: [exc(1, "CASH BACK REWARD", 10)] })).toBeNull();
  });
  it("★★★ saving: a special group gets NO vendor rule (the next one is asked again); 'my own money' → the owner's contributions", () => {
    const [atm] = ownerLineGroups([exc(1, "ATM WITHDRAWAL", -200)], { chart: CHART });
    const p = ownerLinePlan([atm], { [atm.key]: PERSONAL_CHOICE }, { chart: CHART, drawAccount: { code: "3300", name: "Owner's Draw" } });
    expect([p.booked, p.rules.length, p.book[0].gl_code]).toEqual([1, 0, "3300"]);
    const [dep] = ownerLineGroups([exc(2, "ATM DEPOSIT", 500)], { chart: CHART });
    const q = ownerLinePlan([dep], { [dep.key]: PERSONAL_CHOICE }, { chart: CHART, contributionAccount: { code: "3500", name: "Owner Contributions" } });
    expect(q.book[0]).toMatchObject({ gl_code: "3500", gl_name: "Owner Contributions" });
    expect(ownerLinePlan([dep], { [dep.key]: PERSONAL_CHOICE }, { chart: CHART }).left).toBe(1);   // no account yet → waits
  });
  it("★★ the owner's words: 'my own money' is money they put in; the AI may file a special group to its own accounts", () => {
    const dep = { vendor: "ATM DEPOSIT", moneyIn: true, special: "cash_in", count: 1, total: 500 };
    expect(readAnswerLocally("it was my own money", dep, { chart: CHART })).toEqual({ kind: "personal", moneyIn: true });
    expect(readConverseReply({ personal: true }, dep, { chart: CHART })).toEqual({ kind: "personal", moneyIn: true });
    const eqG = { vendor: "B&H", moneyIn: false, special: "equipment" };
    expect(readConverseReply({ gl_code: "1500", gl_name: "Fixed Assets" }, eqG, { chart: CHART, extra: ["1500", "6600"] })).toMatchObject({ kind: "account", code: "1500" });
    expect(readConverseReply({ gl_code: "1500" }, eqG, { chart: CHART }).kind).toBe("question");   // not without the question naming it
    expect(converseChart(CHART, false, ["1500"]).split("\n")).toEqual(["6600 - Office Supplies", "8100 - Income Tax Expense", "1500 - Fixed Assets (Equipment & Furniture)"]);
    expect(savingText({ kind: "personal", moneyIn: true })).toBe("Recording it as money you put in…");
    expect(bankOutcomeText({ kind: "personal", moneyIn: true }, 1)).toBe("Got it — it's recorded as money you put into the business (not income).");
  });
  it("★★ on Home: the taps in place of the guess and 'It was personal'", () => {
    const base = { CHART_OF_ACCOUNTS: CHART, interpretBankLineAnswer: async () => ({ kind: "question", text: "?" }), settleBankLineGroup: async () => ({ booked: 1 }), isViewer: false, companySettings: { legalForm: "sole_prop" } };
    const h = renderViewHtml(OwnerBankLines, { ...base, statementExceptions: [exc(1, "B&H PHOTO", -3200, { ai_gl_code: "6600" })] }).replace(/&#x27;/g, "'");
    expect(h).toContain('data-chat-special="equipment"');
    expect(h).toContain("Yes — equipment");
    expect(h).not.toContain("data-chat-guess");
    expect(h).not.toContain("data-chat-personal");
    expect(h).toContain("data-chat-team");   // "ask our team" stays
  });
  it("★ said plainly", () => {
    expect(SPECIAL_COPY.fixed(2)).toBe("Corrected 2 entries — tax payments or card rewards that were counted as everyday spending or income.");
    expect(specialKind({ description: "ATM WITHDRAWAL", amount: -20 })).toBe("atm_out");
    expect(specialQuestion({})).toBeNull();
  });
});

describe("C803 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("★★★ every statement and connected-bank line, after the refund step, with the company's own facts", () => {
    expect(app).toContain("const withMoneyIn1 = fileSpecialLines(withMoneyIn0, specialLinesContext());");   // C812 — applyAccountUse follows
    const i = app.indexOf("const specialLinesContext = () => {");
    const block = app.slice(i, app.indexOf("const fixingSpecialRef", i));
    expect(block).toContain('const payrollTaxOwed = bal("payroll_taxes_payable");');
    expect(block).toContain('legalForm: companySettings?.legalForm || "", salesTaxOwed: bal("sales_tax_payable"), payrollTaxOwed, hasPayroll');
  });
  it("★★★ 'Yes — equipment' books it as equipment AND spreads its cost; 'my own money' finds (or makes) the contributions account", () => {
    const i = app.indexOf("const answerBankLines = async");
    const block = app.slice(i, app.indexOf("const interpretBankLineAnswer = async", i));
    expect(block).toContain("if (fixedCode && String(b.gl_code) === String(fixedCode) && !moneyIn) {");
    expect(block).toContain("const res = await createFixedAssetWithSchedule({ invoice: inv, sourceJournalEntryId: String(jeId),");
    expect(block).toContain('const eq = ownerEquityAccount({ legalForm: companySettings?.legalForm || "", chart: CHART_OF_ACCOUNTS, getAccountByRole });');
    expect(block).toContain("contributionAccount: contribution");
  });
  it("★★★ past entries fixed in place — guarded, only what it can FILE, audited, on sync and once per visit", () => {
    const i = app.indexOf("const fixSpecialLinesBooked = async () => {");
    const block = app.slice(i, app.indexOf("const fixingMoneyInRef", i));
    expect(block).toContain("if (isSettlementEntry(entryRow) || isCancelledOrCancelling(entryRow) || entryRow.status === \"voided\" || entryRow.deleted_at || signedPeriodForDate(entryRow.date, signoffs, { source: entryRow.source })) continue;");
    expect(block).toContain("if (!res || !res.special || res.needs_review || !res.gl_code || String(res.gl_code) === String(entryRow.gl_code)) continue;");
    expect(block).toContain('logAudit("special_line_reclassified"');
    expect(app).toContain("const specialFixed = await fixSpecialLinesBooked();      // C803");
    expect(app).toContain(".then(() => fixSpecialLinesBooked())");
  });
  it("★★ every estimate reads the higher of typed and found; the well-known-merchant sweep leaves special lines to be asked", () => {
    expect(app).toContain("const estPaidEffective = estPaidThisYear == null ? null : effectiveEstPaid(estPaidThisYear, estPaidFound.thisYear.total);");
    expect(app).toContain("const estPaidRef = useRef(null); estPaidRef.current = estPaidEffective;");
    expect(app).toContain("estPaidThisYear: estPaidEffective, estPaidTyped: estPaidThisYear, estPaidFound,");
    const tax = readFileSync("src/components/views/TaxView.jsx", "utf8");
    expect(tax).toContain("const estPaid = effectiveEstPaid(estPaidTyped, found.total);");
    expect(tax).toContain('defaultValue={estPaidTyped || ""}');
  });
});
