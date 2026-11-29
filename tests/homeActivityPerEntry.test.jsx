import { describe, it, expect } from "vitest";
import { renderViewHtml, VIEW_CONTEXT } from "./helpers/renderView.jsx";
import { POPULATED, INVOICES } from "./helpers/populatedFixture.js";
import ReportsView from "../src/components/views/ReportsView.jsx";

// C794 — the C527/C538/C540 tests of Home's "What's changed" feed went with the accountant view
// (the feed was only on the accountant's Home). Reports' entry count below is still live.
const text = (h) => h.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

// C543 — Reports' "N transactions" counts entries, not flattened lines.
describe("C543 — Reports counts entries", () => {
  it("the P&L subtitle counts one per entry", () => {
    const plRows = INVOICES.filter((r) => /^[4-8]/.test(String(r.gl_code)) && r.status !== "voided");
    const lines = plRows.length, entries = new Set(plRows.map((r) => r.db_entry_id)).size;
    expect(lines).toBeGreaterThan(entries);   // the fixture has multi-line entries, so the two differ
    const t = text(renderViewHtml(ReportsView, { ...POPULATED, ...VIEW_CONTEXT["ReportsView.jsx"], companyDataLoaded: true, reportRange: "all" }));
    expect(t).toContain(`${entries} transactions`);
    expect(t).not.toContain(`${lines} transactions`);
  });
});
