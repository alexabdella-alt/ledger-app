// ═════════════════════════════════════════════════════════════════════════════
// ★★★ C823 — NOTHING THE BANK SENDS IS LEFT OUT OF THE BOOKS (operator, 2026-12-01: "we shouldn't be just completely
// removing things so that our completeness is in question").
//
// A bank line Shadow couldn't sort used to wait OUTSIDE the books until the owner answered "What were these for?" —
// so the card or bank balance in the books didn't match the bank (Test Plaid Real: the card read −$2,733.62 in the
// books against $1,721.70 at the bank, 143 charges and 8 payments waiting), and C822 even took 8 entries OFF the books
// to turn them back into questions. Now each waiting line is IN the books at once, against a balance-sheet holding
// account, "Not sorted yet":
//   money out (a charge):  Dr Not sorted yet / Cr the bank or card
//   money in (a payment):  Dr the bank or card / Cr Not sorted yet
// so every account's balance equals the bank's from the moment a line arrives, and nothing unsorted counts as income or
// a cost (taxes don't move). When the owner answers, the real entry goes in and only THEN does the holding entry come
// off — never the other way round (App.jsx `sweepParked`: a holding entry is retired only when no line still waiting
// points at it). Pure here.
// ═════════════════════════════════════════════════════════════════════════════
import { buildJournalEntry } from "./journalEntries.js";

export const UNSORTED_NAME = "Not sorted yet";
export const UNSORTED_KIND = "unsorted";
const UNSORTED_RE = /\b(not sorted yet|unsorted|suspense|uncategori[sz]ed (asset|balance))\b/i;

// The holding account: one already on the chart (by name, in 1xxx), else the first free code from 1999 down to 1990.
export function unsortedAccount(chart = []) {
  const found = (chart || []).find((a) => a && /^1\d{3}$/.test(String(a.code)) && UNSORTED_RE.test(a.name || ""));
  if (found) return { code: String(found.code), name: found.name, create: false };
  const used = new Set((chart || []).map((a) => String(a && a.code)));
  for (let n = 1999; n >= 1990; n--) if (!used.has(String(n))) return { code: String(n), name: UNSORTED_NAME, create: true };
  return null;
}

// One waiting line → its holding entry (signed amount: money in positive).
export function buildUnsortedEntry({ amount, date, description = "", bankCode, unsortedCode } = {}) {
  const a = Math.round(Math.abs(Number(amount) || 0) * 100) / 100;
  if (!a || !bankCode || !unsortedCode || String(bankCode) === String(unsortedCode)) return null;
  const moneyIn = Number(amount) > 0;
  const lines = moneyIn
    ? [{ code: String(bankCode), debit: a, credit: 0 }, { code: String(unsortedCode), debit: 0, credit: a }]
    : [{ code: String(unsortedCode), debit: a, credit: 0 }, { code: String(bankCode), debit: 0, credit: a }];
  return buildJournalEntry({ lines, date, description: `${UNSORTED_NAME}: ${description || "bank transaction"}`.slice(0, 200), source: "bank_statement", meta: { kind: UNSORTED_KIND } });
}

export const isUnsortedEntry = (e) => !!(e && e.import_metadata && e.import_metadata.kind === UNSORTED_KIND);

// The holding entries to retire: those no line still WAITING points at (the line was answered and now points at its
// real entry, or was settled some other way). → entry ids.
export function staleParked({ parkedIds = [], links = [] } = {}) {
  const live = new Set((links || []).filter((l) => l && l.status === "excepted" && l.journal_entry_id).map((l) => String(l.journal_entry_id)));
  return [...new Set((parkedIds || []).map(String))].filter((id) => !live.has(id));
}

// What is waiting, by direction — said separately so it's clear what is coming from where.
export function unsortedSplit(lines = []) {
  let paymentsIn = 0, chargesOut = 0, nIn = 0, nOut = 0;
  for (const l of lines || []) {
    const a = Number(l && l.amount) || 0;
    if (a > 0) { paymentsIn += a; nIn += 1; } else if (a < 0) { chargesOut += -a; nOut += 1; }
  }
  const r = (n) => Math.round(n * 100) / 100;
  return { paymentsIn: r(paymentsIn), chargesOut: r(chargesOut), nIn, nOut };
}
