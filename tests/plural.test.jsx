import { describe, it, expect } from "vitest";
import { plural } from "../src/lib/format.js";
import { renderViewHtml } from "./helpers/renderView.jsx";
import CoaView from "../src/components/views/CoaView.jsx";
import AuditView from "../src/components/views/AuditView.jsx";

// C436 — "1 accounts", "1 events" on owner screens.
describe("plural", () => {
  it("agrees with the count, including an irregular plural", () => {
    expect(plural(1, "account")).toBe("1 account");
    expect(plural(0, "account")).toBe("0 accounts");
    expect(plural(3, "category", "categories")).toBe("3 categories");
    expect(plural(1, "category", "categories")).toBe("1 category");
  });
  it("the Categories and Audit trail screens agree with their counts", () => {
    // C794 — one view for everyone: the owner's words for liabilities (C578)
    const owner = renderViewHtml(CoaView, { accountsLoadOk: true, CHART_OF_ACCOUNTS: [{ code: "2000", name: "Accounts Payable", category: "Liabilities" }] }).replace(/<!-- -->/g, "");
    expect(owner).toMatch(/WHAT THE BUSINESS OWES — 1 category\b/);
    expect(owner).not.toMatch(/1 categories/);
    const two = renderViewHtml(CoaView, { accountsLoadOk: true, CHART_OF_ACCOUNTS: [{ code: "2000", name: "Accounts Payable", category: "Liabilities" }, { code: "2100", name: "Loans", category: "Liabilities" }] }).replace(/<!-- -->/g, "");
    expect(two).toMatch(/WHAT THE BUSINESS OWES — 2 categories\b/);
    const audit = renderViewHtml(AuditView, { auditLog: [{ id: 1, action: "invoice_booked", detail: "x", created_at: "2026-09-01T00:00:00Z" }], auditActionFilter: "all", auditSearch: "", companyDataLoaded: true, loadFailures: {} }).replace(/<!-- -->/g, "");
    expect(audit).toMatch(/\(1 event\)/);
    expect(audit).not.toMatch(/1 events/);
  });
});
