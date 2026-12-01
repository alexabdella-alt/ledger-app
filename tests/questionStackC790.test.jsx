import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { renderViewHtml } from "./helpers/renderView.jsx";
import OwnerBankLines from "../src/components/OwnerBankLines.jsx";
import HomeBankSync from "../src/components/HomeBankSync.jsx";
import DashboardView from "../src/components/views/DashboardView.jsx";
import { POPULATED } from "./helpers/populatedFixture.js";
import { VIEW_CONTEXT } from "./helpers/renderView.jsx";
import { stackOrder, stackMeter, syncedAgo, lastSyncedAt, STACK_COPY } from "../src/lib/questionStack.js";
import { DEFAULT_CHART_OF_ACCOUNTS } from "../src/lib/constants.js";

// C790 — the owner's questions as a stack of cards, and the bank sync first on Home.
const CHART = DEFAULT_CHART_OF_ACCOUNTS.map((a) => ({ code: a.code, name: a.name }));

describe("C790 — the order of the stack", () => {
  const gs = [{ key: "a" }, { key: "b" }, { key: "c" }, { key: "d" }];
  it("★★ as they came; a skipped card goes to the back, in the order skipped; answered ones are gone", () => {
    expect(stackOrder(gs).map((g) => g.key)).toEqual(["a", "b", "c", "d"]);
    expect(stackOrder(gs, { skipped: ["a"] }).map((g) => g.key)).toEqual(["b", "c", "d", "a"]);
    expect(stackOrder(gs, { skipped: ["c", "a"] }).map((g) => g.key)).toEqual(["b", "d", "c", "a"]);
    expect(stackOrder(gs, { skipped: ["a"], doneKeys: ["b"] }).map((g) => g.key)).toEqual(["c", "d", "a"]);
    expect(stackOrder(gs, { doneKeys: ["a", "b", "c", "d"] })).toEqual([]);
  });
});

describe("C790 — the meter counts what is actually sorted (never a 'health' bar)", () => {
  it("★★★ answered of all this visit, the transactions and the dollars filed", () => {
    const m = stackMeter([{ key: "a", total: -1000, count: 2 }, { key: "b", total: 89.4, count: 1 }], [{ key: "c" }]);
    expect(m).toEqual({ answered: 2, total: 3, lines: 3, dollars: 1089.4, pct: 67 });
    expect(stackMeter([], [{ key: "c" }]).pct).toBe(0);
    expect(stackMeter([], []).pct).toBe(0);
    expect(STACK_COPY.meter(m)).toBe("2 of 3 sorted");
    expect(STACK_COPY.filed(m)).toBe("$1,089.40 filed · 3 transactions");
    expect(STACK_COPY.filed(stackMeter([], [{ key: "c" }]))).toBe("");
  });
  it("★ nowhere in the words is 'health' — Home already has a real one", () => {
    const words = JSON.stringify(Object.values(STACK_COPY).map((v) => (typeof v === "function" ? v({ answered: 1, total: 2, lines: 1, dollars: 5 }) : v)));
    expect(words).not.toMatch(/health/i);
  });
});

describe("C790 — 'synced … ago'", () => {
  const now = Date.parse("2026-11-29T12:00:00Z");
  it("★ reads like a person would say it", () => {
    expect(syncedAgo(null, now)).toBe("Not synced yet");
    expect(syncedAgo("garbage", now)).toBe("Not synced yet");
    expect(syncedAgo("2026-11-29T11:59:30Z", now)).toBe("Synced just now");
    expect(syncedAgo("2026-11-29T11:48:00Z", now)).toBe("Synced 12 minutes ago");
    expect(syncedAgo("2026-11-29T11:00:00Z", now)).toBe("Synced 1 hour ago");
    expect(syncedAgo("2026-11-29T09:00:00Z", now)).toBe("Synced 3 hours ago");
    expect(syncedAgo("2026-11-28T10:00:00Z", now)).toBe("Synced yesterday");
    expect(syncedAgo("2026-11-20T10:00:00Z", now)).toMatch(/^Synced Nov 20$/);
  });
  it("★ the latest across the live connections; a disconnected one doesn't count", () => {
    expect(lastSyncedAt([{ status: "active", last_synced_at: "2026-11-29T09:00:00Z" }, { status: "needs_reauth", last_synced_at: "2026-11-29T10:00:00Z" }, { status: "disconnected", last_synced_at: "2026-11-29T11:00:00Z" }])).toBe("2026-11-29T10:00:00Z");
    expect(lastSyncedAt([])).toBe(null);
  });
});

describe("C790 — the stack on Home", () => {
  const recent = new Date(Date.now() - 3600000).toISOString();
  const line = (id, vendor, amount, extra = {}) => ({ kind: "line", id: `sxl_${id}`, statement_id: "st1", bank_account_id: "ba1", vendor, description: vendor, amount, date: "2026-11-10", reason: "low_confidence", ai_gl_code: null, created_at: recent, ...extra });
  const exc = [line(1, "Tectra Inc", -500), line(2, "Tectra Inc", -500, { date: "2026-10-10" }), line(3, "SparkFun Electronics", -89.4, { ai_gl_code: "6500" }), line(4, "Joe's Gym", -40)];
  const base = { statementExceptions: exc, CHART_OF_ACCOUNTS: CHART, interpretBankLineAnswer: async () => ({ kind: "question", text: "?" }), settleBankLineGroup: async () => ({ booked: 1 }), isViewer: false };
  it("★★★ one card, the next ones peeking behind, the meter at zero, skip offered", () => {
    const h = renderViewHtml(OwnerBankLines, base).replace(/&#x27;/g, "'").replace(/<!-- -->/g, "");
    expect((h.match(/data-cfo-question/g) || []).length).toBe(1);
    expect(h).toContain("0 of 3 sorted");
    expect(h).toContain('role="progressbar"');
    expect(h).toMatch(/data-stack-meter[^>]*width:0%/);
    expect(h).toContain("2 more after this");
    expect((h.match(/aria-hidden="true" style="position:absolute/g) || []).length).toBe(2);   // two edges behind
    expect(h).toContain("Skip for now");
  });
  it("★★ the last card: no skip, 'Last one', no edges behind", () => {
    const h = renderViewHtml(OwnerBankLines, { ...base, statementExceptions: [exc[2]] }).replace(/&#x27;/g, "'");
    expect(h).toContain("Last one");
    expect(h).not.toContain("Skip for now");
    expect(h).not.toMatch(/aria-hidden="true" style="position:absolute/);
  });
  it("★★ the motion is gentle and respects reduced motion", () => {
    const src = readFileSync("src/components/OwnerBankLines.jsx", "utf8");
    expect(src).toMatch(/@media \(prefers-reduced-motion: reduce\)\{[\s\S]*\.sc-qcard-in,\.sc-qcheck,\.sc-qline\{animation:none\}/);
    expect(src).not.toMatch(/confetti/i);
    // C793 — the slide-away is visual only and short; its timer is cleared on unmount
    expect(src).toContain("const OUT_MS = 260;");
    expect(src).toContain("React.useEffect(() => () => clearTimeout(outTimer.current), []);");
  });
  it("★ still nothing for a view-only teammate, or with nothing to ask", () => {   // C794 — the accountant's seat went with the accountant view
    expect(renderViewHtml(OwnerBankLines, { ...base, isViewer: true })).toBe("");
    expect(renderViewHtml(OwnerBankLines, { ...base, statementExceptions: [] })).toBe("");
  });
});

describe("C790 — the bank sync, first on Home", () => {
  const conn = { id: "c1", status: "active", institution_name: "Chase", last_synced_at: new Date(Date.now() - 12 * 60000).toISOString(),
    accounts: [{ feed_account_id: "f1", kind: "checking", bank_account_id: "ba1", name: "Checking", mask: "0000", current: 1234.5 }, { feed_account_id: "f2", kind: "credit_card", bank_account_id: "ba2", name: "Card", mask: "3333", current: 410 }] };
  const base = { bankConnections: [conn], bankFeedConfigured: true, bankFeedBusy: false, checkBankFeed: () => {}, connectBank: () => {}, reconnectBank: () => {}, syncBankFeeds: () => {}, isViewer: false, isOwner: true, isAdmin: false, trialLocked: false,
    bankAccounts: [{ id: "ba1", name: "Chase Checking" }, { id: "ba2", name: "Chase Card" }] };
  it("★★★ connected: each balance as the bank said it, when it last synced, and Sync now", () => {
    const h = renderViewHtml(HomeBankSync, base);
    expect(h).toContain("Your banks and cards");
    // C795 — "● Live · Updated 12 minutes ago", grouped by bank (its logo and name), each account with its type
    expect(h).toContain('data-feed-status="live"');
    expect(h.replace(/<!-- -->/g, "")).toMatch(/Live<\/span><span[^>]*>· Updated 12 minutes ago/);
    expect(h).toContain("data-home-sync-now");
    expect(h).toContain('data-vendor-logo="chase.com"');
    expect(h.replace(/<!-- -->/g, "")).toMatch(/Checking<span[^>]*> ••0000/);
    expect(h).toContain("Credit card");
    expect(h).toContain("$1,234.50");
    expect(h).toMatch(/\$410\.00<\/div><div[^>]*>owed/);
    expect(h).toContain("Read-only connection through Plaid");
    expect(h).toContain("+ Add another bank or card");
  });
  it("★★ syncing says so; a connection that needs a sign-in offers one", () => {
    expect(renderViewHtml(HomeBankSync, { ...base, bankFeedBusy: "sync" })).toContain("Syncing…");
    const h = renderViewHtml(HomeBankSync, { ...base, bankConnections: [{ ...conn, status: "needs_reauth" }] });
    expect(h).toContain("Chase needs you to sign in again");
    expect(h).toContain("Sign in again");
    expect(h).not.toContain("data-home-sync-now");   // nothing active to sync
  });
  it("★★ not connected: one button to connect, for the owner or an admin only", () => {
    const h = renderViewHtml(HomeBankSync, { ...base, bankConnections: [] });
    expect(h).toContain("Connect your bank and cards");
    expect(h).toContain("data-home-bank-connect-btn");
    expect(renderViewHtml(HomeBankSync, { ...base, bankConnections: [], isOwner: false })).toBe("");
    expect(renderViewHtml(HomeBankSync, { ...base, bankConnections: [], trialLocked: true })).toBe("");
  });
  it("★ a view-only teammate sees the balances, no buttons; nothing until the bank feed is switched on", () => {
    const v = renderViewHtml(HomeBankSync, { ...base, isViewer: true, isOwner: false });
    expect(v).toContain("$1,234.50");
    expect(v).not.toMatch(/data-home-sync-now|data-home-bank-add/);
    // C802 — a company WITH a connection shows it at once, before the service-status check answers;
    // with nothing connected, "Connect" waits for it; a feed that's switched off shows nothing
    expect(renderViewHtml(HomeBankSync, { ...base, bankFeedConfigured: null })).toContain("$1,234.50");
    expect(renderViewHtml(HomeBankSync, { ...base, bankConnections: [], bankFeedConfigured: null })).toBe("");
    expect(renderViewHtml(HomeBankSync, { ...base, bankFeedConfigured: false })).toBe("");
  });
  it("★★ on the owner's Home the balances live in the sync card, not twice in the numbers; the drop box shrinks once connected", () => {
    const ctx = { ...POPULATED, ...VIEW_CONTEXT["DashboardView.jsx"], ...base, navSeat: { sections: [], viewIds: [] }, companyDataLoaded: true };
    const o = renderViewHtml(DashboardView, ctx);
    expect(o).toContain("data-home-bank-sync");
    expect(o).not.toContain("data-bank-says");
    expect(o).toContain('data-dropzone-compact="true"');
    expect(o).toContain("Add a receipt or document");
    const notConnected = renderViewHtml(DashboardView, { ...ctx, bankConnections: [] });
    expect(notConnected).not.toContain("data-dropzone-compact");
    expect(notConnected).toContain("Drop anything here");
  });
});

// ★ C790 (cont.) — operator: "put the upload follow-up questions in the stack too".
import { homeQuestionItems } from "../src/lib/questionStack.js";
describe("C790 — the upload follow-up questions ride the same stack", () => {
  const recent = new Date(Date.now() - 3600000).toISOString();
  const bankLine = { kind: "line", id: "sxl_9", statement_id: "st1", bank_account_id: "ba1", vendor: "Tectra Inc", description: "Tectra Inc", amount: -500, date: "2026-11-10", reason: "low_confidence", ai_gl_code: null, created_at: recent };
  const doc = (id, extra = {}) => ({ id, invoice: { vendor: "Roma Foods", amount: 812.5, date: "2026-11-02", type: "expense", gl_code: "6600", gl_name: "Office Supplies", questions: [] }, question: "What was this for?", ...extra });
  it("★★★ documents first (each holds a booking), dangerous first; then the bank groups; a resolved one is not open", () => {
    const items = homeQuestionItems([doc("d1"), doc("d2", { resolved: true }), doc("d3", { isLifecycle: true, arrival: { reason: "amount_differs" } })], [{ key: "g1", total: -500, count: 1 }]);
    expect(items.map((x) => x.key)).toEqual(["doc:d3", "doc:d1", "bank:g1"]);
    expect(items[1]).toMatchObject({ type: "doc", total: 812.5, count: 1 });
  });
  it("★★★ on Home: the document's question is the top card, framed by the stack, the bank lines behind it", () => {
    const ctx = { statementExceptions: [bankLine], CHART_OF_ACCOUNTS: CHART, interpretBankLineAnswer: async () => ({}), settleBankLineGroup: async () => ({}), isViewer: false,
      clarificationQueue: [doc("d1")], setClarificationQueue: () => {}, uploadQueue: [], invoices: [] };
    const h = renderViewHtml(OwnerBankLines, ctx).replace(/&#x27;/g, "'").replace(/<!-- -->/g, "");
    expect(h).toContain('data-stack-card="doc"');
    expect(h).not.toContain('class="sc-card"');   // the stack draws the frame — no card inside a card
    expect(h).toContain("A few quick questions");
    expect(h).toContain("0 of 2 sorted");
    expect(h).toContain("1 more after this");
    expect(h).toContain("Roma Foods");
    expect(h).not.toContain("What were the"); // the bank card waits behind
    expect(h).toContain('id="clarification-section"');   // the old anchor still lands here
  });
  it("★★ the card the stack uses is the same card everywhere — it reports its outcome and hands Skip to the stack", () => {
    const cf = readFileSync("src/components/ClarificationFlow.jsx", "utf8");
    expect(cf).toContain("export function ClarificationCard({ item, onSettled, onSkip, onPending, bare = false }) {");
    expect(cf).toMatch(/setClarificationQueue\(prev => prev\.map\(c => c\.id === item\.id \? \{ \.\.\.c, resolved: true \} : c\)\);\s*onSettled\?\.\(text, tone\);/);
    expect((cf.match(/onClick=\{\(\) => \(onSkip \? onSkip\(\) : setSkipped\(true\)\)\}/g) || []).length).toBe(2);
    expect(cf).toMatch(/applyGaapAnswer\(item, \{ \.\.\.sel, \.\.\.\(answers\.date \? \{ date: answers\.date \} : \{\}\) \}\);   \/\/ C728\s*\}\s*onSettled\?\.\(/);
  });
  it("★★ no pop-up and no duplicate line on Home (C794 — the accountant's pop-up stepper is deleted)", () => {
    const dash = readFileSync("src/components/views/DashboardView.jsx", "utf8");
    expect(dash).toContain("openCards: [],");
    expect(dash).not.toMatch(/ClarificationStepper/);
    const src = readFileSync("src/components/OwnerBankLines.jsx", "utf8");
    expect(src).toContain('window.addEventListener("sc:open-stepper", onOpen);');   // "Answer these" brings the stack into view
    // an answered document question is dropped from the queue when its card leaves (its own timer went with it)
    expect(src).toContain('if (it.type === "doc" && setClarificationQueue) setClarificationQueue((prev) => (prev || []).filter((c) => !(String(c.id) === String(it.item.id) && c.resolved)));');
  });
  it("★ a document question put back after a refused booking is open again, not counted as sorted", () => {
    const src = readFileSync("src/components/OwnerBankLines.jsx", "utf8");
    expect(src).toContain('const counted = done.filter((d) => !d.key.startsWith("doc:") || !openNow.has(d.key));');
  });
});

// ★★ C793 — operator: "it needs to be more instant and fluid … easy and friendly for the user, but not sacrificing
// accuracy for transactions". The card leaves the moment the owner answers; the save runs behind it; nothing claims
// success before the books say so; a save that fails brings the card back.
import { savingText, bankOutcomeText } from "../src/lib/questionStack.js";
import { BANK_CHAT_COPY } from "../src/lib/bankLineChat.js";
describe("C793 — instant, and still exact", () => {
  const src = readFileSync("src/components/OwnerBankLines.jsx", "utf8");
  const cf = readFileSync("src/components/ClarificationFlow.jsx", "utf8");
  it("★★★ while saving, the words are present tense; once saved, past tense from the answer that was saved", () => {
    expect(savingText({ kind: "account", name: "Utilities" })).toBe("Filing it under Utilities…");
    expect(savingText({ kind: "personal" })).toBe("Recording it as money you took out…");
    expect(savingText({ kind: "team" })).toBe("Sending it to our team…");
    for (const r of [{ kind: "account", name: "Utilities" }, { kind: "personal" }, { kind: "team" }]) expect(savingText(r)).not.toMatch(/\b(filed|recorded|sent)\b/i);
    expect(bankOutcomeText({ kind: "account", name: "Utilities" }, 6)).toBe("Got it — filed all 6 under Utilities. We'll remember this one.");
    expect(bankOutcomeText({ kind: "team", why: "card" }, 1)).toBe(BANK_CHAT_COPY.teamWhy.card);
    expect(bankOutcomeText({ kind: "personal" }, 1)).toBe(BANK_CHAT_COPY.filedPersonal(1));   // the same words the card used before
  });
  it("★★★ a bank answer: the card moves on first, the save runs after — in order — and only a landed save is 'done'", () => {
    const i = src.indexOf("const answerBank = (it, result, said, typed, ids = null) => {");   // C816 — ids: part of a group
    const block = src.slice(i, src.indexOf("};", src.indexOf("});", i)) + 2);
    expect(block.indexOf("begin(it, savingText(result), typed);")).toBeLessThan(block.indexOf("await settleBankLineGroup"));
    expect(block).toContain("chain.current = chain.current.then(async () => {");
    expect(block).toContain("if (r) finish(it, bankOutcomeText(result, it.g.count)); else fail(it, STACK_COPY.didNotSave);");
    expect(block).toMatch(/try \{ r = await settleBankLineGroup\(it\.g, result, said\); \} catch \{ r = null; \}/);
  });
  it("★★★ a save that fails brings its card back to the FRONT, with the reason on it", () => {
    expect(src).toContain("const open = [...ordered.filter((x) => failedFirst.includes(x.key)), ...ordered.filter((x) => !failedFirst.includes(x.key))];");
    expect(src).toContain("initialNote={failed[top.key] || null}");
    expect(src).toContain("{failed[top.key] && <div data-card-note");
    expect(STACK_COPY.didNotSave).toMatch(/didn't save — nothing was filed/);
  });
  it("★★ a document booking: the stack moves on when it starts, and gets the card back if it doesn't land", () => {
    expect(cf).toMatch(/onPending\?\.\(true\);   \/\/ C793\s*let r = false;\s*try \{ r = await QUESTION_BOOKINGS\.run\(key, fn\); \} finally \{ if \(r !== true\) onPending\?\.\(false\); \}/);
    expect(src).toContain("onPending: (started) => { if (started) begin(it, STACK_COPY.saving); else fail(it, STACK_COPY.didNotBook); },");
  });
  it("★★ 'all caught up' waits for every save to land; the line under the meter says what is saving", () => {
    expect(src).toContain("if (!top && !leaving && !pending.length) {");
    expect(src).toContain("{saving ? saving.label : last ? `✓ ${last}` : STACK_COPY.sub}");
  });
  it("★ fluid: no waiting on taps, a typing indicator while reading words, and the next box focused for a typist", () => {
    expect(src).toContain("const tap = (result, said) => { if (!none) onAnswer(result, said, false, tickedIds); };");   // C816 — the ticked payments
    expect(src).not.toMatch(/await settle\(g/);                  // the card never waits on the save
    expect(src).toContain("data-chat-typing");
    expect(src).toContain("autoFocus={typedLast}");
    expect(src).toContain("input.current.focus({ preventScroll: true })");
  });
});

// ★ C795 — the bank card, professional and trustworthy (operator: "make this look a bit more professional/syncing
// is live … put the bank/cc logo in there"); the Settings table aligned, with the bank's own balance.
import { agoText, bankFeedStatus } from "../src/lib/questionStack.js";
import { homeBankGroups, connectedBalances, withBankBalances } from "../src/lib/bankFeed.js";
import { brandDomain } from "../src/lib/vendorLogo.js";
import { statementBalanceTotals } from "../src/lib/bankAccounts.js";
describe("C795 — the bank card", () => {
  const now = Date.parse("2026-11-29T12:00:00Z");
  it("★★ the status: live within a day, 'needs you' when a bank wants a sign-in, otherwise not updated today", () => {
    expect(bankFeedStatus([{ status: "active", last_synced_at: "2026-11-29T11:30:00Z" }], now)).toBe("live");
    expect(bankFeedStatus([{ status: "active", last_synced_at: "2026-11-27T11:30:00Z" }], now)).toBe("stale");
    expect(bankFeedStatus([{ status: "active", last_synced_at: null }], now)).toBe("stale");
    expect(bankFeedStatus([{ status: "active", last_synced_at: "2026-11-29T11:30:00Z" }, { status: "needs_reauth" }], now)).toBe("attention");
    expect(bankFeedStatus([{ status: "disconnected" }], now)).toBe(null);
    expect(agoText("2026-11-29T11:33:00Z", now)).toBe("27 minutes ago");
    expect(agoText(null, now)).toBe(null);
  });
  it("★★ grouped by bank; disconnected and loan-type accounts left out; a card's balance is owed", () => {
    const g = homeBankGroups([
      { id: "c1", status: "active", institution_name: "Chase", last_synced_at: "x", accounts: [{ feed_account_id: "a", kind: "checking", name: "Plaid Checking", mask: "0000", current: 110 }, { feed_account_id: "b", kind: "credit_card", name: "Plaid Credit Card", mask: "3333", current: 410 }, { feed_account_id: "c", kind: null, name: "Loan", current: 9 }] },
      { id: "c2", status: "disconnected", institution_name: "Old", accounts: [] },
    ]);
    expect(g).toHaveLength(1);
    expect(g[0].institution).toBe("Chase");
    expect(g[0].accounts.map((a) => [a.name, a.kind, a.amount, a.owed])).toEqual([["Plaid Checking", "checking", 110, false], ["Plaid Credit Card", "credit_card", 410, true]]);
  });
  it("★ the big banks have logos", () => {
    for (const [n, d] of [["Chase", "chase.com"], ["Bank of America", "bankofamerica.com"], ["Citi", "citi.com"], ["Ally Bank", "ally.com"], ["Navy Federal Credit Union", "navyfederal.org"], ["Mercury", "mercury.com"]]) expect([n, brandDomain(n)]).toEqual([n, d]);
  });
});
describe("C795 — Settings' bank accounts", () => {
  const conns = [{ id: "c1", status: "active", institution_name: "Chase", accounts: [{ feed_account_id: "a", kind: "checking", bank_account_id: "ba2", current: 110 }, { feed_account_id: "b", kind: "credit_card", bank_account_id: "ba3", current: 410 }] }];
  const accts = [{ id: "ba1", type: "checking", current_balance: 50 }, { id: "ba2", type: "checking", current_balance: 0 }, { id: "ba3", type: "credit_card", current_balance: 0 }];
  it("★★★ a connected account's balance is the bank's, and the totals use it", () => {
    expect([...connectedBalances(conns).keys()]).toEqual(["ba2", "ba3"]);
    expect(statementBalanceTotals(withBankBalances(accts, conns))).toEqual({ inBank: 160, owed: 410 });
    expect(statementBalanceTotals(withBankBalances(accts, []))).toEqual({ inBank: 50, owed: 0 });
  });
  it("★★ every row uses the same columns as the heading (minmax(0, …) — a long name can't widen its own row)", () => {
    const s = readFileSync("src/components/views/SettingsView.jsx", "utf8");
    const cols = 'gridTemplateColumns:"minmax(0,1.8fr) minmax(0,0.9fr) minmax(0,1.2fr) minmax(0,1fr) minmax(0,1.1fr) 32px"';
    expect(s.split(cols).length - 1).toBe(2);
    expect(s).toContain("{liveBalances.has(String(ba.id)) ? (");
    expect(s).toContain("● Live from {liveBalances.get(String(ba.id)).institution}");
    expect(s).toContain("statementBalanceTotals(withBankBalances(bankAccounts, bankConnections))");
  });
});

// ★ C795 — the transactions list asks the PAYMENTS whether a bill is open, not the flag (§9).
import { classifyTxn, txnStatus } from "../src/lib/txnPresent.js";
describe("C795 — open or paid is read from the payments", () => {
  const bill = { id: "b1", db_entry_id: "b1", vendor: "Roma", amount: 800, gl_code: "6600", gl_name: "Office Supplies", secondary_gl_code: "2000", debit_credit: "debit", status: "posted", payment_status: "paid" };
  it("★★★ a bill flagged 'paid' that no live payment covers is still OPEN (a part-payment, or a payment later removed)", () => {
    const cls = classifyTxn(bill, { apCode: "2000", arCode: "1100", settled: new Set() });
    expect(cls.settleAction).toBe("pay");
    expect(txnStatus(bill, cls).label).toBe("Open");
  });
  it("★★ a bill a live payment covers is paid, whatever its flag says", () => {
    const cls = classifyTxn({ ...bill, payment_status: null }, { apCode: "2000", arCode: "1100", settled: new Set(["b1"]) });
    expect(cls.settleAction).toBe(null);
    expect(txnStatus(bill, cls).label).toBe("Paid");
  });
  it("★ without the ledger (no `settled`), the flag is all there is", () => {
    expect(classifyTxn(bill, { apCode: "2000", arCode: "1100" }).settleAction).toBe(null);
    expect(classifyTxn({ ...bill, payment_status: null }, { apCode: "2000", arCode: "1100" }).settleAction).toBe("pay");
  });
});

// ★ C796 — every question on Home in the one stack (operator: "shouldn't we have this in the cards section?
// Otherwise it's just questions all over the screen. Same with the receipts thing below.")
import { recurringQuestion, receiptQuestion } from "../src/lib/questionStack.js";
describe("C796 — one stack for everything Home asks", () => {
  const src = readFileSync("src/components/OwnerBankLines.jsx", "utf8");
  const dash = readFileSync("src/components/views/DashboardView.jsx", "utf8");
  it("★★★ the order: documents, bank lines, repeating charges, the personal sort, receipts last", () => {
    const its = homeQuestionItems([{ id: "d1", invoice: { vendor: "Roma", amount: 10 } }], [{ key: "g1", total: -5, count: 1 }], {
      recurring: [{ vendorKey: "tectra", vendor: "Tectra Inc" }], personal: [{ entryId: "p1", amount: 9 }], receipts: [{ entryId: "r1", vendor: "Kroger", amount: 80 }] });
    expect(its.map((x) => x.type)).toEqual(["doc", "bank", "recurring", "personal", "receipt"]);
    expect(its.find((x) => x.type === "receipt").count).toBe(0);   // a receipt doesn't count as a transaction filed
  });
  it("★★ the words", () => {
    expect(recurringQuestion({ vendor: "Tectra Inc", minAmount: 500, maxAmount: 500, avgAmount: 500, count: 3 })).toBe("Tectra Inc has charged you $500.00 every month for the last 3 months. Set it up as a regular charge, so it's always expected?");
    expect(receiptQuestion({ vendor: "Tectra Inc", amount: 500 })).toBe("Do you have the receipt for Tectra Inc · $500.00?");
    expect(STACK_COPY.recurringSaving("Tectra Inc")).not.toMatch(/\bset up\b(?! Tectra)/);   // present tense while saving
  });
  it("★★★ each card answers through the same instant-but-exact path: on at once, a failed save comes back", () => {
    const i = src.indexOf("const answer = (it, label, fn, okText, failText) => {");
    const block = src.slice(i, src.indexOf("};", i) + 2);
    expect(block).toContain("begin(it, label);");
    expect(block).toContain("if (ok) finish(it, okText); else fail(it, failText);");
    expect(src).toContain("() => acceptRecurringSuggestion(it.r)");
    expect(src).toContain("() => attachReceipt(file, it.x.entry)");
    expect(src).toContain("() => waiveReceipt(it.x.entry)");
    expect(src).toContain("() => sortPersonalCharges(list, ids)");
    // the writers say whether they landed (the recurring one returned nothing before)
    const app = readFileSync("src/App.jsx", "utf8");
    const a = app.slice(app.indexOf("const acceptRecurringSuggestionOnce = async (s) => {"), app.indexOf("const dismissRecurringSuggestion"));
    expect(a).toContain("return false;   // C796");
    expect(a).toContain("return true;");
  });
  it("★★ off the rest of Home: no receipts panel, no personal panel, no regular-charge rows on the waiting list", () => {
    expect(dash).not.toMatch(/<ReceiptsToAdd|<PersonalSort/);
    expect(dash).toContain("recurringSuggestions: [],   // C796");
  });
});
