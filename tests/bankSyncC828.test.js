// ★★ C828 — the bank sync reads everything new or nothing, and a failed save stops it before it moves its place.
// (Live check 2026-12-02: two holes — a failed save of a changed/withdrawn line was ignored and the place still moved
// on; and when Plaid's "start again" restarts ran out, the place from the middle of a broken read was saved.)
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { pullSyncPages, mustWrite, syncFailureNote, SYNC_RESTARTS_EXHAUSTED } from "../supabase/functions/_shared/bankFeedCore.js";

const RESTART = Object.assign(new Error("mutation"), { restart: true });
const isRestart = (e) => !!(e && e.restart);
// A fake bank: `script` is a list of runs; each run is a list of pages or RESTART.
const fakeBank = (script) => {
  const calls = []; let run = 0, i = 0;
  const fetchPage = async (cursor) => {
    calls.push(cursor);
    const step = script[run][i];
    if (step === RESTART) { run++; i = 0; throw RESTART; }
    i++; return step;
  };
  return { fetchPage, calls };
};
const page = (n, more, extra = {}) => ({ added: [{ transaction_id: `t${n}` }], next_cursor: `c${n}`, has_more: more, ...extra });

describe("C828 — read everything new, or nothing", () => {
  it("★★ a clean read returns every page and the LAST place", async () => {
    const { fetchPage, calls } = fakeBank([[page(1, true), page(2, true), page(3, false, { accounts: [{ id: "a" }] })]]);
    const r = await pullSyncPages(fetchPage, "c0", { isRestart });
    expect(r.pages.map((p) => p.next_cursor)).toEqual(["c1", "c2", "c3"]);
    expect(r.cursor).toBe("c3");
    expect(r.accounts).toEqual([{ id: "a" }]);
    expect(calls).toEqual(["c0", "c1", "c2"]);
  });
  it("★★★ a 'start again' throws the broken read away and starts from the SAVED place — no stale pages kept", async () => {
    const { fetchPage, calls } = fakeBank([[page(1, true), RESTART], [page(7, true), page(8, false)]]);
    const r = await pullSyncPages(fetchPage, "c0", { isRestart });
    expect(r.pages.map((p) => p.next_cursor)).toEqual(["c7", "c8"]);
    expect(r.cursor).toBe("c8");
    expect(calls).toEqual(["c0", "c1", "c0", "c7"]);
  });
  it("★★★ when the restarts run out it THROWS — the caller never gets a place from the middle of a broken read", async () => {
    const { fetchPage } = fakeBank([[page(1, true), RESTART], [RESTART], [page(2, true), RESTART], [page(9, false)]]);
    await expect(pullSyncPages(fetchPage, "c0", { isRestart, attempts: 3 })).rejects.toThrow(SYNC_RESTARTS_EXHAUSTED);
  });
  it("★★ any other error is passed straight up, not retried", async () => {
    let n = 0;
    const boom = new Error("ITEM_LOGIN_REQUIRED");
    await expect(pullSyncPages(async () => { n++; throw boom; }, "c0", { isRestart })).rejects.toBe(boom);
    expect(n).toBe(1);
  });
  it("★ the page cap returns a complete stretch (each page's place is a valid point to resume from)", async () => {
    const { fetchPage } = fakeBank([[page(1, true), page(2, true), page(3, true)]]);
    const r = await pullSyncPages(fetchPage, undefined, { isRestart, maxPages: 2 });
    expect(r.cursor).toBe("c2");
    expect(r.pages).toHaveLength(2);
  });
});

describe("C828 — a failed save stops the sync", () => {
  it("★★★ Supabase's { error } becomes a throw; a good answer passes through", () => {
    expect(() => mustWrite({ error: { message: "permission denied" } }, "change a line")).toThrow("change a line: permission denied");
    expect(mustWrite({ data: [1], error: null }, "x")).toEqual({ data: [1], error: null });
    expect(mustWrite({ count: 2, error: null }, "x").count).toBe(2);
  });
  it("★ the connection's note is a sentence, never raw database text", () => {
    expect(syncFailureNote(new Error(SYNC_RESTARTS_EXHAUSTED))).toMatch(/updating while we read it/);
    const other = syncFailureNote(new Error("change a line: duplicate key value violates unique constraint"));
    expect(other).toMatch(/Nothing was lost/);
    expect(other).not.toMatch(/duplicate|constraint/);
  });
});

describe("C828 — wired into bank-feed", () => {
  const src = readFileSync("supabase/functions/bank-feed/index.ts", "utf8");
  const sync = src.slice(src.indexOf('if (action === "sync")'), src.indexOf('if (action === "reconnected")'));
  it("★★★ every write in the sync is checked — no bare await on a bank_feed_lines / secrets / connections write before the catch", () => {
    const tryPart = sync.slice(0, sync.indexOf("} catch (e)"));
    const writes = tryPart.match(/admin\.from\("(bank_feed_lines|bank_connection_secrets|bank_connections)"\)\.(update|upsert|insert)/g) || [];
    expect(writes.length).toBe(5);   // add, change, withdraw, save place, save balances
    const checked = tryPart.match(/mustWrite\(await admin\.from\("(bank_feed_lines|bank_connection_secrets|bank_connections)"\)\.(update|upsert|insert|select)/g) || [];
    expect(checked.length).toBe(6);   // five writes + the count of withdrawn lines
  });
  it("★★★ the place is saved only AFTER every line write", () => {
    const save = sync.indexOf('"save place"');
    for (const w of ['"add lines"', '"change a line"', '"withdraw lines"']) expect(sync.indexOf(w)).toBeGreaterThan(0), expect(sync.indexOf(w)).toBeLessThan(save);
  });
  it("★★ the read goes through pullSyncPages (the old fall-through loop is gone)", () => {
    expect(sync).toContain("await pullSyncPages(");
    expect(sync).not.toMatch(/for \(let attempt/);
    expect(sync).toContain("syncFailureNote(e)");
  });
});
