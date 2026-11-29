import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { planMoneyMoves, planHeldLine, findExistingMoves, MONEY_MOVES_COPY } from "../src/lib/balanceSheetMoves.js";
import { notProfitAndLossKind, looksLikeMoneyMove, CARD_PAYMENT_CATEGORY } from "../src/lib/bankNotPL.js";
import { receiptsToAdd } from "../src/lib/toldPurchase.js";
import { detectRecurringPatterns } from "../src/lib/insights.js";
import { summaryTitle, answerRecord, changePrompt, addToAnswerLog, freshAnswerLog, ANSWER_LOG_MAX, CHANGEABLE } from "../src/lib/questionStack.js";

// ★★ C797 — card payments (and transfers, owner money) recorded automatically; and what each answer did, kept in sight.
const line = (lineId, accountId, isCard, moneyIn, amount, date, kind = null) => ({ lineId, accountId, isCard, moneyIn, amount, date, kind });

describe("C797 — which waiting lines are money moving between your own accounts", () => {
  it("★★★ both sides connected: money out of checking + 'payment, thank you' on the card, same amount, days apart → one card payment", () => {
    const m = planMoneyMoves([line("c1", "chk", false, false, 2078.5, "2026-11-19"), line("k1", "card", true, true, 2078.5, "2026-11-21", "card"), line("x", "chk", false, false, 40, "2026-11-20")]);
    expect(m).toEqual(expect.arrayContaining([{ lineId: "k1", kind: "card", otherAccountId: "chk", pairWith: "c1" }, { lineId: "c1", kind: "card", otherAccountId: "card", pairWith: "k1" }]));
    expect(m.find((x) => x.lineId === "x")).toBeUndefined();   // an ordinary purchase is left alone
  });
  it("★★ never pairs across the wrong direction, a different amount, too many days, or the same account", () => {
    // (the card's own "payment, thank you" still counts from its words — only the checking line must not be taken)
    expect(planMoneyMoves([line("c1", "chk", false, false, 100, "2026-11-01"), line("k1", "card", true, true, 101, "2026-11-01", "card")]).filter((x) => x.lineId === "c1")).toEqual([]);
    expect(planMoneyMoves([line("c1", "chk", false, false, 100, "2026-11-01"), line("k1", "card", true, true, 100, "2026-11-12", "card")]).filter((x) => x.lineId === "c1")).toEqual([]);
    expect(planMoneyMoves([line("c1", "chk", false, true, 100, "2026-11-01"), line("k1", "card", true, true, 100, "2026-11-01", "card")]).filter((x) => x.lineId === "c1")).toEqual([]);
    // a card money-in that doesn't read as a payment (a refund) is not a payoff
    expect(planMoneyMoves([line("c1", "chk", false, false, 30, "2026-11-01"), line("k1", "card", true, true, 30, "2026-11-01", null)])).toEqual([]);
  });
  it("★★ two equal payments pair one-to-one, nearest date first", () => {
    const m = planMoneyMoves([line("c1", "chk", false, false, 500, "2026-10-02"), line("c2", "chk", false, false, 500, "2026-11-02"),
      line("k1", "card", true, true, 500, "2026-10-04", "card"), line("k2", "card", true, true, 500, "2026-11-03", "card")]);
    expect(m.find((x) => x.lineId === "k1")).toMatchObject({ otherAccountId: "chk" });
    expect(new Set(m.map((x) => x.lineId))).toEqual(new Set(["c1", "c2", "k1", "k2"]));
  });
  it("★ one side only: its own words decide (card / transfer / owner); a loan is left to be asked (the interest needs a person)", () => {
    const m = planMoneyMoves([line("a", "chk", false, false, 10, "2026-11-01", "card"), line("b", "chk", false, false, 10, "2026-11-01", "owner"), line("c", "chk", false, false, 10, "2026-11-01", "loan")]);
    expect(m.map((x) => [x.lineId, x.kind, x.otherAccountId])).toEqual([["a", "card", null], ["b", "owner", null]]);
  });
  it("★★ the bank's own label 'credit card payment' counts — only in a payoff's direction", () => {
    expect(notProfitAndLossKind({ description: "AUTOMATIC PAYMENT", money_in: false, bank_category: CARD_PAYMENT_CATEGORY }, { cardAccount: false })).toBe("card");
    expect(notProfitAndLossKind({ description: "AUTOMATIC PAYMENT", money_in: true, bank_category: CARD_PAYMENT_CATEGORY }, { cardAccount: false })).toBe(null);
    expect(notProfitAndLossKind({ description: "AUTOMATIC PAYMENT - THANK", money_in: true, bank_category: CARD_PAYMENT_CATEGORY }, { cardAccount: true })).toBe("card");
    expect(notProfitAndLossKind({ description: "AUTOMATIC PAYMENT", money_in: false }, { cardAccount: false })).toBe(null);   // the words alone aren't enough (autopay to a utility)
  });
  it("★★ the entry both sides build is the SAME, so the second links to the first — never booked twice", () => {
    const accts = [{ id: "chk", gl_code: "1010", name: "Checking", type: "checking" }, { id: "card", gl_code: "2200", name: "Card", type: "credit_card" }];
    const fromChecking = planHeldLine({ kind: "card", moneyIn: false, amount: 2078.5, date: "2026-11-19", lineAccount: accts[0], bankAccounts: accts, otherAccountId: "card" });
    const fromCard = planHeldLine({ kind: "card", moneyIn: true, amount: 2078.5, date: "2026-11-21", lineAccount: accts[1], bankAccounts: accts, otherAccountId: "chk" });
    const sides = (e) => e.lines.map((l) => [l.code, l.debit, l.credit]);
    expect(sides(fromChecking.entry)).toEqual([["2200", 2078.5, 0], ["1010", 0, 2078.5]]);   // Dr card / Cr checking
    expect(sides(fromCard.entry)).toEqual(sides(fromChecking.entry));
    const made = [{ id: "je1", db_entry_id: "je1", gl_code: "2200", secondary_gl_code: "1010", debit_credit: "debit", amount: 2078.5, date: "2026-11-19" }];
    expect(findExistingMoves(made, fromCard.entry)).toEqual(["je1"]);
  });
  it("★ said plainly", () => {
    expect(MONEY_MOVES_COPY.settled(6)).toBe("Recorded 6 card payments and transfers between your accounts — no need to ask you.");
  });
});

describe("C797 — a card payment is never a receipt to chase or a 'regular charge'", () => {
  it("★★ the words", () => {
    for (const t of ["AUTOMATIC PAYMENT", "Automatic Payment - Thank", "AUTOPAY", "PAYMENT THANK YOU", "CHASE CREDIT CRD AUTOPAY", "credit card payment"]) expect([t, looksLikeMoneyMove(t)]).toEqual([t, true]);
    for (const t of ["Tectra Inc", "Touchstone Climbing", "Comcast"]) expect([t, looksLikeMoneyMove(t)]).toEqual([t, false]);
  });
  it("★★ off the receipts list and the regular-charge suggestions", () => {
    const today = "2026-11-25";
    const e = (id, vendor, amount, date) => ({ id, db_entry_id: id, vendor, description: vendor, amount, date, gl_code: "6800", gl_name: "Professional Services", status: "posted" });
    expect(receiptsToAdd({ invoices: [e("a", "Automatic Payment", 2078.5, "2026-11-19"), e("b", "Tectra Inc", 500, "2026-11-20")], docs: [], today }).map((x) => x.vendor)).toEqual(["Tectra Inc"]);
    const months = ["2026-09-19", "2026-10-19", "2026-11-19"];
    const sugg = detectRecurringPatterns([...months.map((d, i) => e(`p${i}`, "Automatic Payment", 2078.5, d)), ...months.map((d, i) => e(`t${i}`, "Tectra Inc", 500, d))], [], new Date("2026-11-25T12:00:00"));
    expect(sugg.map((s) => s.vendor)).toEqual(["Tectra Inc"]);
  });
});

describe("C797 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  const i = app.indexOf("const settleMoneyMoves = async () => {");
  const block = app.slice(i, app.indexOf("const movesSettledRef = useRef(null);", i));
  it("★★★ the team's builders and link-don't-double rule; entries made in this run are matched too", () => {
    expect(block).toContain("const moves = planMoneyMoves(lines);");
    expect(block).toContain("otherAccountId: m.otherAccountId");
    expect(block).toContain("const candidates = findExistingMoves([...madeRows, ...(invoicesRef.current || invoices || [])], plan.entry);");
    expect(block).toContain("existing = pickUnclaimed(candidates, claims, { lineAccountId: l.account.id, twoSided });");
    expect(block).toContain("const jeId = existing || await persistMultiLineEntry(plan.entry, { background: true });");
    expect(block).toContain('if (!plan.entry) continue;');
    // can't read the links → leave the line for a person rather than risk booking it twice
    expect(block).toMatch(/catch \(e\) \{ console\.warn\("\[money moves\] couldn't read which entries are linked — leaving the line for a person:[^}]*continue; \}/);
    expect(block).toContain('logAudit(existing ? "money_move_matched" : "money_move_recorded"');
  });
  it("★★ after every sync, and once per company per visit (lines already waiting)", () => {
    expect(app).toContain("const moved = await settleMoneyMoves();           // C797");
    expect(app).toContain("settleMoneyMoves().then((n) => { if (n) showNotification(MONEY_MOVES_COPY.settled(n)); })");
  });
});

describe("C797 — what each answer did, kept in sight", () => {
  it("★★★ a record: what it was, where it went (the saved sentence), and whether it can be changed", () => {
    const g = { vendor: "Tectra Inc", count: 6, total: -3000 };
    const r = answerRecord({ key: "bank:t", type: "bank", g }, "Got it — filed all 6 under Professional Services.", 1000);
    expect(r).toEqual({ key: "bank:t", type: "bank", title: "Tectra Inc · 6 payments · $3,000.00", text: "Got it — filed all 6 under Professional Services.", at: 1000, changeable: true });
    expect(summaryTitle({ type: "doc", item: { invoice: { vendor: "Roma", amount: 812.5 } } })).toBe("Roma · $812.50");
    expect(answerRecord({ key: "receipt:1", type: "receipt", x: { vendor: "Kroger", amount: 80 } }, "Receipt saved").changeable).toBe(false);
    expect([...CHANGEABLE].sort()).toEqual(["bank", "doc", "personal"]);
  });
  it("★★ 'Change' hands the assistant what it was and where it went", () => {
    expect(changePrompt({ title: "Tectra Inc · 6 payments · $3,000.00", text: "Got it — filed all 6 under Professional Services." }))
      .toBe("Please change this: Tectra Inc · 6 payments · $3,000.00 — Got it — filed all 6 under Professional Services. It should go to: ");
  });
  it("★ newest first, one per question, capped, a week long", () => {
    let log = [];
    log = addToAnswerLog(log, { key: "a", at: 1 }); log = addToAnswerLog(log, { key: "b", at: 2 }); log = addToAnswerLog(log, { key: "a", at: 3 });
    expect(log.map((x) => x.key)).toEqual(["a", "b"]);
    for (let n = 0; n < 60; n++) log = addToAnswerLog(log, { key: `k${n}`, at: n });
    expect(log.length).toBe(ANSWER_LOG_MAX);
    const now = 10 * 86400000;
    expect(freshAnswerLog([{ key: "old", at: 0 }, { key: "new", at: now - 3600000 }, null, { key: "bad" }], now).map((x) => x.key)).toEqual(["new"]);
  });
  it("★★ on Home: under the stack, in the all-caught-up card, and on its own when nothing is waiting", () => {
    const src = readFileSync("src/components/OwnerBankLines.jsx", "utf8");
    expect((src.match(/<AnswerLog log=\{answerLog\} onChange=\{askToChange\} onClear=\{clearLog\} \/>/g) || []).length).toBe(3);
    expect(src).toContain("logAnswer(it, text);   // C797");
    expect(src).toContain("setChatPrefill({ at: Date.now(), text: changePrompt(rec) })");
    // browser storage is a convenience: every read and write is guarded
    expect(src).toMatch(/const readLog = \(cid\) => \{ try \{/);
    expect(src).toMatch(/const writeLog = \(cid, log\) => \{ try \{/);
  });
});
