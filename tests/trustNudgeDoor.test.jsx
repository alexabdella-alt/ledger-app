import { describe, it, expect } from "vitest";
import fs from "fs";

// ═════════════════════════════════════════════════════════════════════════════
// C405 — "ANSWER N QUESTIONS" OPENS THE QUESTIONS, NOT THE REVIEW TAB. Operator, on the
// live app: "when I click this button it goes to the review tab — that doesn't seem
// right." It had pointed at Review since C197; the questions live on Home.
//
// C794 — the TrustPanel nudge this file pinned went with the accountant view (TrustPanel.jsx is
// deleted; owners have MonthStatus on Reports since C740), and with it C406's "the nudge bar does
// not repeat the line above it". What still holds is the one contract: the waiting list's
// "Answer these" dispatches `sc:open-stepper`, and Home's stack of questions listens for it.
// ═════════════════════════════════════════════════════════════════════════════
const strip = (s) => s.replace(/^[ \t]*\/\/.*$/gm, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
const home = strip(fs.readFileSync("src/components/views/DashboardView.jsx", "utf8"));
const stack = strip(fs.readFileSync("src/components/OwnerBankLines.jsx", "utf8"));

describe("★★ the questions door (one contract)", () => {
  it("the waiting list's 'Answer these' opens the questions — never Review", () => {
    const i = home.indexOf("const run = async (item, a) => {");
    expect(i).toBeGreaterThan(-1);
    const head = home.slice(i, home.indexOf('if (a.kind === "upload")', i));
    expect(head).toMatch(/if \(a\.kind === "stepper"\) \{ window\.dispatchEvent\(new CustomEvent\("sc:open-stepper"\)\); return; \}/);
    expect(head).toMatch(/if \(a\.kind === "bank_answer"\) \{[\s\S]*window\.dispatchEvent\(new CustomEvent\("sc:open-stepper"\)\)[\s\S]*return;/);
    expect(head).not.toMatch(/review/i);
  });
  it("the stack listens for the event the waiting list dispatches", () => {
    expect(stack).toContain('window.addEventListener("sc:open-stepper", onOpen)');
    expect(stack).toContain('window.removeEventListener("sc:open-stepper", onOpen)');
    expect(home).toContain("<OwnerBankLines />");
  });
  it("the deleted panel is not referenced anywhere on Home", () => {
    expect(home).not.toMatch(/TrustPanel/);
    expect(fs.existsSync("src/components/views/TrustPanel.jsx")).toBe(false);
  });
});
