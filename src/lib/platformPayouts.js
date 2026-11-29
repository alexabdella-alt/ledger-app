// ═════════════════════════════════════════════════════════════════════════════
// ★★ C804 — PLATFORM PAYOUTS ARE PAID NET OF FEES (operator, 2026-11-29: "yes build 2-7 and then do the payouts").
//
// Stripe, PayPal, Square, Shopify, Etsy, Patreon, Gumroad, Upwork… keep their fees before paying the business, so
// the bank only ever shows the smaller deposit — and the books record that as the sale. Two things are then wrong:
// the business's income is lower than what the platform reports to the IRS (the 1099-K shows the full amount),
// and the fees — a real business expense — never appear. Profit is right; both lines are wrong, and a 1099-K that
// doesn't match the books is exactly what draws an IRS letter.
//
// The fix is one entry per platform per year: fees (an expense) up, income up by the same amount — the books then
// show what the platform says was earned, and what it kept. The figure comes from the platform itself: the total
// before fees on its dashboard or 1099-K (typed), or its payout report (uploaded — a CSV with gross / fee / net
// columns, read here without AI). Platforms that pay a SHARE (YouTube/AdSense, TikTok, Twitch, Meta) charge no fee
// to add back — what they pay is what was earned — so they aren't listed.
//
// ★ The entry posts through a clearing account (Dr fees · Cr clearing · Dr clearing · Cr income — the clearing nets
// to zero) so it is ONE atomic entry whose fee and income lines each land where the P&L reads them: a two-line
// entry with two P&L legs would put only one of them on the row the income/expense totals read (ledger.js). Pure.
// ═════════════════════════════════════════════════════════════════════════════
import { fmtMoney, todayLocal } from "./format.js";
import { buildJournalEntry } from "./journalEntries.js";

export const FEE_PLATFORMS = [
  { key: "stripe", name: "Stripe", re: /\bstripe\b/i },
  { key: "paypal", name: "PayPal", re: /\bpaypal\b/i },
  { key: "square", name: "Square", re: /\bsquare( inc)?\b|\bsq ?\*|\bsquareup\b/i },
  { key: "shopify", name: "Shopify", re: /\bshopify\b/i },
  { key: "etsy", name: "Etsy", re: /\betsy\b/i },
  { key: "amazon", name: "Amazon", re: /\bamazon (payments|seller|marketplace)\b|\bamzn (seller|pmts)\b/i },
  { key: "ebay", name: "eBay", re: /\bebay\b/i },
  { key: "patreon", name: "Patreon", re: /\bpatreon\b/i },
  { key: "gumroad", name: "Gumroad", re: /\bgumroad\b/i },
  { key: "kajabi", name: "Kajabi", re: /\bkajabi\b/i },
  { key: "teachable", name: "Teachable", re: /\bteachable\b/i },
  { key: "podia", name: "Podia", re: /\bpodia\b/i },
  { key: "thinkific", name: "Thinkific", re: /\bthinkific\b/i },
  { key: "substack", name: "Substack", re: /\bsubstack\b/i },
  { key: "onlyfans", name: "OnlyFans", re: /\bonlyfans\b/i },
  { key: "fanvue", name: "Fanvue", re: /\bfanvue\b/i },
  { key: "upwork", name: "Upwork", re: /\bupwork\b/i },
  { key: "fiverr", name: "Fiverr", re: /\bfiverr\b/i },
  { key: "toast", name: "Toast", re: /\btoast\b/i },
  { key: "clover", name: "Clover", re: /\bclover\b/i },
];
export const platformOf = (text = "") => FEE_PLATFORMS.find((p) => p.re.test(String(text || ""))) || null;

const live = (i) => i && i.status !== "voided" && i.status !== "deleted" && !i.deleted_at;
const isRevenue = (code) => /^4\d{3}$/.test(String(code || ""));
// The entry is found again by its reference ("payout-fees:stripe:2026", kept in reference_number) — or, if that
// stamp didn't land, by its own wording — so entering the figure again REPLACES it, never adds a second.
export const grossUpTag = (key, year) => `payout-fees:${key}:${year}`;
const tagOf = (i) => {
  const m = /^payout-fees:([a-z]+):(\d{4})$/.exec(String((i && i.invoice_number) || ""));
  if (m) return m;
  const d = /^(.+?) fees kept before paying you, (\d{4})\b/.exec(String((i && i.description) || ""));
  const p = d ? FEE_PLATFORMS.find((x) => x.name === d[1]) : null;
  return p ? [null, p.key, d[2]] : null;
};

// What each platform deposited in a year, as booked: money in recorded as income, from the platform.
// → [{ key, name, total, count, revenueCode, revenueName, last, existing: { jeId, fees } | null }]
export function platformDeposits(invoices = [], year = new Date().getFullYear()) {
  const by = new Map();
  for (const i of invoices || []) {
    if (!live(i) || !String(i.date || "").startsWith(String(year))) continue;
    const tag = tagOf(i);
    if (tag) {   // a gross-up already posted — remembered, never counted as a deposit
      if (Number(tag[2]) !== Number(year)) continue;
      const k = tag[1];
      if (!by.has(k)) by.set(k, { key: k, rows: [] });
      if (isRevenue(i.gl_code)) by.get(k).existing = { jeId: String(i.db_entry_id || String(i.id).split("_")[0]), fees: Math.abs(Number(i.amount) || 0), row: i };
      continue;
    }
    if (!isRevenue(i.gl_code) || i.debit_credit === "debit" || String(i.id || "").includes("_")) continue;
    const p = platformOf(`${i.vendor || ""} ${i.description || ""}`);
    if (!p) continue;
    if (!by.has(p.key)) by.set(p.key, { key: p.key, rows: [] });
    by.get(p.key).rows.push(i);
  }
  const out = [];
  for (const [key, g] of by) {
    const p = FEE_PLATFORMS.find((x) => x.key === key);
    if (!p || !g.rows.length) continue;
    const codes = new Map();
    for (const r of g.rows) codes.set(String(r.gl_code), { n: (codes.get(String(r.gl_code))?.n || 0) + 1, name: r.gl_name });
    const [revenueCode, rc] = [...codes.entries()].sort((a, b) => b[1].n - a[1].n)[0];
    const total = Math.round(g.rows.reduce((s, r) => s + Math.abs(Number(r.amount) || 0), 0) * 100) / 100;
    const last = g.rows.map((r) => String(r.date)).sort().pop();
    out.push({ key, name: p.name, total, count: g.rows.length, revenueCode, revenueName: rc.name || null, last, existing: g.existing || null });
  }
  return out.sort((a, b) => b.total - a.total);
}

// ── A platform's payout / activity report (CSV) → its totals. Reads the common shapes: Stripe (Amount, Fee, Net,
// Type), PayPal (Gross, Fee, Net, Type), Shopify (Amount, Fee, Net), and anything else with gross/fee/net columns.
// Rows that MOVE the balance to the bank (payout, transfer, withdrawal) are left out — they aren't sales. ──
function splitCsvLine(line) {
  const out = []; let cur = "", q = false;
  for (let k = 0; k < line.length; k++) {
    const ch = line[k];
    if (q) { if (ch === '"' && line[k + 1] === '"') { cur += '"'; k++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}
const num = (s) => {
  const t = String(s == null ? "" : s).trim();
  if (!t) return null;
  const neg = /^\(.*\)$/.test(t) || /^-/.test(t.replace(/[$\s]/g, ""));
  const n = Number(t.replace(/[()$,\s]/g, "").replace(/^-/, "").replace(/[A-Za-z]/g, ""));
  return Number.isFinite(n) ? (neg ? -n : n) : null;
};
const COL = {
  gross: /^(gross( amount)?|amount|charge amount|sale amount|total sales|sales|gross sales|item total|order total|earnings)$/i,
  fee: /^(fee|fees|processing fees?|transaction fees?|platform fees?|service fees?|stripe fee|paypal fee|patreon fee|total fees)$/i,
  net: /^(net( amount)?|net total|net earnings|payout amount)$/i,
  type: /^(type|transaction type|reporting category|category|balance impact|kind)$/i,
  date: /^(date|created( \(utc\))?|created date|available on( \(utc\))?|transaction date|payout date|time)$/i,
};
const MOVE_ROW = /\b(payout|transfer|withdrawal|bank deposit|general withdrawal|currency conversion|hold|reserve)\b/i;
export function readPayoutReport(text = "") {
  const lines = String(text || "").replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { ok: false, why: "empty" };
  // the header is the first row naming a fee column (some reports open with title lines)
  let h = -1, cols = null;
  for (let k = 0; k < Math.min(lines.length, 15); k++) {
    const c = splitCsvLine(lines[k]);
    if (c.some((x) => COL.fee.test(x)) && (c.some((x) => COL.gross.test(x)) || c.some((x) => COL.net.test(x)))) { h = k; cols = c; break; }
  }
  if (h < 0) return { ok: false, why: "no_columns" };
  const idx = (re) => cols.findIndex((x) => re.test(x));
  const gi = idx(COL.gross), fi = idx(COL.fee), ni = idx(COL.net), ti = idx(COL.type), di = idx(COL.date);
  let gross = 0, refunds = 0, fees = 0, net = 0, rows = 0, from = null, to = null;
  for (const line of lines.slice(h + 1)) {
    const c = splitCsvLine(line);
    if (ti >= 0 && MOVE_ROW.test(c[ti] || "")) continue;
    const g = gi >= 0 ? num(c[gi]) : null, f = fi >= 0 ? num(c[fi]) : null, n = ni >= 0 ? num(c[ni]) : null;
    if (g == null && f == null && n == null) continue;
    rows += 1;
    const gv = g != null ? g : (n != null && f != null ? n + Math.abs(f) : 0);
    if (gv >= 0) gross += gv; else refunds += -gv;
    if (f != null) fees += Math.abs(f);
    net += n != null ? n : gv - Math.abs(f || 0);
    const d = di >= 0 ? String(c[di] || "").slice(0, 10) : "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) { if (!from || d < from) from = d; if (!to || d > to) to = d; }
  }
  if (!rows) return { ok: false, why: "no_rows" };
  const r2 = (x) => Math.round(x * 100) / 100;
  return { ok: true, gross: r2(gross), refunds: r2(refunds), fees: r2(fees), net: r2(net), rows, from, to };
}

// How much to add back, from what the platform says. Typed: the total before fees (what the 1099-K shows) — the
// difference from what was deposited is the fees (and any refunds) the platform kept. Report: its own fee total.
// → { ok: true, fees, gross } | { ok: false, why }
export function payoutFees({ deposited = 0, gross = null, reportFees = null } = {}) {
  const dep = Math.abs(Number(deposited) || 0);
  if (reportFees != null) {
    const f = Math.round(Math.abs(Number(reportFees) || 0) * 100) / 100;
    if (!(f > 0)) return { ok: false, why: "no_fees" };
    return { ok: true, fees: f, gross: Math.round((dep + f) * 100) / 100 };
  }
  const g = Number(gross);
  if (!Number.isFinite(g) || g <= 0) return { ok: false, why: "no_figure" };
  const f = Math.round((g - dep) * 100) / 100;
  if (f <= 0) return { ok: false, why: "not_more" };
  if (f > g * 0.5) return { ok: false, why: "too_big" };   // more than half kept — a typo, or deposits not all in the books yet
  return { ok: true, fees: f, gross: Math.round(g * 100) / 100 };
}

// The entry: Dr fees · Cr clearing · Dr clearing · Cr income (see the header for why the clearing account).
export function buildPayoutFeesEntry({ platform, year, fees, date, feeAccount, revenueAccount, clearingAccount, deposited = 0 } = {}) {
  const f = Math.round(Math.abs(Number(fees) || 0) * 100) / 100;
  if (!platform || !feeAccount || !revenueAccount || !clearingAccount || !(f > 0)) return null;
  const desc = `${platform.name} fees kept before paying you, ${year} — sales ${fmtMoney(f + Math.abs(Number(deposited) || 0))}, paid to you ${fmtMoney(deposited)}`;
  return buildJournalEntry({
    date, description: desc, source: "manual",
    meta: { kind: "payout_fees", invoice_number: grossUpTag(platform.key, year) },
    lines: [
      { code: String(feeAccount.code), name: feeAccount.name, debit: f, credit: 0, memo: `${platform.name} fees` },
      { code: String(clearingAccount.code), name: clearingAccount.name, debit: 0, credit: f, memo: `${platform.name} balance` },
      { code: String(clearingAccount.code), name: clearingAccount.name, debit: f, credit: 0, memo: `${platform.name} balance` },
      { code: String(revenueAccount.code), name: revenueAccount.name, debit: 0, credit: f, memo: `${platform.name} sales before fees` },
    ],
  });
}

// The date it's recorded on: the year's last day for a past year, the last deposit for this year.
export const payoutFeesDate = (year, last, today = todayLocal()) =>
  (String(year) < today.slice(0, 4) ? `${year}-12-31` : (last && last <= today ? last : today));

export const PAYOUT_COPY = {
  title: "Money from Stripe, PayPal and other platforms",
  sub: "These platforms keep their fees before they pay you, so your bank only shows what's left. What the platform reports to the IRS (its 1099-K) is the full amount — enter it here and we'll add the fees as an expense and bring your income up to match. Your profit doesn't change.",
  deposited: (p, year) => `${fmtMoney(p.total)} deposited from ${p.name} in ${year} (${p.count} payout${p.count === 1 ? "" : "s"})`,
  added: (p) => `✓ ${fmtMoney(p.existing.fees)} of ${p.name} fees added — your income now shows ${fmtMoney(p.total + p.existing.fees)}.`,
  ask: (name) => `What ${name} says you made before fees`,
  upload: "Or upload its payout report (CSV)",
  save: "Add the fees",
  update: "Update",
  why: {
    no_figure: "Enter the total before fees, from the platform's dashboard or its 1099-K.",
    not_more: "That isn't more than what was deposited — so there are no fees to add. Check it's the total before fees.",
    too_big: "That would mean the platform kept more than half — please check the figure (or wait until all its payouts are in your books).",
    no_fees: "That report doesn't show any fees.",
    no_columns: "We couldn't find gross, fee and net columns in that file. Download the payout or activity report as a CSV, or type the total instead.",
    no_rows: "That file has no transactions in it.",
    empty: "That file is empty.",
    accounts: "Your categories are missing a fees, income or clearing account — our team will add it.",
  },
  fromReport: (r, name) => `From the report: ${fmtMoney(r.gross)} in sales${r.refunds ? `, ${fmtMoney(r.refunds)} refunded` : ""}, ${fmtMoney(r.fees)} in ${name} fees${r.from ? ` (${r.from} to ${r.to})` : ""}.`,
  done: (name, fees) => `Added ${fmtMoney(fees)} of ${name} fees — your income and expenses now match what ${name} reports.`,
};
