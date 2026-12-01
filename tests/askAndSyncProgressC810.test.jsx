// ★★ C810 — the assistant says it is there (labelled button, "Ask →" on each main page, a first-visit bubble),
// and a bank sync shows what it is doing (steps after connecting, a bar, a real count while adding).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { askHintFor, ASK_HINTS, showAskNudge, ASK_FAB } from "../src/lib/askHint.js";
import { MONEY_PAGE_COPY } from "../src/lib/moneyPage.js";
import { syncDue, firstPullNext, syncProgressView, FIRST_PULL_FOR_MS, SYNC_PROGRESS_COPY } from "../src/lib/bankFeed.js";
import { SyncProgress } from "../src/components/HomeBankSync.jsx";

const app = readFileSync("src/App.jsx", "utf8");

describe("C810 — the assistant says it is there", () => {
  it("★★ Home, Reports and Taxes each get a line; Transactions keeps its own words", () => {
    expect(askHintFor("home")).toBe(ASK_HINTS.home);
    expect(askHintFor("dashboard")).toBe(ASK_HINTS.home);
    expect(askHintFor("reports")).toMatch(/explained/);
    expect(askHintFor("tax")).toMatch(/write off/);
    expect(askHintFor("money")).toBe(MONEY_PAGE_COPY.askHint);
    expect(askHintFor("settings")).toBeNull();
    expect(app).toContain('{(view==="home" || view==="dashboard" || view==="reports" || view==="tax") && <AskHint view={view} />}');
    expect(readFileSync("src/components/views/MoneyView.jsx", "utf8")).toContain('<AskHint view="money" />');
  });
  it("★★ the button is labelled — \"✦ Ask\", \"× Close\" — not a bare star", () => {
    expect(ASK_FAB).toEqual({ label: "Ask", close: "Close" });
    expect(app).toContain("<span data-chat-fab-label>{chatOpen ? ASK_FAB.close : ASK_FAB.label}</span>");
  });
  it("★ the first-visit bubble: only once the books are in, the chat is closed, and this browser hasn't seen it; opening the chat counts as seen", () => {
    expect(showAskNudge({ seen: false, chatOpen: false, loaded: true })).toBe(true);
    expect(showAskNudge({ seen: true, chatOpen: false, loaded: true })).toBe(false);
    expect(showAskNudge({ seen: false, chatOpen: true, loaded: true })).toBe(false);
    expect(showAskNudge({ seen: false, chatOpen: false, loaded: false })).toBe(false);
    expect(app).toContain("useEffect(() => { if (chatOpen && !askNudgeSeen) dismissAskNudge(); }, [chatOpen]);");
    expect(app).toContain("catch { return true; } });");   // storage blocked → don't nag on every visit
  });
});

describe("C810 — a new connection keeps being asked", () => {
  const now = Date.parse("2026-12-01T12:00:00Z");
  const ago = (min) => new Date(now - min * 60000).toISOString();
  it("★★★ right after connecting: again every 20s until something arrives, giving up after 10 minutes", () => {
    expect(firstPullNext({ startedAt: now - 60000, now, received: 0 })).toBe("again");
    expect(firstPullNext({ startedAt: now - 60000, now, received: 3 })).toBe("done");
    expect(firstPullNext({ startedAt: now - FIRST_PULL_FOR_MS, now, received: 0 })).toBe("timeout");
  });
  it("★★ in its first day a connection is due every 30 minutes (older history can take hours); after that, every 6 hours", () => {
    expect(syncDue([{ status: "active", created_at: ago(120), last_synced_at: ago(31) }], now)).toBe(true);
    expect(syncDue([{ status: "active", created_at: ago(120), last_synced_at: ago(20) }], now)).toBe(false);
    expect(syncDue([{ status: "active", created_at: ago(48 * 60), last_synced_at: ago(31) }], now)).toBe(false);
    expect(syncDue([{ status: "active", created_at: ago(48 * 60), last_synced_at: ago(6 * 60) }], now)).toBe(true);
    expect(syncDue([{ status: "active", last_synced_at: ago(31) }], now)).toBe(false);   // no created_at → the old rule
    expect(syncDue([{ status: "needs_reauth", created_at: ago(10) }], now)).toBe(false);
  });
  it("★★★ wired: connecting starts the watcher (not two fixed tries); any sync's arrivals count; a company switch stops it", () => {
    expect(app).toContain("watchFirstPull({ institution: conn.institution_name, extraAccounts: created });");
    expect(app).not.toContain("setTimeout(() => syncBankFeedsRef.current?.({ quiet: true, extraAccounts: created }), 30000);");
    expect(app).toContain("bankReceivedRef.current += Math.max(added, handed);");
    expect(app).toContain("received = bankReceivedRef.current - base;");
    expect(app).toContain("useEffect(() => { firstPullRef.current = null; setBankSyncProgress(null); }, [currentCompany?.id]);");
  });
});

describe("C810 — what the sync shows", () => {
  it("★★★ after connecting: connected ✓, then waiting (with how long it usually takes), then a real count while adding", () => {
    const w = syncProgressView({ first: true, institution: "Chase", stage: "waiting" });
    expect(w.steps.map((s) => s.state)).toEqual(["done", "active", "todo", "todo", "todo"]);
    expect(w.steps[1].label).toBe("Waiting for Chase to send your transactions");
    expect(w.steps[1].note).toMatch(/1–5 minutes/);
    expect(w.bar).toEqual({ pct: null });   // no % while the bank prepares — never a made-up one
    // C814 — the count moves while each batch of charges is worked out, then "adding" has no % (it's one step)
    const b = syncProgressView({ first: true, institution: "Chase", stage: "read", done: 60, total: 142 });
    expect(b.steps.map((s) => s.state)).toEqual(["done", "done", "active", "todo", "todo"]);
    expect(b.steps[2].detail).toBe("60 of 142");
    expect(b.bar).toEqual({ pct: 42 });
    const a = syncProgressView({ first: true, institution: "Chase", stage: "bring", done: 0, total: 0 });
    expect(a.steps.map((s) => s.state)).toEqual(["done", "done", "done", "active", "todo"]);
    expect(a.bar).toEqual({ pct: null });
  });
  it("★★ done says how many came in and that older history may follow; nothing after 10 minutes says so plainly", () => {
    const d = syncProgressView({ first: true, institution: "Chase", stage: "done", received: 142 });
    expect(d.steps.every((s) => s.state === "done")).toBe(true);
    expect(d.final).toEqual({ tone: "ok", title: "Done — 142 transactions in.", note: SYNC_PROGRESS_COPY.doneNote });
    expect(d.bar).toBeNull();
    const t = syncProgressView({ first: true, institution: "Chase", stage: "timeout", received: 0 });
    expect(t.final.title).toBe("Nothing from Chase yet.");
    expect(t.steps[1].state).toBe("waiting");
  });
  it("★★ a Sync now: one line per stage, the bar real only while adding", () => {
    expect(syncProgressView({ first: false, institution: "Chase", stage: "ask" })).toEqual({ kind: "line", line: "Asking Chase for anything new…", bar: { pct: null }, final: null });
    expect(syncProgressView({ first: false, stage: "bring", done: 5, total: 20 }).line).toBe("Adding 5 of 20 to your books…");
    expect(syncProgressView({ first: false, stage: "bring", done: 5, total: 20 }).bar.pct).toBe(25);
    expect(syncProgressView({ first: false, stage: "read", done: 80, total: 297 }).line).toBe("Working out what each charge is — 80 of 297…");
    expect(syncProgressView({ first: false, stage: "read", done: 80, total: 297 }).bar.pct).toBe(27);
    expect(syncProgressView({ first: false, stage: "bring" }).bar).toEqual({ pct: null });
    expect(syncProgressView({ first: false, stage: "sort" }).line).toBe("Final checks…");
    expect(syncProgressView(null)).toBeNull();
  });
  it("★ on screen: the steps, the bar, and Got it at the end", () => {
    const h = renderToStaticMarkup(<SyncProgress progress={{ first: true, institution: "Chase", stage: "read", done: 60, total: 142 }} onDismiss={() => {}} />);
    expect(h).toContain('data-sync-step="read" data-sync-state="active"');
    expect(h).toContain('data-sync-pct="42"');
    expect(h).toContain("60 of 142");
    const d = renderToStaticMarkup(<SyncProgress progress={{ first: true, institution: "Chase", stage: "done", received: 3 }} onDismiss={() => {}} />);
    expect(d).toContain("Done — 3 transactions in.");
    expect(d).toContain("data-sync-dismiss");
    expect(renderToStaticMarkup(<SyncProgress progress={null} />)).toBe("");
  });
});

describe("C814 — the bar moves while the charges are worked out", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("★★★ counted per batch that comes back; the feed passes the count up; the sync shows it as the reading stage", () => {
    expect(app).toContain("read = Math.min(total, read + batch.length); onLines?.(read, total);");
    expect(app).toContain("categorizeBankLines(feed.rawTxns || [], onStage, feed.onLines || null)");
    expect(app).toContain('const onLines = (d) => onProgress?.(base + d, totalLines, d >= size ? "book" : "read");');
    expect(app).toContain('stage(phase === "read" ? { stage: "read", done, total } : { stage: "bring", done: 0, total: 0 })');
  });
});
