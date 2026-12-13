// C842 — "Allow statement checks" can never look like it worked when it didn't.
// Live (Test Plaid Real, 2026-12-13): the owner tapped it, the Plaid window closed without finishing, nothing was
// recorded, the app said nothing — and the card still read "needs permission" after the next sync.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  withStatementsRefused, statementReadDue, readStatementsNext, accountsFromPlaid, STATEMENTS_NOT_ENABLED,
} from "../supabase/functions/_shared/bankFeedCore.js";
import { cardStatementChecks, CARD_STATEMENT_COPY } from "../src/lib/bankFeed.js";
import { pendingLinkRecord, pendingLinkFor } from "../src/lib/plaidLink.js";
import HomeBankSync from "../src/components/HomeBankSync.jsx";
import { renderViewHtml } from "./helpers/renderView.jsx";

const read = (p) => readFileSync(p, "utf8");
const NOW = "2026-12-13T22:00:00.000Z";
const card = (extra = {}) => ({ feed_account_id: "acc_card", name: "Credit Card", mask: "9314", kind: "credit_card", current: 385.75, bank_account_id: "ba_card", ...extra });
const slice = (src, start, end) => {
  const i = src.indexOf(start);
  expect(i).toBeGreaterThan(-1);
  const j = src.indexOf(end, i + start.length);
  expect(j).toBeGreaterThan(i);
  return src.slice(i, j);
};

describe("C842 — the server, when Plaid won't ask for the statement permission", () => {
  it("each card that isn't already reading statements records why; a checking account and a working card are untouched", () => {
    const out = withStatementsRefused([card({ statement_status: "needs_consent" }), card({ feed_account_id: "b", statement_status: "ok" }), { kind: "checking", feed_account_id: "c" }], { code: "INVALID_PRODUCT", now: NOW });
    expect(out[0]).toMatchObject({ statement_status: STATEMENTS_NOT_ENABLED, statement_checked_at: NOW, statement_refused_code: "INVALID_PRODUCT" });
    expect(out[1].statement_status).toBe("ok");
    expect(out[2]).toEqual({ kind: "checking", feed_account_id: "c" });
  });

  it("a refused card isn't read on a timer (it would only fail) — only after the owner gets through", () => {
    const refused = withStatementsRefused([card()], { now: NOW });
    expect(statementReadDue(refused, Date.parse(NOW) + 30 * 864e5)).toBe(false);
    expect(statementReadDue(readStatementsNext(refused), Date.parse(NOW))).toBe(true);
  });

  it("a balance refresh keeps the refusal and its code", () => {
    const kept = accountsFromPlaid([{ account_id: "acc_card", name: "Credit Card", mask: "9314", type: "credit", subtype: "credit card", balances: { current: 385.75 } }],
      withStatementsRefused([card()], { code: "INVALID_PRODUCT", now: NOW }));
    expect(kept[0]).toMatchObject({ statement_status: "not_enabled", statement_refused_code: "INVALID_PRODUCT" });
  });

  it("★ link_token for statements opens NO window when Plaid refuses; a sign-in or a new bank still falls back", () => {
    const fn = slice(read("supabase/functions/bank-feed/index.ts"), 'if (action === "link_token") {', 'if (action === "exchange") {');
    expect(fn).toContain('const forStatements = !!found && body.purpose === "statements";');
    const refuse = fn.indexOf("if (forStatements && found) {");
    const fallback = fn.indexOf('r = await plaid("/link/token/create", linkBody(false));');
    expect(refuse).toBeGreaterThan(-1);
    expect(fallback).toBeGreaterThan(refuse);
    const branch = fn.slice(refuse, fallback);
    expect(branch).toContain("withStatementsRefused(found.c.accounts || [], { code })");
    expect(branch).toContain("return json(200, { statementsUnavailable: true, code });");
    expect(fn).toContain("return json(200, { linkToken: r.link_token, redirect: !!PLAID_REDIRECT_URI, statements });");
  });
});

describe("C842 — the app", () => {
  const app = read("src/App.jsx");
  it("'Allow statement checks' asks for the statement window, and a refusal is said and opens nothing", () => {
    const fn = slice(app, "const reconnectBank = async (connectionId, { statements = false } = {}) => {", "const finishReconnect = async");
    expect(fn).toContain('callBankFeed("link_token", { connectionId, ...(statements ? { purpose: "statements" } : {}) })');
    const said = fn.indexOf("if (t.statementsUnavailable) {");
    const opened = fn.indexOf("openLinkKept(");
    expect(said).toBeGreaterThan(-1);
    expect(opened).toBeGreaterThan(said);
    expect(fn.slice(said, opened)).toContain("showNotification(CARD_STATEMENT_COPY.refusedNow");
    expect(fn.slice(said, opened)).toContain("return;");
  });

  it("★ a window that closes before it finishes says 'Nothing changed', and is not recorded as a reconnect", () => {
    const fn = slice(app, "const finishReconnect = async (link, connectionId, { statements = false } = {}) => {", "const oauthResumedRef = useRef(false);");
    const closed = fn.indexOf("if (!link || !link.ok) {");
    const told = fn.indexOf('callBankFeed("reconnected"');
    expect(closed).toBeGreaterThan(-1);
    expect(told).toBeGreaterThan(closed);
    const branch = fn.slice(closed, told);
    expect(branch).toContain("CARD_STATEMENT_COPY.closedEarly");
    expect(branch).toContain("CARD_STATEMENT_COPY.reauthClosed(inst)");
    expect(branch).toContain("return;");
  });

  it("the return from a bank's own sign-in page keeps it a statements window", () => {
    expect(app).toContain('if (pending.mode === "reconnect" || pending.mode === "statements") await finishReconnect(link, pending.connectionId, { statements: pending.mode === "statements" });');
    const now = Date.parse(NOW);
    const rec = pendingLinkRecord({ linkToken: "l", mode: "statements", connectionId: "c1", companyId: "co", now });
    expect(pendingLinkFor(rec, "co", now + 10 * 60000)).toEqual({ linkToken: "l", mode: "statements", connectionId: "c1" });
    expect(pendingLinkFor(rec, "co", now + 31 * 60000)).toBeNull();   // a sign-in window's lifetime
  });
});

describe("C842 — Home, under the card", () => {
  const base = {
    connectBank: () => {}, reconnectBank: () => {}, syncBankFeeds: () => {}, checkBankFeed: () => {}, bankFeedConfigured: true, bankFeedBusy: false,
    isOwner: true, isAdmin: false, isViewer: false, trialLocked: false, bankTie: [], invoices: [], bankAccounts: [{ id: "ba_card", gl_code: "2200" }],
    bankConnections: [{ id: "c1", institution_name: "U.S. Bank", status: "active", accounts: [card()] }],
  };
  const html = (p) => renderViewHtml(HomeBankSync, { ...base, ...p }).replace(/&#x27;/g, "'");

  it("a refused card says so plainly, with Try again for whoever can manage the bank", () => {
    const checks = cardStatementChecks({ connections: [{ id: "c1", status: "active", accounts: [card({ statement_status: "not_enabled", statement_checked_at: NOW })] }], bankAccounts: base.bankAccounts });
    expect(checks[0]).toMatchObject({ status: "not_enabled", connectionId: "c1" });
    const h = html({ cardChecks: checks });
    expect(h).toContain(CARD_STATEMENT_COPY.notEnabled.replace(/'/g, "'"));
    expect(h).toContain("data-card-statement-retry");
    expect(h).not.toContain("data-card-statement-allow");
    expect(html({ cardChecks: checks, isOwner: false })).not.toContain("data-card-statement-retry");
  });

  it("both buttons open the statements window, not a plain sign-in", () => {
    const src = read("src/components/HomeBankSync.jsx");
    expect(src.match(/reconnectBank\(cs\.connectionId, \{ statements: true \}\)/g) || []).toHaveLength(2);
    expect(src).not.toMatch(/reconnectBank\(cs\.connectionId\)/);
  });
});
