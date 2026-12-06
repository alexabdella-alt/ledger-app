import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { openingRowsFromEntry, openingGridValues, bankFallbackFor } from "../src/lib/openingGrid.js";
import { reportRangeBounds, reportRangeDates, reportPeriodChoices, emptyPeriodOffer, inReportRange } from "../src/lib/reportRange.js";

const read = (p) => readFileSync(p, "utf8");

// EazyRepair, 2026-12-06: the opening entry posted, the record rows were refused (Support Mode, pre-111).
const ENTRY = {
  id: "abfe05cd", entry_date: "2019-06-28",
  journal_entry_lines: [
    { debit: 3005.93, credit: 0, accounts: { code: "1000", name: "Cash & Cash Equivalents", category: "Assets" } },
    { debit: 0, credit: 3005.93, accounts: { code: "3400", name: "Opening Balance Equity", category: "Equity" } },
  ],
};
const BANK = [{ id: "b1", name: "Primary Checking", gl_code: "1000", current_balance: 942.82 }];

describe("C836 — the starting position read from the books when its record rows are missing", () => {
  it("★★ builds the rows from the entry, each at its natural balance, readable but not writable", () => {
    const rows = openingRowsFromEntry(ENTRY);
    expect(rows).toEqual([
      { id: null, account_code: "1000", account_name: "Cash & Cash Equivalents", balance: 3005.93, as_of_date: "2019-06-28", journal_entry_id: "abfe05cd", posted: true, fromLedger: true },
      { id: null, account_code: "3400", account_name: "Opening Balance Equity", balance: 3005.93, as_of_date: "2019-06-28", journal_entry_id: "abfe05cd", posted: true, fromLedger: true },
    ]);
  });

  it("★★★ the screen then shows day one ($3,005.93), not the bank's month-end balance ($942.82)", () => {
    const accts = [{ code: "1000", category: "Assets" }];
    // Before: no rows → the bank's balance pre-fills cash, and Save would post it as day one.
    expect(openingGridValues({ accounts: accts, saved: [], bankAccounts: BANK }).values["1000"]).toBe(942.82);
    expect(bankFallbackFor({}, BANK, { hasSavedOpening: false })["1000"]).toBe(942.82);
    // After: the entry's own figure, and the bank no longer stands in.
    const saved = openingRowsFromEntry(ENTRY);
    expect(openingGridValues({ accounts: accts, saved, bankAccounts: BANK }).values["1000"]).toBe(3005.93);
    expect(bankFallbackFor({}, BANK, { hasSavedOpening: saved.length > 0 })["1000"]).toBeUndefined();
  });

  it("a liability is positive when owed; lines on one account add; zero and unknown lines drop; no entry → none", () => {
    const rows = openingRowsFromEntry({ id: "e", entry_date: "2026-01-01", journal_entry_lines: [
      { debit: 0, credit: 500, accounts: { code: "2100", name: "Card", category: "Liabilities" } },
      { debit: 0, credit: 25, accounts: { code: "2100", name: "Card", category: "Liabilities" } },
      { debit: 10, credit: 10, accounts: { code: "1200", name: "AR", category: "Assets" } },
      { debit: 5, credit: 0, accounts: null },
    ] });
    expect(rows.map(r => [r.account_code, r.balance])).toEqual([["2100", 525]]);
    expect(openingRowsFromEntry(null)).toEqual([]);
    expect(openingRowsFromEntry({ id: "x" })).toEqual([]);
  });

  it("★ the loader falls back to the posted opening entry only when there are no rows, and never overwrites real rows", () => {
    const app = read("src/App.jsx");
    const at = app.indexOf("★ C836 — no record rows");
    const block = app.slice(at, at + 1600);
    expect(block).toContain("if (!obMapped.length) {");
    expect(block).toContain('.eq("source", "opening_balance").eq("status", "posted").is("deleted_at", null)');
    expect(block).toContain("openingRowsFromEntry(oj?.[0])");
    expect(block).toContain("setOpeningBalances(prev => (prev && prev.length ? prev : fromLedger))");
    expect(block).toContain("stillOn(cid)");
    // Rows from the ledger have no id, so "redo setup" — which writes by id — can never touch them.
    expect(app).toContain("const ids = (openingBalances || []).filter(b => b.posted && b.id).map(b => b.id);");
  });
});

describe("C836 — report periods: one row of plain choices", () => {
  const nov = new Date(2026, 10, 15);
  it("★ the choices, in an owner's words, fiscal-aware", () => {
    expect(reportPeriodChoices().map(([, l]) => l)).toEqual(["This month", "Last month", "This quarter", "This year", "Last year", "All time", "Pick dates"]);
    expect(reportPeriodChoices("06-30").map(([, l]) => l)).toContain("Last fiscal year");
    expect(reportPeriodChoices().map(([v]) => v)).toEqual(["thismonth", "lastmonth", "thisquarter", "ytd", "lastyear", "all", "custom"]);
  });

  it("★ this quarter and last year, calendar and fiscal", () => {
    expect(reportRangeBounds("thisquarter", nov)).toEqual({ from: "2026-10-01", to: "2026-12-31" });
    expect(reportRangeBounds("thisquarter", new Date(2026, 0, 2))).toEqual({ from: "2026-01-01", to: "2026-03-31" });
    expect(reportRangeBounds("lastyear", nov)).toEqual({ from: "2025-01-01", to: "2025-12-31" });
    // July–June fiscal year: November is Q2 of FY starting 2026-07-01; last year is 2025-07-01 → 2026-06-30
    expect(reportRangeBounds("thisquarter", nov, { fiscalYearEnd: "06-30" })).toEqual({ from: "2026-10-01", to: "2026-12-31" });
    expect(reportRangeBounds("thisquarter", new Date(2026, 7, 5), { fiscalYearEnd: "06-30" })).toEqual({ from: "2026-07-01", to: "2026-09-30" });
    expect(reportRangeBounds("lastyear", nov, { fiscalYearEnd: "06-30" })).toEqual({ from: "2025-07-01", to: "2026-06-30" });
    expect(reportRangeDates("lastyear", nov)).toEqual({ from: "2025-01-01", to: "2025-12-31" });
    expect(inReportRange("2025-12-31", "lastyear", { now: nov })).toBe(true);
    expect(inReportRange("2026-01-01", "lastyear", { now: nov })).toBe(false);
  });

  it("★★ an empty period over books with entries elsewhere names the span and offers it", () => {
    const o = emptyPeriodOffer({ inRangeCount: 0, liveDates: ["2019-07-31", "2019-06-28", "2019-07-03", "bad"] });
    expect(o).toEqual({ from: "2019-06-28", to: "2019-07-31", text: "Your books have entries from Jun 28, 2019 to Jul 31, 2019.", button: "Show that period" });
    expect(emptyPeriodOffer({ inRangeCount: 3, liveDates: ["2019-06-28"] })).toBe(null);
    expect(emptyPeriodOffer({ inRangeCount: 0, liveDates: [] })).toBe(null);
  });

  it("★ the screen: opens on This year, date boxes only for Pick dates, and the offer sets that span", () => {
    const v = read("src/components/views/ReportsView.jsx");
    expect(v).toContain('setReportRange("ytd");   // C836');
    expect(v).not.toContain("<select value={reportRange}");
    expect(v).toContain("reportPeriodChoices(fyEnd).map(");
    expect(v).toMatch(/\{reportRange === "custom" && <>\s*<input type="date" aria-label="From"/);
    expect(v).toMatch(/data-empty-period-offer[\s\S]{0,400}setReportDateFrom\(o\.from\); setReportDateTo\(o\.to\); setReportRange\("custom"\);/);
    expect(v).toContain("inRangeCount: filtered.filter(isLiveEntry).length");
  });
});
