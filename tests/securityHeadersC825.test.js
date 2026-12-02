// ★★ C825 — security review 2026-12-01: the browser-side fixes. Security headers on every response; nothing of the
// company left in the browser after sign-out; no vendors/amounts/emails/query strings sent to Sentry; no financial
// rows in the production console.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { keysToClear, clearAppStorage, KEEP_ON_SIGN_OUT } from "../src/lib/signOutCleanup.js";
import { beforeSend, beforeBreadcrumb, beforeSendTransaction, stripQuery, scrubDbText, redact } from "../src/lib/sentry.js";

const fakeStore = (entries) => {
  const m = new Map(Object.entries(entries));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, removeItem: (k) => m.delete(k), getItem: (k) => m.get(k) ?? null, _m: m };
};

describe("C825 — sign-out leaves nothing of the company in the browser", () => {
  it("★★★ every app key goes — the answer log, tax figures, last company — and Supabase's own key is left to Supabase", () => {
    const keys = ["sc.answerLog.c1", "cfai_tax_c1_2026", "cfai_lastCompany_u1", "sc.plaidLink", "sc.bankFrom", "cfai_view", "cfai_mergeDismissed_c1", "sb-abc-auth-token", "unrelated"];
    expect(keysToClear(keys)).toEqual(["sc.answerLog.c1", "cfai_tax_c1_2026", "cfai_lastCompany_u1", "sc.plaidLink", "sc.bankFrom", "cfai_view", "cfai_mergeDismissed_c1"]);
  });
  it("★★ kept: only what a person needs BEFORE signing in — a pending invite, a referral code, the install-hint choice", () => {
    expect([...KEEP_ON_SIGN_OUT].sort()).toEqual(["cfai_pending_invite", "sc.ref", "sc_a2hs_dismissed"]);
    expect(keysToClear(["cfai_pending_invite", "sc.ref", "sc_a2hs_dismissed"])).toEqual([]);
  });
  it("★★ both stores are cleared and it never throws", () => {
    const local = fakeStore({ "sc.answerLog.c1": "[]", "cfai_pending_invite": "t", "sb-x": "s" });
    const session = fakeStore({ cfai_booksFilter: "all", other: "1" });
    expect(clearAppStorage(local, session)).toBe(2);
    expect([...local._m.keys()]).toEqual(["cfai_pending_invite", "sb-x"]);
    expect([...session._m.keys()]).toEqual(["other"]);
    expect(clearAppStorage(null, { get length() { throw new Error("blocked"); } })).toBe(0);
  });
  it("★★★ wired to the SIGNED_OUT event — every way out, not only the button", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toContain('if (_event === "SIGNED_OUT") clearAppStorage();');
  });
});

describe("C825 — what reaches Sentry", () => {
  it("★★★ no console breadcrumbs; no query strings; Postgres row echoes redacted; no email", () => {
    const ev = beforeSend({
      user: { id: "u1", email: "owner@example.com", ip_address: "1.2.3.4" },
      breadcrumbs: [
        { category: "console", message: "[bank-match] bank lines: UBER 18.40" },
        { category: "fetch", data: { url: "https://x.supabase.co/rest/v1/contacts?name=eq.Acme&company_id=eq.c1", method: "GET" } },
      ],
      request: { url: "https://www.shadowcfo.org/?invite=abc", query_string: "invite=abc" },
      exception: { values: [{ value: 'duplicate key value violates unique constraint "contacts_company_name" Key (company_id, name)=(c1, Acme Corp) already exists.' }] },
      extra: { amount: 1200, rows: 3 },
    });
    expect(ev.user).toEqual({ id: "u1" });
    expect(ev.breadcrumbs.map((b) => b.category)).toEqual(["fetch"]);
    expect(ev.breadcrumbs[0].data.url).toBe("https://x.supabase.co/rest/v1/contacts");
    expect(ev.request.url).toBe("https://www.shadowcfo.org/");
    expect(ev.request.query_string).toBeUndefined();
    expect(ev.exception.values[0].value).toContain("Key (company_id, name)=([redacted])");
    expect(ev.exception.values[0].value).not.toContain("Acme");
    expect(ev.extra).toEqual({ amount: "[redacted]", rows: 3 });
  });
  it("★★★ performance transactions (which skip beforeSend) lose query strings on spans and the user's email", () => {
    const tx = beforeSendTransaction({
      transaction: "/?ref=FRIEND",
      user: { id: "u1", email: "a@b.c" },
      spans: [
        { description: "GET https://x.supabase.co/rest/v1/journal_entries?description=ilike.Acme%25", data: { url: "https://x.supabase.co/rest/v1/journal_entries?x=1", "http.query": "?x=1" } },
        { description: "GET https://x.supabase.co/storage/v1/object/sign/documents/c1/123_invoice.pdf?token=abc" },
      ],
    });
    expect(tx.transaction).toBe("/");
    expect(tx.user).toEqual({ id: "u1" });
    expect(tx.spans[0].description).toBe("GET https://x.supabase.co/rest/v1/journal_entries");
    expect(tx.spans[0].data).toEqual({ url: "https://x.supabase.co/rest/v1/journal_entries", "http.query": "" });
    expect(tx.spans[1].description).not.toContain("token=");
  });
  it("★★ breadcrumbs as recorded: console dropped, URLs stripped", () => {
    expect(beforeBreadcrumb({ category: "console", message: "x" })).toBeNull();
    expect(beforeBreadcrumb({ category: "navigation", data: { from: "/?invite=1", to: "/#tab" } }).data).toEqual({ from: "/", to: "/" });
  });
  it("★★ the helpers", () => {
    expect(stripQuery("https://a.b/c?d=1#e")).toBe("https://a.b/c");
    expect(stripQuery(5)).toBe(5);
    expect(scrubDbText("no echo here")).toBe("no echo here");
    expect(redact({ memo: "x", email: "y", description: "z", phone: "1", tax_id: "2", status: "ok" })).toEqual({ memo: "[redacted]", email: "[redacted]", description: "[redacted]", phone: "[redacted]", tax_id: "[redacted]", status: "ok" });
  });
  it("★★★ wired: console breadcrumbs off, the three hooks on, the user sent by id only", () => {
    const s = readFileSync("src/lib/sentry.js", "utf8");
    expect(s).toContain("Sentry.breadcrumbsIntegration({ console: false })");
    expect(s).toContain("beforeBreadcrumb,\n    beforeSendTransaction,");
    expect(s).toContain("Sentry.setUser(user ? { id: user.id } : null);");
    expect(s).not.toMatch(/setUser\([^)]*email/);
  });
});

describe("C825 — the production console", () => {
  it("★★★ the bank-match per-row lists (vendors, amounts) print only in development", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    const i = app.indexOf('console.info("[bank-match] candidates:"');
    expect(app.lastIndexOf("if (import.meta.env.DEV) {", i)).toBeGreaterThan(i - 400);
    expect(app).not.toContain('persist FAILED for "${contact.name}"');
  });
});

describe("C825 — security headers on every response", () => {
  const cfg = JSON.parse(readFileSync("vercel.json", "utf8"));
  const all = cfg.headers.find((h) => h.source === "/(.*)").headers;
  const h = (k) => (all.find((x) => x.key === k) || {}).value;
  it("★★★ framing refused, sniffing off, referrer trimmed, HSTS, powerful features off (camera kept for receipts)", () => {
    expect(h("X-Frame-Options")).toBe("DENY");
    expect(h("X-Content-Type-Options")).toBe("nosniff");
    expect(h("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(h("Strict-Transport-Security")).toMatch(/^max-age=63072000/);
    expect(h("Permissions-Policy")).toContain("camera=(self)");
    expect(h("Permissions-Policy")).toContain("microphone=()");
    expect(h("Permissions-Policy")).toContain("geolocation=()");
  });
  it("★★★ the enforced policy can't break the app (no script/style rules); the full one is report-only until it reports clean", () => {
    expect(h("Content-Security-Policy")).toBe("frame-ancestors 'none'; object-src 'none'; base-uri 'self'");
    const ro = h("Content-Security-Policy-Report-Only");
    expect(ro).toContain("script-src 'self' https://cdn.plaid.com;");
    expect(ro).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
    expect(ro).toContain("connect-src 'self' https://hhhuvoycumjzcjbawwff.supabase.co wss://hhhuvoycumjzcjbawwff.supabase.co");
    expect(ro).toContain("frame-ancestors 'none'");
    expect(ro).toMatch(/report-uri https:\/\/[^ ]+\.ingest\.us\.sentry\.io\/api\/\d+\/security\//);
  });
  it("★★ the monthly report's print button has no inline handler (a blank window inherits the policy)", () => {
    const m = readFileSync("src/components/views/MonthlyReportsPanel.jsx", "utf8");
    expect(m).not.toContain('onclick="');
    expect(m).toContain('w.document.querySelector("[data-print]")');
    expect(readFileSync("src/components/views/SendInvoiceView.jsx", "utf8")).toContain("if (!w) { showNotification(");
  });
});
