// ★★ C822 — Test Plaid Real, 2026-12-01: the assistant said the card balance was −$2,733.62 and checking −$9,612.29 (no
// checking is connected); Transactions said $0 owed; Home and the bank said $1,721.70. Card payments had been booked to the
// placeholder "Primary Checking", and the books' card figure leaves out the 143 charges still waiting on a question.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { otherAccountsFor, placeholderCardPayments } from "../src/lib/balanceSheetMoves.js";
import { groupSpecialKind, specialQuestion, specialChoices } from "../src/lib/specialLines.js";
import { ownerLineGroups } from "../src/lib/bankLineSort.js";
import { bankTieSection } from "../src/lib/ai.js";
import { cardsOwedFigure, moneySummary } from "../src/lib/moneyPage.js";

const placeholder = { id: "p", name: "Primary Checking", type: "checking", gl_code: "1000", institution: "", last4: "", current_balance: 0 };
const card = { id: "c", name: "U.S. Bank Credit Card - 9314", type: "credit_card", gl_code: "2200", institution: "U.S. Bank", last4: "9314" };
const realChk = { id: "r", name: "Business Checking", type: "checking", gl_code: "1000", institution: "Chase", last4: "1234", current_balance: 500 };

describe("C822 — a card payment never goes to the placeholder", () => {
  it("★★★ the seeded 'Primary Checking' nobody filled in is not an account a payment can come from", () => {
    expect(otherAccountsFor("card", { lineAccount: card, moneyIn: true, bankAccounts: [placeholder, card] })).toEqual([]);
    expect(otherAccountsFor("card", { lineAccount: card, moneyIn: true, bankAccounts: [realChk, card] }).map((b) => b.id)).toEqual(["r"]);
  });
  it("★★★ with no real account to name, the payments are asked about: 'Where did your card payments come from?'", () => {
    const exc = [1, 2, 3].map((i) => ({ kind: "line", id: `sxl_${i}`, bank_account_id: "c", date: `2026-0${6 + i}-10`, amount: 1200, vendor: "PAYMENT THANK YOU", description: "PAYMENT THANK YOU", reason: "low_confidence" }));
    const [g] = ownerLineGroups(exc, { chart: [], cardIds: new Set(["c"]) });
    expect(g.special).toBe("card_paid");
    expect(specialQuestion(g)).toBe("Where did your card payments come from (3 payments, $3,600.00, Jul – Sep)?");
    const chart = [{ code: "1000", name: "Cash & Cash Equivalents", system_role: "cash" }];
    expect(specialChoices(g, { chart }).map((c) => [c.label, c.result])).toEqual([
      ["My personal account", { kind: "personal", moneyIn: true }],
      ["A business bank account", { kind: "account", code: "1000", name: "Cash & Cash Equivalents" }],
    ]);
    expect(ownerLineGroups(exc, { chart: [] })[0].special).not.toBe("card_paid");   // not known to be a card → not asked that way
    expect(groupSpecialKind({ onCard: true, moneyIn: true, lines: [{ vendor: "REFUND AMAZON", amount: 30 }] })).not.toBe("card_paid");
  });
  it("★★★ the ones already booked to the placeholder are found — only automatic card payments, only when no real account shares its category, never a signed month", () => {
    const e = (id, extra = {}) => ({ id, db_entry_id: id, date: "2026-08-10", amount: 1200, gl_code: "2200", secondary_gl_code: "1000", import_metadata: { kind: "card_payment" }, status: "booked", ...extra });
    const list = [e("a"), e("b", { import_metadata: { kind: "transfer" } }), e("c", { deleted_at: "x" }), e("d", { date: "2026-01-05" }), e("e", { secondary_gl_code: "1010", gl_code: "2200" })];
    expect(placeholderCardPayments({ entries: list, bankAccounts: [placeholder, card], isLocked: (x) => x.date < "2026-02-01" }).map((x) => x.id)).toEqual(["a"]);
    expect(placeholderCardPayments({ entries: list, bankAccounts: [placeholder, card, realChk] })).toEqual([]);   // a real account uses 1000
  });
  it("★★ wired: undone once per visit — the bank lines become questions first, the entries come off, and both go back if the removal fails", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    const i = app.indexOf("const placeholderPayRepairRef = useRef(null);");
    const block = app.slice(i, app.indexOf("// ★ C807 — while Link is open", i));
    expect(block.indexOf('patch: { status: "excepted", journal_entry_id: null, exception_reason: "low_confidence" }')).toBeLessThan(block.indexOf("await softDeleteInvoices(fromBank, true)"));
    expect(block).toContain('label: "placeholder_card_payment_lines_restore"');
    expect(block).toContain('logAudit("placeholder_card_payments_undone"');
  });
});

describe("C822 — what you owe, the bank's figure everywhere", () => {
  const tie = [{ bankAccountId: "c", name: "U.S. Bank Credit Card ••9314", owed: true, bankSays: 1721.7, books: -2733.62, waiting: -4455.32, diff: 0, status: "match" }];
  it("★★★ the assistant is told the bank's figure, the books', what's waiting — and to answer with the bank's", () => {
    const s = bankTieSection(tie);
    expect(s).toContain("U.S. Bank Credit Card ••9314: the bank reports $1,721.70 owed right now; the books show -$2,733.62; $4,455.32 the bank sent hasn't reached the books yet");   // C823 wording
    expect(s).toContain("answer with the bank's figure below");
    expect(s).toContain("never quote the books' figure as the answer");
    expect(s).toContain("agree with the bank exactly");
    expect(bankTieSection([])).toBe("");
    expect(readFileSync("src/App.jsx", "utf8")).toContain("bankTie,   // C822");
  });
  it("★★★ Transactions shows the card's bank figure (not the books' floored to $0), and says charges still need sorting", () => {
    const f = cardsOwedFigure({ tie, bankAccounts: [placeholder, card], booksOwedFor: () => -2733.62 });
    expect(f).toEqual({ onCards: 1721.7, cardsNote: "What you owe, per your bank — some charges still need sorting on Home" });
    const tile = moneySummary({ onCards: f.onCards, cardsNote: f.cardsNote }).find((x) => x.label === "Credit cards");
    expect(tile.figure).toBe("$1,721.70");
    expect(tile.sub).toBe(f.cardsNote);
  });
  it("★★ a card that isn't connected keeps its books figure; no card → no tile", () => {
    const other = { id: "o", name: "Amex", type: "credit_card", gl_code: "2210" };
    expect(cardsOwedFigure({ tie, bankAccounts: [card, other], booksOwedFor: (c) => (c === "2210" ? 300 : 0) }).onCards).toBe(2021.7);
    expect(cardsOwedFigure({ tie: [], bankAccounts: [other], booksOwedFor: () => 300 })).toEqual({ onCards: 300, cardsNote: null });
    expect(cardsOwedFigure({ bankAccounts: [placeholder] })).toEqual({ onCards: null, cardsNote: null });
  });
});
