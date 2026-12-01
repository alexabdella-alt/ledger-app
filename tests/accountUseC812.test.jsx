// ★★ C812 — what each account is used for: business / mixed / mostly personal, and the charges filed accordingly.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyAccountUse, eitherWay, clearlyBusiness, accountsToAsk, leftOutCandidates, leftOutDue, leftOutPlan, refileCandidates, businessAccountFor, unsortedSpending, UNSORTED_COPY, ACCOUNT_USE_COPY, LEFT_OUT_COPY } from "../src/lib/accountUse.js";
import { homeQuestionItems } from "../src/lib/questionStack.js";
import { AccountUseCard, LeftOutCard } from "../src/components/StackCards.jsx";

const draw = { code: "3300", name: "Owner's Draw / Distributions" };
const ctx = { draw, businessCodes: ["6500", "6300", "6800"], eitherWayCodes: ["6400"] };
const out = (vendor, gl_code, extra = {}) => ({ vendor, description: vendor, amount: -25, money_in: false, gl_code, gl_name: "x", confidence: 92, ...extra });

describe("C812 — the per-line rule", () => {
  const spotify = out("Spotify", "6400"), adobe = out("Adobe Creative Cloud", "6500"), amazon = out("Amazon Marketplace", "6600"), lunch = out("Joe's Diner", "6400", { bank_category: "FOOD_AND_DRINK_RESTAURANT" });
  it("★★ not answered, or only business → nothing changes", () => {
    expect(applyAccountUse([spotify], { ...ctx, use: null })).toEqual([spotify]);
    expect(applyAccountUse([spotify], { ...ctx, use: "business" })).toEqual([spotify]);
  });
  it("★★★ mixed: a charge that could be either is ASKED, not booked as business; clearly-business books as usual", () => {
    const [s, a, z, l] = applyAccountUse([spotify, adobe, amazon, lunch], { ...ctx, use: "mixed" });
    for (const x of [s, z, l]) { expect(x.needs_review).toBe(true); expect(x.confidence).toBeLessThanOrEqual(40); expect(x.account_use).toBe("ask"); }
    expect(a).toEqual(adobe);
  });
  it("★★★ mostly personal: recorded as personal (Owner's Draw) unless clearly business; the business guess is kept", () => {
    const [s, a, z] = applyAccountUse([spotify, adobe, amazon], { ...ctx, use: "personal" });
    expect(s).toMatchObject({ gl_code: "3300", account_use: "personal", needs_review: false, ai_guess_code: "6400" });
    expect(z).toMatchObject({ gl_code: "3300", ai_guess_code: "6600" });
    expect(a).toMatchObject({ gl_code: "6500", account_use: "business_on_personal" });
  });
  it("★★★ a vendor rule always wins; money coming IN is never re-filed (a customer paying into a personal account is still income)", () => {
    const ruled = { ...spotify, rule_applied: true };
    const deposit = { vendor: "Stripe", amount: 500, money_in: true, gl_code: "4000", confidence: 95 };
    expect(applyAccountUse([ruled, deposit], { ...ctx, use: "personal" })).toEqual([ruled, deposit]);
    expect(applyAccountUse([ruled, deposit], { ...ctx, use: "mixed" })).toEqual([ruled, deposit]);
  });
  it("★ no Owner's Draw on the chart → a mostly-personal charge is asked rather than guessed", () => {
    const [s] = applyAccountUse([spotify], { ...ctx, draw: null, use: "personal" });
    expect(s).toMatchObject({ needs_review: true, account_use: "ask" });
  });
  it("★★ what counts as either way / clearly business", () => {
    expect(eitherWay({ vendor: "VENMO PAYMENT" })).toBe(true);
    expect(eitherWay({ vendor: "Shell Oil 1234" })).toBe(true);
    expect(eitherWay({ vendor: "Acme", bank_category: "GENERAL_MERCHANDISE_SUPERSTORES" })).toBe(true);
    expect(eitherWay({ vendor: "Acme", gl_code: "6400" }, { eitherWayCodes: ["6400"] })).toBe(true);
    expect(eitherWay({ vendor: "Adobe" })).toBe(false);
    expect(clearlyBusiness({ vendor: "Mailchimp", gl_code: "6300" }, { businessCodes: ["6300"] })).toBe(true);
    expect(clearlyBusiness({ vendor: "Acme", bank_category: "GENERAL_SERVICES_POSTAGE_AND_SHIPPING" })).toBe(true);
    expect(clearlyBusiness({ vendor: "Amazon", gl_code: "6300" }, { businessCodes: ["6300"] })).toBe(false);   // either-way wins
    expect(clearlyBusiness({ vendor: "Acme", gl_code: "6300", needs_review: true }, { businessCodes: ["6300"] })).toBe(false);
  });
});

describe("C812 — asking, and the lists", () => {
  const accts = [
    { id: "default", used_for_ready: true },
    { id: "a1", name: "Card", used_for_ready: true, used_for: null },
    { id: "a2", name: "Checking", used_for_ready: true, used_for: "business" },
    { id: "a3", name: "Old", used_for_ready: true, used_for: null },
    { id: "a4", name: "Pre-108", used_for_ready: false, used_for: null },
  ];
  it("★★ asks only about real, unanswered, in-use accounts — and only once the setting can be saved (migration 108)", () => {
    expect(accountsToAsk(accts, { connectedIds: new Set(["a1", "a4"]), invoices: [] }).map((a) => a.id)).toEqual(["a1"]);
    expect(accountsToAsk(accts, { connectedIds: new Set(), invoices: [{ bank_account_id: "a3" }] }).map((a) => a.id)).toEqual(["a3"]);
  });
  const e = (id, vendor, date, extra = {}) => ({ id, db_entry_id: id, vendor, date, amount: 30, gl_code: "3300", gl_name: "Owner's Draw", debit_credit: "debit", status: "booked", bank_account_id: "p1", ...extra });
  const banks = [{ id: "p1", used_for: "personal" }, { id: "m1", used_for: "mixed" }, { id: "b1", used_for: "business" }];
  it("★★★ \"We left these out\": Owner's Draw entries from a personal or mixed account, no rule, last 90 days, newest first", () => {
    const inv = [e("1", "Netflix", "2026-11-20"), e("2", "Target", "2026-11-25", { bank_account_id: "m1" }), e("3", "Gas", "2026-11-21", { bank_account_id: "b1" }),
      e("4", "Hulu", "2026-11-22"), e("5", "Old", "2026-06-01"), e("6", "Adobe", "2026-11-22", { gl_code: "6500" })];
    const c = leftOutCandidates({ invoices: inv, bankAccounts: banks, drawCode: "3300", rules: [{ vendor: "Hulu", gl_code: "3300" }], today: "2026-12-01" });
    expect(c.map((x) => x.vendor)).toEqual(["Target", "Netflix"]);
    expect(leftOutDue(c)).toBe(true);   // the oldest has waited a week
    expect(leftOutDue([{ age: 1 }])).toBe(false);
  });
  it("★★★ the answer: ticked → their business guess (grouped), or asked when there's none; every vendor remembered; both ways = business", () => {
    const items = [{ entryId: "1", vendor: "Netflix", amount: 15, entry: { id: "1" } }, { entryId: "2", vendor: "Target", amount: 40, entry: { id: "2" } },
      { entryId: "3", vendor: "Target", amount: 12, entry: { id: "3" } }, { entryId: "4", vendor: "Etsy", amount: 9, entry: { id: "4" } }];
    const chart = [{ code: "6600", name: "Office Supplies" }, { code: "7100", name: "Miscellaneous" }];
    const guess = { 2: "6600", 4: "7100" };
    const p = leftOutPlan(items, new Set(["2", "4"]), { guessOf: (id) => guess[id], chart, draw });
    expect(p.moves).toEqual([{ code: "6600", name: "Office Supplies", entries: [{ id: "2" }] }]);
    expect(p.unknown.map((i) => i.vendor)).toEqual(["Etsy"]);   // "Miscellaneous" is a guess that it didn't know
    expect(p.rules).toEqual([{ vendor: "Netflix", gl_code: "3300", gl_name: draw.name }, { vendor: "Target", gl_code: "6600", gl_name: "Office Supplies" }]);
    expect([p.business, p.personal]).toEqual([2, 2]);
    expect(businessAccountFor("3300", { chart: [{ code: "3300", name: "Draw" }] })).toBeNull();
  });
  it("★★★ refiling what was booked before the answer: same rule, never a ruled vendor, a signed month, another account or money in", () => {
    const b = (id, vendor, gl, extra = {}) => ({ id, db_entry_id: id, vendor, description: vendor, date: "2026-11-10", amount: 20, gl_code: gl, debit_credit: "debit", status: "booked", bank_account_id: "a1", ...extra });
    const inv = [b("1", "Spotify", "6400"), b("2", "Adobe", "6500"), b("3", "Amazon", "6600"), b("4", "Netflix", "6400"), b("5", "Lyft", "6400", { date: "2026-01-05" }), b("6", "Uber", "6400", { bank_account_id: "zz" }), b("7", "Stripe", "4000", { debit_credit: "credit" })];
    const base = { invoices: inv, bankAccountId: "a1", rules: [{ vendor: "Netflix" }], businessCodes: ["6500"], eitherWayCodes: ["6400"], drawCode: "3300", isLocked: (x) => x.date < "2026-02-01" };
    expect(refileCandidates({ ...base, use: "mixed" }).map((x) => x.vendor)).toEqual(["Spotify", "Amazon"]);
    expect(refileCandidates({ ...base, use: "personal" }).map((x) => x.vendor)).toEqual(["Spotify", "Amazon"]);
    expect(refileCandidates({ ...base, use: "personal", businessCodes: [] }).map((x) => x.vendor)).toEqual(["Spotify", "Adobe", "Amazon"]);
    expect(refileCandidates({ ...base, use: "business" })).toEqual([]);
    expect(refileCandidates({ ...base, use: "mixed", drawCode: null })).toEqual([]);
  });
  it("★★ \"$X not sorted yet\": money out waiting on the list", () => {
    expect(unsortedSpending([{ kind: "line", amount: -40 }, { kind: "line", amount: -10.5 }, { kind: "line", amount: 300 }, { kind: "doc", amount: -5 }])).toEqual({ count: 2, amount: 50.5 });
    expect(UNSORTED_COPY.line(2, "$50.50")).toMatch(/isn't counted as a business cost until you say what it was/);
  });
  it("★★ on Home: \"How do you use…\" comes first; the left-out list after the personal one", () => {
    const items = homeQuestionItems([{ id: "d1", invoice: { amount: 5 } }], [{ key: "g1", total: 5 }], { accountUse: [{ id: "a1" }], leftOut: [{ entryId: "9", amount: 3 }], personal: [{ entryId: "8", amount: 2 }] });
    expect(items.map((x) => x.type)).toEqual(["accountUse", "doc", "bank", "personal", "leftOut"]);
  });
});

describe("C812 — on screen", () => {
  it("★★ the question: three choices, each saying what it means", () => {
    const h = renderToStaticMarkup(<AccountUseCard acct={{ id: "a1", name: "U.S. Bank Credit Card", last4: "9314" }} onAnswer={() => {}} />).replace(/&#x27;/g, "'");
    expect(h).toContain("How do you use U.S. Bank Credit Card ••9314?");
    for (const u of ["business", "mixed", "personal"]) { expect(h).toContain(`data-account-use="${u}"`); expect(h).toContain(ACCOUNT_USE_COPY.options[u].label); }
  });
  it("★ the left-out list starts unticked (personal stays personal unless ticked)", () => {
    const h = renderToStaticMarkup(<LeftOutCard items={[{ entryId: "1", vendor: "Netflix", amount: 15.49, date: "2026-11-20" }]} onAnswer={() => {}} />);
    expect(h).toContain(LEFT_OUT_COPY.title(1));
    expect(h).not.toContain("checked");
    expect(h).toContain(LEFT_OUT_COPY.apply(0));
  });
});

describe("C812 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("★★★ the pipeline step runs after the special lines and before the never-twice check", () => {
    const a = app.indexOf("const withMoneyIn = applyAccountUse(withMoneyIn1, accountUseContext(account));");
    expect(a).toBeGreaterThan(app.indexOf("const withMoneyIn1 = fileSpecialLines("));
    expect(app.indexOf("const deduped = markAlreadyBooked(withMoneyIn,")).toBeGreaterThan(a);
  });
  it("★★ saving the answer refiles what was booked before; the account row knows whether 108 is applied; signed months are left alone", () => {
    expect(app).toContain("const refiled = await refileAccountUse(bankAccountId, use);");
    expect(app).toContain('used_for_ready: Object.prototype.hasOwnProperty.call(b, "used_for")');
    expect(app).toContain("isLocked: (e) => !!signedPeriodForDate(e.date, signoffs, { source: e.source })");
    expect(readFileSync("src/lib/bankStatements.js", "utf8")).toContain("ai_gl_code: t.ai_guess_code || t.gl_code || null,");
  });
  it("★★ Settings has the setting; Taxes shows what isn't sorted", () => {
    expect(readFileSync("src/components/views/SettingsView.jsx", "utf8")).toContain("saveAccountUse(ba.id, e.target.value)");
    expect(readFileSync("src/components/views/TaxView.jsx", "utf8")).toContain("UNSORTED_COPY.line(unsorted.count, fmt(unsorted.amount))");
  });
  it("★★★ migration 108: one nullable column with a check; the verify file proves the check refuses", () => {
    const m = readFileSync("supabase/migrations/108_bank_account_used_for.sql", "utf8");
    expect(m).toContain("add column if not exists used_for text;");
    expect(m).toContain("check (used_for is null or used_for in ('business', 'mixed', 'personal'))");
    const v = readFileSync("supabase/verify/108_bank_account_used_for.sql", "utf8");
    expect(v).toContain("raise exception 'CHECK RESULT (not an error — this rolled back on purpose): %', v;");
  });
});
