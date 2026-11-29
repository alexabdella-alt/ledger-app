import { describe, it, expect } from "vitest";
import fs from "fs";
import {
  visibleNav, canSeeView, navRedirect,
  ALL_VIEW_IDS, CLIENT_VIEW_IDS, BOOKS_GROUP, SETTINGS_VIEW_IDS,
  namedViews, REVIEW_TOOLS, sectionViewIds, activeNavItem,
  GATED_VIEW_REDIRECT_COPY,
  MONEY_GROUP, NAV_ACTIONS,
} from "../src/lib/nav.js";
import { heldPayrollCards, matchingCard, PAYROLL_HOLD_PREFIX } from "../src/lib/waitingOnYou.js";
import { canAttestPeriod } from "../src/lib/signoff.js";
import { containsOwnerJargon } from "../src/lib/clarify.js";

// ════════════════════════════════════════════════════════════════════════════
// C197 / C312 — IA COLLAPSE (★ NORTH STAR Phase 2). The client sees Home and
// Reports. Everything workbench-shaped is the CPA's cockpit. These tests pin the
// WALL: who sees what, what happens to a stale link, and that the demo toggle
// renders the client seat without touching the role.
//
// ★ C312 MOVED THE NAV FROM TABS TO A GROUPED SIDEBAR, AND SEVEN OF THESE WENT
// RED — correctly, because their SUBJECT moved. They are repointed at the
// PROPERTY each one protects (what a seat can reach, and that the chrome reads
// the one helper), never at the shape that happened to carry it. A test quietly
// dropped along with the mechanism it named is how a guarantee is lost while the
// suite stays green.
// ════════════════════════════════════════════════════════════════════════════

// What a seat can actually click, flattened out of the sidebar sections.
const navItems = (nav) => nav.sections.flatMap(s => s.items.map(([id]) => id));

const CLIENT_ROLES = ["owner", "viewer", "member"];      // every non-reviewer role the DB allows (+ the app's dead "member")
const REVIEWER_ROLES = ["admin", "accountant"];          // exactly is_company_reviewer (migration 051)

describe("(1) one app for everyone — the seat is not an attestation boundary (C792)", () => {
  // ★★★ C792 — operator, 2026-11-29: "Let's scrap the 'accountant view' for anything. It's too confusing." No role sits
  // in a cockpit. Who may SIGN is still canAttestPeriod (the database's call) — that never depended on the menu.
  it("★★★ no role, and not the Shadow team, sits in a separate view", () => {
    // C794 — isReviewerSeat and the `seat` field are deleted: the menu has no seat to report.
    const ownerMain = visibleNav({ role: "owner" }).sections.find((x) => x.id === "main");
    for (const role of [...CLIENT_ROLES, ...REVIEWER_ROLES]) {
      for (const isPlatformAdmin of [false, true]) {
        const nav = visibleNav({ role, isPlatformAdmin });
        expect([role, isPlatformAdmin, Object.keys(nav).sort()]).toEqual([role, isPlatformAdmin, ["sections", "viewIds"]]);
        expect([role, isPlatformAdmin, nav.sections.find((x) => x.id === "main")]).toEqual([role, isPlatformAdmin, ownerMain]);
      }
    }
    expect(canAttestPeriod("admin")).toBe(true);   // what the role may do is unchanged
    expect(canAttestPeriod("accountant")).toBe(true);
  });
});

describe("(2) visibleNav truth table — every view id: an owner, and the Shadow team (C792)", () => {
  const client = { role: "owner" };
  const reviewer = { role: "owner", isPlatformAdmin: true };   // C792 — the Shadow team: the owner's app, any screen

  it("★ C636 — the owner's menu is four places and Settings (operator, 2026-11-12: brain dead simple)", () => {
    // C313/C314 gave the owner the accountant's eight record rows; C636 folds the lists into ONE
    // row — Money — and adds Ask. The records are still the owner's (next test); only the rows went.
    expect(navItems(visibleNav(client))).toEqual(["home", "money", "tax", "reports", "ask", "settings"]);   // C729 — Taxes is a main place
    expect(visibleNav(client).sections.map(s => s.label)).toEqual([null, null]);
  });

  it("★ the line is VERB-shaped: records are the client's, jobs are the CPA's", () => {
    // Records you READ — yours, reached from Money (C636) rather than one row each.
    for (const v of ["books", "ap", "ar", "customers", "vendors", "docs", "send-invoice"]) {
      expect([v, canSeeView(v, client)]).toEqual([v, true]);
      expect([v, MONEY_GROUP.includes(v)]).toEqual([v, true]);
    }
    // Jobs you OPERATE — the cockpit's, and the reason the collapse exists at all.
    const rows = navItems(visibleNav(client));
    for (const v of ["bank", "recon", "matching", "payroll", "review"]) {
      expect([v, rows.includes(v)]).toEqual([v, false]);
      expect([v, canSeeView(v, client)]).toEqual([v, false]);
    }
  });

  it("★★ the Shadow team has the owner's menu plus 'Team queue' and 'Admin' (C792)", () => {
    expect(navItems(visibleNav(reviewer))).toEqual([...navItems(visibleNav(client)), "review", "admin"]);
    for (const v of ["books", "ap", "ar", "customers", "vendors", "docs", "reports"]) expect([v, canSeeView(v, client)]).toEqual([v, true]);
  });

  it("★★ the workbench is NOT gone — the Shadow team opens it from the Team queue, never from a menu row", () => {
    for (const v of ["bank", "recon", "matching", "payroll", "contracts", "send-invoice", "add"])
      expect([v, canSeeView(v, reviewer)]).toEqual([v, true]);
    const rows = navItems(visibleNav(reviewer));
    for (const v of ["bank", "recon", "matching", "payroll", "contracts", "send-invoice", "add"])
      expect([v, rows.includes(v)]).toEqual([v, false]);
    expect(REVIEW_TOOLS.map(([id]) => id)).toEqual(["bank", "recon", "matching", "payroll", "contracts", "add"]);   // C794 — Contracts and New entry lost their Transactions door
    for (const [id] of REVIEW_TOOLS) expect([id, activeNavItem(id)]).toEqual([id, "review"]);
  });

  it("★★★ every screen that lost its nav row still has a DOOR — the C312 lesson, made a rule", () => {
    // Matching spent months reachable only from a post-booking redirect because its row
    // had quietly never existed. Removing seven rows at once is exactly how that happens
    // seven times, so this walks every cockpit screen and demands a setView somewhere OTHER
    // than the sidebar it just left. Payroll and Send Invoice had NONE when the rows went;
    // the Review tool strip and the "Send an invoice" button are those doors.
    const app = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
    const views = fs.readdirSync(new URL("../src/components/views", import.meta.url)).filter(f => f.endsWith(".jsx"));
    const bodies = [app, ...views.map(f => fs.readFileSync(new URL(`../src/components/views/${f}`, import.meta.url), "utf8"))]
      .map(t => t.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^[ \t]*\/\/.*$/gm, " "));
    // The sidebar block itself must not count as a door — that is the thing being removed.
    const sidebarStart = app.indexOf('<nav aria-label="Main"'), sidebarEnd = app.indexOf("</nav>");
    const appSansSidebar = app.slice(0, sidebarStart) + app.slice(sidebarEnd);
    bodies[0] = appSansSidebar;
    const joined = bodies.join("\n");
    // ★★ THE STRIP IS GONE (C322): "link from the issues instead." Payroll's and Matching's
    // doors are now CARDS on Review — built by the pure `waitingOnYou` from the durable
    // intake row / the match queue, each carrying `goTo`, rendered with `setView(c.goTo)`.
    // A literal grep cannot see that door, so it is proved across the seam: the module
    // produces a card whose `goTo` is the screen, AND the screen renders cards from it.
    const review = fs.readFileSync(new URL("../src/components/views/ReviewView.jsx", import.meta.url), "utf8");
    expect(review).toMatch(/const waiting = waitingOnYou\(\{ intakeRows, matchQueue, uploadQueue \}\)/);   // C370 widened the inputs
    expect(review).toMatch(/waiting\.map\(\(c\) =>[\s\S]{0,1400}setView\(c\.goTo\)/);   // window widened in C370 — the reload branch sits before the goTo button
    expect(review).not.toMatch(/REVIEW_TOOLS/);            // no standing strip
    const held = heldPayrollCards([{ id: "i1", status: "held_for_review", detail: `${PAYROLL_HOLD_PREFIX}it doesn't foot.`, filename: "gusto.csv" }]);
    expect(held.map((c) => c.goTo)).toEqual(["payroll"]);
    expect(matchingCard([{ id: "m1" }])?.goTo).toBe("matching");
    const viaCard = new Set(["payroll", "matching"]);
    // ★ C794 — "+ New entry" on the Team queue is the door for `add` (the accountant's Transactions screen, which
    // held "+ Add entry", is gone); `contracts` opens from New entry's "Contract / Agreement".
    expect(review).toContain('setView && setView("add")');
    for (const v of ["bank", "recon", "matching", "payroll", "contracts", "send-invoice", "add"]) {
      const literal = (joined.match(new RegExp(`(setView|navTo)\\("${v}"\\)`, "g")) || []).length;
      expect([v, literal > 0 || viaCard.has(v)]).toEqual([v, true]);
    }
    // ★ AND THE FACT WORTH PINNING: Payroll's ONLY door is the card. If the card ever goes,
    // this fails on Payroll by name rather than on a count.
    expect((joined.match(/(setView|navTo)\("payroll"\)/g) || []).length).toBe(0);
  });

  it("★ every sidebar row is a view this seat may actually open (no row leads to a bounce)", () => {
    // A nav row the guard then refuses is worse than no row: it teaches you that
    // clicking is how you find out. Both seats, every row.
    for (const opts of [client, reviewer, { ...reviewer, isPlatformAdmin: true }])
      for (const v of sectionViewIds(visibleNav(opts).sections).filter((x) => !NAV_ACTIONS.includes(x)))   // C636 — "Ask" opens the assistant
        expect([opts.role, v, canSeeView(v, opts)]).toEqual([opts.role, v, true]);
  });

  it("★ the Settings rows appear only while you are standing in Settings", () => {
    expect(navItems(visibleNav(reviewer))).not.toContain("team");
    const inSettings = visibleNav({ ...client, inSettings: true });
    expect(navItems(inSettings)).toContain("team");
    expect(inSettings.sections.at(-1).label).toBe("Settings");
    // Team stays owner-only, exactly as the old sub-nav had it.
    expect(navItems(visibleNav({ role: "admin", inSettings: true }))).not.toContain("team");
  });

  it("★★ ONE VOCABULARY — every label, both seats, passes the zero-accounting-knowledge bar", () => {
    // C314 gave the CPA "Payables"/"Receivables" and the owner "Bills to pay"/"Money owed to
    // you", and pinned that the CPA KEEPS the accounting words. C320 reverses that on the
    // operator's call: one nav, one set of labels, the plain one. §9 exempts reviewer copy
    // from the jargon bar; it never required jargon, and a CPA reading "Bills to pay"
    // loses nothing.
    for (const opts of [client, reviewer, { ...reviewer, isPlatformAdmin: true }])
      for (const [, label] of visibleNav(opts).sections.flatMap(s => s.items))
        expect([label, containsOwnerJargon(label)]).toEqual([label, false]);
    const labels = [...namedViews(), ...visibleNav(reviewer).sections.flatMap(s => s.items)].map(([, l]) => l);
    expect(labels).toContain("Bills to pay");
    expect(labels).toContain("Money owed to you");
    expect(labels).toContain("Team queue");
    expect(labels).not.toContain("Payables");
    expect(labels).not.toContain("Receivables");
    // The bar itself still has teeth (the C314 plural fix).
    expect(containsOwnerJargon("Payables")).toBe(true);
    expect(containsOwnerJargon("Receivables")).toBe(true);
  });

  it("★ activeNavItem highlights one row, and every non-row screen lights the row it belongs to", () => {
    expect(activeNavItem("dashboard")).toBe("home");        // the legacy id is still Home
    // C794 — the owner's semantics only: the lists Money opens light Money, a Team queue tool lights the Team queue.
    expect(activeNavItem("detail")).toBe("money");          // the drill belongs to Money
    expect(activeNavItem("books")).toBe("money");
    expect(activeNavItem("send-invoice")).toBe("money");    // billing a customer → Money
    expect(activeNavItem("add")).toBe("review");            // hand entry is a Team queue tool now
    expect(activeNavItem("contracts")).toBe("review");      // contracts are a Team queue tool now
    expect(activeNavItem("recon")).toBe("review");          // a workbench tool is the review layer at work
    expect(activeNavItem("coa")).toBe("settings-more");
    expect(activeNavItem("tax1099")).toBe("tax");
    expect(activeNavItem("nonsense")).toBe("nonsense");     // highlights nothing; never throws
  });

  it("EVERY view id resolves the same way for both seats — the full table", () => {
    const table = ALL_VIEW_IDS.map(v => [v, canSeeView(v, client), canSeeView(v, reviewer)]);
    // C792 — the Shadow team can open everything, the Admin panel included.
    for (const [v, , rev] of table) expect([v, rev]).toEqual([v, true]);
    // A client can open exactly the declared client set — no more, no less.
    const clientOk = table.filter(([, cli]) => cli).map(([v]) => v).sort();
    expect(clientOk).toEqual([...new Set(CLIENT_VIEW_IDS)].sort());
  });

  it("every surface that is a JOB rather than a record is gated for a client", () => {
    // Narrowed by C313/C314: `books`, `ap`, `ar`, `vendors`, `customers` and `docs` are
    // the client's own records. What is left is genuinely a workbench — plus `contracts`
    // and `send-invoice`, deliberately listed so that moving them is a decision someone
    // makes rather than something that quietly happens.
    const workbench = ["contracts", "bank", "recon", "matching", "payroll"];
    for (const v of workbench) {
      expect([v, canSeeView(v, client)]).toEqual([v, false]);
      expect([v, canSeeView(v, reviewer)]).toEqual([v, true]);
    }
    // …and the workbench has no sidebar existence for ANYONE now (C320) — a reviewer reaches
    // it from the review layer, a client cannot reach it at all.
    const clientRows = navItems(visibleNav(client));
    for (const v of workbench) expect([v, clientRows.includes(v)]).toEqual([v, false]);
    const reviewerRows = navItems(visibleNav(reviewer));   // C792 — the Shadow team's Team queue row
    for (const v of workbench) expect([v, reviewerRows.includes(v)]).toEqual([v, false]);
    expect(reviewerRows).toContain("review");
    expect(clientRows).not.toContain("review");
  });

  it("Home, Reports, the transaction drill and Settings stay open to a client", () => {
    for (const v of ["home", "dashboard", "reports", "detail", ...SETTINGS_VIEW_IDS]) {
      expect([v, canSeeView(v, client)]).toEqual([v, true]);
    }
  });

  it("the CPA Review queue and the manual-entry screen are cockpit-only", () => {
    for (const v of ["review", "add", "matching"]) expect([v, canSeeView(v, client)]).toEqual([v, false]);
  });

  it("an unknown or empty view id fails CLOSED for a client", () => {
    for (const v of ["", null, undefined, "some-future-tab"]) expect(canSeeView(v, client)).toBe(false);
  });

  it("the admin panel needs a platform admin — any company role (C792: no cockpit seat any more)", () => {
    expect(canSeeView("admin", { role: "accountant" })).toBe(false);
    expect(canSeeView("admin", { role: "owner" })).toBe(false);
    expect(canSeeView("admin", { role: "accountant", isPlatformAdmin: true })).toBe(true);
    expect(canSeeView("admin", { role: "owner", isPlatformAdmin: true })).toBe(true);
  });
});

describe("(3) route guard — a stale link goes Home, never to an error", () => {
  const client = { role: "owner" };
  it("every gated view redirects a client to Home", () => {
    const gated = ALL_VIEW_IDS.filter(v => !CLIENT_VIEW_IDS.includes(v));
    expect(gated.length).toBeGreaterThan(5);              // the guard is actually guarding something
    for (const v of gated) expect([v, navRedirect(v, client)]).toEqual([v, "home"]);
  });
  it("an allowed view is left alone (null = stay put, no redirect loop)", () => {
    for (const v of CLIENT_VIEW_IDS) expect([v, navRedirect(v, client)]).toEqual([v, null]);
    expect(navRedirect("home", client)).toBeNull();       // and Home can never redirect to itself
  });
  it("the Shadow team is never redirected off a workbench surface", () => {
    for (const v of BOOKS_GROUP) expect([v, navRedirect(v, { role: "owner", isPlatformAdmin: true })]).toEqual([v, null]);   // C792
  });
  it("the bounce copy assumes zero accounting knowledge", () => {
    expect(containsOwnerJargon(GATED_VIEW_REDIRECT_COPY)).toBe(false);
    expect(GATED_VIEW_REDIRECT_COPY).toMatch(/our team/i);   // C739 — the Shadow team
    expect(GATED_VIEW_REDIRECT_COPY).not.toMatch(/permission|denied|not allowed|error|unauthor/i);
  });
});

describe("(4) C792 — no 'Preview as owner': there is one app", () => {
  it("a role sees the same app as the owner (only the Shadow team adds two rows)", () => {
    for (const role of ["accountant", "admin", "viewer"]) {
      expect(visibleNav({ role }).sections.find((x) => x.id === "main")).toEqual(visibleNav({ role: "owner" }).sections.find((x) => x.id === "main"));
    }
  });
});

// ── Source contracts. There is no DOM in this suite, so the WIRING is pinned by
// reading the source: the chrome must render FROM the helper (not a second, drifting
// tab list), and no client-facing surface may hold an unguarded link into the cockpit.
describe("(5) the chrome renders from the helper, and Home never links a client into the cockpit", () => {
  const app = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const dash = fs.readFileSync(new URL("../src/components/views/DashboardView.jsx", import.meta.url), "utf8");

  it("App.jsx derives the seat and renders the SIDEBAR from visibleNav", () => {
    expect(app).toMatch(/from ["']\.\/lib\/nav["']/);
    expect(app).toMatch(/const navSeat = useMemo\(\s*\(\) => visibleNav\(/);
    expect(app).toMatch(/navSeat\.sections\.map\(/);
    // The old two-row chrome is gone, not merely unused — a second nav shape left in
    // place is a second thing that can drift.
    expect(app).not.toMatch(/navSeat\.tabs/);
    expect(app).not.toMatch(/navSeat\.booksSubtabs/);
  });

  it("★ the sidebar's rows come from the helper, not from a second list in the chrome", () => {
    // Every label a person reads must live in nav.js. A literal row assembled in JSX is
    // exactly how the guard and the screen come to disagree about what exists.
    //
    // ★ SCOPED TO THE SIDEBAR BLOCK, NOT THE FILE. The first draft banned these strings
    // anywhere in App.jsx and tripped on a misroute confirmation — "routed it to Bank
    // Import" — which is a sentence about a destination, not a nav row. A guard that
    // fails for a reason it does not mean is a guard nobody will trust.
    const sidebar = app.slice(app.indexOf('<nav aria-label="Main"'), app.indexOf("</nav>"));
    expect(sidebar.length).toBeGreaterThan(400);   // refuse to pass on a slice that found nothing
    for (const label of ["Money owed to you", "Bills to pay", "Transactions", "Review"])
      expect([label, sidebar.includes(`"${label}"`)]).toEqual([label, false]);
    const nav = fs.readFileSync(new URL("../src/lib/nav.js", import.meta.url), "utf8");
    for (const label of ["Money owed to you", "Bills to pay", "Transactions", "Team queue", "Bank Import", "Reconcile", "Matching", "Payroll"])   // C792 — "Review" reads "Team queue"
      expect([label, nav.includes(`"${label}"`)]).toEqual([label, true]);
  });

  it("the old hardcoded tab array is GONE (one source of truth, not two)", () => {
    expect(app).not.toMatch(/id:"books", label:"Books"/);
    expect(app).not.toMatch(/id:"review", label:"Review"/);
  });

  it("the route guard is wired to navRedirect and lands on Home", () => {
    const guard = app.match(/const to = navRedirect\([\s\S]{0,320}?GATED_VIEW_REDIRECT_COPY\);/);
    expect(guard).not.toBeNull();
    expect(guard[0]).toContain("setViewRaw(to)");
  });

  // ONE DOOR, and the door itself refuses. Hiding the button is not enough — a hidden
  // button is one careless edit away from being visible again — so the invariant is
  // structural: Home reaches every destination ONLY through `navTo`, which returns early
  // for anything this seat's view list does not contain. (Same shape as the C192
  // `lineDbId` rule: grep-enforceable.)
  it("Home has no direct link out — every destination goes through the one door", () => {
    const GATED = /setView\("(bank|matching|review|contracts|books|recon|payroll|docs|ap|ar|send-invoice|vendors|customers)"\)/g;
    const lines = dash.split("\n");
    const direct = lines
      .map((line, i) => [i + 1, line])
      .filter(([, line]) => GATED.test(line) && !line.trim().startsWith("//"))
      .map(([n, line]) => `${n}: ${line.trim().slice(0, 80)}`);
    expect(direct).toEqual([]);
    // ★★ THE DOOR ASKS THE SEAT'S VIEW LIST, NOT WHETHER THIS IS THE COCKPIT (C313).
    // A flat client refusal was right while a client had two screens and became wrong
    // the moment they had six: the anomaly cards fall back to `setView("books")`, so a
    // seat-shaped refusal would leave a client clicking a row on their own home page
    // and getting nothing. One list, consulted by both the sidebar and this door.
    expect(dash).toMatch(/const navTo = \(viewId, before\) => \{\s*\n\s*if \(navSeat && !navSeat\.viewIds\.includes\(viewId\)\) return;/);
    expect(dash).not.toMatch(/const goCockpit =/);
    // …and the door is actually used: Home's waiting list and its numbers go through it.
    // (C794 — the literal navTo("bank"/"matching"/"review"/"books") doors went with the accountant's Home.)
    expect(dash).toMatch(/<HomeWaitingList navTo=\{navTo\} \/>/);
    expect(dash).toMatch(/f\.go \? \(\) => navTo\(f\.go\)/);
  });

  // C794 — the trust panel's Review door went with the accountant's Home (TrustPanel.jsx deleted).

  it("the client-seat replacement copy passes the Cardinal-Principle bar", () => {
    const clientCopy = [
      "We've got your statement — our team will add these to your books.",
      "A few things from your statement need a second look — our team is on it.",
      "We've read your agreement — our team will record it.",
      "We couldn't tell what one of your files was — it's saved in Documents, and our team will take a look.",
      "Got it — we've saved that for our team to add to your books.",
      "Got it — we've saved your statement for our team to add to your books.",
    ];
    for (const c of clientCopy) {
      expect([c, containsOwnerJargon(c)]).toEqual([c, false]);           // no accounting concepts
      const waiting = fs.readFileSync(new URL("../src/lib/homeWaiting.js", import.meta.url), "utf8");   // C375 — three of these moved into Home's one list
      expect([c, dash.includes(c) || app.includes(c) || waiting.includes(c)]).toEqual([c, true]); // and it's actually on screen
    }
  });

  it("★★ a client's file reaches intake and NEVER navigates them into the cockpit", () => {
    // ★ THE PROPERTY, NOT THE MECHANISM. This used to assert that all three of bank /
    // payroll / QBO were STASHED for the accountant — and O116 changed payroll to run in
    // place, so the assertion failed on a change that honours everything it was protecting.
    // Rewriting it to name the property instead: a client's drop must be ACCOUNTED FOR and
    // must not throw them onto a reviewer screen. Stashing was one way to achieve that;
    // processing it where it lands is a better one.
    const route = app.slice(app.indexOf("const routeFileToType"), app.indexOf("const persistBankStatement"));

    // Bank and QuickBooks are saved for our team — for everyone now (C794: no reviewer branch).
    expect(route).toMatch(/if \(type === "bank_statement" \|\| type === "qbo"\) \{[\s\S]{0,200}setPendingImportFile\(\{ type, file \}\);[\s\S]{0,200}return;/);
    expect(route).not.toMatch(/isReviewerSeat/);

    // Payroll is HANDLED instead — and, critically, handled FIRST, so nothing before it
    // can fall through to a `setView` that would move them.
    const payrollBranch = route.indexOf('if (type === "payroll") { handlePayrollFile(file, { intakeId, documentId }); return; }');   // C625
    expect(payrollBranch).toBeGreaterThan(-1);
    expect(payrollBranch).toBeLessThan(route.indexOf('type === "bank_statement" || type === "qbo"'));
    expect(route.slice(0, payrollBranch)).not.toMatch(/setView\(/);

    // ★ No drop opens the bank workbench or the QuickBooks import screen any more.
    expect(route).not.toMatch(/setView\("bank"\)/);
    expect(route).not.toMatch(/setView\("onboard"\)/);
  });
});
