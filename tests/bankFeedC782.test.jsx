// ★ C782 — bank and card connections through Plaid, READ-ONLY: what the bank sends becomes exactly what
// an uploaded statement becomes, and goes through the same path.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { plaidBase, linkTokenBody, accountKind, accountsFromPlaid, feedRowFromPlaid, planSync, statusFromPlaidError, subscriptionLocked } from "../supabase/functions/_shared/bankFeedCore.js";
import { matchBankAccount, feedAccountName, feedGroups, feedRawTxns, feedOpening, feedCsv, feedFileName, syncDue, BANK_FEED_COPY } from "../src/lib/bankFeed.js";
import { mergeCategorized } from "../src/lib/categorizedMerge.js";
import { billingState, isReadOnly } from "../src/lib/billing.js";
import { homeWaitingList } from "../src/lib/homeWaiting.js";

const IDS = { companyId: "co1", connectionId: "cn1" };
const ptx = (id, amount, extra = {}) => ({ transaction_id: id, account_id: "acc_chk", amount, date: "2026-11-10", name: "STARBUCKS 123", merchant_name: "Starbucks", pending: false, ...extra });

describe("C782 — the server's pure part", () => {
  it("★★★ READ-ONLY: a new connection asks for transactions and nothing else; sign-in-again asks for nothing", () => {
    const b = linkTokenBody({ clientUserId: "u1" });
    expect(b.products).toEqual(["transactions"]);
    expect(b.user).toEqual({ client_user_id: "u1" });
    expect(b.country_codes).toEqual(["US"]);
    const upd = linkTokenBody({ clientUserId: "u1", accessToken: "tok" });
    expect(upd.products).toBeUndefined();
    expect(upd.access_token).toBe("tok");
    // no money-moving product appears anywhere in the server
    const fn = readFileSync("supabase/functions/bank-feed/index.ts", "utf8") + readFileSync("supabase/functions/_shared/bankFeedCore.js", "utf8");
    expect(fn).not.toMatch(/"(auth|transfer|payment_initiation|signal)"/);
    expect(fn).not.toMatch(/\/transfer\/|\/payment_initiation\//);
  });
  it("★ sandbox and production hosts; anything else is refused", () => {
    expect(plaidBase("sandbox")).toBe("https://sandbox.plaid.com");
    expect(plaidBase("production")).toBe("https://production.plaid.com");
    expect(plaidBase("development")).toBeNull();
  });
  it("★★★ Plaid's sign flipped once at the door: + money in, − money out; pending never stored", () => {
    expect(feedRowFromPlaid(ptx("t1", 6.25), IDS)).toMatchObject({ feed_txn_id: "t1", feed_account_id: "acc_chk", amount: -6.25, date: "2026-11-10", description: "STARBUCKS 123", merchant: "Starbucks", company_id: "co1", connection_id: "cn1" });
    expect(feedRowFromPlaid(ptx("t2", -500), IDS).amount).toBe(500);
    expect(feedRowFromPlaid(ptx("t3", 10, { pending: true }), IDS)).toBeNull();
    expect(feedRowFromPlaid(ptx("t4", 0), IDS)).toBeNull();
    expect(feedRowFromPlaid(ptx("t5", 10, { date: "11/10/2026" }), IDS)).toBeNull();
  });
  it("★★ one sync run → what to write: modified wins over added; added-then-removed is never written", () => {
    const plan = planSync([
      { added: [ptx("a", 10), ptx("b", 20), ptx("c", 30)], modified: [], removed: [] },
      { added: [], modified: [ptx("b", 25), ptx("old", 5)], removed: [{ transaction_id: "c" }, { transaction_id: "gone" }] },
    ], IDS);
    expect(plan.insert.map((r) => [r.feed_txn_id, r.amount])).toEqual([["a", -10], ["b", -25]]);
    expect(plan.update.map((r) => r.feed_txn_id)).toEqual(["old"]);
    expect(plan.remove).toEqual(["gone"]);
    // changed and then taken back in the same run → only the removal is written
    const p2 = planSync([{ added: [], modified: [ptx("m", 9)], removed: [] }, { added: [], modified: [], removed: [{ transaction_id: "m" }] }], IDS);
    expect([p2.update, p2.remove]).toEqual([[], ["m"]]);
  });
  it("★★ accounts: kind in the app's words; loans and investments not brought in; the mapping survives a refresh", () => {
    expect(accountKind({ type: "depository", subtype: "checking" })).toBe("checking");
    expect(accountKind({ type: "depository", subtype: "savings" })).toBe("savings");
    expect(accountKind({ type: "credit", subtype: "credit card" })).toBe("credit_card");
    expect(accountKind({ type: "loan" })).toBeNull();
    const now = "2026-11-28T12:00:00Z";
    const got = accountsFromPlaid([{ account_id: "x", name: "Plaid Checking", mask: "0000", type: "depository", subtype: "checking", balances: { current: 110.005, available: 100 } }],
      [{ feed_account_id: "x", bank_account_id: "ba1", opening_given: true }], now);
    expect(got).toEqual([{ feed_account_id: "x", name: "Plaid Checking", mask: "0000", kind: "checking", subtype: "checking", current: 110.01, available: 100, currency: null, balance_at: now, bank_account_id: "ba1", opening_given: true }]);
  });
  it("★★ a broken login → 'sign in again'; a passing failure is just retried", () => {
    expect(statusFromPlaidError({ error_code: "ITEM_LOGIN_REQUIRED" })).toBe("needs_reauth");
    expect(statusFromPlaidError({ error_code: "INTERNAL_SERVER_ERROR" })).toBeNull();
  });
  it("★★★ the server's lock agrees with the app's (C781)", () => {
    const now = new Date("2026-11-20T00:00:00Z");
    const rows = [
      { status: "trialing", trial_ends_at: "2026-12-27T00:00:00Z" }, { status: "trialing", trial_ends_at: "2026-11-01T00:00:00Z" },
      { status: "active" }, { status: "past_due" }, { status: "past_due", trial_ends_at: "2026-11-01T00:00:00Z" }, { status: "canceled" }, null,
    ];
    for (const r of rows) expect(subscriptionLocked(r, now)).toBe(isReadOnly(billingState(r, { now }), { enforced: true }));
  });
});

describe("C782 — the app's pure part", () => {
  const bank = [{ id: "default" }, { id: "ba_chk", type: "checking", last4: "0000" }, { id: "ba_card", type: "credit_card", last4: "3333" }];
  it("★★ a bank account feeds the company account with the same last four and kind; otherwise a new one", () => {
    expect(matchBankAccount({ mask: "0000", kind: "checking" }, bank).id).toBe("ba_chk");
    expect(matchBankAccount({ mask: "3333", kind: "credit_card" }, bank).id).toBe("ba_card");
    expect(matchBankAccount({ mask: "0000", kind: "credit_card" }, bank)).toBeNull();   // a card never feeds a bank account
    expect(matchBankAccount({ mask: null, kind: "checking" }, bank)).toBeNull();
    expect(feedAccountName({ name: "Plaid Checking", mask: "0000" }, "Chase")).toBe("Chase Plaid Checking ••0000");
    expect(feedAccountName({ name: "Chase Sapphire", mask: "3333" }, "Chase")).toBe("Chase Sapphire ••3333");
  });
  const conns = [{ id: "cn1", status: "active", institution_name: "Chase", accounts: [
    { feed_account_id: "acc_chk", kind: "checking", bank_account_id: "ba_chk", name: "Checking", mask: "0000", current: 1000 },
    { feed_account_id: "acc_card", kind: "credit_card", bank_account_id: "ba_card", name: "Card", mask: "3333", current: 250 },
    { feed_account_id: "acc_new", kind: "savings", bank_account_id: null, name: "Savings" },
  ] }];
  const line = (id, acc, date, amount, status = "new") => ({ id, connection_id: "cn1", feed_account_id: acc, feed_txn_id: `t_${id}`, date, description: `D${id}`, amount, status });
  const lines = [
    line(1, "acc_chk", "2026-11-12", -40), line(2, "acc_chk", "2026-11-03", 500), line(3, "acc_card", "2026-11-05", -60),
    line(4, "acc_new", "2026-11-05", -1), line(5, "acc_chk", "2025-12-30", -9), line(6, "acc_chk", "2026-11-04", -2, "handed"),
  ];
  it("★★★ one batch per company account, oldest first; unlinked waits; before the books' start is skipped; handed never again", () => {
    const { groups, skipIds } = feedGroups({ lines, connections: conns, cutoffDate: "2026-01-01" });
    expect(groups.map((g) => [g.bankAccountId, g.lines.map((l) => l.id)])).toEqual([["ba_chk", [2, 1]], ["ba_card", [3]]]);
    expect(skipIds).toEqual([5]);
    expect(feedGroups({ lines, connections: [{ ...conns[0], status: "disconnected" }] }).groups).toEqual([]);
  });
  it("★★★ the lines take the statement reader's shape — and the categoriser's merge keeps the direction the bank gave", () => {
    const { groups } = feedGroups({ lines, connections: conns, cutoffDate: "2026-01-01" });
    const raw = feedRawTxns(groups[0].lines);
    expect(raw).toEqual([
      { date: "2026-11-03", description: "D2", amount: 500, type: "credit", balance: null, feed_txn_id: "t_2", bank_category: null, bank_category_confidence: null },
      { date: "2026-11-12", description: "D1", amount: -40, type: "debit", balance: null, feed_txn_id: "t_1", bank_category: null, bank_category_confidence: null },
    ]);
    const merged = mergeCategorized(raw, []);
    expect(merged.map((m) => [m.amount, m.money_in])).toEqual([[500, true], [-40, false]]);
    // a card purchase (Plaid +60) is money out on the card; a card payment (Plaid −200) is money in
    const card = feedRawTxns([feedRowFromPlaid(ptx("p", 60), IDS), feedRowFromPlaid(ptx("q", -200), IDS)].map((r) => ({ ...r, status: "new" })));
    expect(mergeCategorized(card, []).map((m) => m.money_in)).toEqual([false, true]);
  });
  it("★★ the first batch from a BANK account proposes its starting balance: today's balance less the batch", () => {
    const { groups } = feedGroups({ lines, connections: conns, cutoffDate: "2026-01-01" });
    expect(feedOpening(groups[0])).toBe(540);          // 1000 − (500 − 40)
    expect(feedOpening(groups[1])).toBeNull();         // a card: what's owed is set by hand
    expect(feedOpening({ ...groups[0], feedAccount: { ...groups[0].feedAccount, opening_given: true } })).toBeNull();
  });
  it("★ the record kept in Documents: a CSV of exactly what the bank sent", () => {
    expect(feedCsv([{ date: "2026-11-03", description: 'Pay, "Inc"', amount: 5 }])).toBe('Date,Description,Amount\n2026-11-03,"Pay, ""Inc""",5.00');
    const { groups } = feedGroups({ lines, connections: conns, cutoffDate: "2026-01-01" });
    expect(feedFileName(groups[0])).toBe("Chase Checking ••0000 — bank connection 2026-11-03 to 2026-11-12.csv");
  });
  it("★ syncs on its own at most every few hours", () => {
    const now = Date.parse("2026-11-28T12:00:00Z");
    expect(syncDue([{ status: "active", last_synced_at: "2026-11-28T10:00:00Z" }], now)).toBe(false);
    expect(syncDue([{ status: "active", last_synced_at: "2026-11-28T05:00:00Z" }], now)).toBe(true);
    expect(syncDue([{ status: "active", last_synced_at: null }], now)).toBe(true);
    expect(syncDue([{ status: "needs_reauth", last_synced_at: null }], now)).toBe(false);
  });
  it("★★★ a broken connection SAYS so on Home — never a quiet month", () => {
    const items = homeWaitingList({ bankReauth: ["Chase"] });
    expect(items.find((i) => i.id === "bank_reauth_Chase")).toMatchObject({ text: "Your Chase connection needs you to sign in again", actions: [{ kind: "nav", label: "Sign in again", view: "settings" }] });
    expect(BANK_FEED_COPY.sub).toMatch(/read-only/);
    expect(BANK_FEED_COPY.sub).toMatch(/never see your password/);
  });
});

describe("C782 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("★★★ the SAME path as a statement: handleBankFile takes the bank's lines, skips only the reading", () => {
    expect(app).toContain("const handleBankFile = async (file, account = null, { intakeId: callerIntakeId = null, accountConfirmed = false, feed = null } = {}) => {");
    expect(app).toContain('if (!feed && !(await guardImport(file, "bank_statement"))) return;');
    expect(app).toContain("categorized: (await categorizeBankLines(feed.rawTxns || [], onStage, feed.onLines || null)).map((c, i) => { const r = feed.rawTxns[i] || {};");   // C814 — with the count for the progress bar   // C789 — the bank's label re-attached; C798 — and everything else it said
    expect(app).toContain("bank_category: r.bank_category ?? null, bank_category_confidence: r.bank_category_confidence ?? null }; }) }");
    expect(app).toContain("return { ...parsed, rawTxns, categorized: await categorizeBankLines(rawTxns, onStage) };");
  });
  it("★★★ lines are marked handed ONLY after the statement path took them in — otherwise they wait for next time", () => {
    const i = app.indexOf("const handBankFeedLines = async");
    const block = app.slice(i, app.indexOf("const syncBankFeeds = async", i));
    const guard = block.search(/\n\s+if \(!\(r && r\.ran\)\) break;/);   // C815 — per piece: a piece not taken in stops the account (the rest wait, in order)
    expect(guard).toBeGreaterThan(0);
    expect(guard).toBeLessThan(block.indexOf('patch: { status: "handed"'));
  });
  it("★★ a locked company neither syncs nor connects (C781)", () => {
    expect(app).toContain("if (bankFeedSyncingRef.current || !currentCompany?.id || isViewer || trialLocked) return null;");   // C810 — null = skipped
    expect(app).toContain(`if (trialLocked) { showNotification(readOnlyCopy(billingNow, "a new bank can't be connected"), "error"); return; }`);
  });
  it("★★ Settings shows the section; Home gets the sign-in-again line", () => {
    expect(readFileSync("src/components/views/SettingsView.jsx", "utf8")).toContain("<BankConnections />");
    // C790/C794 — Home's bank card says it, with the button; the waiting list carries no duplicate line
    const dash = readFileSync("src/components/views/DashboardView.jsx", "utf8");
    expect(dash).toContain("<HomeBankSync />");
    expect(dash).toContain("bankReauth: [],");
    expect(readFileSync("src/components/HomeBankSync.jsx", "utf8")).toContain("BANK_FEED_COPY.needsReauth(g.institution)");   // C795 — per bank
  });
  it("★★★ the token never reaches the browser: its table has RLS and no grants; the app may change only which account a line feeds and a line's status", () => {
    const m = readFileSync("supabase/migrations/104_bank_connections.sql", "utf8");
    expect(m).toContain("alter table public.bank_connection_secrets enable row level security;");
    expect(m).toContain("revoke all on public.bank_connection_secrets from anon, authenticated;");
    expect(m).not.toMatch(/create policy \w+ on public\.bank_connection_secrets/);
    expect(m).toContain("grant update (accounts, updated_at) on public.bank_connections to authenticated;");
    expect(m).toContain("grant update (status, handed_at) on public.bank_feed_lines to authenticated;");
    expect(m).toContain("unique (connection_id, feed_txn_id)");
    expect(m).toMatch(/foreign key \(connection_id, company_id\) references public\.bank_connections \(id, company_id\)/);
    // the browser never selects the token
    expect(app).not.toMatch(/bank_connection_secrets/);
  });
  it("★★ only the owner or an admin connects or disconnects; a viewer does nothing", () => {
    const fn = readFileSync("supabase/functions/bank-feed/index.ts", "utf8");
    expect(fn).toContain('const managing = ["link_token", "exchange", "reconnected", "disconnect"].includes(action);');
    expect(fn).toContain("if (!WRITER_ROLES.includes(role)) return json(403");
  });
});

import { renderViewHtml } from "./helpers/renderView.jsx";
import BankConnections from "../src/components/BankConnections.jsx";
describe("C782 — the Settings section", () => {
  const base = { bankFeedBusy: false, isAdmin: false, bankFeedConfigured: true, bankConnections: [], connectBank: () => {}, reconnectBank: () => {}, disconnectBank: () => {}, syncBankFeeds: () => {}, checkBankFeed: () => {}, isOwner: true, isViewer: false, bankAccounts: [] };
  it("★★★ hidden until the service is switched on; nothing for a view-only teammate", () => {
    expect(renderViewHtml(BankConnections, { ...base, bankFeedConfigured: null })).toBe("");
    expect(renderViewHtml(BankConnections, { ...base, bankFeedConfigured: false })).toBe("");
    expect(renderViewHtml(BankConnections, { ...base, isViewer: true })).toBe("");
  });
  it("★★ connect; a connection lists its accounts, balance and what each feeds; a broken one offers sign-in-again", () => {
    expect(renderViewHtml(BankConnections, base)).toContain("data-bank-connect=");
    const h = renderViewHtml(BankConnections, { ...base, bankAccounts: [{ id: "ba1", name: "Chase Checking ••0000" }], bankConnections: [
      { id: "c1", institution_name: "Chase", status: "needs_reauth", accounts: [{ feed_account_id: "a", kind: "checking", name: "Checking", mask: "0000", current: 1200, bank_account_id: "ba1" }] },
    ] }).replace(/&#x27;/g, "'").replace(/<!-- -->/g, "");
    expect(h).toContain("Chase needs you to sign in again");
    expect(h).toContain("Checking ••0000 → Chase Checking ••0000");
    expect(h).toContain("$1,200.00");
    expect(h).toContain("data-bank-reconnect");
    expect(h).not.toContain("data-bank-sync");   // nothing active to sync
  });
  it("★★ while a sync runs, only Sync says so — Connect stays its own word (both wait)", () => {
    const h = renderViewHtml(BankConnections, { ...base, bankFeedBusy: "sync", bankConnections: [{ id: "c1", institution_name: "Chase", status: "active", accounts: [] }] }).replace(/&#x27;/g, "'");
    expect(h).toContain("Syncing…");
    expect(h).toContain("Connect a bank or card");
    expect(h).not.toContain("Connecting…");
    expect((h.match(/disabled=""/g) || []).length).toBeGreaterThanOrEqual(2);
  });
  it("★ an accountant can sync but not connect or disconnect", () => {
    const h = renderViewHtml(BankConnections, { ...base, isOwner: false, isAdmin: false, bankConnections: [{ id: "c1", institution_name: "Chase", status: "active", accounts: [] }] });
    expect(h).toContain("data-bank-sync");
    expect(h).toContain("Sync now");
    expect(h).not.toContain("data-bank-connect=");
    expect(h).not.toContain("data-bank-disconnect");
  });
});

// ★ C784 — after the first real sandbox connection: what came in is visible, balances are on Home,
// and a connected account is never asked for statements.
import { hasLiveBankConnection, connectedAccountIds, bankSaysLines, feedLineCounts } from "../src/lib/bankFeed.js";
import { completenessReport, ownerBooksStatus } from "../src/lib/completeness.js";
describe("C784 — after the first live connection", () => {
  const conns = [{ id: "c1", status: "active", last_synced_at: "2026-11-29T04:41:00Z", accounts: [
    { feed_account_id: "chk", kind: "checking", bank_account_id: "ba1", name: "Plaid Checking", mask: "0000", current: 110, balance_at: "2026-11-29T04:41:00Z" },
    { feed_account_id: "cc", kind: "credit_card", bank_account_id: "ba2", name: "Plaid Credit Card", mask: "3333", current: 410 },
    { feed_account_id: "loan", kind: null, bank_account_id: null, name: "Loan", current: 9000 },
  ] }];
  it("★★ a live connection counts as the first statement; a disconnected one does not", () => {
    expect(hasLiveBankConnection(conns)).toBe(true);
    expect(hasLiveBankConnection([{ ...conns[0], status: "disconnected" }])).toBe(false);
    expect([...connectedAccountIds(conns)]).toEqual(["ba1", "ba2"]);
  });
  it("★★★ what your bank says: each connected account's balance, a card's as owed; loans left out", () => {
    const got = bankSaysLines(conns, [{ id: "ba1", name: "Chase Plaid Checking ••0000" }]);
    expect(got.map((b) => [b.name, b.amount, b.owed])).toEqual([["Chase Plaid Checking ••0000", 110, false], ["Plaid Credit Card ••3333", 410, true]]);
    expect(bankSaysLines([{ ...conns[0], status: "disconnected" }], [])).toEqual([]);
    expect(bankSaysLines([{ ...conns[0], status: "needs_reauth" }], [])[0].needsReauth).toBe(true);
  });
  it("★★★ what came in: received from the bank, and how many still wait for a look", () => {
    const lines = [
      ...Array.from({ length: 70 }, (_, i) => ({ connection_id: "c1", status: "handed", date: `2026-0${6 + (i % 4)}-1${i % 9}` })),
      { connection_id: "c1", status: "new", date: "2026-06-09" }, { connection_id: "c1", status: "new", date: "2026-11-25" },
      { connection_id: "other", status: "handed", date: "2026-01-01" },
    ];
    const exceptions = [...Array.from({ length: 54 }, () => ({ kind: "line", bank_account_id: "ba1" })), { kind: "line", bank_account_id: "elsewhere" }, { kind: "statement", bank_account_id: "ba1" }];
    const c = feedLineCounts(lines, exceptions, conns).c1;
    expect(c).toEqual({ received: 72, waiting: 54, since: "2026-06-09" });
    expect(BANK_FEED_COPY.counts(c, () => "Jun 9")).toBe("72 transactions received since Jun 9 · 54 waiting for a look");
    expect(BANK_FEED_COPY.counts({ received: 3, waiting: 0, since: null })).toBe("3 transactions received · all in your books");
  });
  it("★★★ a connected account is never asked to 'upload the rest' — its history starting mid-month is not a gap", () => {
    const base = {
      companies: [{ id: "co", name: "Test", cutoff_date: null }],
      accounts: [{ id: "ba1", company_id: "co", name: "Chase Plaid Checking ••0000", active: true, institution: "Chase", last4: "0000" }],
      statements: [{ id: "s1", company_id: "co", bank_account_id: "ba1", period_start: "2026-06-09", period_end: "2026-11-23", status: "attention" }],
      now: new Date("2026-11-29T12:00:00"),
    };
    const kinds = (r) => r[0].items.map((i) => i.kind);
    expect(kinds(completenessReport(base))).toContain("partial_statement");   // without the connection: June is "partial"
    const connected = completenessReport({ ...base, connections: [{ company_id: "co", status: "active", accounts: [{ kind: "checking", bank_account_id: "ba1" }] }] });
    expect(kinds(connected)).not.toContain("partial_statement");
    expect(kinds(connected)).not.toContain("no_statement");
    expect(ownerBooksStatus(connected[0].months || [], { current: "2026-11" }).need).toEqual([]);
    // disconnected → back to asking
    expect(kinds(completenessReport({ ...base, connections: [{ company_id: "co", status: "disconnected", accounts: [{ kind: "checking", bank_account_id: "ba1" }] }] }))).toContain("partial_statement");
  });
  it("★★ wired: the setup card and checklist count a connection; Home shows the bank's balances; Settings shows the counts", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toContain("onboardingUploadDone: onboardingUploadDone || hasLiveBankConnection(bankConnections) });   // C784");
    expect(app.indexOf("const [bankConnections, setBankConnections] = useState([]);")).toBeLessThan(app.indexOf("const ob = onboardingSteps("));
    const home = readFileSync("src/components/views/DashboardView.jsx", "utf8");
    expect(home).toContain("onboardingUploadDone: onboardingUploadDone || hasLiveBankConnection(bankConnections) });");
    // C790 — the bank's balances are said by Home's bank card, which Home mounts
    expect(home).toContain("<HomeBankSync />");
    expect(readFileSync("src/components/HomeBankSync.jsx", "utf8")).toContain("const groups = homeBankGroups(conns);");   // C795 — grouped by bank
    expect(readFileSync("src/lib/completenessLoad.js", "utf8")).toContain("completenessReport({ connections,");
    const h = renderViewHtml(BankConnections, { bankFeedBusy: false, isAdmin: false, bankFeedConfigured: true, connectBank: () => {}, reconnectBank: () => {}, disconnectBank: () => {}, syncBankFeeds: () => {}, checkBankFeed: () => {}, isOwner: true, isViewer: false, bankAccounts: [],
      bankConnections: [{ id: "c1", institution_name: "Chase", status: "active", accounts: [] }], bankFeedCounts: { c1: { received: 72, waiting: 54, since: "2026-06-09" } } });
    expect(h).toContain("72 transactions received since");
    expect(h).toContain("54 waiting for a look");
  });
});
