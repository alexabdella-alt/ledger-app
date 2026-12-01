// ★★ C818 — QuickBooks history and a bank connection don't book the same money twice, in either order; and a bank can
// begin where QuickBooks stops, this month, or today.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { markAlreadyBooked } from "../src/lib/openingBalanceProposal.js";
import { qboBankOverlap } from "../src/lib/qboCutoff.js";
import { fromChoices, qboThroughDate, feedGroups } from "../src/lib/bankFeed.js";

// A QuickBooks row as the ledger holds it: filed against QuickBooks' own bank (Cash 1010), not the card (2200).
const qbo = (id, date, amount, gl = "6400") => ({ id, db_entry_id: id, source: "qbo_import", date, amount, gl_code: gl, secondary_gl_code: "1010", debit_credit: "debit", status: "booked" });
const line = (date, amount) => ({ date, amount, money_in: amount > 0, description: "UBER *TRIP" });

describe("C818 — bank first after QuickBooks: the bank's lines that QuickBooks already has", () => {
  it("★★★ a card charge QuickBooks filed under Cash, dated two days earlier, is already in the books", () => {
    const [a] = markAlreadyBooked([line("2026-06-05", -18.4)], [qbo("q1", "2026-06-03", 18.4)], { offsetCode: "2200" });
    expect(a).toMatchObject({ already_booked: true, told_match: "q1" });
  });
  it("★★★ each QuickBooks row covers ONE bank line; a second identical charge is new money", () => {
    const r = markAlreadyBooked([line("2026-06-05", -15), line("2026-06-06", -15)], [qbo("q1", "2026-06-05", 15)], { offsetCode: "2200" });
    expect(r.map((x) => x.already_booked)).toEqual([true, false]);
  });
  it("★★ a QuickBooks row a bank line is already linked to (an earlier piece) is not claimed again", () => {
    const [a] = markAlreadyBooked([line("2026-06-05", -15)], [qbo("q1", "2026-06-05", 15)], { offsetCode: "2200", claimed: new Set(["q1"]) });
    expect(a.already_booked).toBe(false);
  });
  it("★★ wrong amount, wrong direction, or too far apart → not the same money", () => {
    expect(markAlreadyBooked([line("2026-06-05", -18.41)], [qbo("q1", "2026-06-05", 18.4)], { offsetCode: "2200" })[0].already_booked).toBe(false);
    expect(markAlreadyBooked([line("2026-06-05", 18.4)], [qbo("q1", "2026-06-05", 18.4)], { offsetCode: "2200" })[0].already_booked).toBe(false);
    expect(markAlreadyBooked([line("2026-06-25", -18.4)], [qbo("q1", "2026-06-05", 18.4)], { offsetCode: "2200" })[0].already_booked).toBe(false);
  });
  it("★ a QuickBooks deposit (income, credit) matches money in — on its own account or another", () => {
    const dep = { ...qbo("q2", "2026-06-05", 500, "4000"), debit_credit: "credit" };
    expect(markAlreadyBooked([line("2026-06-06", 500)], [dep], { offsetCode: "1010" })[0].already_booked).toBe(true);
    expect(markAlreadyBooked([line("2026-06-06", 500)], [dep], { offsetCode: "2200" })[0].already_booked).toBe(true);
    expect(markAlreadyBooked([line("2026-06-06", -500)], [dep], { offsetCode: "2200" })[0].already_booked).toBe(false);
  });
  it("★★ the match is stored on the statement line, so it is claimed for good", () => {
    expect(readFileSync("src/lib/bankStatements.js", "utf8")).toContain("...(t.already_booked && t.told_match ? { journal_entry_id: String(t.told_match) } : {}),");
  });
});

describe("C818 — QuickBooks after the bank: rows the bank already brought in", () => {
  const bankEntry = (id, date, amount, dc = "debit") => ({ id, db_entry_id: id, source: "bank_statement", bank_account_id: "ba1", date, amount, debit_credit: dc, status: "booked" });
  it("★★★ a row the bank booked is matched (any vendor name); a row matching a waiting question is matched to that line; each used once", () => {
    const rows = [{ date: "2026-06-03", amount: 18.4, name: "Uber" }, { date: "2026-06-10", amount: 40, name: "Target" }, { date: "2026-06-10", amount: 40, name: "Target" }, { date: "2026-06-12", amount: -500, name: "Client" }];
    const m = qboBankOverlap(rows, {
      entries: [bankEntry("e1", "2026-06-05", 18.4), bankEntry("e2", "2026-06-13", 500, "credit")],
      heldLines: [{ kind: "line", id: "sxl_1", date: "2026-06-11", amount: -40 }],
    });
    expect(m.get(0)).toEqual({ kind: "entry", id: "e1" });
    expect(m.get(1)).toEqual({ kind: "line", id: "sxl_1" });
    expect(m.has(2)).toBe(false);   // the second $40 is new
    expect(m.get(3)).toEqual({ kind: "entry", id: "e2" });
  });
  it("★★ too far apart in date → not the same money", () => {
    expect(qboBankOverlap([{ date: "2026-06-03", amount: 18.4 }], { entries: [bankEntry("e1", "2026-06-20", 18.4)] }).size).toBe(0);
    expect(qboBankOverlap([{ date: "2026-06-20", amount: 18.4 }], { entries: [bankEntry("e1", "2026-06-10", 18.4)] }).size).toBe(0);
  });
  it("★★ only the bank's own entries count — not another QuickBooks row or a typed one", () => {
    const m = qboBankOverlap([{ date: "2026-06-03", amount: 18.4 }], { entries: [{ id: "x", source: "upload", date: "2026-06-03", amount: 18.4, debit_credit: "debit" }] });
    expect(m.size).toBe(0);
  });
  it("★★★ wired: skipped when the bank booked it; imported and the question settled when it was waiting", () => {
    const v = readFileSync("src/components/views/QBOImportView.jsx", "utf8");
    expect(v).toContain('if (hit && hit.kind === "entry") { bankCovered++; continue; }');
    expect(v).toContain('patch: { status: "already_booked", journal_entry_id: String(je.id), exception_reason: null }, label: "qbo_settles_bank_line"');
    expect(v).toContain('["Already in from your bank", result.bankCovered.toLocaleString()]');
  });
});

describe("C818 — where a connection begins", () => {
  it("★★★ with QuickBooks history: the day after it ends comes first; never before the books' start", () => {
    const c = fromChoices("2026-12-01", 730, { floor: "2026-01-01", qboThrough: "2026-11-15" });
    expect(c[0]).toMatchObject({ key: "qbo", from: "2026-11-16" });
    expect(c.every((x) => x.from >= "2026-01-01")).toBe(true);
    expect(c.map((x) => x.key)).toEqual(["qbo", "start", "m6", "m3", "month"]);
  });
  it("★★ just this month, or only from today", () => {
    expect(fromChoices("2026-12-15", 180).filter((x) => ["month", "today"].includes(x.key)).map((x) => x.from)).toEqual(["2026-12-01", "2026-12-15"]);
  });
  it("★★ the last day of QuickBooks history in the books (live rows only)", () => {
    expect(qboThroughDate([{ source: "qbo_import", date: "2026-11-15" }, { source: "qbo_import", date: "2026-11-20", deleted_at: "x" }, { source: "upload", date: "2026-12-01" }])).toBe("2026-11-15");
    expect(qboThroughDate([])).toBeNull();
  });
  it("★★★ lines before where a connection begins are set aside", () => {
    const conn = { id: "c1", status: "active", accounts: [{ feed_account_id: "a", kind: "checking", bank_account_id: "ba1", from_date: "2026-11-16" }] };
    const lines = [{ id: "1", connection_id: "c1", feed_account_id: "a", date: "2026-11-15", status: "new" }, { id: "2", connection_id: "c1", feed_account_id: "a", date: "2026-11-16", status: "new" }];
    const { groups, skipIds } = feedGroups({ lines, connections: [conn], cutoffDate: "2026-01-01" });
    expect(skipIds).toEqual(["1"]);
    expect(groups[0].lines.map((l) => l.id)).toEqual(["2"]);
  });
  it("★★ wired: the choice is stamped on the connection's accounts; adding another bank after QuickBooks starts where it ends", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toContain('const accounts = conn.accounts.map((a) => (a && a.kind ? { ...a, from_date: fromDate } : a));');
    expect(readFileSync("src/components/HomeBankSync.jsx", "utf8")).toContain('connectBank({ from: choices[0] && choices[0].key === "qbo" ? choices[0].from : null })');
  });
});
