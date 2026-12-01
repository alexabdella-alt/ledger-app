// ═════════════════════════════════════════════════════════════════════════════
// C596 — A QUICKBOOKS IMPORT RESPECTS THE START DATE. Review finding F4.
//
// CLAUDE.md §12: "No transaction may be dated before the cutoff; pre-cutoff activity is
// represented solely by opening balances." Every other door enforces it (`persistJournalEntry`
// refuses, bank imports skip). The QuickBooks import inserted every row it read, so a full
// history exported from QuickBooks landed on top of starting balances that already summed
// that history up — income, expenses and cash counted twice, and the next attempt to post
// starting balances was blocked by the very rows it had let in.
//
// Rows dated before the start date are set aside, counted, and said — never silently dropped.
// No start date (a legacy company) → nothing is set aside, matching the warn-only rule there.
// ═════════════════════════════════════════════════════════════════════════════
import { isBeforeCutoff } from "./openingBalances.js";
import { daysBetween, TOLD_MATCH_BEFORE_DAYS, TOLD_MATCH_AFTER_DAYS } from "./toldPurchase.js";

export function splitQboRowsAtCutoff(rows = [], cutoffDate = null) {
  const keep = [], before = [];
  for (const r of rows || []) (isBeforeCutoff(r && r.date, cutoffDate) ? before : keep).push(r);
  return { keep, before };
}

export function qboBeforeCutoffCopy(count, cutoffDate) {
  const n = Number(count) || 0;
  if (!n || !cutoffDate) return null;
  return `${n.toLocaleString("en-US")} row${n === 1 ? " is" : "s are"} dated before your start date (${cutoffDate}) and won't be imported — that history is already in your starting balances, so importing ${n === 1 ? "it" : "them"} would count it twice.`;
}

// ═════════════════════════════════════════════════════════════════════════════
// ★★ C818 — A QUICKBOOKS IMPORT AFTER A BANK CONNECTION DOESN'T BOOK THE BANK'S MONEY TWICE (operator, 2026-12-01: "Imagine
// a situation where the user syncs their QBO history and then does a bank sync. There are going to be so many
// duplicates"). The importer's own duplicate check matches on the VENDOR's name, and a bank's names ("UBER *TRIP") are
// not QuickBooks' ("Uber") — so it caught almost nothing. Now each QuickBooks row is matched against the bank's money
// by amount to the cent, direction and date within a few days (QuickBooks dates the purchase; the bank, when it
// posts): a row the bank already booked is skipped; a row matching a bank line still waiting on "What were these for?"
// IS imported (QuickBooks knows what it was) and settles that question. Each bank entry/line is matched once, the
// closest date first. Pure.
// ═════════════════════════════════════════════════════════════════════════════

const BANK_SOURCES = new Set(["bank_statement", "bank_import", "bank_feed"]);
const cents = (n) => Math.round(Math.abs(Number(n) || 0) * 100);
// → Map(row index → { kind: "entry" | "line", id })
export function qboBankOverlap(rows = [], { entries = [], heldLines = [] } = {}) {
  const byKey = new Map();
  const add = (c) => { const k = `${c.cents}|${c.dir}`; if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(c); };
  const seenEntry = new Set();
  for (const e of entries || []) {
    if (!e || e.deleted_at || e.status === "voided" || e.status === "deleted") continue;
    if (!(e.bank_account_id || BANK_SOURCES.has(String(e.source || "")))) continue;
    if (e.import_metadata && e.import_metadata.kind === "unsorted") continue;   // C823 — "Not sorted yet" is a question still open: its line is matched instead
    const id = String(e.db_entry_id ?? e.id);
    if (seenEntry.has(id) || String(e.id).includes("_")) continue;   // one row per entry
    seenEntry.add(id);
    add({ kind: "entry", id, date: e.date, cents: cents(e.amount), dir: e.debit_credit === "credit" ? "in" : "out" });
  }
  for (const l of heldLines || []) {
    if (!l || l.kind !== "line" || !Number(l.amount)) continue;
    add({ kind: "line", id: String(l.id), date: l.date, cents: cents(l.amount), dir: Number(l.amount) < 0 ? "out" : "in" });
  }
  const pairs = [];
  (rows || []).forEach((r, ri) => {
    const a = Number(r && r.amount) || 0;
    if (!a) return;
    const list = byKey.get(`${cents(a)}|${a >= 0 ? "out" : "in"}`) || [];
    list.forEach((c, ci) => {
      const gap = daysBetween(r.date, c.date);   // the bank posts on or after the purchase, usually
      if (gap == null || gap < -TOLD_MATCH_BEFORE_DAYS || gap > TOLD_MATCH_AFTER_DAYS) return;
      pairs.push({ ri, c, gap: Math.abs(gap) });
    });
  });
  pairs.sort((x, y) => x.gap - y.gap || x.ri - y.ri);
  const out = new Map(), taken = new Set();
  for (const p of pairs) {
    const ck = `${p.c.kind}:${p.c.id}`;
    if (out.has(p.ri) || taken.has(ck)) continue;
    out.set(p.ri, { kind: p.c.kind, id: p.c.id });
    taken.add(ck);
  }
  return out;
}
