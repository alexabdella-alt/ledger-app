// ★ C758 — a "Full access" teammate (role `admin`: a partner or assistant) gets the OWNER'S app, not
// the accountant's workbench; and the operator's owner preview is remembered on the device.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { isReviewerSeat, visibleNav, navRedirect, REVIEWER_SEAT_ROLES } from "../src/lib/nav.js";

describe("C758 — who sits in the cockpit", () => {
  it("★★★ an admin teammate gets the owner's menu (Home · Money · Taxes · Reports · Ask)", () => {
    const nav = visibleNav({ role: "admin" });
    expect(nav.seat).toBe("client");
    expect(nav.sections.find((s) => s.id === "main").items.map(([id]) => id)).toEqual(["home", "money", "tax", "reports", "ask"]);
  });
  it("★★ and a workbench link sends them Home, like any owner", () => {
    expect(navRedirect("review", { role: "admin" })).toBe("home");
    expect(navRedirect("bank", { role: "admin" })).toBe("home");
  });
  // ★★★ C792 — operator, 2026-11-29: "Let's scrap the 'accountant view' for anything. It's too confusing." No one sits
  // in a cockpit: the accountant role and the Shadow team get the owner's app; the team adds "Team queue" and "Admin".
  it("★★★ no one sits in a separate accountant view — not the accountant role, not the Shadow team", () => {
    expect(REVIEWER_SEAT_ROLES).toEqual([]);
    expect(isReviewerSeat({ role: "accountant" })).toBe(false);
    expect(isReviewerSeat({ role: "owner", isPlatformAdmin: true })).toBe(false);
    expect(visibleNav({ role: "accountant" }).sections.find((x) => x.id === "main").items.map(([id]) => id)).toEqual(["home", "money", "tax", "reports", "ask"]);
  });
  it("★★★ the Shadow team: the owner's menu plus 'Team queue' and 'Admin', and any screen opens", () => {
    const nav = visibleNav({ role: "owner", isPlatformAdmin: true });
    expect(nav.seat).toBe("client");
    expect(nav.sections.flatMap((x) => x.items.map(([id]) => id))).toEqual(["home", "money", "tax", "reports", "ask", "settings", "review", "admin"]);
    expect(nav.sections.find((x) => x.id === "admin").items).toEqual([["review", "Team queue"], ["admin", "Admin"]]);
    for (const v of ["review", "bank", "recon", "matching", "payroll", "admin", "books"]) expect([v, navRedirect(v, { role: "owner", isPlatformAdmin: true })]).toEqual([v, null]);
    expect(navRedirect("admin", { role: "owner" })).toBe("home");
    expect(navRedirect("review", { role: "accountant" })).toBe("home");
  });
  it("★ the Team screen's 'Full access' is the admin role (the reason for this change)", () => {
    expect(readFileSync("src/components/views/TeamView.jsx", "utf8")).toContain('<option value="admin">Full access — a partner or assistant who helps run the books</option>');
  });
});

describe("C792 — the owner preview is gone", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("★ no toggle, no remembered preview: there is one app", () => {
    expect(app).not.toContain("sc_previewAsOwner");
    expect(app).not.toMatch(/setPreviewAsOwner|canPreviewAsOwner/);
  });
});

describe("C792 — the Shadow team can still fix a locked company's books", () => {
  it("★★ a trial that ended locks the owner, never the platform admin (the reviewer seat was the exemption; it no longer exists)", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toContain("const trialLocked = isReadOnly(billingNow, { reviewer: !!isPlatformAdmin });");
    expect(app.indexOf("const isPlatformAdmin = PLATFORM_ADMIN_EMAILS.includes")).toBeLessThan(app.indexOf("const trialLocked = isReadOnly("));
  });
});
