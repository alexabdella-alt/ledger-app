// ★★★ C823 — nothing the bank sends is left out of the books: a line still waiting on a question is parked under
// "Not sorted yet" (balance sheet), so every balance equals the bank's; answering swaps the holding entry for the
// real one — the real one first. And the assistant says money in and money out separately.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { buildUnsortedEntry, unsortedAccount, staleParked, unsortedSplit, isUnsortedEntry, UNSORTED_NAME } from "../src/lib/unsorted.js";
import { bankTieOut } from "../src/lib/bankFeed.js";
import { bankTieSection } from "../src/lib/ai.js";
import { qboBankOverlap } from "../src/lib/qboCutoff.js";

describe("C823 — the holding entry", () => {
  it("★★★ a charge: Dr Not sorted yet / Cr the card; a payment in: Dr the card / Cr Not sorted yet — balanced, never income or a cost", () => {
    const out = buildUnsortedEntry({ amount: -18.4, date: "2026-06-05", description: "UBER *TRIP", bankCode: "2200", unsortedCode: "1999" });
    expect(out.lines.map((l) => [l.code, l.debit, l.credit])).toEqual([["1999", 18.4, 0], ["2200", 0, 18.4]]);
    expect(out.balanced).toBe(true);
    expect(out.meta).toEqual({ kind: "unsorted" });
    const pin = buildUnsortedEntry({ amount: 1200, date: "2026-07-10", description: "PAYMENT THANK YOU", bankCode: "2200", unsortedCode: "1999" });
    expect(pin.lines.map((l) => [l.code, l.debit, l.credit])).toEqual([["2200", 1200, 0], ["1999", 0, 1200]]);
    for (const l of [...out.lines, ...pin.lines]) expect(/^[4-8]/.test(l.code)).toBe(false);
    expect(buildUnsortedEntry({ amount: 0, bankCode: "2200", unsortedCode: "1999" })).toBeNull();
    expect(buildUnsortedEntry({ amount: 5, bankCode: "1999", unsortedCode: "1999" })).toBeNull();
    expect(isUnsortedEntry({ import_metadata: { kind: "unsorted" } })).toBe(true);
  });
  it("★★ the account: one already on the chart by name, else the first free code from 1999 down", () => {
    expect(unsortedAccount([{ code: "1990", name: "Suspense" }])).toEqual({ code: "1990", name: "Suspense", create: false });
    expect(unsortedAccount([{ code: "1999", name: "Other" }])).toEqual({ code: "1998", name: UNSORTED_NAME, create: true });
    expect(unsortedAccount([])).toEqual({ code: "1999", name: UNSORTED_NAME, create: true });
  });
  it("★★★ retired ONLY when no line still waiting points at it — the answer's entry is in by then", () => {
    const links = [{ status: "excepted", journal_entry_id: "a" }, { status: "booked", journal_entry_id: "x" }, { status: "already_booked", journal_entry_id: "c" }];
    expect(staleParked({ parkedIds: ["a", "b", "c"], links })).toEqual(["b", "c"]);
    expect(staleParked({ parkedIds: ["a"], links: [{ status: "excepted", journal_entry_id: "a" }] })).toEqual([]);
  });
});

describe("C823 — balances equal the bank while things wait", () => {
  const conn = { id: "c1", status: "active", institution_name: "U.S. Bank", accounts: [{ feed_account_id: "b", kind: "credit_card", bank_account_id: "ba2", name: "Credit Card", mask: "9314", current: 1721.7 }] };
  const held = [
    ...Array.from({ length: 8 }, (_, i) => ({ kind: "line", bank_account_id: "ba2", amount: 1201.53625, parked: `p${i}` })),
    { kind: "line", bank_account_id: "ba2", amount: -4455.32, parked: "q" },
  ];
  it("★★★ parked lines are IN the balance — nothing left 'waiting outside'; the split still says what's to sort, by direction", () => {
    const [t] = bankTieOut({ connections: [conn], bankAccounts: [{ id: "ba2", gl_code: "2200" }], balanceOf: () => 1721.7, heldLines: held });
    expect(t).toMatchObject({ status: "match", waiting: 0, unsortedIn: 9612.29, unsortedOut: 4455.32, unsortedInCount: 8, unsortedOutCount: 1 });
    const unparked = held.map((l) => ({ ...l, parked: null }));
    expect(bankTieOut({ connections: [conn], bankAccounts: [{ id: "ba2", gl_code: "2200" }], balanceOf: () => 6878.67, heldLines: unparked })[0]).toMatchObject({ status: "match", waiting: 5156.97 });
  });
  it("★★★ the assistant says payments in and charges out SEPARATELY, and that they're in the books", () => {
    const s = bankTieSection([{ name: "U.S. Bank Credit Card ••9314", owed: true, bankSays: 1721.7, books: 1721.7, waiting: 0, status: "match", unsortedIn: 9612.29, unsortedInCount: 8, unsortedOut: 4455.32, unsortedOutCount: 143 }]);
    expect(s).toContain("still to be sorted on Home: 8 payments coming in ($9,612.29) and 143 charges going out ($4,455.32)");
    expect(s).toContain('in the books under "Not sorted yet"');
    expect(s).toContain("never as one net figure");
    const chk = bankTieSection([{ name: "Checking", owed: false, bankSays: 500, books: 500, waiting: 0, status: "match", unsortedIn: 300, unsortedInCount: 1, unsortedOut: 0, unsortedOutCount: 0 }]);
    expect(chk).toContain("1 deposit coming in ($300.00)");
  });
  it("★★ a holding entry is never taken for QuickBooks' match — the waiting line is matched instead, so the answer settles it", () => {
    const m = qboBankOverlap([{ date: "2026-06-05", amount: 18.4 }], {
      entries: [{ id: "h", source: "bank_statement", bank_account_id: "ba2", date: "2026-06-05", amount: 18.4, debit_credit: "debit", import_metadata: { kind: "unsorted" } }],
      heldLines: [{ kind: "line", id: "sxl_1", date: "2026-06-05", amount: -18.4 }],
    });
    expect(m.get(0)).toEqual({ kind: "line", id: "sxl_1" });
  });
});

describe("C823 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("★★★ parked on every visit and every sync; swept after answers, syncs and QuickBooks imports", () => {
    expect(app).toContain("(async () => { await parkUnsortedLines(); await sweepParked(); })();");
    expect(app).toContain("await parkUnsortedLines(); await sweepParked();            // C823");
    expect(app).toContain("if (booked) await sweepParked();");
    expect(readFileSync("src/components/views/QBOImportView.jsx", "utf8")).toContain("if (settledLines && sweepParked) { try { await sweepParked(); }");
  });
  it("★★★ C822's repair now puts the lines back in the books BEFORE the guessed entries come off", () => {
    const i = app.indexOf("const placeholderPayRepairRef = useRef(null);");
    const block = app.slice(i, app.indexOf("// ★ C807 — while Link is open", i));
    expect(block.indexOf("await parkUnsortedLines({ reload: false });")).toBeGreaterThan(-1);
    expect(block.indexOf("await parkUnsortedLines({ reload: false });")).toBeLessThan(block.indexOf("await softDeleteInvoices(fromBank, true)"));
  });
  it("★★ a parked line keeps its question: the after-booking linker leaves linked lines alone; a truncated read can't retire a live holding entry", () => {
    expect(app).toContain('.in("status", ["pending", "excepted"]).is("journal_entry_id", null);');
    expect(app).toContain("for (let i = 0; i < parkedIds.length; i += 200) {");
    expect(app).toContain("if (error) return 0;\n        links.push(...(data || []));");
    expect(app).toContain("parked: l.journal_entry_id ? String(l.journal_entry_id) : null,");
  });
  it("★★ never parked: before the books' start or in a signed month", () => {
    expect(app).toContain("if (cutoffDate && isBeforeCutoff(r.line_date, cutoffDate)) continue;");
    expect(app).toContain('if (signedPeriodForDate(r.line_date, signoffs, { source: "bank_statement" })) continue;');
  });
});
