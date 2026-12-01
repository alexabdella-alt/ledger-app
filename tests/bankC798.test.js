import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { bankMatchStatus } from "../src/lib/controlTotals.js";
import { freshlySyncedAccountIds, feedRawTxns, bankHintFields } from "../src/lib/bankFeed.js";
import { hintsFromPlaid, feedRowFromPlaid } from "../supabase/functions/_shared/bankFeedCore.js";
import { notProfitAndLossKind } from "../src/lib/bankNotPL.js";
import { fileKnownMerchants } from "../src/lib/merchantDirectory.js";
import { planMoneyMoves } from "../src/lib/balanceSheetMoves.js";
import { categorizerBusinessContext } from "../src/lib/categorizerContext.js";
import { buildStatementLineRows } from "../src/lib/bankStatements.js";

const app = readFileSync("src/App.jsx", "utf8");

// ★ C798 (2) — "wouldn't the sync have access to all of the historical statements so this shouldn't really ever pop up?"
describe("C798 — a connected bank is matched by its sync", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  const invoices = [{ id: "e1", gl_code: "6600", secondary_gl_code: "1010", status: "posted" }, { id: "e2", gl_code: "2200", secondary_gl_code: "1010", status: "posted" }];
  const bankAccounts = [{ id: "chk", gl_code: "1010" }, { id: "card", gl_code: "2200" }, { id: "primary", gl_code: "1000" }];
  it("★★★ every account the books use is connected and fresh → no 'drop your latest statement'", () => {
    expect(bankMatchStatus({ reconciliations: [], invoices, now }).overdue).toBe(true);
    const r = bankMatchStatus({ reconciliations: [], invoices, now, bankAccounts, liveAccountIds: new Set(["chk", "card"]) });
    expect(r).toMatchObject({ overdue: false, live: true });   // the unused "primary" account doesn't hold it up
  });
  it("★★ an account the books use that ISN'T connected still asks for its statement", () => {
    expect(bankMatchStatus({ reconciliations: [], invoices, now, bankAccounts, liveAccountIds: new Set(["chk"]) }).overdue).toBe(true);
  });
  it("★ fresh = working and synced in the last 3 days", () => {
    const t = Date.parse("2026-11-29T12:00:00Z");
    const c = (status, ago) => ({ status, last_synced_at: new Date(t - ago * 3600000).toISOString(), accounts: [{ kind: "checking", bank_account_id: "chk" }] });
    expect([...freshlySyncedAccountIds([c("active", 5)], t)]).toEqual(["chk"]);
    expect([...freshlySyncedAccountIds([c("active", 100)], t)]).toEqual([]);
    expect([...freshlySyncedAccountIds([c("needs_reauth", 1)], t)]).toEqual([]);
  });
  it("★ Home, the trust line and the bell all read it (one source)", () => {
    // C820 — a synced connection counts as matched only when its account also agrees with the bank's balance
    expect(app).toContain("liveAccountIds: matchedConnectedIds(bankConnections, bankTie) }");
    expect(app).toContain("liveAccountIds: matchedConnectedIds(bankConnectionsRef.current || [], bankTieRef.current || []) });");
  });
});

// ★ C798 (5) — accrual: a line we weren't sure of may be paying an open bill
describe("C798 — unsure lines are offered to the bill/invoice matcher before they're asked about", () => {
  const i = app.indexOf("const unsure = plan.exceptions.filter((e) => e.reason === \"low_confidence\")");
  const block = app.slice(i, app.indexOf("const pr = planPayrollBankLines(plan2.standalone", i));
  it("★★★ the same matcher and the same payment writer; the bills just cleared are left out; a match is no longer a question", () => {
    expect(i).toBeGreaterThan(-1);
    expect(block).toContain("filter((o) => !clearedIds.has(String(o.id)))");
    expect(block).toContain("const m2 = await runMatchingEngine(unsureTxns, open2);");
    expect(block).toContain("queue: []");   // only CONFIDENT matches clear; weaker ones stay the owner's question
    expect(block).toContain('await markBillPaid(c.invoiceId, { side: c.side, method: "bank_transfer", paidDate: c.date || null, amount: c.entry?.amount ?? null, cashCode: offsetCode, cashName: offsetName })');
    expect(block).toContain('setLine(c.bankId, { status: "matched", exception_reason: null }');
    expect(block).toContain("exceptions.splice(at, 1)");
  });
});

// ★ C798 (1) — entries already booked as spending that were money moves, fixed in place
describe("C798 — money moves already booked as spending are fixed", () => {
  it("★★ booked lines go first, so the waiting side links to the fixed entry", () => {
    const m = planMoneyMoves([
      { lineId: "k1", accountId: "card", isCard: true, moneyIn: true, amount: 500, date: "2026-11-03", kind: "card" },
      { lineId: "c1", accountId: "chk", isCard: false, moneyIn: false, amount: 500, date: "2026-11-02", kind: null, booked: true },
    ]);
    expect(m[0].lineId).toBe("c1");
    expect(m[0].pairWith).toBe("k1");
  });
  it("★★★ the spending line moves to where the money went; a duplicate second side is removed and linked; guarded", () => {
    const i = app.indexOf("const settleMoneyMoves = async () => {");
    const block = app.slice(i, app.indexOf("const movesSettledRef = useRef(null);", i));
    expect(block).toContain('.in("status", ["excepted", "booked"])');
    // only plain two-line spending/income entries, never signed, corrected or settlement entries
    expect(block).toContain("!signedPeriodForDate(entryRow.date, signoffs, { source: entryRow.source })");
    expect(block).toContain("!isSettlementEntry(entryRow) && !isCancelledOrCancelling(entryRow)");
    expect(block).toContain("const okRecode = await persistRecode([l.entryRow], target.code, target.name);");
    expect(block).toContain("const r = await removeEntry(l.entryRow, true);");
    expect(block).toContain('logAudit("money_move_reclassified"');
    expect(block).toContain('logAudit("money_move_duplicate_removed"');
  });
});

// ★ C798 (3) — "use any useful info that these institutions provide"
describe("C798 — everything the bank says is kept and used", () => {
  const t = { transaction_id: "t1", account_id: "a1", date: "2026-11-02", amount: 89.4, name: "SPARKFUN ELEC 303", merchant_name: "SparkFun",
    website: "sparkfun.com", logo_url: "https://x/logo.png", payment_channel: "online", merchant_entity_id: "m1", original_description: "SPARKFUN ELECTRONICS BOULDER CO",
    counterparties: [{ name: "SparkFun Electronics", type: "merchant", website: "sparkfun.com", confidence_level: "VERY_HIGH" }],
    personal_finance_category: { primary: "GENERAL_MERCHANDISE", detailed: "GENERAL_MERCHANDISE_ELECTRONICS", confidence_level: "HIGH" } };
  it("★★★ the server keeps who was paid, their website and logo, how, and the bank's own words", () => {
    expect(hintsFromPlaid(t)).toEqual({ website: "sparkfun.com", logo: "https://x/logo.png", channel: "online", counterparty: "SparkFun Electronics", counterparty_type: "merchant",
      counterparty_confidence: "VERY_HIGH", merchant_id: "m1", original: "SPARKFUN ELECTRONICS BOULDER CO" });
    expect(feedRowFromPlaid(t, { companyId: "co", connectionId: "c1" }).hints.website).toBe("sparkfun.com");
    expect(hintsFromPlaid({ transaction_id: "x" })).toBe(null);
    // paid through a payment app: the MERCHANT is who it was for, not the app
    expect(hintsFromPlaid({ counterparties: [{ name: "PayPal", type: "payment_app" }, { name: "Canva", type: "merchant", website: "canva.com" }] })).toMatchObject({ counterparty: "Canva", counterparty_type: "merchant", website: "canva.com" });
    const src = readFileSync("supabase/functions/bank-feed/index.ts", "utf8");
    expect(src).toContain("options: { include_original_description: true, include_personal_finance_category: true }");
    expect(src).toContain("hints: r.hints })");
  });
  it("★★★ the categoriser sees it in plain fields: the merchant, what the bank calls it and how sure, who was paid, the website", () => {
    const line = { date: "2026-11-02", description: "SPARKFUN ELEC 303", merchant: "SparkFun", amount: -89.4, category_detailed: "GENERAL_MERCHANDISE_ELECTRONICS", category_confidence: "HIGH", hints: hintsFromPlaid(t) };
    const raw = feedRawTxns([line])[0];
    expect(raw).toMatchObject({ merchant: "SparkFun", bank_says: "electronics (high confidence)", counterparty: "SparkFun Electronics", counterparty_type: "merchant", website: "sparkfun.com", channel: "online", original_description: "SPARKFUN ELECTRONICS BOULDER CO" });
    expect(bankHintFields({ merchant: null })).toEqual({});
    // on the statement line too (only lines from a connection carry them)
    const rows = buildStatementLineRows([{ ...raw, date: "2026-11-02", amount: -89.4, bank_hints: raw.bank_hints }], { companyId: "co", statementId: "s1" });
    expect(rows[0].bank_hints).toMatchObject({ website: "sparkfun.com" });
    expect(buildStatementLineRows([{ date: "2026-11-02", amount: -5, description: "x" }], { companyId: "co", statementId: "s1" })[0]).not.toHaveProperty("bank_hints");
  });
  it("★★ the merchant list recognises a merchant by its website or the bank's merchant name", () => {
    const resolve = (role) => (role === "technology_software" ? { code: "6500", name: "Technology & Software" } : null);
    const [l] = fileKnownMerchants([{ vendor: "PAYPAL *X7Q2", description: "PAYPAL *X7Q2", website: "canva.com", amount: -12.99, money_in: false, confidence: 40 }], { resolve });
    expect(l).toMatchObject({ gl_code: "6500", known_merchant: "software" });
  });
  it("★★ who was paid: another bank, called an account transfer → money between accounts", () => {
    expect(notProfitAndLossKind({ description: "ONLINE XFER", money_in: false, bank_category: "TRANSFER_OUT_ACCOUNT_TRANSFER", counterparty_type: "financial_institution" })).toBe("transfer");
    expect(notProfitAndLossKind({ description: "ONLINE XFER", money_in: false, bank_category: "TRANSFER_OUT_ACCOUNT_TRANSFER", counterparty_type: "payment_app" })).toBe(null);
  });
  it("★★★ the categoriser is told the business type and what the owner already taught it", () => {
    const ctx = categorizerBusinessContext({ businessType: "Content creator", legalForm: "sole_prop",
      rules: [{ vendor: "Tectra Inc", gl_name: "Professional Services" }],
      profile: { common_vendors: { "touchstone climbing": { name: "Touchstone Climbing", gl_name: "Owner's Draw", source: "owner_answer" }, "adobe": { name: "Adobe", gl_name: "Software", source: "ai_booking" } }, custom_rules: ["Films climbing videos"] } });
    expect(ctx).toContain("Business type: Content creator (sole_prop).");
    expect(ctx).toContain("- Tectra Inc → Professional Services");
    expect(ctx).toContain("- Touchstone Climbing → Owner's Draw");
    expect(ctx).not.toContain("Adobe");   // only what the OWNER taught, not the AI's own guesses
    expect(ctx).toContain("- Films climbing videos");
    expect(app).toContain("BUSINESS: categorizerBusinessContext({ businessType: companySettings?.businessType, legalForm: companySettings?.legalForm, rules: rules || [], profile: clientProfileRef.current }) },   // C798");
    const prof = readFileSync("supabase/functions/ai-proxy/aiProfiles.js", "utf8");
    expect(prof).toContain("About this business:\n{{BUSINESS}}");
    expect(prof).toContain('"bank_says": the bank\'s own category in words');
  });
  it("★ before migration 106 the app still works: it asks without the new columns when they're missing", () => {
    expect(app).toContain('if (error) ({ data: lines, error } = await supabase.from("bank_feed_lines").select(FEED_COLS)');
    expect(app).toContain('if (error) ({ data: rows, error } = await supabase.from("bank_statement_lines").select(LINE_COLS)');
  });
});
