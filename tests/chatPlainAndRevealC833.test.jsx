// C833 — the assistant uses the owner's names for categories ("Money you've taken out", not "Owner's Draw"),
// and a new reply appears as if typed, quickly.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ownerAccountName } from "../src/lib/categoryLabel.js";
import { buildPendingConfirmation } from "../src/lib/aiActionGate.js";
import RevealText, { revealDuration, revealedLength, REVEAL_MAX_MS, REVEAL_MIN_MS } from "../src/components/RevealText.jsx";

const ai = readFileSync("src/lib/ai.js", "utf8");
const app = readFileSync("src/App.jsx", "utf8");

describe("C833 — the assistant reads categories by the names the owner sees", () => {
  it("★★ the two names from the live chat translate", () => {
    expect(ownerAccountName("Owner's Draw / Distributions")).toBe("Money you've taken out");
    expect(ownerAccountName("Technology & Software (SaaS)")).toBe("Technology & Software");
    expect(ownerAccountName("Rent & Occupancy")).toBe("Rent & Occupancy");   // an ordinary name is untouched
  });
  it("★★★ the chart and the ledger rows are translated before the model sees them (codes unchanged)", () => {
    expect(ai).toMatch(/chartOfAccounts = \(chartOfAccounts \|\| DEFAULT_CHART_OF_ACCOUNTS\)\.map\(\(acc\) => \(acc && acc\.name \? \{ \.\.\.acc, name: ownerAccountName\(acc\.name\) \} : acc\)\);/);
    expect(ai).toMatch(/invoices = \(invoices \|\| \[\]\)\.map\(\(i\) => \(i && i\.gl_name \? \{ \.\.\.i, gl_name: ownerAccountName\(i\.gl_name\) \} : i\)\);/);
    // …and that happens before the context and the tools are built
    expect(ai.indexOf("chartOfAccounts = (chartOfAccounts")).toBeLessThan(ai.indexOf("const coaList"));
    expect(ai.indexOf("chartOfAccounts = (chartOfAccounts")).toBeLessThan(ai.indexOf("fetchLedger(supabase, companyId, chartOfAccounts)"));
  });
  it("★★ the confirm card names the category in the owner's words", () => {
    const chart = [{ code: "6500", name: "Technology & Software (SaaS)" }, { code: "3300", name: "Owner's Draw / Distributions" }];
    const invoices = [{ id: "a1", vendor: "NordVPN", amount: 12.99, date: "2026-12-01", gl_code: "3300", gl_name: "Owner's Draw / Distributions" }];
    const p = buildPendingConfirmation([{ type: "recode", invoiceIds: ["a1"], gl_code: "6500", gl_name: "Technology & Software (SaaS)" }], { invoices, chart });
    expect(p.items[0].description).toBe("Recategorize 1 transaction to Technology & Software.");
  });
  it("★ what the chat reports afterwards uses the owner's words too", () => {
    expect(app).toMatch(/Updated the category for \$\{toRecode\.length\} transaction\(s\) → \$\{ownerAccountName\(action\.gl_name\)\}/);
    expect(app).toMatch(/Rule changed: \$\{action\.vendor\} → \$\{ownerAccountName\(action\.gl_name\)\}/);
    expect(app).toMatch(/Rule set for \$\{action\.name\} → \$\{ownerAccountName\(action\.gl_name\)\}/);
  });
});

describe("C833 — a new reply appears as if typed, fast", () => {
  it("★★ never longer than a second, never a crawl", () => {
    expect(revealDuration(0)).toBe(REVEAL_MIN_MS);
    expect(revealDuration(100)).toBe(400);
    expect(revealDuration(5000)).toBe(REVEAL_MAX_MS);
    expect(REVEAL_MAX_MS).toBeLessThanOrEqual(1000);
  });
  it("★ shows whole words, starts empty, ends complete", () => {
    const t = "You've spent $77.94 on NordVPN.";
    expect(revealedLength(t, 0)).toBe(0);
    const mid = revealedLength(t, revealDuration(t.length) / 2);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(t.length);
    expect(t[mid] === undefined || /\s/.test(t[mid])).toBe(true);   // cut at the end of a word
    expect(revealedLength(t, revealDuration(t.length))).toBe(t.length);
  });
  it("★★ only a reply that just arrived is revealed; history shows whole", () => {
    expect(app).toMatch(/msg\.role==="assistant" && msg\.fresh \? <RevealText id=\{msg\.id\} text=\{text\} onGrow=\{scrollChatToBottom\} \/> : text/);
    expect((app.match(/fresh: true/g) || []).length).toBe(3);   // the answer, "Done." after Confirm, and Cancel
    expect(app).not.toMatch(/persistChatMessage\([^)]*fresh/);
    // rendered without a browser (history, server) it is the whole text at once
    expect(renderToStaticMarkup(<RevealText id="x" text="All done." />)).toBe("All done.");
  });
});
