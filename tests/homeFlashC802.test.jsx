// ★ C802 — "something old keeps flashing onto the screen when I refresh": Home drew the NOT-connected layout
// (connect card, the big drop box, "drop your latest statement") until the bank connection had loaded.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { homeIsReady, HomeLoading } from "../src/components/views/DashboardView.jsx";

describe("C802 — Home waits for the books AND the bank before drawing", () => {
  it("★★★ ready only when both have loaded", () => {
    expect(homeIsReady({ companyDataLoaded: false, bankConnectionsLoaded: false })).toBe(false);
    expect(homeIsReady({ companyDataLoaded: true, bankConnectionsLoaded: false })).toBe(false);   // the books arrive first — that was the flash
    expect(homeIsReady({ companyDataLoaded: false, bankConnectionsLoaded: true })).toBe(false);
    expect(homeIsReady({ companyDataLoaded: true, bankConnectionsLoaded: true })).toBe(true);
  });
  it("★ the placeholder is a quiet shape — no words from an old layout", () => {
    const h = renderToStaticMarkup(React.createElement(HomeLoading));
    expect(h).toContain("data-home-loading");
    expect(h).not.toMatch(/Drop|Connect|statement|balance/i);
  });
  it("★★ wired: the bank card, questions, list, numbers and drop box sit behind it", () => {
    const d = readFileSync("src/components/views/DashboardView.jsx", "utf8");
    expect(d).toContain("{homeReady ? (<>\n              <HomeBankSync />");
    expect(d).toContain("</>) : <HomeLoading />}");
    expect(d).toContain("{!homeReady ? null : isViewer ? (");
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toContain("useEffect(() => { setBankConnectionsLoaded(false); setBankConnections([]);");
    expect(app).toContain("setBankConnections(data || []);\n      setBankConnectionsLoaded(true);");
    expect(app).toContain("if (error) { setBankConnectionsLoaded(true); return bankConnections; }");   // a missing table never holds Home forever
    expect(app).toContain("bankConnections, bankConnectionsLoaded, ");
  });
});
