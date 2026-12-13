import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  linkTokenBody, cardStatementsFrom, statementStatusFromPlaidError, withCardStatements, statementReadDue,
  readStatementsNext, accountsFromPlaid, STATEMENT_READ_EVERY_MS,
} from "../supabase/functions/_shared/bankFeedCore.js";
import { cardStatementChecks, CARD_STATEMENT_COPY } from "../src/lib/bankFeed.js";
import { cardStatementAnomaly, cardStatementNotesSettledBy, cardStatementAlertEvent, statementTieAdminRows, IMPERATIVE_ANOMALY_TYPES } from "../src/lib/anomalies.js";
import HomeBankSync from "../src/components/HomeBankSync.jsx";
import { renderViewHtml } from "./helpers/renderView.jsx";

const read = (p) => readFileSync(p, "utf8");
const NOW = "2026-12-07T12:00:00.000Z";
const card = (extra = {}) => ({ feed_account_id: "acc_card", name: "Plaid Credit Card", mask: "3333", kind: "credit_card", current: 410, bank_account_id: "ba_card", ...extra });

describe("C840 — the server asks the card company for the last statement", () => {
  it("★★ consent for card statements rides on the link token; still read-only; update mode carries no products", () => {
    const n = linkTokenBody({ clientUserId: "u", statements: true });
    expect(n.products).toEqual(["transactions"]);
    expect(n.additional_consented_products).toEqual(["liabilities"]);
    const u = linkTokenBody({ clientUserId: "u", accessToken: "tok", statements: true });
    expect(u.products).toBeUndefined();
    expect(u.additional_consented_products).toEqual(["liabilities"]);
    expect("additional_consented_products" in linkTokenBody({ clientUserId: "u" })).toBe(false);
  });

  it("★ reads each card's last statement balance and closing date; skips what isn't there", () => {
    const m = cardStatementsFrom({ liabilities: { credit: [
      { account_id: "acc_card", last_statement_balance: 1708.774, last_statement_issue_date: "2026-11-28" },
      { account_id: "no_date", last_statement_balance: 10, last_statement_issue_date: null },
      { account_id: "no_bal", last_statement_balance: null, last_statement_issue_date: "2026-11-28" },
    ] } });
    expect([...m.entries()]).toEqual([["acc_card", { statement_balance: 1708.77, statement_date: "2026-11-28" }]]);
    expect(cardStatementsFrom({}).size).toBe(0);
  });

  it("why it couldn't be read, in one word", () => {
    expect(statementStatusFromPlaidError({ error_code: "ADDITIONAL_CONSENT_REQUIRED" })).toBe("needs_consent");
    expect(statementStatusFromPlaidError({ error_code: "PRODUCTS_NOT_SUPPORTED" })).toBe("unsupported");
    expect(statementStatusFromPlaidError({ error_code: "NO_LIABILITY_ACCOUNTS" })).toBe("unsupported");
    expect(statementStatusFromPlaidError({ error_code: "PRODUCT_NOT_READY" })).toBe("not_ready");
    expect(statementStatusFromPlaidError({ error_code: "INTERNAL_SERVER_ERROR" })).toBe("error");
  });

  it("★★ a failed read never erases a statement already known; a checking account is untouched", () => {
    const chk = { feed_account_id: "acc_chk", kind: "checking" };
    const ok = withCardStatements([card(), chk], new Map([["acc_card", { statement_balance: 500, statement_date: "2026-11-28" }]]), { now: NOW });
    expect(ok[0]).toMatchObject({ statement_balance: 500, statement_date: "2026-11-28", statement_status: "ok", statement_at: NOW, statement_checked_at: NOW });
    expect(ok[1]).toBe(chk);
    const failed = withCardStatements(ok, new Map(), { status: "error", now: "2026-12-08T12:00:00.000Z" });
    expect(failed[0]).toMatchObject({ statement_balance: 500, statement_date: "2026-11-28", statement_status: "error", statement_at: NOW });
    // read fine, but this card wasn't in the answer → the card company doesn't share it
    expect(withCardStatements([card()], new Map(), { now: NOW })[0].statement_status).toBe("unsupported");
    // and a balance refresh keeps the statement
    const again = accountsFromPlaid([{ account_id: "acc_card", name: "Plaid Credit Card", type: "credit", subtype: "credit card", balances: { current: 420 } }], ok, NOW);
    expect(again[0]).toMatchObject({ current: 420, statement_balance: 500, statement_date: "2026-11-28", statement_status: "ok" });
  });

  it("★ read about once a day, only for a connection with a card; a card company that doesn't share is asked weekly", () => {
    const t = Date.parse(NOW);
    expect(statementReadDue([{ kind: "checking" }], t)).toBe(false);
    expect(statementReadDue([card()], t)).toBe(true);
    expect(statementReadDue([card({ statement_checked_at: new Date(t - 3600e3).toISOString() })], t)).toBe(false);
    expect(statementReadDue([card({ statement_checked_at: new Date(t - STATEMENT_READ_EVERY_MS).toISOString() })], t)).toBe(true);
    expect(statementReadDue([card({ statement_status: "unsupported", statement_checked_at: new Date(t - 2 * 864e5).toISOString() })], t)).toBe(false);
    expect(statementReadDue([card({ statement_status: "unsupported", statement_checked_at: new Date(t - 8 * 864e5).toISOString() })], t)).toBe(true);
    // after the owner allows it, the next sync reads at once
    const next = readStatementsNext([card({ statement_status: "needs_consent", statement_checked_at: NOW }), card({ feed_account_id: "b", statement_status: "ok", statement_checked_at: NOW })]);
    expect(next[0].statement_checked_at).toBe(null);
    expect(next[1].statement_checked_at).toBe(NOW);
  });

  it("★★★ wired: consent asked with a fallback, read only when due and only for cards, and a failed read never fails the sync", () => {
    const fn = read("supabase/functions/bank-feed/index.ts");
    expect(fn).toContain('try { r = await plaid("/link/token/create", linkBody(true)); }');
    expect(fn).toContain('r = await plaid("/link/token/create", linkBody(false));');
    const sync = fn.slice(fn.indexOf('if (action === "sync")'), fn.indexOf('if (action === "reconnected")'));
    const read_ = sync.indexOf('plaid("/liabilities/get"');
    expect(read_).toBeGreaterThan(sync.indexOf("if (statementReadDue(stored)) {"));
    expect(sync).toContain('.filter((a: { kind: string }) => a.kind === "credit_card")');
    expect(sync).toContain("stored = withCardStatements(stored, new Map(), { status: st });");
    expect(sync.indexOf("mustWrite(await admin.from(\"bank_connections\").update({ accounts: stored,")).toBeGreaterThan(read_);
    expect(fn).toContain("accounts: readStatementsNext(found.c.accounts || [])");
  });
});

describe("C840 — the card's statement against the books on its closing date", () => {
  const conns = (acct = {}) => [{ id: "c1", institution_name: "Chase", status: "active", accounts: [card({ statement_balance: 600, statement_date: "2026-11-28", statement_status: "ok", ...acct })] }];
  const bankAccounts = [{ id: "ba_card", gl_code: "2100", name: "Chase card" }];
  // books owed on the card by date (a stub of glAccountBalance with asOf)
  const owedBy = (byDate) => (code, date) => (code === "2100" ? byDate(date) : 0);

  it("★★★ match when the books owe the same on that date; off by the gap otherwise — later activity doesn't count", () => {
    const m = cardStatementChecks({ connections: conns(), bankAccounts, balanceAsOf: owedBy((d) => (d <= "2026-11-28" ? 600 : 750)), cutoffDate: "2026-06-01" });
    expect(m).toEqual([expect.objectContaining({ bankAccountId: "ba_card", date: "2026-11-28", statement: 600, books: 600, expected: 600, diff: 0, status: "match", connectionId: "c1" })]);
    const off = cardStatementChecks({ connections: conns(), bankAccounts, balanceAsOf: owedBy(() => 555), cutoffDate: "2026-06-01" });
    expect(off[0]).toMatchObject({ status: "off", diff: 45, expected: 555 });
  });

  it("★★ a charge still waiting for a look, dated on or before the closing date, is counted; one after it isn't", () => {
    const feedLines = [
      { status: "new", connection_id: "c1", feed_account_id: "acc_card", date: "2026-11-20", amount: -45 },   // a charge (money out)
      { status: "new", connection_id: "c1", feed_account_id: "acc_card", date: "2026-11-30", amount: -99 },   // after the statement
    ];
    const c = cardStatementChecks({ connections: conns(), bankAccounts, balanceAsOf: owedBy(() => 555), cutoffDate: "2026-06-01", feedLines });
    expect(c[0]).toMatchObject({ waiting: -45, expected: 600, diff: 0, status: "match" });
  });

  it("before the books start, no starting balance, waiting on consent, not shared — each said, never compared", () => {
    expect(cardStatementChecks({ connections: conns(), bankAccounts, balanceAsOf: owedBy(() => 0), cutoffDate: "2026-12-01" })[0].status).toBe("before_books");
    expect(cardStatementChecks({ connections: conns(), bankAccounts, hasOpening: () => false })[0].status).toBe("not_started");
    expect(cardStatementChecks({ connections: conns({ statement_balance: undefined, statement_date: undefined, statement_status: "needs_consent" }), bankAccounts })[0]).toMatchObject({ status: "needs_consent", connectionId: "c1" });
    expect(cardStatementChecks({ connections: conns({ statement_balance: undefined, statement_date: undefined, statement_status: "unsupported" }), bankAccounts })[0].status).toBe("unsupported");
    // never read yet → no row; a checking account → no row; a disconnected one → no row
    expect(cardStatementChecks({ connections: conns({ statement_balance: undefined, statement_date: undefined, statement_status: undefined }), bankAccounts })).toEqual([]);
    expect(cardStatementChecks({ connections: [{ id: "c1", status: "active", accounts: [{ kind: "checking", bank_account_id: "ba_card", statement_date: "2026-11-28", statement_balance: 1 }] }], bankAccounts })).toEqual([]);
    expect(cardStatementChecks({ connections: [{ ...conns()[0], status: "disconnected" }], bankAccounts })).toEqual([]);
  });

  it("the owner's words carry the figures", () => {
    expect(CARD_STATEMENT_COPY.match({ date: "2026-11-28", statement: 600 })).toBe("✓ Last monthly statement (Nov 28, 2026): $600.00 owed — matches your books");
    expect(CARD_STATEMENT_COPY.off({ date: "2026-11-28", statement: 600, expected: 555, diff: 45 }))
      .toBe("Your last statement (Nov 28, 2026) says $600.00 owed, but your books say $555.00 on that date — $45.00 apart. Our team is looking into it.");
  });
});

describe("C840 — a mismatch is a note, a bell and an alert; a match settles it", () => {
  const off = { status: "off", bankAccountId: "ba_card", date: "2026-11-28", name: "Chase card ••3333" };
  it("★ the note: only for a mismatch, one per card and statement, exempt from the ledger scan", () => {
    const n = cardStatementAnomaly({ companyId: "co", check: off, detail: "d" });
    expect(n).toMatchObject({ type: "card_statement_mismatch", severity: "medium", fingerprint: "card_statement:ba_card:2026-11-28", title: "A card statement doesn't match the books — Chase card ••3333" });
    expect(cardStatementAnomaly({ companyId: "co", check: { ...off, status: "match" }, detail: "d" })).toBe(null);
    expect(IMPERATIVE_ANOMALY_TYPES.has("card_statement_mismatch")).toBe(true);
  });

  it("★★ a later matching statement settles that card's earlier notes — not a later one, not another card's", () => {
    const row = (fp, extra = {}) => ({ id: fp, status: "open", type: "card_statement_mismatch", fingerprint: fp, ...extra });
    const rows = [row("card_statement:ba_card:2026-10-28"), row("card_statement:ba_card:2026-11-28"), row("card_statement:ba_card:2026-12-28"),
      row("card_statement:ba_other:2026-10-28"), row("card_statement:ba_card:2026-09-28", { status: "dismissed" })];
    expect(cardStatementNotesSettledBy({ rows, check: { ...off, status: "match" } }).map((r) => r.id))
      .toEqual(["card_statement:ba_card:2026-10-28", "card_statement:ba_card:2026-11-28"]);
    expect(cardStatementNotesSettledBy({ rows, check: off })).toEqual([]);
  });

  it("★ the alert: tagged for the operator's rule, one issue per card and statement, ids only", () => {
    const ev = cardStatementAlertEvent({ companyId: "co", bankAccountId: "ba_card", date: "2026-11-28" });
    expect(ev.options.tags.alert).toBe("card_statement_mismatch");
    expect(ev.options.fingerprint).toEqual(["card_statement_mismatch", "co", "ba_card", "2026-11-28"]);
    expect(Object.keys(ev.options.extra).sort()).toEqual(["bank_account_id", "company_id", "statement_date"]);
  });

  it("★ and it shows on Operations beside the statements that don't add up", () => {
    const n = { ...cardStatementAnomaly({ companyId: "co", check: off, detail: "says $600, books $555" }), id: "a1", created_at: NOW };
    expect(statementTieAdminRows([n], [{ id: "co", name: "EazyRepair" }])[0]).toMatchObject({ companyName: "EazyRepair", account: "Chase card ••3333", periodStart: "2026-11-28", dateWord: "closed" });
  });

  it("★★★ wired: waits for everything to load, writes once, alerts only for a note it actually created", () => {
    const app = read("src/App.jsx");
    const eff = app.slice(app.indexOf("// A card statement that doesn't match → a durable note"), app.indexOf("}, [cardChecks, companyDataLoaded, bankConnectionsLoaded, currentCompany?.id]);"));
    expect(eff).toContain("if (!cid || !companyDataLoaded || !bankConnectionsLoaded || !(cardChecks || []).length) return;");
    expect(eff).toContain("if (!anomaliesLoadedRef.current || !stillOn(cid)) return;");
    expect(eff).toContain("}, 5000);");
    const alertAt = eff.indexOf("cardStatementAlertEvent(");
    const onlyNew = eff.indexOf("if (!error && !(data || []).length) continue;");
    expect(onlyNew).toBeGreaterThan(0);
    expect(alertAt).toBeGreaterThan(onlyNew);
    expect(eff).toContain('upsert(note, { onConflict: "company_id,fingerprint", ignoreDuplicates: true }).select("id")');
    expect(app).toContain("balanceAsOf: (code, date) => glAccountBalance(code, invoices, { asOf: date }),");
  });
});

describe("C840 — Home, under each connected card", () => {
  const base = {
    connectBank: () => {}, reconnectBank: () => {}, syncBankFeeds: () => {}, checkBankFeed: () => {}, bankFeedConfigured: true, bankFeedBusy: false,
    isOwner: true, isViewer: false, trialLocked: false, bankTie: [], invoices: [], bankAccounts: [{ id: "ba_card", gl_code: "2100" }],
    bankConnections: [{ id: "c1", institution_name: "Chase", status: "active", accounts: [card()] }],
  };
  const html = (cardChecks) => renderViewHtml(HomeBankSync, { ...base, cardChecks }).replace(/&#x27;/g, "'");
  it("★ match, mismatch, and the one-tap consent", () => {
    expect(html([{ bankAccountId: "ba_card", status: "match", date: "2026-11-28", statement: 600 }])).toContain("✓ Last monthly statement (Nov 28, 2026): $600.00 owed — matches your books");
    expect(html([{ bankAccountId: "ba_card", status: "off", date: "2026-11-28", statement: 600, expected: 555, diff: 45 }])).toContain("$45.00 apart. Our team is looking into it.");
    const c = html([{ bankAccountId: "ba_card", status: "needs_consent", connectionId: "c1" }]);
    expect(c).toContain("data-card-statement-allow");
    expect(c).toContain("Turn on statement checks");   // C843 — the button's name
    expect(renderViewHtml(HomeBankSync, { ...base, isOwner: false, isAdmin: false, cardChecks: [{ bankAccountId: "ba_card", status: "needs_consent", connectionId: "c1" }] })).not.toContain("data-card-statement-allow");
  });
});
