// C841 — after a sync takes the bank's lines into the books, the screen must stop counting them as "waiting".
// Live case (Test Plaid Real, 2026-12-13): the card matched its bank to the cent ($385.75 both), but Home read
// "Your books differ from the bank by $1,419.02" — the 15 lines of that sync, counted in the books AND as waiting.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { bankTieOut, cardStatementChecks } from "../src/lib/bankFeed.js";

const app = readFileSync("src/App.jsx", "utf8");
const block = (start, end) => {
  const i = app.indexOf(start);
  expect(i).toBeGreaterThan(-1);
  const j = app.indexOf(end, i + start.length);
  expect(j).toBeGreaterThan(i);
  return app.slice(i, j);
};

describe("C841 — the waiting lines are re-read once they are in the books", () => {
  it("handBankFeedLines re-reads the lines after booking (and after skipping pre-cutoff ones)", () => {
    const hand = block("const handBankFeedLines = async", "const settlingMovesRef = useRef(false);");
    const refresh = hand.indexOf("await refreshBankFeedLines(currentCompany.id)");
    expect(refresh).toBeGreaterThan(-1);
    // after the loop that marks lines handed, not before it
    const mark = hand.indexOf('patch: { status: "handed"');
    expect(mark).toBeGreaterThan(-1);
    expect(refresh).toBeGreaterThan(mark);
    expect(hand.slice(refresh - 60, refresh)).toMatch(/if \(handed \|\| skipIds\.length\)/);
  });

  it("the re-read is the same query the connection load uses, and a company switch wins", () => {
    const fn = block("const refreshBankFeedLines = async", "const loadBankConnections = async");
    expect(fn).toContain('.in("status", ["handed", "new"])');
    expect(fn).toMatch(/if \(!flErr && stillOn\(cid\)\) setBankFeedLineRows\(fl \|\| \[\]\);/);
    const load = block("const loadBankConnections = async", "const handBankFeedLines = async");
    expect(load).toContain("await refreshBankFeedLines(cid);");
    expect(load).not.toContain('from("bank_feed_lines")');   // one query, not two that can drift
  });

  // The arithmetic the stale copy produced, so the reason for the re-read stays visible.
  const conn = { id: "c1", status: "active", created_at: "2026-12-01T07:00:00Z", institution_name: "U.S. Bank",
    accounts: [{ kind: "credit_card", bank_account_id: "b1", feed_account_id: "f1", current: 385.75, name: "Credit Card - 9314", mask: "9314" }] };
  const bankAccounts = [{ id: "b1", gl_code: "2200", type: "credit_card" }];
  const lines = (status) => [
    { connection_id: "c1", feed_account_id: "f1", amount: 1721.70, status, date: "2026-12-10" },   // the payment (money in)
    { connection_id: "c1", feed_account_id: "f1", amount: -302.68, status, date: "2026-12-07" },   // the charges (money out)
  ];
  const tie = (status) => bankTieOut({ connections: [conn], bankAccounts, balanceOf: () => 385.75, feedLines: lines(status) })[0];

  it("lines still marked new after booking read as a $1,419.02 gap; marked handed, the card matches", () => {
    const stale = tie("new");
    expect(stale.status).toBe("off");
    expect(stale.diff).toBe(1419.02);
    const fresh = tie("handed");
    expect(fresh.status).toBe("match");
    expect(fresh.diff).toBe(0);
  });

  it("the card-statement check reads the same lines, so it is fixed by the same re-read", () => {
    expect(typeof cardStatementChecks).toBe("function");
    const src = readFileSync("src/lib/bankFeed.js", "utf8");
    const i = src.indexOf("export function cardStatementChecks");
    expect(i).toBeGreaterThan(-1);
    expect(src.slice(i, i + 3000)).toMatch(/feedLines/);
  });
});
