// ★ C807 — big banks (OAuth): back from the bank's own sign-in page, Link reopens with the same token.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { pendingLinkRecord, pendingLinkFor, oauthReturnOf, withoutOAuthState } from "../src/lib/plaidLink.js";
import { linkTokenBody } from "../supabase/functions/_shared/bankFeedCore.js";
import { BANK_FEED_COPY } from "../src/lib/bankFeed.js";

const now = Date.parse("2026-11-30T12:00:00Z");
describe("C807 — the return trip", () => {
  it("★★★ the address the bank sent us back to is recognised by its oauth_state_id, and tidied afterwards", () => {
    expect(oauthReturnOf("https://www.shadowcfo.org/?oauth_state_id=abc-123")).toBe("https://www.shadowcfo.org/?oauth_state_id=abc-123");
    expect(oauthReturnOf("https://www.shadowcfo.org/?ref=K7M2P9QA")).toBeNull();
    expect(oauthReturnOf("")).toBeNull();
    expect(withoutOAuthState("https://www.shadowcfo.org/?oauth_state_id=abc")).toBe("https://www.shadowcfo.org/");
  });
  it("★★★ the kept token is used only for the same company, within Plaid's lifetime (4 hours new, 30 minutes signing in again)", () => {
    const rec = pendingLinkRecord({ linkToken: "link-1", companyId: "co1", now });
    expect(pendingLinkFor(rec, "co1", now + 3 * 3600000)).toEqual({ linkToken: "link-1", mode: "connect", connectionId: null });
    expect(pendingLinkFor(rec, "co1", now + 5 * 3600000)).toBeNull();
    expect(pendingLinkFor(rec, "co2", now)).toBeNull();
    const re = pendingLinkRecord({ linkToken: "link-2", mode: "reconnect", connectionId: "cn1", companyId: "co1", now });
    expect(pendingLinkFor(re, "co1", now + 20 * 60000)).toEqual({ linkToken: "link-2", mode: "reconnect", connectionId: "cn1" });
    expect(pendingLinkFor(re, "co1", now + 40 * 60000)).toBeNull();
    expect(pendingLinkFor("not json", "co1", now)).toBeNull();
    expect(pendingLinkFor(null, "co1", now)).toBeNull();
  });
  it("★★ the server sends the redirect address to Plaid only when one is set", () => {
    expect(linkTokenBody({ clientUserId: "u", redirectUri: "https://www.shadowcfo.org/" }).redirect_uri).toBe("https://www.shadowcfo.org/");
    expect("redirect_uri" in linkTokenBody({ clientUserId: "u" })).toBe(false);
    expect(linkTokenBody({ clientUserId: "u", accessToken: "a", redirectUri: "https://www.shadowcfo.org/" }).redirect_uri).toBe("https://www.shadowcfo.org/");   // signing in again too
    expect(BANK_FEED_COPY.oauthLost).toContain("try again");
  });
});

describe("C807 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  const fn = readFileSync("supabase/functions/bank-feed/index.ts", "utf8");
  const lib = readFileSync("src/lib/plaidLink.js", "utf8");
  it("★★★ the token is kept while Link is open and dropped when it settles; connect and sign-in-again both use it", () => {
    expect(app).toContain("keepPendingLink(linkToken, mode, connectionId);\n    try { return await openPlaidLink(linkToken); } finally { dropPendingLink(); }");
    expect(app).toContain('link = await openLinkKept(t.linkToken, "connect");');
    expect(app).toContain('link = await openLinkKept(t.linkToken, statements ? "statements" : "reconnect", connectionId);');   // C842
  });
  it("★★★ on return: the address read at page load, the kept token for this company, then the same finish as a pop-up", () => {
    expect(app).toContain("const back = oauthReturnOf(BOOT_HREF);");
    expect(app).toContain("const pending = pendingLinkFor(stored, currentCompany.id);");
    expect(app).toContain("link = await resumePlaidLink(pending.linkToken, back);");
    expect(app).toContain('if (pending.mode === "reconnect" || pending.mode === "statements") await finishReconnect(link, pending.connectionId, { statements: pending.mode === "statements" });\n        else await finishConnect(link);');   // C842
    expect(lib).toContain("receivedRedirectUri,");
  });
  it("★★★ the server reads PLAID_REDIRECT_URI and passes it on every link token", () => {
    expect(fn).toContain('const PLAID_REDIRECT_URI = (Deno.env.get("PLAID_REDIRECT_URI") || "").trim() || null;');
    expect(fn).toContain("linkTokenBody({ clientUserId: user.id, accessToken, redirectUri: PLAID_REDIRECT_URI, statements, ...(accessToken ? {} : { daysRequested: daysRequestedFrom(body.daysRequested) }) })");   // C817 — and how far back
  });
});
