import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { statementTieAlertEvent, statementTieAdminRows, statementTieAnomaly } from "../src/lib/anomalies.js";
import { StatementTieCard } from "../src/components/views/AdminView.jsx";

const read = (p) => readFileSync(p, "utf8");

describe("C839 — the operator hears about a statement that doesn't add up", () => {
  it("★★ one Sentry issue per company + account + period, tagged for the alert rule, ids only", () => {
    const ev = statementTieAlertEvent({ companyId: "c1", accountCode: "1000", periodStart: "2019-06-28" });
    expect(ev.message).toBe("statement_doesnt_add_up");
    expect(ev.options.fingerprint).toEqual(["statement_doesnt_add_up", "c1", "1000", "2019-06-28"]);
    expect(ev.options.tags.alert).toBe("statement_doesnt_add_up");
    // Only ids: no amounts, no file name, no account name.
    expect(Object.keys(ev.options.extra).sort()).toEqual(["account_code", "company_id", "period_start"]);
    // A different period is a different issue (a new email); the same one is not.
    expect(statementTieAlertEvent({ companyId: "c1", accountCode: "1000", periodStart: "2019-07-28" }).options.fingerprint)
      .not.toEqual(ev.options.fingerprint);
    expect(statementTieAlertEvent({ companyId: "c1", accountCode: "1000" })).toBe(null);
    expect(statementTieAlertEvent()).toBe(null);
  });

  it("★★★ the app raises it when the statement doesn't add up — not when it does, and whether or not the note saved", () => {
    const app = read("src/App.jsx");
    const fn = app.slice(app.indexOf("const noteStatementTie = async"), app.indexOf("const persistBankStatement = async"));
    const okReturn = fn.indexOf("if (tie.ok) {");
    const okEnd = fn.indexOf("return;\n      }", okReturn);
    const alertAt = fn.indexOf("statementTieAlertEvent({ companyId: currentCompany.id, accountCode, periodStart: tie.periodStart })");
    expect(alertAt).toBeGreaterThan(okEnd);                          // after the "adds up" branch has returned
    expect(fn.slice(alertAt - 400, alertAt + 200)).toContain("Sentry.captureMessage(ev.message, ev.options)");
    // Outside the `if (note)` block, so a failed note still alerts.
    const noteStart = fn.indexOf("if (note) {");
    expect(noteStart).toBeGreaterThan(0);
    let depth = 0, noteEnd = -1;
    for (let i = noteStart + "if (note) ".length; i < fn.length; i++) {
      if (fn[i] === "{") depth++;
      else if (fn[i] === "}") { depth--; if (depth === 0) { noteEnd = i; break; } }
    }
    expect(noteEnd).toBeGreaterThan(noteStart);
    expect(alertAt > noteStart && alertAt < noteEnd).toBe(false);
    expect(alertAt).toBeGreaterThan(0);
  });

  it("the Admin list: open notes only, client named, account and month from the note, newest first", () => {
    const n1 = { ...statementTieAnomaly({ companyId: "c1", accountCode: "1000", accountName: "Primary Checking", periodStart: "2019-06-28", detail: "off by $777.33" }), id: "a1", created_at: "2026-12-06T18:00:00Z" };
    const n2 = { ...statementTieAnomaly({ companyId: "c2", accountCode: "1010", accountName: "Savings", periodStart: "2026-10-01", detail: "off by $5.00" }), id: "a2", created_at: "2026-12-07T09:00:00Z" };
    const settled = { ...n1, id: "a3", status: "resolved" };
    const other = { ...n1, id: "a4", type: "opening_discrepancy" };
    const rows = statementTieAdminRows([n1, n2, settled, other], [{ id: "c1", name: "EazyRepair" }]);
    expect(rows.map(r => r.id)).toEqual(["a2", "a1"]);
    expect(rows[1]).toMatchObject({ companyName: "EazyRepair", account: "Primary Checking", periodStart: "2019-06-28", detail: "off by $777.33" });
    expect(rows[0].companyName).toBe("Unknown company");
  });

  it("★ renders on Operations → Problems, first, with a way into the client", () => {
    const rows = statementTieAdminRows([{ ...statementTieAnomaly({ companyId: "c1", accountCode: "1000", accountName: "Primary Checking", periodStart: "2019-06-28", detail: "off by $777.33" }), id: "a1", created_at: "2026-12-06T18:00:00Z" }], [{ id: "c1", name: "EazyRepair" }]);
    const h = renderToStaticMarkup(<StatementTieCard enterSupport={() => {}} initial={rows} />);
    expect(h).toContain("Statements that don&#x27;t add up or don&#x27;t match (all clients)");
    expect(h).toContain("EazyRepair");
    expect(h).toContain("off by $777.33");
    expect(h).toContain("Open in Support");
    expect(h).toContain("usually means we misread a line, a page is missing, or a transaction is missing or counted twice");
    expect(h).not.toContain("UNDEFINED");
    expect(renderToStaticMarkup(<StatementTieCard enterSupport={() => {}} initial={[]} />)).toContain("No statement read since Dec 6, 2026 is off. Statements read before then weren&#x27;t checked.");
    const admin = read("src/components/views/AdminView.jsx");
    const tab = admin.slice(admin.indexOf("function ProblemsTab("));
    const at = tab.indexOf("<StatementTieCard supabase={supabase}");
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(tab.indexOf("Booking visibility failures"));
    expect(admin).toContain('.in("type", STATEMENT_NOTE_TYPES).eq("status", "open")');
  });
});
