// C832 — live 2026-12-04: four answers in a row promised a card, sent no change, and the C831 guard wiped
// even a plain "how much" answer. Earlier answers now go back in the JSON shape, a card promise with no change
// gets one retry, and the guard keeps the answer while dropping only the false promises.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { asModelHistory, needsActionRepair, ACTION_REPAIR_PROMPT } from "../src/lib/aiToolLoop.js";
import { guardUnmadeCard, UNMADE_CARD_COPY, UNMADE_CARD_TAIL } from "../src/lib/chatReply.js";

const ai = readFileSync("src/lib/ai.js", "utf8");
const app = readFileSync("src/App.jsx", "utf8");

describe("C832 — earlier answers go back in the shape the model must answer in", () => {
  it("★★★ an assistant turn is sent as {reply, actions}; a user turn as their words", () => {
    const h = asModelHistory([
      { role: "user", content: "how much on nord vpn" },
      { role: "assistant", content: "You've spent $77.94 on NordVPN." },
      { role: "system", content: "ignored" },
    ]);
    expect(h).toEqual([
      { role: "user", content: "how much on nord vpn" },
      { role: "assistant", content: JSON.stringify({ reply: "You've spent $77.94 on NordVPN.", actions: [] }) },
    ]);
    expect(JSON.parse(h[1].content).reply).toBe("You've spent $77.94 on NordVPN.");
  });
  it("★ runAIBrain builds its messages through it", () => {
    expect(ai).toMatch(/\.\.\.asModelHistory\(truncatedHistory\),/);
    expect(ai).not.toMatch(/truncatedHistory\.map\(m => \(\{ role: m\.role, content: m\.content \}\)\)/);
  });
});

describe("C832 — a card promise with no change gets one more chance", () => {
  it("★★ needs repair: promises a card, no change; not when a change is there or nothing is promised", () => {
    expect(needsActionRepair({ reply: "All six will move — confirm below.", actions: [] })).toBe(true);
    expect(needsActionRepair({ reply: "All six will move — confirm below.", actions: [{ type: "render_chart" }] })).toBe(true);
    expect(needsActionRepair({ reply: "All six will move — confirm below.", actions: [{ type: "recode", invoiceIds: ["a"] }] })).toBe(false);
    expect(needsActionRepair({ reply: "You've spent $77.94.", actions: [] })).toBe(false);
  });
  it("★ the retry says it is from the app and asks for the change in \"actions\"", () => {
    expect(ACTION_REPAIR_PROMPT).toMatch(/from the app, not the owner/);
    expect(ACTION_REPAIR_PROMPT).toMatch(/"actions"/);
    expect(ACTION_REPAIR_PROMPT).toMatch(/"type":"recode"/);
  });
  it("★★ wired: one retry with the first answer and the prompt; used only if it fixed it", () => {
    expect(ai).toMatch(/if \(needsActionRepair\(parsed\)\) \{/);
    expect(ai).toMatch(/runLoop\(\[\.\.\.baseMessages, \{ role: "assistant", content: lastText \}, \{ role: "user", content: ACTION_REPAIR_PROMPT \}\]\)/);
    expect(ai).toMatch(/if \(!needsActionRepair\(p2\)\) return p2;/);
  });
});

describe("C832 — the guard keeps the answer and drops only the false promises", () => {
  it("★★★ 'how much' keeps its number; the card promise and the change claim go", () => {
    const r = "You've spent $77.94 on NordVPN across six charges. All six will move to Technology & Software. A confirmation card will appear for you to approve.";
    const g = guardUnmadeCard(r, { staged: false });
    expect(g).toBe(`You've spent $77.94 on NordVPN across six charges.\n\n${UNMADE_CARD_TAIL}`);
  });
  it("★ a reply that is nothing but the promise gets the whole sentence", () => {
    expect(guardUnmadeCard("I'll move them now — confirm below.", { staged: false })).toBe(UNMADE_CARD_COPY);
  });
  it("★ a staged card, or no promise, leaves the reply alone", () => {
    expect(guardUnmadeCard("All six will move — confirm below.", { staged: true })).toBe("All six will move — confirm below.");
    expect(guardUnmadeCard("You've spent $77.94.", { staged: false })).toBe("You've spent $77.94.");
  });
  it("★★ when it fires, what the model actually wrote is kept in the audit log", () => {
    expect(app).toMatch(/logAI\("ai_reply_unmade_card", `[^`]*\$\{String\(result\.rawText \|\| result\.reply \|\| ""\)\.slice\(0, 1500\)\}`\)/);
    expect(app).toMatch(/if \(!staged && !memberBlocked && !clarifyNeeded && !bulkBlocked && guardedReply !== result\.reply\) \{[^\n]*\n\s*try \{ logAI\("ai_reply_unmade_card"/);   // C833 — only when the guarded reply is the one shown
    expect(ai).toMatch(/rawText: lastText/);
    expect(ai).toMatch(/return \{ \.\.\.parseAIReply\(text\), rawText: text \};/);
  });
});
