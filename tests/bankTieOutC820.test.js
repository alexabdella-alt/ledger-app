// ★★★ C820 — every connected account is checked against what the bank says it holds: books + what's still waiting on a
// question = the bank's balance. Money booked twice pushes the books past the bank; money missed leaves them short.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { bankTieOut, tieOutLean, possibleDoubles, matchedConnectedIds, TIE_OUT_COPY } from "../src/lib/bankFeed.js";

const now = Date.parse("2026-12-01T12:00:00Z");
const conn = (accounts, extra = {}) => ({ id: "c1", status: "active", institution_name: "U.S. Bank", last_synced_at: "2026-12-01T10:00:00Z", accounts, ...extra });
const card = { feed_account_id: "b", kind: "credit_card", bank_account_id: "ba2", name: "Credit Card", mask: "9314", current: 1721.7 };
const chk = { feed_account_id: "a", kind: "checking", bank_account_id: "ba1", name: "Checking", mask: "0000", current: 5000 };
const accts = [{ id: "ba1", gl_code: "1010" }, { id: "ba2", gl_code: "2200" }];
const tie = (books, extra = {}) => bankTieOut({ connections: [conn([card, chk])], bankAccounts: accts, balanceOf: (code) => books[code] ?? 0, ...extra });

describe("C820 — the books against the bank", () => {
  it("★★★ agree → matches", () => {
    const t = tie({ "2200": 1721.7, "1010": 5000 });
    expect(t.map((x) => [x.bankAccountId, x.status])).toEqual([["ba2", "match"], ["ba1", "match"]]);
  });
  it("★★★ a charge booked twice: the books owe more than the bank → off, and it leans 'counted twice'", () => {
    const [c] = tie({ "2200": 1740.1, "1010": 5000 });
    expect(c).toMatchObject({ status: "off", diff: -18.4 });
    expect(tieOutLean(c)).toBe("more");
  });
  it("★★★ a deposit missed: the books hold less than the bank → off, and it leans 'missing'", () => {
    const [, k] = tie({ "2200": 1721.7, "1010": 4500 });
    expect(k).toMatchObject({ status: "off", diff: 500 });
    expect(tieOutLean(k)).toBe("less");
  });
  it("★★★ what the bank sent that is still waiting on a question counts — a held charge raises what a card owes; a held deposit raises cash", () => {
    const held = [{ kind: "line", bank_account_id: "ba2", amount: -21.7 }, { kind: "line", bank_account_id: "ba1", amount: 300 }];
    const t = tie({ "2200": 1700, "1010": 4700 }, { heldLines: held });
    expect(t.map((x) => x.status)).toEqual(["match", "match"]);
    const feed = [{ status: "new", connection_id: "c1", feed_account_id: "b", amount: -21.7 }, { status: "handed", connection_id: "c1", feed_account_id: "b", amount: -999 }];
    expect(tie({ "2200": 1700, "1010": 5000 }, { feedLines: feed })[0].status).toBe("match");   // a handed line is already in the books
  });
  it("★★ no starting balance yet → nothing to compare (never a false 'off')", () => {
    const t = tie({}, { hasOpening: () => false });
    expect(t.every((x) => x.status === "not_started")).toBe(true);
  });
  it("★ a disconnected connection, an account the bank gave no balance for, or one with no category is left out", () => {
    expect(bankTieOut({ connections: [conn([card], { status: "disconnected" })], bankAccounts: accts, balanceOf: () => 0 })).toEqual([]);
    expect(bankTieOut({ connections: [conn([{ ...card, current: null }])], bankAccounts: accts, balanceOf: () => 0 })).toEqual([]);
    expect(bankTieOut({ connections: [conn([card])], bankAccounts: [{ id: "ba2" }], balanceOf: () => 0 })).toEqual([]);
  });
  it("★★ said plainly, including that a pending charge can be the gap", () => {
    expect(TIE_OUT_COPY.less).toMatch(/pending/);
    expect(TIE_OUT_COPY.more).toMatch(/counted twice/);
  });
});

describe("C820 — 'matched' now means it agrees", () => {
  it("★★★ synced recently AND agreeing with the bank — synced alone no longer counts", () => {
    const t = tie({ "2200": 1740.1, "1010": 5000 });
    expect([...matchedConnectedIds([conn([card, chk])], t, now)]).toEqual(["ba1"]);
    expect([...matchedConnectedIds([conn([card, chk], { last_synced_at: "2026-11-01T00:00:00Z" })], tie({ "2200": 1721.7, "1010": 5000 }), now)]).toEqual([]);
  });
  it("★★ Home, the trust line and the bell read it", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toContain("liveAccountIds: matchedConnectedIds(bankConnections, bankTie) }");
    expect(app).toContain("feedLines: bankFeedLineRows, heldLines: statementExceptions }");
    expect(readFileSync("src/components/HomeBankSync.jsx", "utf8")).toContain("data-bank-tie={t.status}");
  });
});

describe("C820 — the likeliest doubles", () => {
  const e = (id, date, amount, source, extra = {}) => ({ id, date, amount, source, vendor: id, secondary_gl_code: "2200", gl_code: "6400", debit_credit: "debit", status: "booked", ...extra });
  it("★★★ same amount on this account within a few days; a QuickBooks row with a bank line first", () => {
    const list = [e("u1", "2026-06-03", 18.4, "qbo_import"), e("u2", "2026-06-05", 18.4, "bank_statement"), e("s1", "2026-07-01", 9.99, "bank_statement"), e("s2", "2026-07-02", 9.99, "bank_statement"),
      e("far1", "2026-08-01", 50, "bank_statement"), e("far2", "2026-08-30", 50, "bank_statement"), e("other", "2026-06-04", 18.4, "bank_statement", { secondary_gl_code: "1010" }),
      e("in", "2026-07-02", 9.99, "bank_statement", { debit_credit: "credit" })];
    const d = possibleDoubles(list, "2200");
    expect(d.map((p) => [p.a.id, p.b.id])).toEqual([["u1", "u2"], ["s1", "s2"]]);
    expect(d[0].mixed).toBe(true);
  });
});
