// ★★ C816 — "See all 36": a grouped question opens its payments; an answer can cover only the ticked ones.
// ★★ C817 — "Bring in transactions from…": before the first connection, how far back the books start.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { groupLines, groupSubset, bankLineQuestion, GROUP_DETAIL_COPY } from "../src/lib/bankLineChat.js";
import { fromChoices, daysToRequest, storedFrom, keepFrom, bankOpeningRepairPlan } from "../src/lib/bankFeed.js";
import { daysRequestedFrom, linkTokenBody } from "../supabase/functions/_shared/bankFeedCore.js";

const L = (id, date, amount, description) => ({ id, date, amount, description, vendor: "Uber" });
const g = { key: "uber|out|a1", vendor: "Uber", moneyIn: false, lines: [L("1", "2026-06-03", -12.5, "UBER *TRIP AUSTIN TX"), L("2", "2026-10-20", -30, "UBER *TRIP DALLAS TX"), L("3", "2026-08-01", -7.14, "UBER *EATS")], count: 3, total: 49.64, first: "2026-06-03", last: "2026-10-20" };

describe("C816 — the payments behind a grouped question", () => {
  it("★★ the list: newest first, each with its date, amount and the bank's own words", () => {
    expect(groupLines(g)).toEqual([
      { id: "2", date: "2026-10-20", when: "Oct 20", amount: 30, words: "UBER *TRIP DALLAS TX" },
      { id: "3", date: "2026-08-01", when: "Aug 1", amount: 7.14, words: "UBER *EATS" },
      { id: "1", date: "2026-06-03", when: "Jun 3", amount: 12.5, words: "UBER *TRIP AUSTIN TX" },
    ]);
  });
  it("★★★ the ticked ones as a group of their own — same key (filed the same way), its own count, total and span", () => {
    const s = groupSubset(g, ["1", "2"]);
    expect(s).toMatchObject({ key: g.key, count: 2, total: 42.5, first: "2026-06-03", last: "2026-10-20" });
    expect(s.lines.map((l) => l.id)).toEqual(["1", "2"]);
    expect(bankLineQuestion(s)).toBe("What were the 2 payments to Uber ($42.50, Jun – Oct) for?");
    expect(groupSubset(g, null)).toBe(g);
    expect(groupSubset(g, ["1", "2", "3"])).toBe(g);   // all ticked = the whole group
    expect(groupSubset(g, [])).toBe(g);                // nothing ticked: no answer is sent (the card blocks it)
    expect(GROUP_DETAIL_COPY.seeAll(36)).toBe("See all 36 →");
  });
  const src = readFileSync("src/components/OwnerBankLines.jsx", "utf8");
  it("★★★ wired: a part answer files only those, keeps the card for the rest, and puts them back if the save fails", () => {
    expect(src).toContain("if (ids && ids.length && ids.length < (it.g.count || 0)) return answerBankPart(it, result, said, ids);");
    expect(src).toContain("try { r = await settleBankLineGroup(sub, result, said); } catch { r = null; }");
    expect(src).toContain("setAnsweredIds((prev) => { const n = new Set(prev); for (const id of idSet) n.delete(id); return n; });");
    expect(src).toContain("ownerLineGroups((statementExceptions || []).filter((e) => !answeredIds.has(String(e.id))), { chart, cardIds:");   // C822 — and which accounts are cards
    expect(src).toContain("try { result = await interpret(scope, next); } catch { result = { kind: \"error\" }; }");   // typed words read for the ticked ones
    expect(src).toContain("React.useEffect(() => { setUnticked(new Set()); }, [g.count]);");
  });
});

describe("C817 — bring in transactions from…", () => {
  it("★★★ only what the bank-feed service can reach: 6 months before the redeploy, the start of the year after", () => {
    expect(fromChoices("2026-12-01", 180).map((c) => [c.key, c.from])).toEqual([["m6", "2026-07-01"], ["m3", "2026-10-01"], ["all", "2026-06-04"], ["month", "2026-12-01"]]);
    expect(fromChoices("2026-12-01", 730).map((c) => [c.key, c.from])).toEqual([["year", "2026-01-01"], ["m6", "2026-07-01"], ["m3", "2026-10-01"], ["all", "2024-12-01"], ["month", "2026-12-01"]]);
    expect(fromChoices("2026-03-15", 180).map((c) => c.key)).toEqual(["year", "m6", "all", "month", "today"]);   // in March "the last 3 months" IS the start of the year — said once
    expect(fromChoices("2026-12-01", 730)[0].label).toBe("The start of 2026 — from Jan 1, 2026");
    expect(fromChoices("", 180)).toEqual([]);
  });
  it("★★ how much history to ask for: back to the date plus a week, within the limit", () => {
    expect(daysToRequest("2026-01-01", "2026-12-01", 730)).toBe(341);
    expect(daysToRequest("2026-01-01", "2026-12-01", 180)).toBe(180);
    expect(daysToRequest("2026-11-25", "2026-12-01", 730)).toBe(30);
    expect(daysRequestedFrom(341)).toBe(341);
    expect(daysRequestedFrom(9999)).toBe(730);
    expect(daysRequestedFrom("nope")).toBe(180);
    expect(linkTokenBody({ clientUserId: "u", daysRequested: 341 }).transactions).toEqual({ days_requested: 341 });
  });
  it("★★ kept across the bank's own sign-in page — for this company, within the hour", () => {
    const now = Date.parse("2026-12-01T12:00:00Z");
    expect(storedFrom(keepFrom("co1", "2026-01-01", now - 60000), "co1", now)).toBe("2026-01-01");
    expect(storedFrom(keepFrom("co1", "2026-01-01", now - 2 * 3600000), "co1", now)).toBeNull();
    expect(storedFrom(keepFrom("co2", "2026-01-01", now), "co1", now)).toBeNull();
    expect(storedFrom("junk", "co1", now)).toBeNull();
  });
  it("★★★ C811's repair never moves a start date the owner chose", () => {
    const conn = { id: "c1", status: "active", accounts: [{ feed_account_id: "b", kind: "credit_card", bank_account_id: "ba2", current: 100 }] };
    const base = { connections: [conn], skipped: [{ id: "1", connection_id: "c1", feed_account_id: "b", date: "2026-06-04", amount: -5, status: "skipped" }], bankAccounts: [{ id: "ba2", gl_code: "2200" }], cutoffDate: "2026-07-01", bankSetCutoff: "2026-07-01", entries: [] };
    expect(bankOpeningRepairPlan(base)).not.toBeNull();
    expect(bankOpeningRepairPlan({ ...base, ownerChoseCutoff: "2026-07-01" })).toBeNull();
  });
  it("★★★ wired: chosen only while the books have no start date; it becomes the start date when the connection lands", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toContain("const fromDate = from || null;");   // C818 — any company; it becomes the start date only when there is none
    expect(app).toContain('callBankFeed("link_token", fromDate ? { daysRequested: daysToRequest(fromDate, todayLocal(), bankFeedMaxDays) } : {})');
    expect(app).toContain('if (fromDate && !cutoffDate && !openingPosted && (await saveCutoffDate(fromDate))) logAudit("bank_from_chosen"');
    expect(app).toContain('ownerChoseCutoff: chose?.[0]?.after_state?.cutoff || null');
    expect(readFileSync("src/components/HomeBankSync.jsx", "utf8")).toContain("connectBank({ from: picked ? picked.from : null })");
    expect(readFileSync("supabase/functions/bank-feed/index.ts", "utf8")).toContain("maxDays: MAX_DAYS_REQUESTED");
  });
});
