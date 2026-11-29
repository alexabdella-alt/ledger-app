import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { ownerReportTabs, OWNER_REPORT_TABS, OWNER_MORE_REPORT_TABS, ADMIN_MORE_REPORT_TABS, REPORT_GUIDE } from "../src/lib/reportGuide";
import { renderViewHtml, VIEW_CONTEXT } from "./helpers/renderView.jsx";
import { POPULATED, ACCOUNTS } from "./helpers/populatedFixture.js";
import ReportsView from "../src/components/views/ReportsView.jsx";

// C640 — the owner's Reports: four in an owner's words; the rest behind "More reports".
describe("the owner's report tabs", () => {
  it("★ four everyday reports, named plainly", () => {
    expect(ownerReportTabs().map(([, l]) => l)).toEqual(["Profit & loss", "Where the money goes", "Who you pay", "Cash in and out"]);
  });
  it("★ 'More reports' opens the rest; none of the owner's old reports is lost", () => {
    // C794 — reportTabsFor is gone; every report an owner can open is the four plus "More reports"
    const all = ownerReportTabs({ showMore: true }).map(([id]) => id);
    for (const [id] of [...OWNER_REPORT_TABS, ...OWNER_MORE_REPORT_TABS]) expect([id, all.includes(id)]).toEqual([id, true]);
    expect(all).not.toContain("trial");
  });
  it("a report opened from elsewhere is shown as a tab even with More closed", () => {
    expect(ownerReportTabs({ current: "balance" }).map(([id]) => id)).toContain("balance");
    expect(ownerReportTabs({ current: "pl" })).toHaveLength(4);
  });
  it("every owner tab has its one-line explanation", () => {
    for (const [id] of [...OWNER_REPORT_TABS, ...OWNER_MORE_REPORT_TABS]) expect([id, !!REPORT_GUIDE[id]]).toEqual([id, true]);
  });
  // C794 — "the accountant keeps every tab, with the accounting names" went with the accountant view.
  it("the platform admin also gets the trial balance in More reports, named plainly", () => {
    expect(ADMIN_MORE_REPORT_TABS).toEqual([["trial", "All account balances"]]);
    expect(ownerReportTabs({ showMore: true, admin: true }).map(([id]) => id)).toContain("trial");
    expect(ownerReportTabs({ showMore: false, admin: true })).toHaveLength(4);
    expect(!!REPORT_GUIDE.trial).toBe(true);
  });
});

describe("the page", () => {
  // C794 — no seat: one page for everyone (the platform admin only adds the trial balance)
  const ctx = (extra = {}) => ({ ...POPULATED, ...(VIEW_CONTEXT["ReportsView.jsx"] || {}), CHART_OF_ACCOUNTS: ACCOUNTS, BOOKABLE_ACCOUNTS: ACCOUNTS, companyDataLoaded: true, reportType: "pl", reportRange: "thismonth", ...extra });
  it("★ an owner sees the four, a More reports button, and no date boxes until Custom", () => {
    const html = renderViewHtml(ReportsView, ctx());
    for (const [, l] of OWNER_REPORT_TABS) expect(html).toContain(`>${l.replace("&", "&amp;")}<`);
    expect(html).toContain("More reports ▾");
    expect(html).not.toContain(">Balance Sheet<");
    expect(html).not.toContain('type="date"');
    expect(renderViewHtml(ReportsView, ctx({ reportRange: "custom" }))).toContain('type="date"');
  });
  it("★ the owner's Profit & loss and 'What you own and owe' show category names, not account numbers", () => {
    // The balance report renders no rows from this sample company; its number badges are pinned in the source below.
    // C794 — the code badges were the accountant's; they are gone from the source entirely.
    const src = readFileSync("src/components/views/ReportsView.jsx", "utf8");
    expect(src).not.toMatch(/>\{a\.code\}<\/span>/);
    expect(src).not.toMatch(/ownerSeat/);
    for (const reportType of ["pl", "gl"]) {   // gl = "Where the money goes" (it printed "6000 · Salaries" to owners)
      const o = renderViewHtml(ReportsView, ctx({ reportType, reportRange: "all" }));
      const codeBadges = (h) => (h.match(/>[1-8]\d{3}(?:<| ·)/g) || []).length;
      expect([reportType, o.includes("Food Cost")]).toEqual([reportType, true]);   // the rows are there — so the check has something to look at
      expect([reportType, codeBadges(o)]).toEqual([reportType, 0]);
    }
  });
  it("the platform admin's page shows the trial balance tab when it is open; an owner's never does", () => {
    // C794 — replaces "the accountant's page is unchanged": no Balance Sheet name, date boxes only for Custom
    const admin = renderViewHtml(ReportsView, ctx({ isPlatformAdmin: true, reportType: "trial" }));
    expect(admin).toContain(">All account balances<");
    expect(admin).not.toContain(">Balance Sheet<");
    expect(admin).not.toContain('type="date"');
    expect(renderViewHtml(ReportsView, ctx({ reportType: "pl" }))).not.toContain(">All account balances<");
  });
});
