// ★★ C819 — a bill that is part business, part personal: one entry, three lines; said once, kept on the vendor's rule.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildBusinessSplitEntry, readSplitPct, cleanPct, SPLIT_COPY } from "../src/lib/billSplit.js";
import { readAnswerLocally } from "../src/lib/bankLineChat.js";
import { bankOutcomeText, savingText } from "../src/lib/questionStack.js";
import { buildBankLineEntry } from "../src/lib/bankMatch.js";
import { GroupChat } from "../src/components/OwnerBankLines.jsx";

describe("C819 — the entry", () => {
  it("★★★ business share to its category, the rest to Owner's Draw, the whole amount out — and it balances", () => {
    const e = buildBusinessSplitEntry({ amount: 85.13, pct: 60, expenseCode: "6200", drawCode: "3300", offsetCode: "2200" });
    expect(e.lines).toEqual([{ code: "6200", debit: 51.08, credit: 0 }, { code: "3300", debit: 34.05, credit: 0 }, { code: "2200", debit: 0, credit: 85.13 }]);
    expect([e.business, e.personal, e.balanced]).toEqual([51.08, 34.05, true]);
  });
  it("★★★ the parts always add to the charge exactly (rounding goes to the personal side)", () => {
    for (const [amt, pct] of [[0.03, 50], [99.99, 33.5], [1234.57, 75], [10, 1], [10, 99]]) {
      const e = buildBusinessSplitEntry({ amount: amt, pct, expenseCode: "6200", drawCode: "3300", offsetCode: "1010" });
      expect(Math.round((e.business + e.personal) * 100) / 100).toBe(amt);
      expect(e.balanced).toBe(true);
    }
  });
  it("★★ not a split: 0%, 100%, nothing to split, or a missing account", () => {
    for (const pct of [0, 100, -5, 150, "x", null]) expect(buildBusinessSplitEntry({ amount: 10, pct, expenseCode: "6200", drawCode: "3300", offsetCode: "1010" })).toBeNull();
    expect(buildBusinessSplitEntry({ amount: 10, pct: 50, expenseCode: "6200", drawCode: null, offsetCode: "1010" })).toBeNull();
    expect(buildBusinessSplitEntry({ amount: 0.01, pct: 10, expenseCode: "6200", drawCode: "3300", offsetCode: "1010" })).toBeNull();   // a share would round to nothing
    expect(cleanPct(62.3)).toBe(62.5);
    expect([cleanPct(0), cleanPct(100), cleanPct(50)]).toEqual([null, null, 50]);   // 0 is personal, 100 is the whole charge — neither is a split
  });
});

describe("C819 — the owner's words", () => {
  it("★★★ business share from how people say it", () => {
    expect(readSplitPct("60% business")).toBe(60);
    expect(readSplitPct("about 40 percent for work")).toBe(40);
    expect(readSplitPct("40% personal")).toBe(60);
    expect(readSplitPct("half business half personal")).toBe(50);
    expect(readSplitPct("a quarter for me")).toBe(75);
    expect(readSplitPct("my phone")).toBeNull();
    expect(readSplitPct("60%")).toBeNull();   // which side? not guessed
  });
  const chart = [{ code: "6200", name: "Utilities", category: "Expenses" }, { code: "6400", name: "Travel & Entertainment", category: "Expenses" }];
  const g = { vendor: "Verizon", moneyIn: false, guess: "6200", count: 3 };
  it("★★★ read as a split only when a rule can hold one; the business part goes to the named category or the guess", () => {
    expect(readAnswerLocally("60% business", g, { chart, split: true })).toEqual({ kind: "split", pct: 60, code: "6200", name: "Utilities" });
    expect(readAnswerLocally("60% business", { ...g, guess: null }, { chart, split: true })).toEqual({ kind: "split", pct: 60, code: null, name: null });
    expect(readAnswerLocally("60% business", g, { chart, split: false })?.kind).not.toBe("split");
    expect(readAnswerLocally("60% business", { ...g, moneyIn: true }, { chart, split: true })?.kind).not.toBe("split");
  });
  it("★ said back", () => {
    expect(savingText({ kind: "split", pct: 60 })).toBe(SPLIT_COPY.saving);
    expect(bankOutcomeText({ kind: "split", pct: 60 }, 3)).toBe("Split all 3: 60% business, the rest as money you took out. Future bills from them split the same way.");
  });
});

describe("C819 — on the card", () => {
  const g = { key: "verizon|out|a", vendor: "Verizon", moneyIn: false, guess: "6200", count: 2, total: 170, lines: [{ id: "1", date: "2026-10-01", amount: -85 }, { id: "2", date: "2026-11-01", amount: -85 }] };
  const chart = [{ code: "6200", name: "Utilities", category: "Expenses" }];
  it("★★ \"Part business, part personal\" — only when a rule can hold it", () => {
    const on = renderToStaticMarkup(<GroupChat g={g} chart={chart} interpret={async () => null} onAnswer={() => {}} onSkip={() => {}} canSplit />);
    expect(on).toContain("data-chat-split");
    expect(on).toContain(SPLIT_COPY.chip);
    expect(renderToStaticMarkup(<GroupChat g={g} chart={chart} interpret={async () => null} onAnswer={() => {}} onSkip={() => {}} />)).not.toContain("data-chat-split");
    expect(renderToStaticMarkup(<GroupChat g={{ ...g, moneyIn: true }} chart={chart} interpret={async () => null} onAnswer={() => {}} onSkip={() => {}} canSplit />)).not.toContain("data-chat-split");
  });
});

describe("C819 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("★★★ any booking that carries a business share is written as the three-line split (money out, a spending category)", () => {
    expect(app).toContain('if (lines.length === 0 && isDebit && secondaryAcct && cleanPct(invoice.business_pct) && glIsExpense(String(invoice.gl_code || ""))) {');
    expect(app).toContain("buildBusinessSplitEntry({ amount: amt, pct: invoice.business_pct, expenseCode: invoice.gl_code, drawCode, offsetCode: invoice.secondary_gl_code || secondaryAcct.code })");
  });
  it("★★★ remembered: the rule keeps it, loads it, and every new bill from the vendor carries it to the booking", () => {
    expect(app).toContain("...(pct ? { business_pct: pct } : {}) });");
    expect(app).toContain("...(cleanPct(r.business_pct) ? { business_pct: cleanPct(r.business_pct) } : {})");
    expect(app).toContain("rule_applied: true, ...(rule.business_pct ? { business_pct: rule.business_pct } : {}) };");
    expect(buildBankLineEntry({ amount: -85, money_in: false, gl_code: "6200", business_pct: 60 }, { offsetCode: "2200" }).business_pct).toBe(60);
    expect(buildBankLineEntry({ amount: 85, money_in: true, gl_code: "4000", business_pct: 60 }, { offsetCode: "1010" }).business_pct).toBeUndefined();
  });
  it("★★ hidden until migration 109 is applied (the rules table says whether it can hold a share)", () => {
    expect(app).toContain('setSplitReady(rulesData.length ? Object.prototype.hasOwnProperty.call(rulesData[0], "business_pct") : null);');
    expect(app).toContain('supabase.from("vendor_rules").select("business_pct").limit(1).then(({ error }) => setSplitReady(!error))');
    const m = readFileSync("supabase/migrations/109_vendor_rule_business_pct.sql", "utf8");
    expect(m).toContain("check (business_pct is null or (business_pct > 0 and business_pct < 100))");
  });
});
