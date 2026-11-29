// ─────────────────────────────────────────────────────────────────────────────
// C576 — REPORTS SAY WHAT EACH ONE IS FOR, IN AN OWNER'S WORDS.
//
// Reports opened on eleven tabs named the way an accountant names them — "P&L", "KPIs", a
// trial balance labelled "All account balances" with Debit/Credit columns — and a toggle
// reading "Accrual / Cash" with nothing to say what either meant. An owner had a plain
// paragraph at the top (U4) and then a wall of vocabulary. Now: a line saying where to
// start, a line under the tabs saying what the open report answers, the toggle in words,
// and the trial balance kept for the accountant's seat, where it is a working tool.
// ─────────────────────────────────────────────────────────────────────────────

export const REPORTS_PURPOSE = "Pick a report below. Start with Profit & loss to see whether you made money.";

// ★ C640 — THE REPORTS: FOUR, IN AN OWNER'S WORDS; THE REST BEHIND "MORE REPORTS".
// The four an owner asks about — did I make money, where does it go, who do I pay, what came in and
// out of the bank — are always shown; the rest are one click away and named plainly.
// ★ C800 — operator, 2026-11-29: "profit and loss is very clear but the rest are kind of confusing. I don't think it's bad
// to say vendors, customers — those aren't accounting jargon. But 'what you own and owe' I've never seen in my life. These
// need to be simple and clear." Standard names a business owner has seen, in plain words: no invented phrases.
export const OWNER_REPORT_TABS = [["pl", "Profit & loss"], ["gl", "Spending by category"], ["vendor", "Spending by vendor"], ["cashflow", "Cash flow"]];
export const OWNER_MORE_REPORT_TABS = [
  ["balance", "Balance sheet"], ["kpis", "Key numbers"], ["araging", "Unpaid invoices"],
  ["apaging", "Unpaid bills"], ["project", "Profit by project"], ["monthly", "Monthly summary"],
];
// The tabs an owner sees: the four, plus the rest when "More reports" is open — and the report
// currently on screen is always shown, so a report opened from elsewhere is never a hidden tab.
export function ownerReportTabs({ showMore = false, current = null, admin = false } = {}) {
  const more = admin ? [...OWNER_MORE_REPORT_TABS, ...ADMIN_MORE_REPORT_TABS] : OWNER_MORE_REPORT_TABS;
  const extra = more.filter(([id]) => showMore || id === current);
  return [...OWNER_REPORT_TABS, ...extra];
}
// ★ C794 — the Shadow team's working check (every category's running balance, debits and credits) sits in
// "More reports" for the platform admin only; it was the accountant view's tab.
export const ADMIN_MORE_REPORT_TABS = [["trial", "Trial balance"]];   // the Shadow team's — its accounting name is right there

// What each report answers. One sentence, no accounting terms.
export const REPORT_GUIDE = {
  pl: "Money in versus money out for the dates you pick — the bottom line is your profit (or loss).",
  balance: "What the business owns (cash, equipment) and what it owes (cards, loans, unpaid bills) on one day — what's left over is what the business is worth on paper.",
  trial: "Every category's running balance — the bookkeeper's check that everything adds up.",
  araging: "Invoices your customers haven't paid yet, grouped by how late they are.",
  apaging: "Bills from vendors you haven't paid yet, grouped by how soon or how late they're due.",
  kpis: "The handful of numbers that tell you how the business is doing at a glance.",
  vendor: "How much you spent with each vendor.",
  gl: "How much you spent in each category — rent, software, meals and so on.",
  cashflow: "The money that actually came into and went out of your bank — which can differ from profit when bills and invoices are still unpaid.",
  project: "Money in, money out and profit for each project you've tagged.",
  monthly: "A saved summary for each month, kept as it was when the month closed.",
};

export const BASIS_LABELS = {
  accrual: { button: "When billed", subtitle: "Counted when billed" },
  cash: { button: "When paid", subtitle: "Counted when paid" },
};
export const BASIS_EXPLAINER = "\"When billed\" counts a sale or a bill on its invoice date. \"When paid\" counts it on the day the money actually moved. Your tax preparer may ask for either.";
