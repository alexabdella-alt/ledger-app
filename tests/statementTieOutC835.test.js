// C835 — a statement that doesn't add up is said out loud, and Support Mode can save a starting balance.
// From a tester's company (EazyRepair, 2026-12-06): a sample statement whose summary said
// $3,005.93 → $6,682.22 while its own list ran $445.28 → $942.82. Every line was read right; the
// month could never match, and the owner was offered "start from $3,005.93" with no warning.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { statementTieOut, statementTieOutCopy, offerTieWarning } from "../src/lib/openingBalanceProposal.js";
import { statementTieAnomaly, statementTieNotesSettledBy, IMPERATIVE_ANOMALY_TYPES } from "../src/lib/anomalies.js";
import { containsOwnerJargon } from "../src/lib/clarify.js";

const app = readFileSync("src/App.jsx", "utf8");
const obView = readFileSync("src/components/views/OpeningBalancesView.jsx", "utf8");
const bankView = readFileSync("src/components/views/BankView.jsx", "utf8");
const mig = readFileSync("supabase/migrations/111_opening_payroll_standard_policies.sql", "utf8");

// The EazyRepair statement as read: the list's rows with their running balances, and the checks
// section (no balances). The summary's opening is what the reader returned as opening_balance.
const dep = (date, amount, balance) => ({ date, description: "Deposit = 131", amount, type: "credit", balance });
const deb = (date, amount, balance, description = "C&J CLARK RETAIL ACH DEBIT") => ({ date, description, amount: -amount, type: "debit", balance });
const chk = (date, amount, n) => ({ date, description: `Check ${n}`, amount: -amount, type: "debit", balance: null });
const EAZY = [
  dep("2019-07-01", 209.54, 654.82), dep("2019-07-01", 389.77, 1044.59), dep("2019-07-01", 285.58, 1330.17), deb("2019-07-01", 21.70, 1308.47),
  dep("2019-07-02", 76.02, 1384.49), dep("2019-07-03", 74.00, 1458.49), dep("2019-07-03", 13.04, 1471.53), deb("2019-07-03", 714.56, 756.97),
  dep("2019-07-05", 97.80, 854.77), dep("2019-07-05", 132.90, 987.67), dep("2019-07-08", 141.19, 1128.86), dep("2019-07-08", 208.45, 1337.31),
  dep("2019-07-08", 296.76, 1634.07), dep("2019-07-09", 130.28, 1764.35), dep("2019-07-10", 238.74, 2003.09), dep("2019-07-11", 305.73, 2308.82),
  dep("2019-07-12", 86.96, 2395.78), dep("2019-07-12", 1.00, 2396.78), dep("2019-07-15", 406.35, 2803.13), dep("2019-07-15", 547.09, 3350.22),
  dep("2019-07-15", 536.59, 3886.81), deb("2019-07-15", 1845.80, 2041.01), dep("2019-07-16", 94.48, 2135.49), dep("2019-07-17", 228.08, 2363.57),
  deb("2019-07-17", 950.82, 1412.75), dep("2019-07-18", 108.62, 1521.37), deb("2019-07-18", 547.09, 974.28), dep("2019-07-19", 456.09, 1430.37),
  deb("2019-07-19", 536.59, 893.78), dep("2019-07-22", 280.22, 1174.00), dep("2019-07-22", 108.59, 1282.59), dep("2019-07-22", 213.69, 1496.28),
  dep("2019-07-23", 43.40, 1539.68), dep("2019-07-24", 250.82, 1790.50), deb("2019-07-24", 94.48, 1696.02), deb("2019-07-25", 108.59, 1587.43),
  deb("2019-07-25", 1073.01, 514.42), dep("2019-07-26", 162.89, 677.31), dep("2019-07-29", 538.79, 1216.10), dep("2019-07-29", 515.31, 1731.41),
  dep("2019-07-29", 170.55, 1901.96), deb("2019-07-29", 213.69, 1688.27), dep("2019-07-30", 21.70, 1709.97), dep("2019-07-31", 241.75, 1951.72),
  deb("2019-07-31", 995.90, 955.82), deb("2019-07-31", 10.00, 945.82, "SERVICE CHARGE"), deb("2019-07-31", 3.00, 942.82, "PAPER STATEMENT CHARGE"),
  chk("2019-07-08", 100.00, 4416), chk("2019-07-08", 266.00, 4419), chk("2019-07-08", 69.13, 4420), chk("2019-07-12", 12.53, 4421),
  chk("2019-07-12", 25.00, 4422), chk("2019-07-19", 114.00, 4423), chk("2019-07-16", 1046.66, 4424), chk("2019-07-25", 150.00, 4451),
];

describe("★★★ the tie-out: opening + every line must reach the printed ending", () => {
  it("the EazyRepair statement does not add up, by exactly the $777.33 found live", () => {
    const t = statementTieOut({ transactions: EAZY, statedOpening: 3005.93, statedPeriodStart: "2019-06-28" });
    expect(t.checkable).toBe(true);
    expect(t.ok).toBe(false);
    expect(t.opening).toBe(3005.93);
    expect(t.ending).toBe(942.82);
    expect(t.linesMove).toBe(-1285.78);   // 34 deposits $7,612.77 − 13 debits $7,115.23 − 8 checks $1,783.32
    expect(t.gap).toBe(-777.33);
    expect(t.periodStart).toBe("2019-06-28");
  });

  it("a statement whose lines reach its ending adds up", () => {
    const rows = [dep("2026-03-02", 500, 1500), deb("2026-03-05", 200, 1300), deb("2026-03-09", 45.5, 1254.5)];
    const t = statementTieOut({ transactions: rows, statedOpening: 1000, statedPeriodStart: "2026-03-01" });
    expect(t).toMatchObject({ checkable: true, ok: true, gap: 0 });
  });

  it("the same list WITHOUT the summary's figure still catches the separately-listed checks", () => {
    // opening derived from the first row = $445.28; the list alone reaches $942.82, the checks don't fit
    const t = statementTieOut({ transactions: EAZY, statedOpening: null });
    expect(t.opening).toBe(445.28);
    expect(t.ok).toBe(false);
    expect(t.gap).toBe(1783.32);
  });

  it("a cent of rounding is not an alarm; two cents over is", () => {
    const rows = [dep("2026-03-02", 500, 1500.01)];
    expect(statementTieOut({ transactions: rows, statedOpening: 1000 }).ok).toBe(true);
    expect(statementTieOut({ transactions: [dep("2026-03-02", 500, 1500.03)], statedOpening: 1000 }).ok).toBe(false);
  });

  it("with no printed ending there is nothing to check — never a false alarm", () => {
    const rows = [{ date: "2026-03-02", amount: 500, type: "credit" }, { date: "2026-03-04", amount: -20, type: "debit" }];
    expect(statementTieOut({ transactions: rows, statedOpening: 1000 })).toEqual({ checkable: false, ok: true });
    expect(statementTieOut({ transactions: [], statedOpening: 1000 })).toEqual({ checkable: false, ok: true });
  });

  it("a card statement (balance owed goes UP with a charge) adds up the right way round", () => {
    const rows = [
      { date: "2026-03-03", amount: -120, type: "debit", balance: 420 },     // charge: owed 300 → 420
      { date: "2026-03-10", amount: 300, type: "payment", balance: 120 },    // payoff onto the card
    ];
    expect(statementTieOut({ transactions: rows, statedOpening: 300, liability: true })).toMatchObject({ checkable: true, ok: true });
  });
});

describe("★★ the owner's sentence is built from the tie-out and says what to do", () => {
  const t = statementTieOut({ transactions: EAZY, statedOpening: 3005.93, statedPeriodStart: "2019-06-28" });
  const copy = statementTieOutCopy(t, { accountName: "Primary Checking" });
  it("names the figures and the gap", () => {
    expect(copy).toMatch(/Primary Checking statement doesn't add up/);
    expect(copy).toMatch(/\$3,005\.93 to \$942\.82/);
    expect(copy).toMatch(/\$777\.33 off/);
    expect(copy).toMatch(/Upload the full statement/);
  });
  it("no accounting words on an owner surface", () => {
    expect(containsOwnerJargon(copy)).toBe(false);
  });
  it("nothing to say when it adds up or can't be checked", () => {
    expect(statementTieOutCopy({ checkable: true, ok: true })).toBeNull();
    expect(statementTieOutCopy({ checkable: false, ok: true })).toBeNull();
  });
});

describe("★★ the durable note and its way out", () => {
  const note = statementTieAnomaly({ companyId: "c1", accountCode: "1000", accountName: "Primary Checking", periodStart: "2019-06-28", detail: "x doesn't add up" });
  it("is medium, keyed on account + period (re-uploads don't stack), and carries the owner's sentence", () => {
    expect(note).toMatchObject({ type: "statement_doesnt_add_up", severity: "medium", status: "open", fingerprint: "statement_tie:1000:2019-06-28", detail: "x doesn't add up" });
  });
  it("is imperative — a ledger scan must not clear it a second later", () => {
    expect(IMPERATIVE_ANOMALY_TYPES.has("statement_doesnt_add_up")).toBe(true);
  });
  it("a statement for the same account and period that adds up settles it — and only it", () => {
    const rows = [
      { id: "a", status: "open", type: "statement_doesnt_add_up", fingerprint: "statement_tie:1000:2019-06-28" },
      { id: "b", status: "open", type: "statement_doesnt_add_up", fingerprint: "statement_tie:1000:2019-07-31" },
      { id: "c", status: "open", type: "statement_doesnt_add_up", fingerprint: "statement_tie:2000:2019-06-28" },
      { id: "d", status: "dismissed", type: "statement_doesnt_add_up", fingerprint: "statement_tie:1000:2019-06-28" },
      { id: "e", status: "open", type: "opening_discrepancy", fingerprint: "statement_tie:1000:2019-06-28" },
    ];
    expect(statementTieNotesSettledBy({ rows, accountCode: "1000", periodStart: "2019-06-28" }).map(r => r.id)).toEqual(["a"]);
  });
  it("refuses to build a note without the facts", () => {
    expect(statementTieAnomaly({ companyId: "c1", accountCode: "1000", periodStart: "2019-06-28" })).toBeNull();
  });
});

describe("★★ the starting-balance offer warns instead of offering a broken figure as fine", () => {
  it("a just-read proposal carries its sentence; a saved one finds its note", () => {
    expect(offerTieWarning({ offer: { tieCopy: "doesn't add up" } })).toBe("doesn't add up");
    const anomalies = [{ status: "open", type: "statement_doesnt_add_up", fingerprint: "statement_tie:1000:2019-06-28", detail: "saved sentence" }];
    expect(offerTieWarning({ offer: { accountCode: "1000", periodStart: "2019-06-28T00:00:00" }, anomalies })).toBe("saved sentence");
    expect(offerTieWarning({ offer: { accountCode: "2000", periodStart: "2019-06-28" }, anomalies })).toBeNull();
    expect(offerTieWarning({ offer: null, anomalies })).toBeNull();
  });
  it("the Starting balances screen shows it and the button says 'anyway'", () => {
    expect(obView).toMatch(/offerTieWarning\(\{ offer, anomalies \}\)/);
    expect(obView).toMatch(/\{offerWarning && <div data-offer-tie-warning[^>]*>\{offerWarning\} Check it before/);
    expect(obView).toMatch(/" anyway"/);
  });
  it("the Bank Import card shows it too", () => {
    expect(bankView).toMatch(/p\.tieCopy &&/);
  });
});

describe("★★ wiring", () => {
  it("every uploaded statement is checked; a connected bank's lines (no printed balances) are not", () => {
    expect(app).toMatch(/const tie = feed \? \{ checkable: false, ok: true \} : statementTieOut\(/);
    expect(app).toMatch(/await noteStatementTie\(\{ tie, tieCopy,/);
    expect(app).toMatch(/derived: der\.derived, tieCopy \}\)/);
  });
  it("a statement that doesn't add up is saved as a note, audited, and the owner is told", () => {
    const body = app.slice(app.indexOf("const noteStatementTie = async"), app.indexOf("const persistBankStatement = async"));
    expect(body).toMatch(/statementTieAnomaly\(/);
    expect(body).toMatch(/onConflict: "company_id,fingerprint", ignoreDuplicates: true/);
    expect(body).toMatch(/logAudit\("statement_doesnt_add_up"/);
    expect(body).toMatch(/createNotification\?\.\(\{ type: "reconciliation", title: "A statement doesn't add up"/);
    expect(body).toMatch(/if \(tie\.ok\) \{[\s\S]*statementTieNotesSettledBy\([\s\S]*resolution: "auto"/);
  });
  it("a refused starting-balances save no longer tells anyone to press Save again", () => {
    expect(app).toMatch(/openingRowsRefused = \/row-level security\|permission denied\/i\.test/);
    expect(app).toMatch(/if \(!openingRowsSaved && openingRowsRefused\) \{ showNotification\("Your starting balance is in your books, but this sign-in isn't allowed/);
  });
});

describe("★★ migration 111: the old policy generation goes, the ledger's shape replaces it", () => {
  const creates = mig.split("\n").filter(l => /^create policy/.test(l));
  it("seven policies, none on the old helpers, every write through is_company_writer", () => {
    expect(creates.length).toBe(7);
    expect(creates.join("\n")).not.toMatch(/auth_company_/);
    for (const l of creates) {
      if (/for select/.test(l)) expect(l).toMatch(/using \(public\.is_company_member\(company_id\)\)/);
      else expect(l).toMatch(/is_company_writer\(company_id\)/);
    }
  });
  it("every update re-checks the row it leaves behind (the C199 hole)", () => {
    for (const l of creates.filter(l => /for update/.test(l))) expect(l).toMatch(/with check \(public\.is_company_writer\(company_id\)\)/);
  });
  it("drops every old policy by name, in one transaction", () => {
    for (const n of ["ob_select", "ob_insert", "ob_update", "ob_delete", "payroll_select", "payroll_insert", "payroll_update"]) expect(mig).toMatch(new RegExp(`drop policy if exists ${n} on`));
    expect(mig).toMatch(/^begin;/m);
    expect(mig).toMatch(/^commit;/m);
    expect(mig).not.toMatch(/payroll_imports_delete|on public\.payroll_imports for delete/);   // no new door
  });
  it("its verify file lives in supabase/verify, never beside the migrations", () => {
    expect(readFileSync("supabase/verify/111_opening_payroll_standard_policies.sql", "utf8")).toMatch(/CHECK RESULT \(not an error/);
  });
});
