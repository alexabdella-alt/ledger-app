import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { ownerReportTabs, REPORT_GUIDE, BASIS_LABELS, REPORTS_PURPOSE } from "../src/lib/reportGuide.js";
import { renderViewHtml } from "./helpers/renderView.jsx";
import ReportsView from "../src/components/views/ReportsView.jsx";

const text = (h) => h.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const JARGON = /\b(accrual|GAAP|debit|credit|trial balance|KPIs?|P&L)\b/i;

describe("C576 — Reports say what each one is for, in an owner's words", () => {
  it("an owner's tabs leave out the trial balance; the platform admin gets it in More reports", () => {
    // C794 — reportTabsFor (the accountant's tabs) is gone; the admin's extra tab rides on ownerReportTabs
    const owner = ownerReportTabs({ showMore: true }).map(([id]) => id);
    expect(owner).not.toContain("trial");
    expect(ownerReportTabs({ showMore: true, admin: true }).map(([id]) => id)).toContain("trial");
  });
  it("tab names and every guide line are free of accounting jargon", () => {
    const tabs = ownerReportTabs({ showMore: true, admin: true });
    // C800 — every OWNER tab is plain; the admin's "Trial balance" keeps its accounting name (only the Shadow team sees it)
    for (const [id, label] of tabs) if (id !== "trial") expect(label).not.toMatch(JARGON);
    for (const id of tabs.map(([i]) => i)) {
      expect(REPORT_GUIDE[id], id).toBeTruthy();
      expect(REPORT_GUIDE[id], id).not.toMatch(JARGON);
    }
    expect(BASIS_LABELS.accrual.button).toBe("When billed");
    expect(BASIS_LABELS.cash.button).toBe("When paid");
  });
  it("an owner with nothing yet is told how reports fill in, with a way to Home", () => {
    const t = text(renderViewHtml(ReportsView, { invoices: [], reportType: "pl", companyDataLoaded: true }));
    expect(t).toContain(REPORTS_PURPOSE);
    expect(t).toMatch(/Go to Home to upload →/);
    expect(t).toContain(REPORT_GUIDE.pl);
    expect(t).not.toMatch(/Trial balance/);
  });
  it("the platform admin still reaches the trial balance tab", () => {
    // C794 — was "the accountant still sees the trial balance tab"; it is the admin's, in More reports
    const t = text(renderViewHtml(ReportsView, { isPlatformAdmin: true, invoices: [], reportType: "trial", companyDataLoaded: true }));
    expect(t).toMatch(/Trial balance/);
  });
  it("the unpaid-bills report no longer records a payment without asking", () => {
    const src = readFileSync("src/components/views/ReportsView.jsx", "utf8");
    expect(src).not.toMatch(/markPaid\(r\.id, "ach"/);
  });
});
