import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { visibleNav, activeNavItem, canSeeView, MONEY_GROUP } from "../src/lib/nav.js";
import { moneySummary, moneyLinks, OWNER_MONEY_FILTERS, MONEY_PAGE_COPY } from "../src/lib/moneyPage";
import BooksView from "../src/components/views/BooksView.jsx";
import { renderViewHtml } from "./helpers/renderView.jsx";
import MoneyView from "../src/components/views/MoneyView.jsx";

// C636 — the owner's menu: Home · Money · Reports · Ask, plus Settings. Nothing removed.
const owner = { role: "owner" };
const rows = (nav) => nav.sections.flatMap((s) => s.items.map(([id]) => id));

describe("the owner's menu", () => {
  it("★ is five places and Settings (C729 — Taxes joined the main menu)", () => {
    expect(rows(visibleNav(owner))).toEqual(["home", "money", "reports", "tax", "settings"]);
    // standing on Taxes doesn't open the Settings rows
    expect(rows(visibleNav({ ...owner, inSettings: true, currentView: "tax" }))).toEqual(["home", "money", "reports", "tax", "settings"]);
  });
  it("★ every list the old menu had is still openable, and opening it highlights Money", () => {
    for (const v of ["books", "ap", "ar", "customers", "vendors", "docs", "send-invoice"]) {
      expect([v, canSeeView(v, owner)]).toEqual([v, true]);
      expect([v, activeNavItem(v, { seat: "client" })]).toEqual([v, "money"]);
    }
  });
  it("★ C792 — the accountant role gets the owner's menu (there is no accountant view)", () => {
    expect(rows(visibleNav({ role: "accountant" }))).toEqual(["home", "money", "reports", "tax", "settings"]);
  });
  it("★ in Settings, the owner sees four rows (C638; C729 — Taxes moved to the main menu; C771 — Plan & billing) — and every setup page is still openable", () => {
    const r = rows(visibleNav({ ...owner, inSettings: true }));
    expect(r.slice(-4)).toEqual(["settings", "team", "billing", "settings-more"]);
    expect(r.filter((x) => x === "settings")).toHaveLength(1);
    for (const v of ["coa", "opening-balances", "rules", "recurring", "audit", "onboard", "tax1099"]) {
      expect([v, canSeeView(v, owner)]).toEqual([v, true]);
      expect([v, activeNavItem(v, { seat: "client" })]).toEqual([v, v === "tax1099" ? "tax" : "settings-more"]);
    }
  });
  it("★ C792 — the Shadow team's Settings is the owner's four rows too (every page still opens from More settings)", () => {
    const r = rows(visibleNav({ role: "owner", isPlatformAdmin: true, inSettings: true }));
    expect(r).toContain("settings-more");
    expect(r).not.toContain("coa");
  });
  // ★ C799 — "order the sidebar as home, transactions (instead of money), reports, taxes. no 'ask'"
  it("★ the menu reads Home · Transactions · Reports · Taxes, and Transactions is the Money page", () => {
    expect(visibleNav(owner).sections.find((s) => s.id === "main").items).toEqual([["home", "Home"], ["money", "Transactions"], ["reports", "Reports"], ["tax", "Taxes"]]);
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).not.toMatch(/id === "ask"/);
    expect(app).toMatch(/\{view==="money" && <MoneyView \/>\}/);
    expect(readFileSync("src/components/views/MoneyView.jsx", "utf8")).toContain(">Transactions</h1>");
  });
});

describe("the Money page is one list (C637)", () => {
  // ★ C799 — "saying I owe $0 might be a tiny bit misleading since we owe on the credit card": each figure says what it counts
  it("★ the figures in plain words: unpaid bills from vendors, the credit cards (when there is one), owed to you", () => {
    const [owe, owed] = moneySummary({ owe: 4306, billsOpen: 2, owed: 1086.25, invoicesOpen: 1 });
    expect([owe.filter, owe.label, owe.figure, owe.sub]).toEqual(["unpaid", "Unpaid bills", "$4,306.00", "2 bills from vendors to pay"]);
    expect([owed.filter, owed.label, owed.figure, owed.sub]).toEqual(["owed", "Owed to you", "$1,086.25", "1 invoice not paid yet"]);
    const [z1, z2] = moneySummary({});
    expect([z1.sub, z2.sub]).toEqual(["No bills from vendors waiting", "Nothing outstanding"]);
    const withCard = moneySummary({ owe: 0, onCards: 410 });
    expect(withCard.map((x) => x.label)).toEqual(["Unpaid bills", "Credit cards", "Owed to you"]);
    expect(withCard[1]).toMatchObject({ filter: null, figure: "$410.00", sub: "What you owe the card company" });
    expect(moneySummary({ onCards: 0 })[1].sub).toBe("Nothing owed on your cards");
    expect(moneySummary({}).map((x) => x.label)).toEqual(["Unpaid bills", "Owed to you"]);   // no card, no card figure
    const v = readFileSync("src/components/views/MoneyView.jsx", "utf8");
    expect(v).toContain("onCards: cards.onCards, cardsNote: cards.cardsNote,");   // the same figure as Home (C822 — a connected card's is the bank's)
  });

  it("★ the owner's filters are named the way an owner would", () => {
    expect(OWNER_MONEY_FILTERS.map(([, l]) => l)).toEqual(["All", "Bills to pay", "Owed to you", "Income", "Spending", "Needs a look"]);
  });

  it("people and files stay one click away", () => {
    expect(moneyLinks({ contacts: [{ type: "vendor" }, { type: "customer" }, { type: "vendor" }], docs: [{}] }).map((l) => [l.view, l.count]))
      .toEqual([["docs", 1], ["vendors", 2], ["customers", 1]]);
  });

  it("★ renders the figures, the embedded list with the owner's filters, and the links", () => {
    const html = renderViewHtml(MoneyView, { invoices: [], contacts: [], docLibrary: [], getAccountByRole: () => null, navSeat: { isReviewerSeat: false }, booksFilter: "all", companyDataLoaded: true });
    for (const f of ["unpaid", "owed"]) expect(html).toContain(`data-money-figure="${f}"`);
    for (const [, label] of OWNER_MONEY_FILTERS) expect(html).toContain(`>${label}<`);
    for (const v of ["customers", "vendors", "docs"]) expect(html).toContain(`data-money-link="${v}"`);
    expect(html).toContain("data-money-send-invoice");
    expect(html).not.toContain("All transactions");   // the list's own title is not repeated inside Money
  });

  it("★ 'Owed to you' lists exactly the invoices not paid yet", () => {
    const AR = { id: "ar", code: "1100", name: "A/R", system_role: "accounts_receivable" };
    const rows = [
      { id: "i1", vendor: "Harbor Cafe", amount: 900, date: "2026-03-01", gl_code: "4100", gl_name: "Sales", secondary_gl_code: "1100", debit_credit: "credit", status: "booked", payment_status: "unpaid" },
      { id: "i2", vendor: "Paid Co", amount: 500, date: "2026-03-02", gl_code: "4100", gl_name: "Sales", secondary_gl_code: "1100", debit_credit: "credit", status: "booked", payment_status: "collected" },
      { id: "b1", vendor: "Ace", amount: 100, date: "2026-03-03", gl_code: "6250", gl_name: "Repairs", secondary_gl_code: "2000", debit_credit: "debit", status: "booked", payment_status: "unpaid" },
    ];
    const html = renderViewHtml(BooksView, { invoices: rows, navSeat: { isReviewerSeat: false }, booksFilter: "owed", companyDataLoaded: true,
      getAccountByRole: (r) => (r === "accounts_receivable" ? AR : r === "accounts_payable" ? { code: "2000" } : null), rc: (r) => (r === "accounts_receivable" ? "1100" : r === "accounts_payable" ? "2000" : null) }, { embedded: true });
    expect(html).toContain("Harbor Cafe");
    expect(html).not.toContain("Paid Co");
    expect(html).not.toContain(">Ace<");
  });
});
