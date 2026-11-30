// ★ C809 — the privacy policy at its own address (/privacy) for Plaid's Production review, naming Plaid and Stripe.
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LegalView from "../src/components/LegalView.jsx";
import { QUOTE_CONTACT_EMAIL } from "../src/lib/billing.js";

const privacy = () => renderToStaticMarkup(<LegalView initialTab="privacy" />).replace(/&#x27;/g, "'");

describe("C809 — what the policy says about Plaid matches what bank-feed does", () => {
  const feed = readFileSync("supabase/functions/bank-feed/index.ts", "utf8");
  it("★★ named, read-only, never sees the bank password, and links Plaid's own policy", () => {
    const h = privacy();
    expect(h).toContain("<strong>Plaid</strong>");
    expect(h).toContain("we never see or store your bank username or password");
    expect(h).toContain("it can read only — it cannot move money");
    expect(h).toContain('href="https://plaid.com/legal/#end-user-privacy-policy"');
  });
  it("★★★ 'when you disconnect, we tell Plaid to end the connection' — only while bank-feed actually calls /item/remove", () => {
    expect(feed).toMatch(/plaid\("\/item\/remove"/);
    expect(privacy()).toContain("we tell Plaid to end the connection");
  });
  it("★★ Stripe: what billing sends it is what the policy says (email + company name)", () => {
    const billing = readFileSync("supabase/functions/billing/index.ts", "utf8");
    expect(billing).toMatch(/stripe\("customers", \{ email: user\.email \|\| "", name: \(co && co\.name\) \|\| ""/);
    expect(privacy()).toContain("Stripe receives your email address, your company's name, and the card you pay with");
  });
  it("★ the contact address is a real one, not the placeholder on a domain we don't own", () => {
    const h = privacy();
    expect(h).not.toContain("shadowcfo.app");
    expect(h).toContain(QUOTE_CONTACT_EMAIL);
  });
});

describe("C809 — the standalone page", () => {
  it("★★★ built as its own page (privacy/index.html), rendering the SAME LegalView — one source of text", () => {
    expect(existsSync("privacy/index.html")).toBe(true);
    expect(readFileSync("privacy/index.html", "utf8")).toContain('src="/src/privacyPage.jsx"');
    const page = readFileSync("src/privacyPage.jsx", "utf8");
    expect(page).toContain('import LegalView from "./components/LegalView.jsx";');
    expect(page.split("\n").filter((l) => !l.startsWith("//")).join("\n")).not.toMatch(/supabase|sentry/i);   // no sign-in machinery on a public page
    expect(readFileSync("vite.config.js", "utf8")).toContain('input: { index: "index.html", privacy: "privacy/index.html" }');
  });
  it("opens on the privacy tab; #terms opens the terms", () => {
    expect(readFileSync("src/privacyPage.jsx", "utf8")).toContain('/terms/i.test(window.location.hash) ? "terms" : "privacy"');
  });
});
