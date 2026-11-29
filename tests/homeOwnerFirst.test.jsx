import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { renderViewHtml, VIEW_CONTEXT } from "./helpers/renderView.jsx";
import { POPULATED } from "./helpers/populatedFixture.js";
import DashboardView from "../src/components/views/DashboardView.jsx";
import { CLIENT_VIEW_IDS } from "../src/lib/nav.js";

// C639 — the owner's Home: what needs them first; the latest few things, then Money.
const owner = { seat: "client", isReviewerSeat: false, sections: [], viewIds: CLIENT_VIEW_IDS };
const src = readFileSync("src/components/views/DashboardView.jsx", "utf8");

describe("the owner's Home", () => {
  // ★ C729 — operator, 2026-11-13: "maybe it's literally just the drop box and the key metrics … this should be
  // brain dead simple". The owner's Home: the drop box, then (only when something waits) the list, then the numbers.
  // ★ C790 — operator, 2026-11-29: "the sync should be prominent and on the main screen along with these cards …
  // this should really simplify the landing page". Supersedes C729's "drop box first" for the OWNER: the bank sync,
  // the questions (a stack of cards), what's waiting, the three numbers — then the drop box. The accountant's Home
  // keeps C731's shape: drop box, the list right under it, the numbers, the books panel.
  it("★★ the owner's Home: bank sync → the questions → what's waiting → the numbers → the drop box", () => {
    const at = (x) => { const i = src.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    const order = [
      at("<HomeBankSync />"),   // C794 — everyone sees the owner's Home; no cockpit branch
      at("<OwnerBankLines />"),
      at("<HomeWaitingList navTo={navTo} />"),
      at("{numbersBlock}"),
      at("{/* ── UNIVERSAL UPLOAD ZONE ── */}"),
    ];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const o = renderViewHtml(DashboardView, { ...POPULATED, ...VIEW_CONTEXT["DashboardView.jsx"], navSeat: owner, companyDataLoaded: true });
    expect(o.indexOf("data-owner-numbers")).toBeGreaterThan(-1);
    expect(o.indexOf("data-owner-numbers")).toBeLessThan(o.indexOf('id="universal-upload-zone"'));
  });
  // C794 — the accountant's Home (drop box first, books panel, what's changed) went with the accountant view
  it("★ the owner sees the key numbers — tax included — and none of the rest", () => {
    const o = renderViewHtml(DashboardView, { ...POPULATED, ...VIEW_CONTEXT["DashboardView.jsx"], navSeat: owner, companyDataLoaded: true });
    expect(o).toContain("data-owner-numbers");
    // ★ C730 — operator, 2026-11-15: "make it leaner, just cash profit and taxes" — exactly three, in that order
    expect([...o.matchAll(/data-owner-tile="([a-z]+)"/g)].map((m) => m[1])).toEqual(["cash", "profit", "tax"]);
    expect(o).not.toMatch(/data-owner-tile="(ar|ap|cards)"/);
    expect(o).not.toContain("How your business is doing");
    expect(o).not.toContain("See everything in Money →");     // the activity feed is the accountant's
    expect(o).not.toContain("Ask about your books");            // Ask is in the menu
    expect(o).not.toMatch(/data-trust-panel|Your books, at a glance/);
    expect(src).toMatch(/label: "Set aside for taxes", value: fmtApprox\(setAside \? setAside\.amount : 0\), tone: "neutral", go: "tax"/);
  });
  it("★ a credit-card balance rides under cash, never lost (C730)", () => {
    const o = renderViewHtml(DashboardView, { ...POPULATED, ...VIEW_CONTEXT["DashboardView.jsx"], navSeat: owner, companyDataLoaded: true });
    expect(o).toContain("Nothing to keep back yet");          // the populated fixture has nothing to set aside: tile still shows, at $0
    expect(src).toMatch(/sub: cards \? `\$\{cards\.value\} owed on credit cards` : null/);
  });
  it("★ there is one Home: the numbers render once, no books panel and no 'What's changed' (C794)", () => {
    const o = renderViewHtml(DashboardView, { ...POPULATED, ...VIEW_CONTEXT["DashboardView.jsx"], companyDataLoaded: true });
    expect((o.match(/data-owner-numbers/g) || []).length).toBe(1);
    expect(o).not.toMatch(/data-trust-panel|data-changes-header|What&#x27;s changed/);
    expect(src).not.toMatch(/\bcockpit\b/);
  });
});
