// ★ C785 — "What were these for?": the owner answers the bank lines the app couldn't categorise
// first (grouped by vendor, best guess picked); what they leave goes to our team after a week.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { ownerLineGroups, categoryChoices, ownerLinePlan, PERSONAL_CHOICE, LEAVE_CHOICE, ASK_TEAM_CHOICE, ASKED_TEAM_REASON, OWNER_LINES_COPY } from "../src/lib/bankLineSort.js";
import { statementExceptionCopy } from "../src/lib/workbench.js";
import { renderViewHtml } from "./helpers/renderView.jsx";
import OwnerBankLines from "../src/components/OwnerBankLines.jsx";

const NOW = Date.parse("2026-11-29T12:00:00Z");
const CHART = [
  { code: "4000", name: "Sales" }, { code: "4400", name: "Other Income" }, { code: "3300", name: "Owner's Draw" },
  { code: "6400", name: "Travel & Entertainment" }, { code: "6600", name: "Office Supplies" }, { code: "6800", name: "Professional Services" }, { code: "7150", name: "Uncategorized" },
];
let n = 0;
const line = (vendor, amount, date, extra = {}) => ({ kind: "line", id: `sxl_${++n}`, statement_id: "st1", bank_account_id: "ba1", vendor, description: vendor, amount, date, reason: "low_confidence", ai_gl_code: "6400", created_at: "2026-11-29T04:42:00Z", ...extra });
const EXC = [
  line("McDonald's", -12, "2026-06-10"), line("McDonald's", -12, "2026-07-10"), line("MCDONALD'S #123", -12, "2026-08-09"),
  line("SparkFun Electronics", -89.4, "2026-11-06", { ai_gl_code: "6600" }),
  line("Madison Bicycle Shop", -500, "2026-11-19", { ai_gl_code: "7150" }),                 // the "couldn't tell" bucket is never a guess
  line("United Airlines", 500, "2026-11-08", { ai_gl_code: "4400" }),                      // money in
  line("Tectra Inc", -500, "2026-11-20", { reason: "unmatched_payment" }),                 // couldn't MATCH — never the owner's (C641)
  line("Old Vendor", -5, "2026-11-01", { created_at: "2026-10-01T00:00:00Z", ai_gl_code: null }),            // asked two months ago — STILL the owner's (C786)
  line("Asked Co", -7, "2026-11-02", { reason: "asked_team" }),                             // the owner asked our team — off their list
  { kind: "statement", id: "s_x", reason: "balance" },
];

describe("C785 — who is asked, and how it's grouped", () => {
  it("★★★ only lines the app couldn't CATEGORISE — however long ago (C786) — grouped by vendor + direction; newest first", () => {
    const g = ownerLineGroups(EXC, { now: NOW, chart: CHART });
    expect(g.map((x) => [x.vendor, x.count, x.total, x.moneyIn])).toEqual([
      ["Madison Bicycle Shop", 1, 500, false], ["United Airlines", 1, 500, true], ["SparkFun Electronics", 1, 89.4, false], ["Old Vendor", 1, 5, false], ["McDonald's", 3, 36, false],
    ]);
    expect(g.find((x) => x.vendor === "McDonald's")).toMatchObject({ first: "2026-06-10", last: "2026-08-09", guess: "6400" });
  });
  it("★★ the best guess: the category most lines share, of the right kind — never the 'couldn't tell' bucket", () => {
    const g = ownerLineGroups(EXC, { now: NOW, chart: CHART });
    expect(g.find((x) => x.vendor === "SparkFun Electronics").guess).toBe("6600");
    expect(g.find((x) => x.vendor === "United Airlines").guess).toBe("4400");
    expect(g.find((x) => x.vendor === "Madison Bicycle Shop").guess).toBeNull();
    expect(ownerLineGroups([line("X", -5, "2026-11-01", { ai_gl_code: "4400" })], { now: NOW, chart: CHART })[0].guess).toBeNull();   // income code on money out
  });
  it("★★★ C786 — the owner ALWAYS answers: no hand-off by age; only 'ask our team' takes a line off their list", () => {
    const g = ownerLineGroups(EXC, { now: NOW, chart: CHART });
    expect(g.some((x) => x.vendor === "Old Vendor")).toBe(true);
    expect(g.some((x) => x.vendor === "Asked Co")).toBe(false);
    expect(statementExceptionCopy(ASKED_TEAM_REASON)).toBe("The owner wasn't sure what this was and asked our team to sort it out.");
  });
  it("★ choices: spending categories for money out, income for money in", () => {
    expect(categoryChoices(CHART, false).map((c) => c.code)).toEqual(["6400", "6600", "6800", "7150"]);
    expect(categoryChoices(CHART, true).map((c) => c.code)).toEqual(["4000", "4400"]);
  });
});

describe("C785 — what saving writes", () => {
  const groups = ownerLineGroups(EXC, { now: NOW, chart: CHART });
  const draw = { code: "3300", name: "Owner's Draw" };
  const key = (v) => groups.find((g) => g.vendor === v).key;
  it("★★★ untouched groups take the best guess; one with no guess (and nothing chosen) stays the owner's", () => {
    const p = ownerLinePlan(groups, {}, { chart: CHART, drawAccount: draw });
    expect(p.book.map((b) => [b.group.vendor, b.gl_code])).toEqual([["United Airlines", "4400"], ["SparkFun Electronics", "6600"], ["McDonald's", "6400"], ["McDonald's", "6400"], ["McDonald's", "6400"]]);
    expect(p.left).toBe(2);   // Madison (no guess) and Old Vendor (no guess) — still waiting for the owner
    expect(p.askTeam).toEqual([]);
    expect(p.rules).toEqual([
      { vendor: "United Airlines", gl_code: "4400", gl_name: "Other Income" }, { vendor: "SparkFun Electronics", gl_code: "6600", gl_name: "Office Supplies" }, { vendor: "McDonald's", gl_code: "6400", gl_name: "Travel & Entertainment" },
    ]);
  });
  it("★★★ personal → Owner's Draw (money out only); 'leave it' → our team; a changed answer wins", () => {
    const p = ownerLinePlan(groups, { [key("McDonald's")]: PERSONAL_CHOICE, [key("SparkFun Electronics")]: LEAVE_CHOICE, [key("Madison Bicycle Shop")]: "6800", [key("United Airlines")]: PERSONAL_CHOICE }, { chart: CHART, drawAccount: draw });
    expect(p.book.filter((b) => b.group.vendor === "McDonald's").map((b) => b.gl_code)).toEqual(["3300", "3300", "3300"]);
    expect(p.book.find((b) => b.group.vendor === "Madison Bicycle Shop").gl_code).toBe("6800");
    expect(p.book.some((b) => b.group.vendor === "SparkFun Electronics")).toBe(false);
    expect(p.book.some((b) => b.group.vendor === "United Airlines")).toBe(false);   // money IN can't be "money I took out"
    expect(p.left).toBe(3);
    expect(ownerLinePlan(groups, { [key("McDonald's")]: PERSONAL_CHOICE }, { chart: CHART, drawAccount: null }).book.some((b) => b.group.vendor === "McDonald's")).toBe(false);
  });
  it("★★★ 'Not sure — ask our team' sends that vendor's lines to the team — nothing booked, no rule", () => {
    const p = ownerLinePlan(groups, { [key("McDonald's")]: ASK_TEAM_CHOICE }, { chart: CHART, drawAccount: draw });
    expect(p.askTeam.map((l) => l.vendor)).toEqual(["McDonald's", "McDonald's", "MCDONALD'S #123"]);
    expect(p.book.some((b) => b.group.vendor === "McDonald's")).toBe(false);
    expect(p.rules.some((r) => r.vendor === "McDonald's")).toBe(false);
  });
  it("★ the words", () => {
    expect(OWNER_LINES_COPY.title(6)).toBe("What were these for?");
    expect(OWNER_LINES_COPY.save(5)).toBe("Save — add 5 to your books");
    expect(OWNER_LINES_COPY.save(5, 2)).toBe("Save — add 5, ask our team about 2");
    expect(OWNER_LINES_COPY.save(0, 2)).toBe("Ask our team about 2");
    expect(OWNER_LINES_COPY.done(5, 2, 1)).toBe("Added 5 to your books · asked our team about 2 · 1 still waiting for your answer. We'll remember these.");
    expect(OWNER_LINES_COPY.done(0, 2, 0)).toBe("asked our team about 2.");
  });
});

describe("C785 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("★★★ each answered line books against the account it came from, links its statement line, and the vendor gets a rule; the batch reloads once", () => {
    const i = app.indexOf("const answerBankLines = async");
    const block = app.slice(i, app.indexOf("const linkStatementLinesAfterBooking", i));
    expect(block).toContain("const jeId = await bookToDb(inv);");
    expect(block).toContain("secondary_gl_code: offset");
    expect(block).toContain("await settleStatementLine({ statementId: b.line.statement_id, lineId, accountId: acct ? acct.id : null, accountCode: offset, jeId, reload: false });");
    expect(block).toContain("await persistChatRule(r);");
    expect(block.indexOf("await loadStatementExceptions(currentCompany.id);")).toBeGreaterThan(block.indexOf("for (const r of plan.rules)"));
    expect(block).toContain('getAccountByRole?.("owners_draw")');
  });
  it("★★ the owner's sentence after a sync names their quick answers (owner first), and the loader carries the guess and when it was asked", () => {
    expect(app).toContain("hasAccountant: false, answerable: pipelineAnswerable");
    expect(app).toContain('.select("id, statement_id, line_date, description, vendor, amount, exception_reason, ai_gl_code, created_at")');
  });
  it("★★ Home shows the list before receipts; Review folds the owner's lines into one line and shows only what they asked about", () => {
    expect(readFileSync("src/components/views/DashboardView.jsx", "utf8")).toContain("<OwnerBankLines />");
    const rv = readFileSync("src/components/views/ReviewView.jsx", "utf8");
    expect(rv).toContain("buildReviewQueue({ droppedDocs: dropped, flaggedTxns: flagged, unknownDocs, accuracyFlags, anomalies, statementExceptions: teamExceptions });");
    expect(rv).toContain("OWNER_LINES_COPY.waitingSummary(ownersLines.length)");
    expect(OWNER_LINES_COPY.waitingSummary(54)).toBe("54 bank lines are waiting on the owner's answer — nothing for you unless they ask.");
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toContain('patch: { exception_reason: ASKED_TEAM_REASON }, label: "bank_lines_ask_team"');
  });
});

describe("C785 — the list on Home", () => {
  const recent = new Date(Date.now() - 3600000).toISOString();
  const exc = [line("McDonald's", -12, "2026-11-10", { created_at: recent }), line("McDonald's", -12, "2026-10-10", { created_at: recent }), line("Madison Bicycle Shop", -500, "2026-11-19", { ai_gl_code: "7150", created_at: recent })];
  const ctx = { statementExceptions: exc, CHART_OF_ACCOUNTS: CHART, getAccountByRole: (r) => (r === "owners_draw" ? { code: "3300", name: "Owner's Draw" } : null), answerBankLines: () => {}, isViewer: false, navSeat: { isReviewerSeat: false } };
  it("★★★ one row per vendor, the guess picked, 'personal' offered, one Save naming what it adds", () => {
    const h = renderViewHtml(OwnerBankLines, ctx).replace(/&#x27;/g, "'").replace(/<!-- -->/g, "");
    expect(h).toContain("What were these for?");
    expect((h.match(/data-owner-line-group=/g) || []).length).toBe(2);
    expect(h).toContain("2 times");
    expect(h).toMatch(/<option value="6400" selected="">Travel &amp; Entertainment<\/option>/);
    expect(h).toContain("Personal (money I took out)");
    expect(h).toContain("Save — add 2 to your books");
    expect(h).toContain("Not sure — ask our team");
    expect(h).toContain("your answer is what we need");
  });
  it("★★ nothing on the accountant's seat, for a view-only teammate, or with nothing to ask", () => {
    expect(renderViewHtml(OwnerBankLines, { ...ctx, navSeat: { isReviewerSeat: true } })).toBe("");
    expect(renderViewHtml(OwnerBankLines, { ...ctx, isViewer: true })).toBe("");
    expect(renderViewHtml(OwnerBankLines, { ...ctx, statementExceptions: [] })).toBe("");
  });
});
