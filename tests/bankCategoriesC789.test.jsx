// ★ C789 — the bank's own category (Plaid personal_finance_category): files the long tail where it says
// what kind of business spending it is, and tells the owner what the bank calls a line they're asked about.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { bankCategoryLabel, bankCategoryRole, fileByBankCategory, BANK_CATEGORY_ROLES } from "../src/lib/bankCategories.js";
import { feedRowFromPlaid } from "../supabase/functions/_shared/bankFeedCore.js";
import { feedRawTxns } from "../src/lib/bankFeed.js";
import { buildStatementLineRows } from "../src/lib/bankStatements.js";
import { ownerLineGroups } from "../src/lib/bankLineSort.js";
import { converseContext } from "../src/lib/bankLineChat.js";
import { renderViewHtml } from "./helpers/renderView.jsx";
import OwnerBankLines from "../src/components/OwnerBankLines.jsx";

const ROLES = { travel_entertainment: { code: "6400", name: "Travel & Entertainment" }, utilities: { code: "6200", name: "Utilities" }, office_supplies: { code: "6600", name: "Office Supplies" } };
const resolve = (r) => ROLES[r] || null;

describe("C789 — what the bank calls it", () => {
  it("★★ plain words from Plaid's label", () => {
    expect(bankCategoryLabel("PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS")).toBe("gyms and fitness centers");
    expect(bankCategoryLabel("FOOD_AND_DRINK_FAST_FOOD")).toBe("fast food");
    expect(bankCategoryLabel("GENERAL_MERCHANDISE_SPORTING_GOODS")).toBe("sporting goods");
    expect(bankCategoryLabel("GENERAL_SERVICES_OTHER_GENERAL_SERVICES")).toBe("general services");
    expect(bankCategoryLabel("")).toBeNull();
  });
  it("★★★ only a SURE label that says what kind of business spending it is files; the rest is asked", () => {
    expect(bankCategoryRole("RENT_AND_UTILITIES_TELEPHONE", "VERY_HIGH")).toBe("utilities");
    expect(bankCategoryRole("FOOD_AND_DRINK_FAST_FOOD", "HIGH")).toBe("travel_entertainment");
    expect(bankCategoryRole("FOOD_AND_DRINK_FAST_FOOD", "MEDIUM")).toBeNull();
    for (const d of ["FOOD_AND_DRINK_GROCERIES", "GENERAL_MERCHANDISE_SPORTING_GOODS", "GENERAL_MERCHANDISE_SUPERSTORES", "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS", "ENTERTAINMENT_TV_AND_MOVIES", "RENT_AND_UTILITIES_RENT", "MEDICAL_PHARMACIES_AND_SUPPLEMENTS"]) {
      expect(BANK_CATEGORY_ROLES[d], d).toBeUndefined();
    }
  });
});

describe("C789 — filing", () => {
  const L = (desc, amount, cat, conf = "HIGH", extra = {}) => ({ vendor: desc, description: desc, amount, money_in: amount > 0, gl_code: "7150", confidence: 50, needs_review: true, bank_category: cat, bank_category_confidence: conf, ...extra });
  it("★★★ an unsure line with a sure, business-shaped label is filed; the reason names the label", () => {
    const [x] = fileByBankCategory([L("Lone Star Cellular", -80, "RENT_AND_UTILITIES_TELEPHONE", "VERY_HIGH")], { resolve });
    expect(x).toMatchObject({ gl_code: "6200", gl_name: "Utilities", needs_review: false, bank_filed: true, reasoning: 'Your bank labels it "telephone" — filed as Utilities.' });
  });
  it("★★★ never over a rule, a held line, a known merchant, money in, a confident categoriser, or an unsure/personal-shaped label", () => {
    expect(fileByBankCategory([L("A", -5, "FOOD_AND_DRINK_FAST_FOOD", "HIGH", { rule_applied: true, gl_code: "3300" })], { resolve })[0].gl_code).toBe("3300");
    expect(fileByBankCategory([L("A", -5, "FOOD_AND_DRINK_FAST_FOOD", "HIGH", { not_pl: "transfer" })], { resolve })[0].needs_review).toBe(true);
    expect(fileByBankCategory([L("A", -5, "FOOD_AND_DRINK_FAST_FOOD", "HIGH", { known_merchant: "meals", gl_code: "6400" })], { resolve })[0].bank_filed).toBeUndefined();
    expect(fileByBankCategory([L("Refund", 5, "FOOD_AND_DRINK_FAST_FOOD")], { resolve })[0].needs_review).toBe(true);
    expect(fileByBankCategory([L("A", -5, "GENERAL_MERCHANDISE_ELECTRONICS", "HIGH", { gl_code: "6500", confidence: 91, needs_review: false })], { resolve })[0].gl_code).toBe("6500");
    expect(fileByBankCategory([L("A", -5, "FOOD_AND_DRINK_FAST_FOOD", "LOW")], { resolve })[0].needs_review).toBe(true);
    expect(fileByBankCategory([L("Touchstone Climbing", -78.5, "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS", "VERY_HIGH")], { resolve })[0].needs_review).toBe(true);
  });
});

describe("C789 — carried from the bank to the question", () => {
  it("★★★ server keeps Plaid's label → the line handed over carries it → the statement line stores it", () => {
    const row = feedRowFromPlaid({ transaction_id: "t", account_id: "a", amount: 78.5, date: "2026-11-08", name: "Touchstone Climbing", pending: false, personal_finance_category: { primary: "PERSONAL_CARE", detailed: "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS", confidence_level: "VERY_HIGH" } }, { companyId: "c", connectionId: "k" });
    expect([row.category_primary, row.category_detailed, row.category_confidence]).toEqual(["PERSONAL_CARE", "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS", "VERY_HIGH"]);
    const [raw] = feedRawTxns([{ ...row, id: 1, status: "new" }]);
    expect([raw.bank_category, raw.bank_category_confidence]).toEqual(["PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS", "VERY_HIGH"]);
    expect(buildStatementLineRows([{ ...raw, gl_code: null }], { companyId: "c", statementId: "s" })[0].bank_category).toBe("PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS");
    expect("bank_category" in buildStatementLineRows([{ date: "2026-11-01", amount: -5 }], { companyId: "c", statementId: "s" })[0]).toBe(false);   // an uploaded statement is unchanged
  });
  it("★★★ the owner and the AI are told what the bank calls it", () => {
    const exc = [{ kind: "line", id: "sxl_1", statement_id: "s", bank_account_id: "b", vendor: "Touchstone Climbing", description: "Touchstone Climbing", amount: -78.5, date: "2026-11-08", reason: "low_confidence", ai_gl_code: null, created_at: new Date().toISOString(), bank_category: "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS" }];
    const [g] = ownerLineGroups(exc, { chart: [] });
    expect(g.bankCategory).toBe("PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS");
    expect(converseContext(g, [])).toContain("The bank labels it: gyms and fitness centers.");
    const h = renderViewHtml(OwnerBankLines, { statementExceptions: exc, CHART_OF_ACCOUNTS: [], interpretBankLineAnswer: async () => ({}), settleBankLineGroup: async () => ({}), isViewer: false, navSeat: { isReviewerSeat: false } });
    expect(h.replace(/<!-- -->/g, "")).toContain("Your bank calls it: gyms and fitness centers");
  });
  it("★★ wired: the label is read from the feed and from statement lines; filing runs after the merchant list", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toContain('const FEED_COLS = "id, connection_id, feed_account_id, feed_txn_id, date, description, merchant, amount, status, category_detailed, category_confidence";');   // C798 — plus hints when 106 is applied
    expect(app).toContain("exception_reason, ai_gl_code, created_at, bank_category, journal_entry_id\")");   // C823 — and whether it's parked
    expect(app.indexOf("const withKnown = fileKnownMerchants(")).toBeLessThan(app.indexOf("const withBank = fileByBankCategory(withKnown,"));
    const fn = readFileSync("supabase/functions/bank-feed/index.ts", "utf8");
    expect(fn).toContain("category_detailed: r.category_detailed");
  });
});
