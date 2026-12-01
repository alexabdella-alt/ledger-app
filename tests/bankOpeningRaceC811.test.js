// ★★★ C811 — the first real connection set the start date to TODAY before the bank's history arrived, so all 297
// transactions were set aside as "before the start". The opening now waits for the history; a start date the bank
// chose that way is repaired (moved back to the earliest line) when nothing else is in the books.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { bankOpeningPlan, bankOpeningRepairPlan, BANK_OPENING_COPY } from "../src/lib/bankFeed.js";

const now = Date.parse("2026-12-01T07:07:36Z");
const card = { feed_account_id: "b", kind: "credit_card", bank_account_id: "ba2", name: "Credit Card - 9314", mask: "9314", current: 1721.7 };
const conn = (extra = {}) => ({ id: "c1", status: "active", institution_name: "U.S. Bank", accounts: [card], created_at: "2026-12-01T07:07:35Z", ...extra });
const accts = [{ id: "ba2", gl_code: "2200" }];
const line = (id, date, amount, status = "skipped") => ({ id, connection_id: "c1", feed_account_id: "b", date, amount, status });

describe("C811 — the starting balance waits for the bank's history", () => {
  it("★★★ the race: connected 1 second ago, never synced, no lines → NOT today (it used to be)", () => {
    expect(bankOpeningPlan({ connections: [conn()], lines: [], bankAccounts: accts, today: "2026-12-01", now })).toBeNull();
  });
  it("★★ synced once but the bank sent nothing and the connection is young → still waits", () => {
    expect(bankOpeningPlan({ connections: [conn({ last_synced_at: "2026-12-01T07:07:40Z" })], lines: [], bankAccounts: accts, today: "2026-12-01", now })).toBeNull();
  });
  it("★★ once the lines are in, it goes ahead from the earliest one", () => {
    const p = bankOpeningPlan({ connections: [conn()], lines: [line("1", "2026-06-04", -50, "handed")], bankAccounts: accts, now });
    expect(p.asOf).toBe("2026-06-04");
  });
  it("★ C817: a start date the owner chose is used — but a brand-new connection still waits for the lines since it", () => {
    expect(bankOpeningPlan({ connections: [conn()], lines: [], bankAccounts: accts, cutoffDate: "2026-07-01", now })).toBeNull();
    const old = conn({ created_at: "2026-11-20T00:00:00Z", last_synced_at: "2026-12-01T07:00:00Z" });
    expect(bankOpeningPlan({ connections: [old], lines: [], bankAccounts: accts, cutoffDate: "2026-12-01", now })).toMatchObject({ asOf: "2026-12-01" });
  });
});

describe("C811 — repairing a start date the bank chose too early", () => {
  const skipped = [line("1", "2026-06-04", -100), line("2", "2026-08-01", 300), line("3", "2026-11-27", -21.7)];
  const opening = { source: "opening_balance", status: "booked", date: "2026-12-01" };
  const base = { connections: [conn()], skipped, bankAccounts: accts, cutoffDate: "2026-12-01", bankSetCutoff: "2026-12-01", entries: [opening] };
  it("★★★ moves the start back to the earliest set-aside line and recomputes the card's starting balance from all of them", () => {
    const r = bankOpeningRepairPlan(base);
    expect(r.asOf).toBe("2026-06-04");
    expect(r.lineIds).toEqual(["1", "2", "3"]);
    // owed at the start = owed today + money in − money out (lines are money-in positive): 1721.70 + (−100 + 300 − 21.70)
    expect(r.balances).toEqual({ "2200": 1900 });
  });
  it("★★★ only when the bank chose the start date — an owner's own choice is left alone", () => {
    expect(bankOpeningRepairPlan({ ...base, bankSetCutoff: null })).toBeNull();
    expect(bankOpeningRepairPlan({ ...base, bankSetCutoff: "2026-11-01" })).toBeNull();
  });
  it("★★★ never once real activity is in the books (a person decides then)", () => {
    expect(bankOpeningRepairPlan({ ...base, entries: [opening, { source: "upload", status: "booked", date: "2026-12-01" }] })).toBeNull();
    expect(bankOpeningRepairPlan({ ...base, entries: [opening, { source: "upload", status: "voided", date: "2026-12-01" }] })).not.toBeNull();
  });
  it("★ nothing set aside, or lines from an account no longer fed → nothing to do", () => {
    expect(bankOpeningRepairPlan({ ...base, skipped: [] })).toBeNull();
    expect(bankOpeningRepairPlan({ ...base, skipped: [{ ...skipped[0], feed_account_id: "zz" }] })).toBeNull();
    expect(bankOpeningRepairPlan({ ...base, connections: [conn({ status: "disconnected" })] })).toBeNull();
  });
  it("★ said plainly", () => {
    expect(BANK_OPENING_COPY.redone(297, "2026-06-04")).toBe("We moved your start date back to 2026-06-04 so your bank's history counts — 297 transactions are coming into your books now.");
  });
  it("★★ wired: the start date moves first, the starting balances are re-posted there (put back if that fails), then the lines come in and a sync takes them", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    const i = app.indexOf("const bankOpeningRepairRef = useRef(null);");
    const block = app.slice(i, app.indexOf("// ★ C807 — while Link is open", i));
    const order = ['updateCompanyRow(cid, { cutoff_date: plan.asOf }', "postOpeningBalances(plan.balances, { asOf: plan.asOf })", 'patch: { status: "new" }', "syncBankFeedsRef.current?.({ quiet: true })"].map((s) => block.indexOf(s));
    expect(order.every((n) => n > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(block).toContain("if (!ok) { if (await updateCompanyRow(cid, { cutoff_date: oldCutoff }, \"cutoff\")) setCutoffDate(oldCutoff); return; }");
    expect(block).toContain('.eq("action", "opening_balance_from_bank")');
  });
});

describe("C813 — waiting lines are taken in when the app opens", () => {
  it("★★ the on-open sync also runs when lines the bank sent are still waiting, not only every six hours", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toContain('if (!syncDue(bankConnections) && !(bankFeedLineRows || []).some((l) => l && l.status === "new")) return;');
    expect(app).toContain("}, [companyDataLoaded, currentCompany?.id, bankConnections, bankFeedLineRows]);");
  });
});
