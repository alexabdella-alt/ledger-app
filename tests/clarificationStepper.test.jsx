// ─────────────────────────────────────────────────────────────────────────────
// C374 — THE QUESTIONS COME TO THE OWNER, ONE AT A TIME, IN THE MIDDLE OF THE SCREEN.
//
// Operator's call (2026-09-14), reconciling O120's "which cards earn an interruption" with
// C264's "ordering, not interrupting": the stepper opens ONCE when a batch has finished and
// questions remain, walks them in urgency order, and closing it loses nothing. The panel is
// rendered here; the open/close rules (effects, which renderToString never runs) are pinned
// as structure.
// ─────────────────────────────────────────────────────────────────────────────
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { homeQuestionItems } from "../src/lib/questionStack.js";

// C794 — the pop-up stepper (ClarificationStepper / StepperPanel) went with the accountant view; the
// owner's Home stack (OwnerBankLines) asks the same questions, so what still holds is pinned there.
const inv = { id: "i1", vendor: "Hill Country Milling", amount: 468.5, date: "2026-08-06", gl_code: "5010", gl_name: "Food Cost", description: "flour", confidence: 55 };
const lifecycle = { id: "c1", invoice: inv, isLifecycle: true, arrival: { reason: "amount_differs" }, candidateEntry: { amount: 486.5, date: "2026-08-04", description: "Hill Country – ACH DEBIT", vendor: "Hill Country Milling" } };
const gl = { id: "c7", invoice: { ...inv, questions: [{ field: "business_purpose", question: "What was this for?", options: ["Office/Operations", "A specific project"] }] } };

describe("the Home stack keeps C374's rules", () => {
  const src = fs.readFileSync(path.join(process.cwd(), "src/components/OwnerBankLines.jsx"), "utf8").replace(/\/\/[^\n]*/g, "");
  it("the dangerous card comes first (C264's order is kept, not replaced)", () => {
    expect(homeQuestionItems([gl, lifecycle], []).map((x) => x.item.id)).toEqual(["c1", "c7"]);
  });
  it("new questions come forward only when the upload queue is idle", () => {
    expect(src).toMatch(/const queueIdle = !\(uploadQueue \|\| \[\]\)\.some\(\(q\) => q && \(q\.status === "pending" \|\| q\.status === "classifying" \|\| q\.status === "processing"\)\)/);
    expect(src).toMatch(/if \(prev === null \|\| !queueIdle\)/);
  });
  it("'Answer these' (sc:open-stepper) brings the stack into view, and it is mounted on Home", () => {
    expect(src).toMatch(/window\.addEventListener\("sc:open-stepper", onOpen\)/);
    expect(src).toMatch(/window\.removeEventListener\("sc:open-stepper", onOpen\)/);
    const home = fs.readFileSync(path.join(process.cwd(), "src/components/views/DashboardView.jsx"), "utf8");
    expect(home).toContain("<OwnerBankLines />");
    expect(home).not.toMatch(/ClarificationStepper|StepperPanel/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// ★★★ AND THE FIND: C264's "dangerous first" never fired on a real card. `urgencyOf` read
// `kind|type|reason|field`; the pipeline writes `isLifecycle`/`isDuplicate`/`directionFirst`.
// Pinned from the REAL shapes — copied from App.jsx's own pushes, and a source guard holds
// App.jsx to those flags so the reader cannot drift from the writer again.
// ─────────────────────────────────────────────────────────────────────────────
import { urgencyOf, cardKind, URGENCY, queueBannerCopy } from "../src/lib/cardUrgency.js";
describe("★★★ urgency reads the shapes the pipeline actually writes", () => {
  it("a lifecycle, a duplicate and a direction card STOP; a plain category question WAITS", () => {
    expect(urgencyOf({ isLifecycle: true, arrival: { reason: "amount_differs" }, invoice: inv })).toBe(URGENCY.STOPS);
    expect(urgencyOf({ isLifecycle: true, arrival: { reason: "record_failed" }, invoice: inv })).toBe(URGENCY.STOPS);
    expect(urgencyOf({ isDuplicate: true, existingInvoice: {}, invoice: inv })).toBe(URGENCY.STOPS);
    expect(urgencyOf({ directionFirst: true, question: "?", options: [], invoice: inv })).toBe(URGENCY.STOPS);
    expect(urgencyOf({ gaap: true, invoice: inv })).toBe(URGENCY.WAITS);
    expect(urgencyOf({ invoice: inv, questions: [] })).toBe(URGENCY.WAITS);
    expect(cardKind({ invoice: inv })).toBe("gl");
  });
  it("the banner names a stopping kind for a real lifecycle card (it never could before)", () => {
    expect(queueBannerCopy([lifecycle, gl])).toBe("1 needs an answer before we can record it correctly, and 1 that can wait.");
  });
  it("App.jsx builds its cards with exactly the flags the reader keys on", () => {
    const app = fs.readFileSync(path.join(process.cwd(), "src/App.jsx"), "utf8");
    for (const flag of ["isLifecycle: true", "isDuplicate: true", "directionFirst: true"]) expect(app, flag).toContain(flag);
    const reader = fs.readFileSync(path.join(process.cwd(), "src/lib/cardUrgency.js"), "utf8");
    for (const flag of ["card.isLifecycle", "card.isDuplicate", "card.directionFirst"]) expect(reader, flag).toContain(flag);
  });
});
