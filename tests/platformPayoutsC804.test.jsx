// ★★ C804 — platforms that pay net of their fees (Stripe, PayPal, Shopify, Etsy, Patreon…): the fees are added back
// so income matches what the platform reports (its 1099-K) and the fees show as an expense. Profit unchanged.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { platformDeposits, platformOf, readPayoutReport, payoutFees, buildPayoutFeesEntry, payoutFeesDate, grossUpTag, PAYOUT_COPY } from "../src/lib/platformPayouts.js";
import { flattenJournalEntries } from "../src/lib/ledger.js";
import { computeRevenue, computeExpenses, glAccountBalance } from "../src/lib/reports.js";
import { renderViewHtml } from "./helpers/renderView.jsx";
import PlatformPayouts from "../src/components/PlatformPayouts.jsx";

const dep = (id, vendor, amount, date, extra = {}) => ({ id, db_entry_id: id, vendor, description: vendor, amount, date, gl_code: "4100", gl_name: "Service Revenue", debit_credit: "credit", type: "revenue", status: "booked", ...extra });
const BOOKS = [
  dep("a", "STRIPE TRANSFER", 970, "2026-03-02"), dep("b", "STRIPE TRANSFER", 1940, "2026-04-02"),
  dep("c", "PAYPAL TRANSFER", 480, "2026-05-01", { gl_code: "4000", gl_name: "Product Revenue" }),
  dep("d", "GOOGLE ADSENSE", 300, "2026-05-21"),            // a share, not a fee: never listed
  dep("e", "Acme Co", 5000, "2026-06-01"),                  // a customer
  dep("f", "STRIPE TRANSFER", 777, "2025-12-02"),           // last year
  dep("g", "STRIPE TRANSFER", 50, "2026-07-02", { status: "voided" }),
];

describe("C804 — what each platform deposited", () => {
  it("★★★ platforms that keep fees, by year, with the income account they were booked to — never a revenue share (YouTube/AdSense) or a customer", () => {
    const list = platformDeposits(BOOKS, 2026);
    expect(list.map((p) => [p.key, p.total, p.count, p.revenueCode, p.last])).toEqual([["stripe", 2910, 2, "4100", "2026-04-02"], ["paypal", 480, 1, "4000", "2026-05-01"]]);
    expect(platformDeposits(BOOKS, 2025).map((p) => [p.key, p.total])).toEqual([["stripe", 777]]);
    expect(platformOf("GOOGLE ADSENSE")).toBeNull();
    expect(platformOf("YOUTUBE PARTNER")).toBeNull();
    expect(platformOf("SQ *JOES COFFEE")?.key).toBe("square");
    // money back OUT to the platform, and one line of a split entry, are not deposits
    const extra = [dep("h", "STRIPE REFUND", 40, "2026-08-01", { debit_credit: "debit" }), dep("i_1", "STRIPE TRANSFER", 60, "2026-08-02")];
    expect(platformDeposits([...BOOKS, ...extra], 2026)[0].total).toBe(2910);
  });
  it("★★★ an entry already added is found again (by its reference, or its wording) — and never counted as a deposit", () => {
    const added = { id: "z_3", db_entry_id: "z", vendor: "Stripe fees", description: "Stripe fees kept before paying you, 2026 — sales $3,000.00, paid to you $2,910.00", amount: 90, date: "2026-04-02", gl_code: "4100", debit_credit: "credit", status: "booked", invoice_number: grossUpTag("stripe", 2026) };
    const [s] = platformDeposits([...BOOKS, added], 2026);
    expect([s.total, s.existing.jeId, s.existing.fees]).toEqual([2910, "z", 90]);
    const [s2] = platformDeposits([...BOOKS, { ...added, invoice_number: null }], 2026);   // the reference stamp didn't land
    expect(s2.existing.jeId).toBe("z");
    const [s3] = platformDeposits([...BOOKS, { ...added, description: "Edited by hand" }], 2026);   // the wording changed: the reference still finds it
    expect(s3.existing.jeId).toBe("z");
  });
});

describe("C804 — the platform's own figure", () => {
  it("★★★ typed: the total before fees − what was deposited = what it kept; nonsense refused", () => {
    expect(payoutFees({ deposited: 2910, gross: 3000 })).toEqual({ ok: true, fees: 90, gross: 3000 });
    expect(payoutFees({ deposited: 2910, gross: 2900 })).toEqual({ ok: false, why: "not_more" });
    expect(payoutFees({ deposited: 1000, gross: 2500 })).toEqual({ ok: false, why: "too_big" });   // more than half kept
    expect(payoutFees({ deposited: 1000, gross: NaN })).toEqual({ ok: false, why: "no_figure" });
    expect(payoutFees({ deposited: 2910, reportFees: 88.4 })).toEqual({ ok: true, fees: 88.4, gross: 2998.4 });
  });
  it("★★★ a payout report: Stripe's (Amount, Fee, Net, Type) — payouts to the bank left out, refunds counted apart", () => {
    const csv = ["id,Type,Created (UTC),Amount,Fee,Net",
      "txn_1,charge,2026-03-01 10:00,100.00,3.20,96.80",
      "txn_2,charge,2026-03-05 11:00,\"1,000.00\",29.30,970.70",
      "txn_3,refund,2026-03-06 09:00,-50.00,0.00,-50.00",
      "txn_4,payout,2026-03-07 09:00,-1017.50,0.00,-1017.50"].join("\n");
    expect(readPayoutReport(csv)).toEqual({ ok: true, gross: 1100, refunds: 50, fees: 32.5, net: 1017.5, rows: 3, from: "2026-03-01", to: "2026-03-06" });
  });
  it("★★ PayPal's (Gross, Fee as negatives, General Withdrawal rows), a title line above the header, and a file with no fee column", () => {
    const pp = ["Activity report", "Date,Name,Type,Gross,Fee,Net", "2026-05-01,Ann,Express Checkout Payment,200.00,-6.10,193.90", "2026-05-02,,General Withdrawal,-193.90,0.00,-193.90"].join("\n");
    expect(readPayoutReport(pp)).toMatchObject({ ok: true, gross: 200, fees: 6.1, net: 193.9, rows: 1 });
    expect(readPayoutReport("Date,Description,Amount\n2026-01-01,x,10")).toEqual({ ok: false, why: "no_columns" });
    expect(readPayoutReport("")).toEqual({ ok: false, why: "empty" });
  });
});

describe("C804 — the entry", () => {
  const platform = { key: "stripe", name: "Stripe" };
  const e = buildPayoutFeesEntry({ platform, year: 2026, fees: 90, date: "2026-04-02", deposited: 2910,
    feeAccount: { code: "6520", name: "Merchant Processing Fees" }, revenueAccount: { code: "4100", name: "Service Revenue" }, clearingAccount: { code: "1410", name: "Other Current Assets" } });
  it("★★★ one balanced entry: fees up, income up by the same amount, the clearing account netting to zero; found again by its reference", () => {
    expect(e.balanced).toBe(true);
    expect(e.lines.map((l) => [l.code, l.debit, l.credit])).toEqual([["6520", 90, 0], ["1410", 0, 90], ["1410", 90, 0], ["4100", 0, 90]]);
    expect(e.meta).toEqual({ kind: "payout_fees", invoice_number: "payout-fees:stripe:2026" });
    expect(e.description).toBe("Stripe fees kept before paying you, 2026 — sales $3,000.00, paid to you $2,910.00");
  });
  it("★★★ through the real ledger: income and expenses BOTH rise by the fees, profit unchanged (a two-line entry would strand one leg)", () => {
    const entry = { id: "je1", entry_date: e.date, description: e.description, status: "posted", journal_entry_lines: e.lines.map((l, k) => ({ id: `l${k}`, debit: l.debit, credit: l.credit, accounts: { code: l.code, name: l.name } })) };
    const chart = [{ code: "6520", category: "Expenses" }, { code: "1410", category: "Assets" }, { code: "4100", category: "Revenue" }];
    const rows = flattenJournalEntries([entry], chart);
    expect(computeRevenue(rows)).toBe(90);
    expect(computeExpenses(rows)).toBe(90);
    expect(glAccountBalance("1410", rows)).toBe(0);
    expect(glAccountBalance("4100", rows)).toBe(90);
  });
  it("★ dated the year's last day for a past year, the last deposit (never the future) for this one", () => {
    expect(payoutFeesDate(2025, "2025-12-02", "2026-11-29")).toBe("2025-12-31");
    expect(payoutFeesDate(2026, "2026-04-02", "2026-11-29")).toBe("2026-04-02");
    expect(payoutFeesDate(2026, null, "2026-11-29")).toBe("2026-11-29");
  });
  it("★ nothing without the accounts or an amount", () => {
    expect(buildPayoutFeesEntry({ platform, year: 2026, fees: 0, feeAccount: {}, revenueAccount: {}, clearingAccount: {} })).toBeNull();
    expect(buildPayoutFeesEntry({ platform, year: 2026, fees: 5 })).toBeNull();
  });
});

describe("C804 — on Taxes", () => {
  it("★★ each platform, what it deposited, the box for its figure and the report upload; nothing without platform deposits or for a view-only teammate", () => {
    const h = renderViewHtml(() => <PlatformPayouts years={[2026, 2025]} />, { invoices: BOOKS, recordPayoutFees: async () => ({ ok: true }), isViewer: false }).replace(/&#x27;/g, "'");
    expect(h).toContain(PAYOUT_COPY.title);
    expect(h).toContain('data-payout-platform="stripe"');
    expect(h).toContain("$2,910.00 deposited from Stripe in 2026 (2 payouts)");
    expect(h).toContain("$777.00 deposited from Stripe in 2025 (1 payout)");
    expect(h).toContain("What Stripe says you made before fees");
    expect(h).toContain("data-payout-file");
    expect(h).not.toContain("ADSENSE");
    expect(renderViewHtml(() => <PlatformPayouts years={[2026]} />, { invoices: [dep("e", "Acme Co", 5000, "2026-06-01")], recordPayoutFees: async () => ({}) })).toBe("");
    const v = renderViewHtml(() => <PlatformPayouts years={[2026]} />, { invoices: BOOKS, recordPayoutFees: async () => ({}), isViewer: true });
    expect(v).toContain("deposited from Stripe");
    expect(v).not.toContain("data-payout-gross");
    expect(renderViewHtml(() => <PlatformPayouts years={[2026]} />, { invoices: BOOKS, isViewer: false, recordPayoutFees: null })).not.toContain("data-payout-gross");   // no way to save → no box
  });
  it("★ said plainly", () => {
    expect(PAYOUT_COPY.added({ name: "Stripe", total: 2910, existing: { fees: 90 } })).toBe("✓ $90.00 of Stripe fees added — your income now shows $3,000.00.");
    expect(PAYOUT_COPY.done("Stripe", 90)).toBe("Added $90.00 of Stripe fees — your income and expenses now match what Stripe reports.");
  });
});

describe("C804 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("★★★ one entry per platform per year — the old one removed FIRST, then the new posted through the multi-line path; audited", () => {
    const i = app.indexOf("const recordPayoutFees = async");
    const block = app.slice(i, app.indexOf("const fixingSpecialRef", i));
    expect(block.indexOf("const r = await removeEntry(p.existing.row, true);")).toBeGreaterThan(-1);
    expect(block.indexOf("const r = await removeEntry(p.existing.row, true);")).toBeLessThan(block.indexOf("const jeId = await persistMultiLineEntry(entry);"));
    expect(block).toContain('const fee = getAccountByRole?.("merchant_processing_fees") || getAccountByRole?.("bank_service_charges");');
    expect(block).toContain('const clearing = getAccountByRole?.("other_current_assets");');
    expect(block).toContain('logAudit("payout_fees_added"');
    expect(app).toContain("estPaidFound, recordPayoutFees,");
    expect(readFileSync("src/components/views/TaxView.jsx", "utf8")).toContain("<PlatformPayouts years={[year, year - 1]} />");
  });
});
