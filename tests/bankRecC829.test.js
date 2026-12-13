// ★★ C829 — the bank reconciliation claims exactly what is proven. (1) The pieces Shadow files from the bank connection
// ("… — bank connection 2026-07-02 to 2026-07-23.csv") no longer raise "check it against the bank" cards: they end
// wherever 40 lines ended, so the balance they asked for is on no statement, and the live comparison with the bank's
// balance (C820) already does that check. (2) Under a match, the account says since when it has been checked, and
// that the history before then came from the bank but has not been checked against a statement.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { isFeedStatement } from "../src/lib/statementLifecycle.js";
import { feedFileName, bankTieOut, TIE_OUT_COPY, FEED_PIECE } from "../src/lib/bankFeed.js";

const conn = (accounts, extra = {}) => ({ id: "c1", status: "active", institution_name: "U.S. Bank", created_at: "2026-12-01T15:00:00Z", accounts, ...extra });
const card = { feed_account_id: "b", kind: "credit_card", bank_account_id: "ba2", name: "Credit Card - 9314", mask: "9314", current: 1721.7 };
const accts = [{ id: "ba2", gl_code: "2200" }];
const line = (date, status = "handed", extra = {}) => ({ connection_id: "c1", feed_account_id: "b", date, amount: -5, status, ...extra });

describe("C829 — bank-connection pieces get no 'check it against the bank' card", () => {
  it("★★★ every name feedFileName makes is recognised (the two can't drift apart)", () => {
    const g = (dates) => ({ feedAccount: card, institution: "U.S. Bank", lines: dates.map((d) => ({ date: d })) });
    for (const name of [feedFileName(g(["2026-07-02", "2026-07-23"])), feedFileName(g(["2026-11-27"]))]) {
      expect(isFeedStatement({ source_filename: name }), name).toBe(true);
    }
    expect(isFeedStatement({ source_filename: "U.S. Bank Credit Card - 9314 ••9314 — bank connection 2026-06-04 to 2026-07-01.csv" })).toBe(true);
  });
  it("★★★ a statement the owner uploaded is NOT one — it still gets its card", () => {
    for (const n of ["usbank_nov_2026.pdf", "statement — bank connection notes.pdf", "Chase checking 2026-11.csv", "Card — bank connection 2026-07-02 to 2026-07-23.csv.pdf", "", null]) {
      expect(isFeedStatement({ source_filename: n }), String(n)).toBe(false);
    }
    expect(isFeedStatement(null)).toBe(false);
  });
  it("★★ wired: the Team queue loader drops them before building statement cards", () => {
    const src = readFileSync("src/App.jsx", "utf8");
    expect(src).toMatch(/const stmtItems = \(stmts \|\| \[\]\)\.filter\(\(s\) => !withExc\.has\(String\(s\.id\)\) && !isFeedStatement\(s\)\)/);
    expect(FEED_PIECE).toBe(40);
  });
});

describe("C829 — a match says what it proves", () => {
  it("★★★ history before connecting: checked since the connection day — and (C843) no caveat about the earlier stretch", () => {
    const [t] = bankTieOut({ connections: [conn([card])], bankAccounts: accts, balanceOf: () => 1721.7,
      feedLines: [line("2026-06-04"), line("2026-11-27"), line("2026-05-01", "removed")] });
    expect(t.status).toBe("match");
    expect(t.checkedSince).toMatch(/^2026-12-0[12]$/);   // local day of 15:00 UTC
    expect(t.historyFrom).toBe("2026-06-04");            // a withdrawn line doesn't count as history
    const s = TIE_OUT_COPY.checkedSince(t);
    expect(s).toMatch(/^Checked against your bank since [^.]+\.$/);
    expect(s).not.toMatch(/statement|Jun/);   // C843 — the operator asked for it off
  });
  it("★★ no history before connecting: just the date, no warning", () => {
    expect(TIE_OUT_COPY.checkedSince({ checkedSince: "2026-12-01", historyFrom: "2026-12-03" })).toMatch(/^Checked against your bank since [^.]+\.$/);
    expect(TIE_OUT_COPY.checkedSince({ checkedSince: "2026-12-01", historyFrom: null })).not.toMatch(/statement/);
  });
  it("★ no connection date: says nothing rather than guessing", () => {
    expect(TIE_OUT_COPY.checkedSince({ checkedSince: null, historyFrom: "2026-06-04" })).toBeNull();
    const [t] = bankTieOut({ connections: [conn([card], { created_at: null })], bankAccounts: accts, balanceOf: () => 1721.7 });
    expect(t.checkedSince).toBeNull();
  });
  it("★★ wired: shown on Home only under a match (never beside a difference)", () => {
    const src = readFileSync("src/components/HomeBankSync.jsx", "utf8");
    expect(src).toContain('{t.status === "match" && !(cs && cs.status === "match") && TIE_OUT_COPY.checkedSince(t) && <div data-bank-tie-since');   // C843 — not under a statement match
  });
});
