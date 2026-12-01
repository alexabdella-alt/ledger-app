import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileMoneyIn, pastSpending, vendorKey, MONEY_IN_COPY } from "../src/lib/moneyIn.js";
import { readAnswerLocally, readConverseReply } from "../src/lib/bankLineChat.js";
import { knownMerchant, fileKnownMerchants } from "../src/lib/merchantDirectory.js";
import { travelSplitFor } from "../src/lib/taxGuidance.js";
import { buildBankLineEntry } from "../src/lib/bankMatch.js";

// ★★ C801 — "why are united airlines transactions coming through as revenue?" → money back from a business the owner
// pays is a REFUND, not income; interest the bank pays is interest income.
const ACCTS = { travel_entertainment: { code: "6400", name: "Travel & Entertainment" }, interest_income: { code: "4300", name: "Interest Income" },
  technology_software: { code: "6500", name: "Technology & Software" }, utilities: { code: "6200", name: "Utilities" } };
const resolve = (role) => ACCTS[role] || null;
const IN = (vendor, extra = {}) => ({ vendor, description: vendor, amount: 500, money_in: true, gl_code: "4000", gl_name: "Sales", type: "revenue", confidence: 80, ...extra });

describe("C801 — money in from a business you pay is a refund", () => {
  it("★★★ an airline, a restaurant, a software company — back to the spending it came from, never income", () => {
    const [l] = fileMoneyIn([IN("United Airlines")], { resolve });
    expect(l).toMatchObject({ gl_code: "6400", type: "expense", refund: true, needs_review: false });
    expect(l.reasoning).toBe("Money back from United Airlines — recorded as a refund of Travel & Entertainment, not income.");
    // and it books as money back: cash up, the spending down (C630's direction rule)
    const e = buildBankLineEntry({ ...l, date: "2026-11-02" }, { offsetCode: "1010", offsetName: "Checking" });
    expect([e.gl_code, e.debit_credit, e.secondary_gl_code]).toEqual(["6400", "credit", "1010"]);
  });
  it("★★ the line's own words, a vendor paid before (its own category first), the bank's spending label", () => {
    const past = pastSpending([{ vendor: "Tectra Inc", gl_code: "6800", gl_name: "Professional Services", date: "2026-10-01", debit_credit: "debit", status: "posted" }], []);
    expect(fileMoneyIn([IN("TECTRA INC 0912")], { resolve, past })[0]).toMatchObject({ gl_code: "6800", refund: true });
    expect(fileMoneyIn([IN("Joe's Hardware", { description: "REFUND - RETURNED ITEM" })], { resolve })[0]).toMatchObject({ refund: true, needs_review: true });   // a refund, of what? asked
    expect(fileMoneyIn([IN("Comcast", { bank_category: "RENT_AND_UTILITIES_INTERNET_AND_CABLE", bank_category_confidence: "HIGH" })], { resolve })[0]).toMatchObject({ gl_code: "6200", refund: true });
  });
  it("★★ when it's plainly a refund but the spending can't be told, it is ASKED — never filed as income", () => {
    const [l] = fileMoneyIn([IN("Local Shop", { description: "MERCHANDISE CREDIT", gl_code: "4000" })], { resolve });
    expect(l).toMatchObject({ needs_review: true, refund: true, type: "expense" });
    expect(l.confidence).toBeLessThanOrEqual(60);
    expect(l.reasoning).toMatch(/a refund, not income\. Which spending was it for\?/);
  });
  it("★★★ how the business is paid stays income: payment apps and platforms, a customer, what the bank calls income", () => {
    for (const v of ["STRIPE TRANSFER", "PAYPAL TRANSFER", "Shopify Payout", "GOOGLE ADSENSE", "YOUTUBE PARTNER", "Patreon", "Square Inc", "Zelle from Acme", "MOBILE DEPOSIT"]) {
      expect([v, fileMoneyIn([IN(v)], { resolve })[0].refund]).toEqual([v, undefined]);
    }
    const past = pastSpending([{ vendor: "Acme Co", gl_code: "6600", gl_name: "Office", date: "2026-01-01", debit_credit: "debit", status: "posted" }], [{ name: "Acme Co", type: "customer" }]);
    expect(fileMoneyIn([IN("Acme Co")], { resolve, past })[0].refund).toBeUndefined();   // a customer paying
    expect(fileMoneyIn([IN("United Airlines", { bank_category: "INCOME_OTHER_INCOME" })], { resolve })[0].refund).toBeUndefined();
    expect(fileMoneyIn([IN("Anyone", { counterparty_type: "payment_app" })], { resolve })[0].refund).toBeUndefined();
    // nothing says refund (not a known merchant, no refund words, no spending label, never paid): income, untouched
    const plain = IN("Riverside Studio Group");
    expect(fileMoneyIn([plain], { resolve })[0]).toBe(plain);
  });
  it("★★ interest the bank pays → Interest Income (not sales)", () => {
    expect(fileMoneyIn([IN("INTRST PYMNT")], { resolve })[0]).toMatchObject({ gl_code: "4300", interest_income: true, type: "revenue" });
    expect(fileMoneyIn([IN("Bank", { bank_category: "INCOME_INTEREST_EARNED" })], { resolve })[0]).toMatchObject({ gl_code: "4300" });
  });
  it("★ money out, a vendor rule, a held line: untouched", () => {
    expect(fileMoneyIn([{ ...IN("United Airlines"), money_in: false }], { resolve })[0].refund).toBeUndefined();
    expect(fileMoneyIn([{ ...IN("United Airlines"), rule_applied: true }], { resolve })[0].refund).toBeUndefined();
    expect(fileMoneyIn([{ ...IN("United Airlines"), not_pl: "transfer" }], { resolve })[0].refund).toBeUndefined();
  });
  it("★ a plain key matches a vendor's name across lines", () => {
    expect(vendorKey("UNITED AIRLINES 0162")).toBe(vendorKey("United Airlines"));
    expect(vendorKey("Tectra Inc.")).toBe("tectra");
  });
  it("★ said plainly", () => {
    expect(MONEY_IN_COPY.fixed(1)).toBe("Corrected 1 deposit that was counted as income — it was a refund or bank interest.");
  });
});

describe("C801 — the owner can answer 'a refund'", () => {
  const CHART = [{ code: "4000", name: "Sales" }, { code: "6400", name: "Travel & Entertainment" }];
  const g = { vendor: "United Airlines", moneyIn: true, count: 1, total: 500 };
  it("★★ the assistant may file money in back to a spending category", () => {
    expect(readConverseReply({ gl_code: "6400", gl_name: "Travel & Entertainment" }, g, { chart: CHART })).toMatchObject({ kind: "account", code: "6400" });
    expect(readConverseReply({ gl_code: "4000", gl_name: "Sales" }, g, { chart: CHART })).toMatchObject({ kind: "account", code: "4000" });
  });
  it("★ 'refund for the flight' is read without the assistant when the words name the spending", () => {
    const r = readAnswerLocally("a refund for a flight", g, { getAccountByRole: (role) => (role === "travel_entertainment" ? { code: "6400", name: "Travel & Entertainment" } : null), chart: CHART });
    expect(r).toMatchObject({ kind: "account", code: "6400" });
  });
});

describe("C801 — fuel is the car, never a meal", () => {
  it("★★★ gas stations go to Vehicle Expenses when the chart has it, else travel — and the tax estimate reads fuel as the car (line 9, 100%)", () => {
    expect(knownMerchant("SHELL OIL 57442")).toMatchObject({ role: "vehicle_expenses", fallback: "travel_entertainment" });
    const withVehicle = (role) => (role === "vehicle_expenses" ? { code: "6460", name: "Vehicle Expenses" } : role === "travel_entertainment" ? { code: "6400", name: "Travel" } : null);
    const without = (role) => (role === "travel_entertainment" ? { code: "6400", name: "Travel" } : null);
    const out = { vendor: "SHELL OIL 57442", description: "SHELL OIL 57442", amount: -45, money_in: false, confidence: 40 };
    expect(fileKnownMerchants([out], { resolve: withVehicle })[0].gl_code).toBe("6460");
    expect(fileKnownMerchants([out], { resolve: without })[0].gl_code).toBe("6400");
    expect(travelSplitFor({ vendor: "SHELL OIL 57442" })).toEqual({ line: "9", share: 1 });
    expect(travelSplitFor({ vendor: "Exxon Mobil" })).toEqual({ line: "9", share: 1 });
    expect(travelSplitFor({ vendor: "Joe's Diner" })).toEqual({ line: "24b", share: 0.5 });   // a meal is still a meal
  });
});

describe("C801 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("★★ runs on every statement and connected-bank line, after the merchant list and the bank's label", () => {
    expect(app).toContain("const withMoneyIn0 = fileMoneyIn(withBank, {");
    expect(app).toContain("const withMoneyIn1 = fileSpecialLines(withMoneyIn0, specialLinesContext());");   // C803 — then the special lines
    expect(app).toContain("const withMoneyIn = applyAccountUse(withMoneyIn1, accountUseContext(account));");   // C812 — then what the account is used for
    expect(app).toContain("const deduped = markAlreadyBooked(withMoneyIn, invoicesRef.current, { offsetCode: dedupOffset, claimed: claimedEntries });");
  });
  it("★★★ deposits already booked as income are fixed in place — guarded, audited, on sync and once per visit", () => {
    const i = app.indexOf("const fixMoneyInBookedAsIncome = async () => {");
    const block = app.slice(i, app.indexOf("const movesSettledRef = useRef(null);", i));
    expect(block).toContain("if (isSettlementEntry(entryRow) || isCancelledOrCancelling(entryRow) || entryRow.status === \"voided\" || entryRow.deleted_at || signedPeriodForDate(entryRow.date, signoffs, { source: entryRow.source })) continue;");
    expect(block).toContain("if (!res || !(res.refund || res.interest_income) || res.needs_review || !res.gl_code || String(res.gl_code) === String(entryRow.gl_code)) continue;");
    expect(block).toContain("const ok = await persistRecode([entryRow], String(res.gl_code), res.gl_name);");
    expect(block).toContain('logAudit(res.refund ? "refund_reclassified" : "interest_reclassified"');
    expect(app).toContain("const refundsFixed = await fixMoneyInBookedAsIncome();   // C801");
    expect(app).toContain(".then(() => fixMoneyInBookedAsIncome())");
  });
});
