// ═════════════════════════════════════════════════════════════════════════════
// C636 / C637 — THE OWNER'S MONEY PAGE, IN AN OWNER'S WORDS.
// Step one (C636) was a page of tiles, one per list. Step two (C637): the lists ARE the page —
// one searchable list of everything, with filters an owner would name (what I owe, what I'm
// owed, what came in, what went out), two figures that set those filters, and the people and
// files one click away. Pure, so the words and figures are tested without rendering anything.
// ═════════════════════════════════════════════════════════════════════════════
import { fmtMoney } from "./format.js";

export const MONEY_PAGE_COPY = {
  intro: "Everything coming in and going out, in one list. Search for anyone or anything, or pick a filter.",
  askHint: "Can't find something? The assistant can find it or open the right page for you.",
  askButton: "Ask →",
};

// The list's filters on the owner's seat, in the order an owner reaches for them. The ids are
// the list's own filter values ("unpaid" = bills still to pay, "owed" = invoices not yet paid).
export const OWNER_MONEY_FILTERS = [
  ["all", "All"],
  ["unpaid", "Bills to pay"],
  ["owed", "Owed to you"],
  ["revenue", "Income"],
  ["expenses", "Spending"],
  ["review", "Needs a look"],
];

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The two figures above the list. Each sets the list's filter when clicked.
// ★ C799 — operator: "saying I owe $0 might be a tiny bit misleading since we owe on the credit card … that is more of an
// owe-to-vendors spot … How can we make sure it's all very clear?" Three figures, each saying exactly what it counts:
// UNPAID BILLS (bills from vendors still to pay), CREDIT CARDS (what you owe the card company — shown only when you have
// a card; the same figure as Home), and OWED TO YOU. "You owe" alone read as everything owed, and said $0 over a card.
export function moneySummary({ owe = 0, billsOpen = 0, owed = 0, invoicesOpen = 0, onCards = null } = {}, { money = fmtMoney } = {}) {
  const out = [
    { filter: "unpaid", label: "Unpaid bills", figure: money(owe),
      sub: billsOpen ? `${plural(billsOpen, "bill", "bills")} from vendors to pay` : "No bills from vendors waiting", attention: billsOpen > 0 },
  ];
  if (onCards != null) out.push({ filter: null, label: "Credit cards", figure: money(Math.max(0, Number(onCards) || 0)),
    sub: Number(onCards) > 0.005 ? "What you owe the card company" : "Nothing owed on your cards", attention: false });
  out.push({ filter: "owed", label: "Owed to you", figure: money(owed),
    sub: invoicesOpen ? `${plural(invoicesOpen, "invoice", "invoices")} not paid yet` : "Nothing outstanding", attention: false });
  return out;
}

// The people and files. ★ C750 — at the TOP of the page, as cards that say what is behind them.
// They sat below the whole list as small "Also here:" chips — so the receipts and bills the owner
// had uploaded, and the people they pay and get paid by, were the last thing on the page and easy
// to never find. Documents first: it is where every photo and file they've sent is kept.
export function moneyLinks({ contacts = [], docs = [] } = {}) {
  const vendors = (contacts || []).filter((c) => c && c.type !== "customer").length;
  const customers = (contacts || []).filter((c) => c && (c.type === "customer" || c.type === "both")).length;
  return [
    { view: "docs", icon: "document", label: "Documents", count: (docs || []).length, sub: "Every receipt, bill and statement you've sent" },
    { view: "vendors", icon: "store", label: "Vendors", count: vendors, sub: "Who you pay" },
    { view: "customers", icon: "users", label: "Customers", count: customers, sub: "Who pays you" },
  ];
}
