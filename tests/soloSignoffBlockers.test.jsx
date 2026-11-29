import { describe, it, expect } from "vitest";
import { ownerSignOffBlockers } from "../src/lib/ownerTrust.js";
import { signOffReadiness } from "../src/lib/controlTotals.js";
import { containsOwnerJargon } from "../src/lib/clarify.js";

// ═════════════════════════════════════════════════════════════════════════════
// C407 — THE SOLO SIGN-OFF CARD SAYS WHY A MONTH CANNOT BE SIGNED, BEFORE THE CLICK,
// IN THE OWNER'S WORDS. It used to let the person tick, press, and then read a CPA-worded
// refusal ("the bank isn't reconciled yet", "3 checks that should match don't: ap_tie").
// ═════════════════════════════════════════════════════════════════════════════
describe("★★ ownerSignOffBlockers", () => {
  it("maps every net signOffReadiness can emit to a plain sentence, and never drops one", () => {
    const r = signOffReadiness({
      controlTotals: { failed: [{ label: "open bills vs payables" }], allTie: false },
      openConfidenceFlags: [{}, {}], droppedDocs: [{}], unknownDocs: [],
      bankMatch: { overdue: true, days: 40 }, setupComplete: false, openingEntered: false,
      entriesInPeriodCount: 0, hasReconForPeriod: false, openHighAnomaliesInPeriod: 1,
    });
    expect(r.ok).toBe(false);
    const out = ownerSignOffBlockers(r.blockers, { periodLabel: "August 2026" });
    expect(out.length).toBe(r.blockers.length);
    for (const s of out) expect([s, containsOwnerJargon(s)]).toEqual([s, false]);
    expect(out).toContain("August 2026 hasn't been matched to your bank statement yet — drop that month's statement.");
    expect(out).toContain("2 transactions still need a look.");
    expect(out).toContain("1 document isn't in your books yet.");
  });
  it("an unknown net is reported, not dropped", () => {
    expect(ownerSignOffBlockers([{ net: "future", reason: "?" }])).toEqual(["Something our team can see is still open."]);   // C739
    expect(ownerSignOffBlockers([])).toEqual([]);
  });
});

// C794 — "the card" (the solo sign-off card on the accountant's Home, TrustPanel.jsx) went with the accountant view;
// ownerSignOffBlockers above stays pinned as a lib.
