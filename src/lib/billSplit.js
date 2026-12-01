// ═════════════════════════════════════════════════════════════════════════════
// ★★ C819 — A BILL THAT IS PART BUSINESS, PART PERSONAL (operator, 2026-12-01: "build the bill split thing next" — the
// proposal: "Phone, internet and car are genuinely both. An answer like '60% business' would be remembered for that
// vendor, so it splits itself every month").
//
// One charge, one entry, three lines: the business share to its category (a business cost), the rest to Owner's Draw
// (money the owner took out — never a cost), and the whole amount out of the bank or card. The owner says it once —
// a "Part business, part personal" choice, or in words ("60% business", "half for work") — and it is kept on the
// vendor's rule (vendor_rules.business_pct, migration 109), so the next bill from them splits by itself.
// Pure: the entry's lines, reading the owner's words, and the words we say back.
// ═════════════════════════════════════════════════════════════════════════════
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// A business share we can use: a whole or half percent strictly between 0 and 100 (100 is the whole charge, 0 is personal).
export function cleanPct(p) {
  const n = Math.round(Number(p) * 2) / 2;
  return Number.isFinite(n) && n > 0 && n < 100 ? n : null;
}
export const businessShare = (amount, pct) => r2((Math.abs(Number(amount) || 0) * Number(pct)) / 100);

// → { lines:[{code, debit, credit}], business, personal, balanced } | null (no usable split, or money IN — a deposit
// isn't split this way). The business share is rounded to the cent; the personal share is the rest, so the parts
// always add up to the charge exactly.
export function buildBusinessSplitEntry({ amount, pct, expenseCode, drawCode, offsetCode } = {}) {
  const p = cleanPct(pct), amt = r2(Math.abs(Number(amount) || 0));
  if (!p || !amt || !expenseCode || !drawCode || !offsetCode) return null;
  const business = businessShare(amt, p), personal = r2(amt - business);
  if (business <= 0 || personal <= 0) return null;
  const lines = [
    { code: String(expenseCode), debit: business, credit: 0 },
    { code: String(drawCode), debit: personal, credit: 0 },
    { code: String(offsetCode), debit: 0, credit: amt },
  ];
  const dr = r2(lines.reduce((s, l) => s + l.debit, 0)), cr = r2(lines.reduce((s, l) => s + l.credit, 0));
  return { lines, business, personal, balanced: dr === cr };
}

// The owner's words → the business percentage, or null. "60% business", "60 percent for work", "half business",
// "a third personal" (→ the rest is business), "40% personal".
const WORD_PCT = { half: 50, "a half": 50, "a third": 33.5, third: 33.5, "a quarter": 25, quarter: 25, "three quarters": 75, "two thirds": 66.5 };
export function readSplitPct(text = "") {
  const t = String(text || "").toLowerCase();
  if (!/\b(business|work|personal|me|myself|private|home)\b/.test(t)) return null;
  const personalSide = /\b(personal|me|myself|private|home)\b/.test(t) && !/\b(business|work)\b/.test(t);
  let pct = null;
  const m = /(\d{1,2}(?:\.\d)?)\s*(%|percent|per cent)/.exec(t);
  if (m) pct = Number(m[1]);
  else { const w = Object.keys(WORD_PCT).sort((a, b) => b.length - a.length).find((k) => new RegExp(`\\b${k}\\b`).test(t)); if (w) pct = WORD_PCT[w]; }
  if (pct == null) return null;
  return cleanPct(personalSide ? 100 - pct : pct);
}

export const SPLIT_COPY = {
  chip: "Part business, part personal",
  ask: "How much of it was for the business?",
  forWhat: "The business part was for",
  save: (p) => `Save — ${p}% business`,
  presets: [25, 50, 75],
  done: (p, n) => `Split ${n === 1 ? "it" : `all ${n}`}: ${p}% business, the rest as money you took out. Future bills from them split the same way.`,
  saving: "Splitting…",
  ruleLabel: (p) => `${p}% business`,
  memo: (p) => `${p}% business · ${100 - p}% personal`,
};
