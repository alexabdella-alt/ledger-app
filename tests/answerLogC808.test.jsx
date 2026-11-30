// ★ C808 — "What we just did" only says "Tap Change" when a row has the button; same-vendor charges carry
// their date; "All 2 are answered" doesn't say "$0.00 sorted" when nothing was filed.
import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AnswerLog } from "../src/components/OwnerBankLines.jsx";
import { answerRecord, receiptQuestion, summaryTitle, STACK_COPY, ANSWER_LOG_COPY } from "../src/lib/questionStack.js";

const receipt = (date, key) => answerRecord({ key, type: "receipt", x: { vendor: "United Airlines", amount: 500, date } }, "Got it — no receipt for United Airlines.");
const bank = answerRecord({ key: "b1", type: "bank", g: { vendor: "Adobe", total: -54.99, count: 1 } }, "Filed under Software.");
const html = (log) => renderToStaticMarkup(<AnswerLog log={log} onChange={() => {}} onClear={() => {}} />);

describe("C808 — the answer log", () => {
  it("★★★ only receipts answered → no Change button, and no sentence telling you to tap one", () => {
    const h = html([receipt("2026-11-03", "r1"), receipt("2026-11-17", "r2")]);
    expect(h).not.toContain("data-answer-change");
    expect(h).not.toContain("Tap Change");
    expect(h).toContain(ANSWER_LOG_COPY.subNoChange);
  });
  it("★★★ a filed answer shown → the Change button and the sentence both appear", () => {
    const h = html([receipt("2026-11-03", "r1"), bank]);
    expect(h).toContain("data-answer-change");
    expect(h).toContain("Tap Change and tell the assistant");
  });
  it("★★ two $500 United charges read as two charges: each carries its date", () => {
    expect(summaryTitle({ type: "receipt", x: { vendor: "United Airlines", amount: 500, date: "2026-11-03" } })).toBe("United Airlines · $500.00 · Nov 3");
    expect(receiptQuestion({ vendor: "United Airlines", amount: 500, date: "2026-11-17" })).toBe("Do you have the receipt for United Airlines · $500.00 · Nov 17?");
    expect(receiptQuestion({ vendor: "Tectra Inc", amount: 500 })).toBe("Do you have the receipt for Tectra Inc · $500.00?");
  });
  it("★★ all caught up: money filed → the amount; none filed → no '$0.00 sorted'", () => {
    expect(STACK_COPY.doneSub({ answered: 2, dollars: 0 })).toBe("All 2 are answered. Your numbers below are up to date.");
    expect(STACK_COPY.doneSub({ answered: 2, dollars: 612.4 })).toBe("All 2 are answered — $612.40 sorted just now. Your numbers below are up to date.");
  });
});
