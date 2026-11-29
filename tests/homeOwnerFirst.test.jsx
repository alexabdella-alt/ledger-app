import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { renderViewHtml, VIEW_CONTEXT } from "./helpers/renderView.jsx";
import { POPULATED } from "./helpers/populatedFixture.js";
import DashboardView, { HOME_OWNER_ACTIVITY_COUNT } from "../src/components/views/DashboardView.jsx";
import { CLIENT_VIEW_IDS, ALL_VIEW_IDS } from "../src/lib/nav.js";

// C639 — the owner's Home: what needs them first; the latest few things, then Money.
const owner = { seat: "client", isReviewerSeat: false, sections: [], viewIds: CLIENT_VIEW_IDS };
const cpa = { seat: "reviewer", isReviewerSeat: true, sections: [], viewIds: ALL_VIEW_IDS };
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
      at("{!cockpit && <HomeBankSync />}"),
      at("{!cockpit && <OwnerBankLines />}"),
      at("{!cockpit && <HomeWaitingList navTo={navTo} />}"),
      at("{!cockpit && numbersBlock}"),
      at("{/* ── UNIVERSAL UPLOAD ZONE ── */}"),
    ];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const o = renderViewHtml(DashboardView, { ...POPULATED, ...VIEW_CONTEXT["DashboardView.jsx"], navSeat: owner, companyDataLoaded: true });
    expect(o.indexOf("data-owner-numbers")).toBeGreaterThan(-1);
    expect(o.indexOf("data-owner-numbers")).toBeLessThan(o.indexOf('id="universal-upload-zone"'));
  });
  it("★ the accountant's Home is unchanged: the drop box first, the waiting list right under it, then the numbers", () => {
    const dropZone = src.indexOf("{/* ── UNIVERSAL UPLOAD ZONE ── */}");
    const list = src.indexOf("{cockpit && <HomeWaitingList navTo={navTo} />}");
    const nums = src.indexOf("{cockpit && numbersBlock}");
    expect(list).toBeGreaterThan(dropZone);
    expect(nums).toBeGreaterThan(list);
    const c = renderViewHtml(DashboardView, { ...POPULATED, ...VIEW_CONTEXT["DashboardView.jsx"], navSeat: cpa, companyDataLoaded: true });
    expect(c.indexOf('id="universal-upload-zone"')).toBeLessThan(c.indexOf("data-owner-numbers"));
    expect((c.match(/data-owner-numbers/g) || []).length).toBe(1);   // once, never on both sides
  });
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
  // ★ C731 — operator, 2026-11-15: "we need to make it easy for the accountant too". Same shape as the
  // owner's — drop box, the list, the same three numbers — then their books panel and what's changed.
  it("★ the accountant's Home is the owner's shape: the same three numbers, then the books panel and what's changed", () => {
    expect(HOME_OWNER_ACTIVITY_COUNT).toBe(5);
    const c = renderViewHtml(DashboardView, { ...POPULATED, ...VIEW_CONTEXT["DashboardView.jsx"], navSeat: cpa, companyDataLoaded: true });
    expect([...c.matchAll(/data-owner-tile="([a-z]+)"/g)].map((m) => m[1])).toEqual(["cash", "profit", "tax"]);
    const numbers = c.indexOf("data-owner-numbers"), panel = c.search(/data-trust-panel|Your books, at a glance/), changes = c.indexOf("data-changes-header");
    expect(numbers).toBeGreaterThan(-1);
    expect(panel).toBeGreaterThan(numbers);       // the books panel under the numbers, not above the drop box
    expect(changes).toBeGreaterThan(panel);
    expect(c).toContain("What&#x27;s changed");
    for (const gone of ["How your business is doing", "Ask about your books", "active commitment"]) expect(c).not.toContain(gone);
  });
});
