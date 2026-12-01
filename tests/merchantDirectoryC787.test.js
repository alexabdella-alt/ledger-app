// ★ C787 — well-known merchants are filed, not asked about.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { knownMerchant, fileKnownMerchants, MERCHANT_DIRECTORY } from "../src/lib/merchantDirectory.js";

const ROLES = { travel_entertainment: { code: "6400", name: "Travel & Entertainment" }, office_supplies: { code: "6600", name: "Office Supplies" }, technology_software: { code: "6500", name: "Technology & Software" }, utilities: { code: "6200", name: "Utilities" } };
const resolve = (r) => ROLES[r] || null;

describe("C787 — what the bank's words say", () => {
  it("★★★ the obvious ones, by what a statement prints", () => {
    expect(knownMerchant("McDonald's")).toEqual({ role: "travel_entertainment", label: "meals" });
    expect(knownMerchant("STARBUCKS STORE 1234")?.label).toBe("meals");
    expect(knownMerchant("KFC #5521")?.label).toBe("meals");
    expect(knownMerchant("Uber 072515 SF**POOL**")?.label).toBe("travel");
    expect(knownMerchant("UBER EATS")?.label).toBe("meals");
    expect(knownMerchant("United Airlines")?.label).toBe("travel");
    expect(knownMerchant("SparkFun Electronics")?.role).toBe("office_supplies");
    expect(knownMerchant("ADOBE *CREATIVE CLD")?.role).toBe("technology_software");
    expect(knownMerchant("CANVA* 0391")?.role).toBe("technology_software");
    expect(knownMerchant("AT&T BILL PAYMENT")?.role).toBe("utilities");
    expect(knownMerchant("FACEBK *ADS 8832")?.role).toBe("marketing_advertising");
  });
  it("★★★ a merchant whose name doesn't say what was bought is still asked", () => {
    for (const t of ["AMAZON.COM*2K4", "WALMART #1234", "TARGET 0091", "COSTCO WHSE", "KROGER #512", "Tectra Inc", "Madison Bicycle Shop", "Touchstone Climbing", "PLANET FITNESS"]) expect(knownMerchant(t)).toBeNull();
    expect(knownMerchant("")).toBeNull();
  });
  it("★ every entry names a real role", () => {
    for (const m of MERCHANT_DIRECTORY) expect(m.role).toMatch(/^[a-z_]+$/);
  });
});

describe("C787 — filing", () => {
  const L = (vendor, amount, extra = {}) => ({ vendor, description: vendor, amount, money_in: amount > 0, gl_code: "6400", confidence: 70, needs_review: true, ...extra });
  it("★★★ an unsure line from a known merchant is filed under its role and booked; the reason says so", () => {
    const [m] = fileKnownMerchants([L("McDonald's", -12)], { resolve });
    expect(m).toMatchObject({ gl_code: "6400", gl_name: "Travel & Entertainment", confidence: 90, needs_review: false, known_merchant: "meals", reasoning: "A well-known merchant — filed as meals." });
    const [s] = fileKnownMerchants([L("SparkFun Electronics", -89.4, { gl_code: "7150", confidence: 40 })], { resolve });
    expect([s.gl_code, s.needs_review]).toEqual(["6600", false]);
  });
  it("★★★ never over a rule, a held transfer, money coming in, or a confident categoriser", () => {
    expect(fileKnownMerchants([L("McDonald's", -12, { rule_applied: true, gl_code: "3300" })], { resolve })[0].gl_code).toBe("3300");
    expect(fileKnownMerchants([L("Starbucks", -5, { not_pl: "owner" })], { resolve })[0].needs_review).toBe(true);
    expect(fileKnownMerchants([L("United Airlines", 500, { gl_code: "4400" })], { resolve })[0].gl_code).toBe("4400");   // a refund in, not a purchase
    expect(fileKnownMerchants([L("Adobe", -20, { gl_code: "6300", confidence: 92, needs_review: false })], { resolve })[0].gl_code).toBe("6300");
    // …but a confident guess into the "couldn't tell" bucket is no guess
    expect(fileKnownMerchants([L("Adobe", -20, { gl_code: "7150", confidence: 95, needs_review: false })], { resolve })[0].gl_code).toBe("6500");
    // a company without that role: left as it was
    expect(fileKnownMerchants([L("FACEBK *ADS", -50)], { resolve })[0].needs_review).toBe(true);
  });
  it("★★ wired: statements and bank connections run it after rules; Sync files known lines already waiting", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toContain("const withKnown = fileKnownMerchants(withRules,");
    expect(app).toContain("const withBank = fileByBankCategory(withKnown,");   // C789 — the bank's own label runs next
    expect(app).toContain("const deduped = markAlreadyBooked(withMoneyIn, invoicesRef.current, { offsetCode: dedupOffset, claimed: claimedEntries });");   // C801 — after the money-in step
    expect(app).toContain("const filedKnown = await fileKnownHeldLines();   // C787");
    const i = app.indexOf("const fileKnownHeldLines = async");
    const block = app.slice(i, app.indexOf("const syncBankFeeds = async", i));
    expect(block).toContain('.eq("exception_reason", "low_confidence")');
    expect(block).toContain("if (g.moneyIn || g.special) continue;");   // C803 — cash, a tax, big equipment is asked
    expect(block).toContain("await answerBankLines(known, answers, { quiet: true });");
  });
});
