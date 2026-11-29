// ════════════════════════════════════════════════════════════════════════════
// THE MENU AND THE ROUTE GUARD — one app for everyone (C792, C794).
//
// The owner's app IS the app: Home · Money · Taxes · Reports · Ask, and Settings. Every
// list (transactions, bills, money owed, customers, vendors, documents) opens from Money.
// The platform admin (the Shadow team) gets two more rows at the foot of the same menu —
// "Team queue" (the Review screen and its tools) and "Admin" — and may open any screen.
// There is no separate accountant view (operator, 2026-11-29: "Let's scrap the
// 'accountant view' for anything. It's too confusing."); C794 deleted its code.
//
// This module moves WALLS, not machinery: nothing here books, matches, reconciles or
// attests (who may SIGN is `canAttestPeriod`, enforced by the database). It only decides
// what is on screen, and a stale link to a screen you may not open lands Home.
// ════════════════════════════════════════════════════════════════════════════


// Every view id that lives BEHIND the "Books" tab (the workbench group). Kept
// as one list so the tab's active-state, the sub-nav and the guard agree.
// C335 — `invoices`, `ledger`, `money-in` and `money-out` are GONE. The last three were
// `setView("books")` side effects called during render (C312 named them dead router
// branches); `invoices` was a screen no seat had a row for since C315 repointed its one
// live door. The AI's navigate map still aliases all four words to `books`, so a model
// saying "ledger" lands where it always did — and a stale persisted view id falls to
// Home through `navRedirect`, as any unknown id does.
export const BOOKS_GROUP = [
  "books", "ap", "ar", "matching",
  "bank", "recon", "send-invoice", "vendors", "customers", "payroll", "docs",
  "detail", "contracts",
];

// ★ C636 — THE OWNER'S MENU: FOUR PLACES AND SETTINGS (operator's call, 2026-11-12: "brain dead
// simple"). The owner had the same eighteen rows as the accountant — a bookkeeper's tool. Now:
//   Home    — the inbox: drop zone, what needs you, where you stand.
//   Money   — one page that opens every list (bills, money owed, transactions, people, files).
//   Reports — how the business is doing.
//   Ask     — the assistant, which can answer and open any screen.
// NOTHING IS REMOVED: every screen is still reachable from Money, from Settings, from the
// assistant and from links.
export const CLIENT_NAV_SECTIONS = [
  // C729 — Taxes is one of the owner's main places, not a Settings row (operator: "should taxes be on the main page")
  // ★ C799 — operator, 2026-11-29: "order the sidebar as home, transactions (instead of money), reports, taxes. no 'ask'
  // — that is clearly just the bot on any of the pages." The assistant is the ✦ button on every page (phones too).
  { id: "main", label: null, items: [["home", "Home"], ["money", "Transactions"], ["reports", "Reports"], ["tax", "Taxes"]] },
  { id: "settings-entry", label: null, items: [["settings", "Settings"]] },
];
// ★ C638 — THE OWNER'S SETTINGS: FOUR ROWS, NOT TEN. "Your business", "Team", "Taxes", and one
// "More settings" page that lists the rest with a line each on what it is for. Nothing is removed —
// every page is still one click from "More settings".
export const OWNER_SETTINGS_ITEMS = [["settings", "Your business"], ["team", "Team"], ["billing", "Plan & billing"], ["settings-more", "More settings"]];   // C771 — Plan & billing   // C729 — Taxes moved to the main menu
// The pages "More settings" opens — a client standing on any of them sees "More settings" highlighted.
export const MORE_SETTINGS_GROUP = ["settings-more", "coa", "opening-balances", "rules", "recurring", "audit", "onboard", "legal"];
// C799 — no menu row is an action any more ("Ask" left the menu; the ✦ button opens the assistant on every page).
// The lists the Money page opens — a client standing on any of them sees "Money" highlighted.
export const MONEY_GROUP = ["money", "books", "ap", "ar", "customers", "vendors", "docs", "send-invoice", "detail", "add", "contracts"];

// ★ THE TEAM QUEUE'S TOOLS (platform admin): screens with no menu row, reached from the Team queue's
// issue cards (C322: "link from the issues"), its "+ New entry" button, or the assistant. Listed so the
// active-row logic lights "Team queue" on any of them. C794 — Contracts and New entry joined them.
export const REVIEW_TOOLS = [
  ["bank", "Bank Import"], ["recon", "Reconcile"], ["matching", "Matching"], ["payroll", "Payroll"],
  ["contracts", "Contracts"], ["add", "New entry"],
];

// The Settings section: entered through the menu's "Settings" row, which opens up into the
// owner's four rows while you are inside it. The full list below names every setup page (for
// `viewLabel`); the pages beyond the four open from "More settings".
export const NAV_SECTION_SETTINGS = { id: "settings", label: "Settings", items: [
  ["settings", "Company"], ["team", "Team"], ["coa", "Categories"],
  ["opening-balances", "Starting balances"], ["rules", "Vendor rules"], ["recurring", "Recurring charges"],
  ["tax", "Taxes"], ["tax1099", "Tax forms (1099s)"], ["audit", "Audit trail"],
  ["onboard", "Import from QuickBooks"], ["billing", "Plan & billing"],
] };

// C382 — the human name of a view id, read off the same rows the sidebar draws, so a
// sentence about a screen ("Opened Reconcile") says what the sidebar says and never leaks
// a route id ("Opened recon"). Rowless views carry their own name; an unknown id is null.
const ROWLESS_LABELS = { "settings-more": "More settings", ask: "Ask", dashboard: "Home", "send-invoice": "Send Invoice", detail: "the transaction", legal: "Legal" };
// The lists Money opens, by the names their pages carry.
// C799 — the list is "All transactions": "Transactions" is the menu row (the page) now
const LIST_LABELS = [["books", "All transactions"],["ap", "Bills to pay"], ["ar", "Money owed to you"], ["customers", "Customers"], ["vendors", "Vendors"], ["docs", "Documents"]];
// Every screen with a name, as [viewId, label] — read by `viewLabel` and by the assistant's "open X" (chatNav).
export function namedViews() {
  return [...CLIENT_NAV_SECTIONS, NAV_SECTION_ADMIN, NAV_SECTION_SETTINGS].flatMap((s) => s.items).concat(LIST_LABELS, REVIEW_TOOLS);
}
export function viewLabel(viewId) {
  const v = String(viewId || "");
  const rows = namedViews();
  const hit = rows.find(([id]) => id === v);
  return hit ? hit[1] : (ROWLESS_LABELS[v] || null);
}

// Flatten a section list to its view ids — for the guard, and so a test can ask
// "what is on screen" without walking the shape.
export const sectionViewIds = (sections) =>
  sections.flatMap((s) => s.items.map(([id]) => id.split(":")[0]));

// Settings lives behind the header gear, not the nav bar, and is NOT part of the
// IA collapse — a client still owns their company profile, team, taxes and audit
// trail. Listed here so the guard never bounces a client out of their own setup.
export const SETTINGS_VIEW_IDS = [
  "settings", "settings-more", "team", "coa", "opening-balances", "onboard", "rules", "recurring",
  "tax1099", "tax", "audit", "legal", "billing",
];

// What everyone may open: the menu (see CLIENT_NAV_SECTIONS), the lists Money opens, plus
// `detail` — the drill target every client surface pushes into (Home's activity
// feed, a Reports drill, a row in Transactions all open one transaction), so
// gating it would leave dead rows on screens the client is meant to use.
// Everything absent from here is a job rather than a record.
export const CLIENT_VIEW_IDS = [
  "home", "dashboard", "money", "reports", "detail",
  "books", "ap", "ar", "customers", "vendors", "docs",
  // Billing your own customer is an OWNER capability (operator, 2026-09-11: "that should
  // definitely be an owner capability, but ideally we will pretty much automate that").
  // C320 left it reviewer-only out of caution about widening unasked; that was wrong.
  "send-invoice",
  ...SETTINGS_VIEW_IDS,
];

// Every top-level view id the ERP router can render — the truth-table domain.
export const ALL_VIEW_IDS = [
  ...new Set([
    "home", "dashboard", "money", "add", "reports", "review", "admin",
    ...BOOKS_GROUP, ...SETTINGS_VIEW_IDS,
  ]),
];


// The platform admin's extra rows (C792): the Team queue (the Review screen and its tools) and Admin.
export const NAV_SECTION_ADMIN = { id: "admin", label: null, items: [["review", "Team queue"], ["admin", "Admin"]] };

// THE menu. Pure — the chrome renders straight from it.
//   sections      in render order: [{ id, label|null, items:[[viewId,label]] }]
//   viewIds       every view id this person may open
// `inSettings` opens the Settings row into its pages — passed by the chrome from the CURRENT view,
// so setup rows are present exactly while you are standing in them.
export function visibleNav({ role = "owner", isPlatformAdmin = false, inSettings = false, currentView = null } = {}) {
  // C729 — Taxes is a main place, so standing on it doesn't open the Settings rows
  if (currentView === "tax" || currentView === "tax1099") inSettings = false;
  const sections = [...CLIENT_NAV_SECTIONS];
  if (isPlatformAdmin) sections.push(NAV_SECTION_ADMIN);   // C792 — the same menu, two more rows
  if (inSettings) {
    sections.splice(sections.findIndex((s) => s.id === "settings-entry"), 1);
    const items = OWNER_SETTINGS_ITEMS.filter(([id]) => id !== "team" || role === "owner");   // C638; Team is owner-only
    sections.push({ ...NAV_SECTION_SETTINGS, items });
  }
  return { sections, viewIds: isPlatformAdmin ? ALL_VIEW_IDS : CLIENT_VIEW_IDS };   // C792 — the admin may open any screen
}

// Which menu row a view lights up. Anything unknown returns itself and simply highlights nothing.
export function activeNavItem(view) {
  const v = String(view || "");
  if (v === "dashboard") return "home";
  if (REVIEW_TOOLS.some(([id]) => id === v)) return "review";            // a Team queue tool lights the Team queue
  if (MONEY_GROUP.includes(v)) return "money";                           // C636
  if (MORE_SETTINGS_GROUP.includes(v)) return "settings-more";           // C638
  if (v === "tax1099") return "tax";                                     // C638 — 1099s live under Taxes
  return v;
}

// May this person open this view? Unknown ids are treated as gated (fail closed).
export function canSeeView(viewId, opts = {}) {
  const v = String(viewId || "");
  if (!v) return false;
  if (v === "admin") return !!opts.isPlatformAdmin;
  return visibleNav(opts).viewIds.includes(v);
}

// Where someone must be sent if they are sitting on a view they may not see. `null`
// means "stay put". Home is always the destination — never an error screen.
export function navRedirect(viewId, opts = {}) {
  return canSeeView(viewId, opts) ? null : "home";
}

// Plain language for the bounce. Cardinal Principle: no accounting concepts,
// no jargon, no blame — it says who has it and where you are, and nothing else.
export const GATED_VIEW_REDIRECT_COPY = "Our team looks after that part — here's your home page.";

// C792 — the "Preview as owner" toggle is gone: there is one app.
