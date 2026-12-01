// ★★ C815 — the first real card's 297 lines went in as one all-or-nothing piece of browser work; a laptop going to sleep
// threw it all away four times overnight. Now: pieces of ~40 (never splitting a date), each taken in and marked before
// the next; a stalled AI call gives up after 3 minutes; waiting lines are picked up when the page comes back; and the
// lines the bank already sent are taken in even when the call to the bank fails.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { feedPieces, FEED_PIECE } from "../src/lib/bankFeed.js";

const day = (d, n) => Array.from({ length: n }, (_, i) => ({ id: `${d}-${i}`, date: d }));

describe("C815 — pieces", () => {
  it("★★★ ~40 per piece, every line once and in order", () => {
    const lines = Array.from({ length: 297 }, (_, i) => ({ id: String(i), date: `2026-${String(6 + Math.floor(i / 60)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}` }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const p = feedPieces(lines);
    expect(p.flat().map((l) => l.id)).toEqual(lines.map((l) => l.id));
    expect(p.length).toBeGreaterThanOrEqual(7);
    expect(Math.max(...p.map((x) => x.length))).toBeLessThan(FEED_PIECE + 10);
  });
  it("★★★ never splits a date (the never-twice check would read the second half as already booked)", () => {
    const lines = [...day("2026-07-01", 38), ...day("2026-07-02", 5), ...day("2026-07-03", 2)];
    const p = feedPieces(lines);
    for (let i = 1; i < p.length; i++) expect(p[i][0].date).not.toBe(p[i - 1][p[i - 1].length - 1].date);
    expect(p.map((x) => x.length)).toEqual([43, 2]);
  });
  it("★ one very busy day stays one piece; nothing in → nothing out", () => {
    expect(feedPieces(day("2026-07-01", 90)).length).toBe(1);
    expect(feedPieces([])).toEqual([]);
  });
});

describe("C815 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  const i = app.indexOf("const handBankFeedLines = async");
  const block = app.slice(i, app.indexOf("const syncBankFeeds = async", i));
  it("★★★ each piece is taken in, then marked, before the next; a failure stops that account; the opening is proposed once, from all its lines", () => {
    expect(block).toContain("for (const piece of feedPieces(g.lines)) {");
    expect(block).toContain("statedOpening: first ? groupOpening : null");
    expect(block).toContain("if (!w?.ok) break;");
    const take = block.indexOf("const r = await handleBankFile(file, account,"), mark = block.indexOf('patch: { status: "handed"');
    expect(take).toBeGreaterThan(-1); expect(mark).toBeGreaterThan(take);
  });
  it("★★ a stalled AI call gives up after 3 minutes", () => {
    expect(app).toContain("signal: AbortSignal.timeout(AI_CALL_TIMEOUT_MS)");
    expect(readFileSync("src/lib/constants.js", "utf8")).toContain("const AI_CALL_TIMEOUT_MS = 180000;");
  });
  it("★★ waiting lines are picked up when the page comes back or the internet does — at most once a minute", () => {
    expect(app).toContain('document.addEventListener("visibilitychange", resume);');
    expect(app).toContain('window.addEventListener("online", resume);');
    expect(app).toContain("if (bankFeedSyncingRef.current || Date.now() - bankResumeAtRef.current < 60000) return;");
  });
  it("★★★ the bank call failing doesn't stop lines it already sent from being taken in", () => {
    expect(app).toContain('if (r.error === "not_configured" || !(bankFeedLineRowsRef.current || []).some((l) => l && l.status === "new")) return { added: 0, handed: 0, failed: true };');
  });
});
