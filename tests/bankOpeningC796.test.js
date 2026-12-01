import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { bankOpeningPlan, BANK_OPENING_COPY } from "../src/lib/bankFeed.js";

// ★★ C796 — a connected bank sets the starting balances itself (operator: "confirm starting balances is still
// appearing — should that really be the case when we have the bank synced?").
const conn = (accounts, extra = {}) => ({ id: "c1", status: "active", institution_name: "Chase", accounts, ...extra });
const checking = { feed_account_id: "a", kind: "checking", bank_account_id: "ba1", name: "Plaid Checking", mask: "0000", current: 110 };
const card = { feed_account_id: "b", kind: "credit_card", bank_account_id: "ba2", name: "Plaid Credit Card", mask: "3333", current: 410 };
const accts = [{ id: "ba1", gl_code: "1010" }, { id: "ba2", gl_code: "2200" }];
const line = (feed, date, amount, status = "handed") => ({ connection_id: "c1", feed_account_id: feed, date, amount, status });

describe("C796 — the starting balance, from the bank", () => {
  it("★★★ checking: today's balance less what came in since the start, plus what went out", () => {
    const lines = [line("a", "2026-06-01", 500), line("a", "2026-06-10", -1200), line("a", "2026-07-01", -90)];
    const p = bankOpeningPlan({ connections: [conn([checking])], lines, bankAccounts: accts });
    expect(p.asOf).toBe("2026-06-01");                     // the first day the bank sent
    expect(p.balances).toEqual({ "1010": 900 });            // 110 − (500 − 1200 − 90) = 900
    // and the books then land on the bank's balance: 900 + 500 − 1200 − 90 = 110
    expect(900 + 500 - 1200 - 90).toBe(110);
  });
  it("★★★ a card: owed at the start = owed today + payments − charges", () => {
    const lines = [line("b", "2026-06-02", -300), line("b", "2026-06-20", 2078.5), line("b", "2026-07-03", -78.5)];
    const p = bankOpeningPlan({ connections: [conn([card])], lines, bankAccounts: accts });
    expect(p.balances).toEqual({ "2200": 2110 });           // 410 + (−300 + 2078.5 − 78.5)
    expect(p.accounts[0]).toMatchObject({ owed: true, amount: 2110 });
  });
  it("★★ both accounts, and lines still unanswered count (booked or not — the bank's record is the record)", () => {
    const lines = [line("a", "2026-06-05", -10), line("b", "2026-06-03", -5)];
    const p = bankOpeningPlan({ connections: [conn([checking, card])], lines, bankAccounts: accts });
    expect(p).toMatchObject({ asOf: "2026-06-03", balances: { "1010": 120, "2200": 405 } });
  });
  it("★★ with a start date already set: only lines from it count, and the balance is as of it", () => {
    const lines = [line("a", "2026-06-05", -10, "skipped"), line("a", "2026-07-01", -40)];
    const p = bankOpeningPlan({ connections: [conn([checking])], lines, bankAccounts: accts, cutoffDate: "2026-07-01" });
    expect(p).toMatchObject({ asOf: "2026-07-01", balances: { "1010": 150 } });
  });
  it("★★ waits: lines still being taken in, a balance not yet reported, nothing connected", () => {
    expect(bankOpeningPlan({ connections: [conn([checking])], lines: [line("a", "2026-06-01", 5, "new")], bankAccounts: accts })).toBe(null);
    expect(bankOpeningPlan({ connections: [conn([{ ...checking, current: null }])], lines: [], bankAccounts: accts })).toBe(null);
    expect(bankOpeningPlan({ connections: [conn([checking], { status: "disconnected" })], lines: [], bankAccounts: accts })).toBe(null);
    expect(bankOpeningPlan({ connections: [conn([{ ...checking, bank_account_id: null }])], lines: [], bankAccounts: accts })).toBe(null);
  });
  it("★ no history yet: today's balance, as of today — once synced and a day old (C811: never before the history can arrive)", () => {
    const now = Date.parse("2026-11-29T12:00:00Z");
    const old = { last_synced_at: "2026-11-29T11:00:00Z", created_at: "2026-11-27T00:00:00Z" };
    expect(bankOpeningPlan({ connections: [conn([checking], old)], lines: [], bankAccounts: accts, today: "2026-11-29", now })).toMatchObject({ asOf: "2026-11-29", balances: { "1010": 110 } });
  });
  it("★ said back in plain words", () => {
    expect(BANK_OPENING_COPY.set([{ name: "Chase Plaid Checking ••0000", amount: 900, owed: false }, { name: "Card", amount: 2110, owed: true }]))
      .toBe("Starting balances set from your bank — Chase Plaid Checking ••0000: $900.00, Card: $2,110.00 owed.");
  });
});

describe("C796 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  const i = app.indexOf("const bankOpeningTriedRef = useRef(null);");
  const block = app.slice(i, app.indexOf("const connectBank = async", i));
  it("★★★ posted once, only with no starting position, never over something booked before the start", () => {
    expect(block).toContain("if (!companyDataLoaded || !currentCompany?.id || openingPosted || isViewer || trialLocked) return;");
    expect(block).toContain("if (bankOpeningTriedRef.current === currentCompany.id) return;");
    const guard = block.indexOf("if (preCutoffActivity(invoices, plan.asOf).length) return;");
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(block.indexOf("await postOpeningBalances(plan.balances, { asOf: plan.asOf })"));
    expect(block).toContain("if (!cutoffDate) { const okc = await saveCutoffDate(plan.asOf); if (!okc) return; }");
    expect(block).toContain('logAudit("opening_balance_from_bank"');
  });
  it("★★ the lines it reads carry the account and the amount", () => {
    expect(app).toContain('supabase.from("bank_feed_lines").select("connection_id, feed_account_id, amount, status, date")');
  });
});
