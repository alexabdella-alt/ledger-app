// C843 — the lines under a connected card, after the operator's read of the live screen:
//  "it says something about transactions from June 4 not checked against statement … do we want that on there?"
//  "make it more obvious … or just make that standard when you sync the bank in the first place — that was hard to
//   even know if was a clickable button"
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { linkTokenBody } from "../supabase/functions/_shared/bankFeedCore.js";
import { cardStatementChecks, CARD_STATEMENT_COPY, TIE_OUT_COPY } from "../src/lib/bankFeed.js";
import HomeBankSync from "../src/components/HomeBankSync.jsx";
import { renderViewHtml } from "./helpers/renderView.jsx";

const card = (extra = {}) => ({ feed_account_id: "acc_card", name: "Credit Card", mask: "9314", kind: "credit_card", current: 385.75, bank_account_id: "ba_card", ...extra });
const base = {
  connectBank: () => {}, reconnectBank: () => {}, syncBankFeeds: () => {}, checkBankFeed: () => {}, bankFeedConfigured: true, bankFeedBusy: false,
  isOwner: true, isAdmin: false, isViewer: false, trialLocked: false, invoices: [], bankAccounts: [{ id: "ba_card", gl_code: "2200" }],
  bankConnections: [{ id: "c1", institution_name: "U.S. Bank", status: "active", accounts: [card()] }],
};
const tieMatch = { bankAccountId: "ba_card", status: "match", diff: 0, bankSays: 385.75, owed: true, checkedSince: "2026-12-01", historyFrom: "2026-06-04" };
const html = (p) => renderViewHtml(HomeBankSync, { ...base, ...p }).replace(/&#x27;/g, "'");

describe("C843 — no caveat the owner can't act on", () => {
  it("the 'since' line is just the date — never 'haven't been checked against a statement'", () => {
    expect(TIE_OUT_COPY.checkedSince(tieMatch)).toBe("Checked against your bank since Dec 1, 2026.");
    const h = html({ bankTie: [tieMatch], cardChecks: [] });
    expect(h).toContain("data-bank-tie-since");
    expect(h).not.toMatch(/haven't been checked/);
  });

  it("★ under a monthly-statement match the 'since' line goes away — the statement says more", () => {
    const h = html({ bankTie: [tieMatch], cardChecks: [{ bankAccountId: "ba_card", connectionId: "c1", status: "match", date: "2026-11-27", statement: 1721.7 }] });
    expect(h).toContain("✓ Live balance: $385.75 owed — matches your books");   // C844
    expect(h).toContain("✓ Last monthly statement (Nov 27, 2026): $1,721.70 owed — matches your books");
    expect(h).not.toContain("data-bank-tie-since");
  });

  it("…but a statement that does NOT match keeps it (only a match replaces it)", () => {
    const h = html({ bankTie: [tieMatch], cardChecks: [{ bankAccountId: "ba_card", connectionId: "c1", status: "off", date: "2026-11-27", statement: 1721.7, expected: 1700, diff: 21.7 }] });
    expect(h).toContain("data-bank-tie-since");
  });
});

describe("C843 — statement checks are obvious, and standard on a new connection", () => {
  it("the switch is a real button with its own name, not gold text repeating the sentence", () => {
    expect(CARD_STATEMENT_COPY.allow).toBe("Turn on statement checks");
    expect(CARD_STATEMENT_COPY.needsConsent).not.toContain(CARD_STATEMENT_COPY.allow);
    const src = readFileSync("src/components/HomeBankSync.jsx", "utf8");
    const i = src.indexOf("data-card-statement-allow");
    expect(i).toBeGreaterThan(-1);
    expect(src.slice(i, i + 200)).toContain("style={{ ...primary,");
    const j = src.indexOf("data-card-statement-retry");
    expect(src.slice(j, j + 200)).toContain("style={{ ...secondary,");
  });

  it("★ a NEW connection asks for the statement permission in the same window — no second step", () => {
    expect(linkTokenBody({ clientUserId: "u", statements: true }).additional_consented_products).toEqual(["liabilities"]);
    const fn = readFileSync("supabase/functions/bank-feed/index.ts", "utf8");
    // the first attempt for every window, connect included, carries it; only a refusal falls back
    expect(fn).toContain('try { r = await plaid("/link/token/create", linkBody(true)); }');
  });

  it("approved but no statement yet: the card says it's on and waiting, instead of nothing", () => {
    const checks = cardStatementChecks({ connections: [{ id: "c1", status: "active", accounts: [card({ statement_status: "not_ready", statement_checked_at: "2026-12-13T22:00:00Z" })] }], bankAccounts: base.bankAccounts });
    expect(checks[0]).toMatchObject({ status: "not_ready" });
    const h = html({ bankTie: [], cardChecks: checks });
    expect(h).toContain("data-card-statement-pending");
    expect(h).toContain("Statement checks are on");
    expect(h).not.toContain("data-card-statement-allow");
  });
});

describe("C844 — the two green lines say which check each one is", () => {
  it("live balance vs last monthly statement, each with its own figure; a bank account isn't 'owed'", () => {
    expect(TIE_OUT_COPY.match({ bankSays: 385.75, owed: true })).toBe("✓ Live balance: $385.75 owed — matches your books");
    expect(TIE_OUT_COPY.match({ bankSays: 1200, owed: false })).toBe("✓ Live balance: $1,200.00 — matches your books");
    expect(CARD_STATEMENT_COPY.match({ date: "2026-11-27", statement: 1721.7 })).toBe("✓ Last monthly statement (Nov 27, 2026): $1,721.70 owed — matches your books");
    expect(readFileSync("src/components/HomeBankSync.jsx", "utf8")).toContain("{TIE_OUT_COPY.match(t)}");
  });
});
