import React from "react";
import { VIEW_ONLY_UPLOAD_COPY } from "../../lib/constants";
import { heldStatementQuestions } from "../../lib/statementLifecycle";
import { keepUnanswered } from "../../lib/uploadQueueTile";
import { CHECKLIST_COPY, BUSINESS_MODAL_INTRO, BUSINESS_SAVE_HINT, DROPZONE_COPY } from "../../lib/firstRun";
import { categoryLabel, showCodesFor } from "../../lib/categoryLabel";
import { plainWriteError } from "../../lib/plainWriteError";
import { homeWaitingList, waitingHeadline, ownerNeedHeadline, WAIT, monthReadyToSign } from "../../lib/homeWaiting";
import { useCompletenessState, statementNeedsFrom } from "./MonthStatus";
import { trialReminder } from "../../lib/billing";
import ReceiptsToAdd from "../ReceiptsToAdd";
import PersonalSort from "../PersonalSort";   // C779
import AddToHomeScreen from "../AddToHomeScreen";
import Icon from "../Icon";
import { firstUnsignedMonth } from "../../lib/workbench";
import { monthLabel as ownerMonthLabel } from "../../lib/ownerTrust";
import { markNewSince, sinceLastLookedHeader } from "../../lib/sinceLastLooked";
import { createPortal } from "react-dom";
import { useERP } from "../ERPContext";
import { invoiceOutcomeCopy } from "../../lib/uploadOutcome";
import { ownerActivityText } from "../../lib/activityFeed";
import { collapseExpandedRows, listAmount, classifyTxn, displayParty } from "../../lib/txnPresent";
import { glIsRevenue, glIsExpense, glIsBalSheet, glPLType } from "../../lib/gl";
import { addDaysYMD, fmtSignedMoney, initials, vendorColor, fmtDate, fmtMoney, fmtApprox, todayLocal, ymdLocal, plural, monthsLeftYMD } from "../../lib/format";
import { getAuthHeaders } from "../../lib/supabase";
import { plan1099ForYear } from "../../lib/form1099";
import { bankLineQuestionCards } from "../../lib/statementQuestions";
// C557 — the business-type list is the template list. It was typed out here, so a new type
// needed two edits and the second one could be missed (C556 recorded it).
import { BUSINESS_TYPES } from "../../lib/coaTemplates";
import { LEGAL_FORMS } from "../../lib/tax";
import VendorTeachIn from "../VendorTeachIn";   // C563
import { nextUrgentDeadline, nextWaitingDeadline, taxEstimate, deadlineIsWaiting, profileForYear, paidForYear } from "../../lib/tax";
import { setAsideLine, lastYearBalanceLine } from "../../lib/taxSetAside.js";   // C697, C704
import PayFromSelect, { usePayFromOptions } from "../PayFromSelect";   // C710
import { payFromByKey, payFromForMethod } from "../../lib/payFrom";
import { reminderMailto, customerEmail } from "../../lib/invoiceReminder";   // C702
import { currentPeriodRange, signedPL, businessHealth, cardBalanceOwed, computeNetIncome, computeRevenue, computeExpenses, computeBurnRate, burnRateDetail, computeRunway, computeAR, computeAP, glAccountBalance, owedAmount, openReceivablesGL, openPayablesGL } from "../../lib/reports";
import { hasLiveBankConnection, bankSaysLines, BANK_FEED_COPY } from "../../lib/bankFeed";
import OwnerBankLines from "../OwnerBankLines";
import HomeBankSync from "../HomeBankSync";
import { onboardingSteps, onboardingChecklistVisible, ONBOARDING_STEP_ORDER, ONBOARDING_OPTIONAL_STEPS, ONBOARDING_STEP_COPY, onboardingProgressCopy } from "../../lib/onboarding";
import { statementSummaryCopy } from "../../lib/workbench";
import { dropZoneOutcomeCopy } from "../../lib/statementLifecycle";
// (C729 — ownerAnomalyLine moved off Home with the books panel)
import ClarificationFlow, { ClarificationStepper } from "../ClarificationFlow";
import TrustPanel from "./TrustPanel";
import { t } from "../../lib/theme";
import { useDrillStack } from "../../lib/useDrillStack";
import DrillNav from "../ui/DrillNav";
import TransactionDetailPanel from "../TransactionDetailPanel";
import { sortByUrgency } from "../../lib/cardUrgency";
import { QUEUE_TONE, queueIsSettled, queueItemChip, queueItemIcon, queueItemTone, queueCensus, queueSummaryCopy, queueItemStatusCopy, NOT_DOCUMENT_ACTION } from "../../lib/uploadQueueTile";
import { budgetCopy } from "../../lib/aiBudget";

// Breadcrumb label for a dashboard drill layer (used by the shared onion-nav stack).
const drillLabel = (l) => {
  if (!l) return "";
  if (l.type === "txn") return l.label || "Transaction";
  if (l.type === "expenses") return l.vendor || l.cat || "Expenses";
  if (l.type === "burn") return l.month ? (l.monthLabel || l.month) : "Burn Rate";
  return ({ revenue: "Revenue", net: "Net Income", cash: "Cash & Bank", runway: "Runway", ap: "Bills you owe", ar: "Money owed to you", expenses: "Expenses" })[l.type] || l.type;
};

// C543 — drill subtitles count entries, not flattened lines.
const entryCount = (rows) => new Set((rows || []).map((r) => String(r.db_entry_id != null ? r.db_entry_id : String(r.id ?? "").split("_")[0]))).size;
// C639 — how many recent items an owner's Home lists before pointing at Money.
export const HOME_OWNER_ACTIVITY_COUNT = 5;
// C731 — the accountant's "what's changed" list shows this many, then "Show more".
export const HOME_CHANGES_COUNT = 10;

export default function DashboardView() {
  const { CHART_OF_ACCOUNTS, CONTRACT_TYPES, aiStep, aiSuggestion, allProjects, allVendorNames, apView, applyGaapAnswer, applyMatch, arAgingLoading, arAgingNarration, arView, auditActionFilter, auditLog, auditSearch, bankAccounts, bankDragOver, bankFileName, bankProcessing, bankProgress, bankStep, bankTransactions, basisMode, bookBankTransactions, bookToDb, glCash, chatBottomRef, chatHistory, chatLoading, chatOpen, checkWatchTriggers, clarificationQueue, classifyFile, coaAddDraft, coaEditDraft, coaEditingCode, coaShowAdd, companies, companySettings, contacts, contractDragOver, contractProcessing, contractView, contracts, createOrUpdateContact, currentCompany, customCOA, customProjects, customersEditDraft, customersEditingId, deleteConfirm, deleteJournalEntry, dismissMatch, docLibrary, docsFilterType, docsPreview, dragOver, fileStoreRef, fileToBase64, filteredInvoices, form, getAccountByRole, handleBankFile, handleBookInvoice, handleChatSend, handleContractFile, handleFileSelect, handleFormChange, handleUniversalUpload, hasUnread, inputStyle, invoices, isAILoading, labelStyle, loadAllData, loadContractsFromDB, logAudit, mainContentRef, markPaid, matchHistory, matchQueue, netIncome, notification, onNewCompany, onSignOut, onSwitchCompany, onViewChange, openingBalBalances, openingBalances, payrollDragOver, payrollImports, payrollProcessing, persistContact, persistContract, persistJournalEntry, persistRecode, persistedView, postAllContractEntries, postContractEntry, processUploadItem, reconciliations, bankMatch, recurring, recurringNewRec, recurringSuggestions, acceptRecurringSuggestion, dismissRecurringSuggestion, anomalies, dismissAnomaly, onboardingUploadDone, businessModalOpen, setBusinessModalOpen, saveBusinessProfile, completeOnboarding, companyDataLoaded, reportDateFrom, reportDateTo, reportRange, reportType, rules, runFullAI, runMatchingEngine, selectedContract, selectedInvoice, sendInvoiceDraftState, sendInvoiceShowPreview, sentInvoiceDraft, sentInvoices, session, setAiStep, setAiSuggestion, setApView, setArAgingLoading, setArAgingNarration, setArView, setAuditActionFilter, setAuditLog, setAuditSearch, setBankAccounts, setBankDragOver, setBankFileName, setBankProcessing, setBankProgress, setBankStep, setBankTransactions, setBasisMode, setChatHistory, setChatLoading, setChatOpen, setClarificationQueue, setCoaAddDraft, setCoaEditDraft, setCoaEditingCode, setCoaShowAdd, setCompanySettings, setContacts, setContractDragOver, setContractProcessing, setContractView, setContracts, setCustomProjects, setCustomersEditDraft, setCustomersEditingId, setDeleteConfirm, setDocLibrary, setDocsFilterType, setDocsPreview, setDragOver, setForm, setHasUnread, setInvoices, setIsAILoading, setMatchHistory, setMatchQueue, setNotification, setOpeningBalBalances, setOpeningBalances, setPayrollDragOver, setPayrollImports, setPayrollProcessing, setRecurring, setRecurringNewRec, setReportDateFrom, setReportDateTo, setReportRange, setReportType, setRules, setSelectedContract, setSelectedInvoice, setReturnTo, setSendInvoiceDraftState, setSendInvoiceShowPreview, setSentInvoiceDraft, setSentInvoices, setSettingsDraft, setSettingsLogoPreview, setSettingsSaved, setUniversalDragOver, setUnknownDocs, setUploadQueue, setUploadedFile, setVendorFilter, setVendorsEditDraft, setVendorsEditingId, setVendorsSelectedContact, setView, setViewRaw, settingsDraft, settingsLogoPreview, settingsSaved, showNotification, storeDocument, supabase, totalExpenses, totalRevenue, universalDragOver, unknownDocs, uploadActiveRef, uploadQueue, aiBudget, uploadedFile, vendorFilter, vendorSummary, vendorsEditDraft, vendorsEditingId, vendorsSelectedContact, view, navSeat, heldQuestions, heldUnreadable, reloadHeldIntake, setChatPrefill, filedDeadlines, filedDeadlinesPrev, cutoffDate, estPaidThisYear, estPaidPrevYear , bankConnections } = useERP();
  // C197 — CPA cockpit vs client seat. Home is the ONE surface both seats share, so
  // every link out of it that lands in the workbench must become plain status text for
  // a client: a button that bounces you straight back is worse than no button at all.
  const cockpit = navSeat ? navSeat.isReviewerSeat : true;
  // ★★★ THE ONE DOOR OUT OF HOME. Every destination goes through it, and it refuses
  // anything THIS SEAT MAY NOT OPEN — so a gated link can never fire from the client
  // experience even if a future edit forgets to hide the button. Enforced by grep
  // (tests/iaCollapse.test.js): no direct setView("bank"|"matching"|…) in this file.
  //
  // ★★ IT ASKS THE SEAT'S VIEW LIST, NOT `cockpit` (C313). It used to refuse a client
  // outright, which was right while a client could open exactly two screens — and
  // became WRONG the moment Transactions, Customers, Vendors and Documents became
  // theirs: the fallback at the anomaly cards is `setView("books")`, so a flat refusal
  // would have left a client clicking a row on their own home page and getting nothing.
  // Consulting `viewIds` means the door widens exactly as the seat does, with no second
  // list to keep in step — which is the same reason the sidebar reads it too.
  //
  // ★ AND IT IS `navTo`, NOT `goCockpit`, BECAUSE THE NAME WAS THE DOCUMENTATION. A
  // function still called "go to the cockpit" that now opens a client's own records is
  // a comment that lies in the one place nobody re-reads.
  const navTo = (viewId, before) => {
    if (navSeat && !navSeat.viewIds.includes(viewId)) return;
    if (before) before();
    setView(viewId);
  };
  const [burnModalOpen, setBurnModalOpen] = React.useState(false);
  const [queueDetailsOpen, setQueueDetailsOpen] = React.useState(false);   // U2 (C376)
  const [burnDrill, setBurnDrill] = React.useState({ cat:null, vendor:null }); // expense drill-down path
  // Shared onion-layer drill navigation (drillStack) — drilling pushes a layer, Back pops
  // exactly one, Forward re-advances, the breadcrumb jumps to any level. setDashDrill is kept
  // as a thin push/reset shim so every existing "drill here" call site works unchanged.
  const drill = useDrillStack({ rootLabel: "Dashboard", labelOf: drillLabel });
  const setDashDrill = (layer) => { if (layer == null) drill.reset(); else drill.push(layer); };
  const [anomExpanded, setAnomExpanded] = React.useState(false); // anomaly card expand/collapse
  const [bizType, setBizType] = React.useState(""); // business-type modal draft
  const [bizFye, setBizFye] = React.useState("12-31");
  const [bizForm, setBizForm] = React.useState(null);
  const [teachOpen, setTeachOpen] = React.useState(false);   // C563 — vendor teach-in from the setup checklist
  const { isViewer, isOwner, hasAttester, taxAssets, cashGlCodes } = useERP();
  const hasAccountant = hasAttester !== false;   // C574 — unknown counts as "has one", so we never claim they have none on a failed read   // C563 — a viewer cannot write rules, so is not offered teach-in · C564 — only the owner can invite   // C559 — null = untouched, "" = "I'm not sure"

  // Navigate to a Settings view, then scroll to a specific section once it renders.
  // C583 — the visible upload box (the file input inside it is display:none and cannot be scrolled to).
  const scrollToUploadZone = () => document.getElementById("universal-upload-zone")?.scrollIntoView({ behavior:"smooth", block:"center" });
  const goToSection = (view, anchorId) => {
    setView(view);
    setTimeout(() => document.getElementById(anchorId)?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
  };

  // ── Onboarding step completion (Item 54) — pure logic in src/lib/onboarding.js ──
  const { obHasBiz, obHasBank, obHasOpening, obHasUpload, obAllDone, requiredDone } =
    onboardingSteps({ companySettings, bankAccounts, openingBalances, invoices, onboardingUploadDone: onboardingUploadDone || hasLiveBankConnection(bankConnections) });   // C784 — a connected bank is the first statement
  // When everything's done, show the success card briefly, then persist completion.
  React.useEffect(() => {
    if (!companySettings.onboardingComplete && obAllDone && completeOnboarding) {
      const t = setTimeout(() => completeOnboarding(), 2500);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [obAllDone, companySettings.onboardingComplete]);
  // C731 — the accountant's "what's changed" list: the latest few, then "Show more".
  const [feedCount, setFeedCount] = React.useState(HOME_CHANGES_COUNT);
  // ★ C731 — when this person last opened this company's Home (per browser; may be missing).
  // Read once per company, then stamped with now — so the marks show what's new since the
  // previous visit, and stay put while they look around.
  const seenKey = cockpit && currentCompany?.id ? `sc.homeSeen.${currentCompany.id}` : null;
  const [lastSeen, setLastSeen] = React.useState(null);
  React.useEffect(() => {
    if (!seenKey) return;
    let prev = null;
    try { prev = window.localStorage.getItem(seenKey); } catch { prev = null; }
    setLastSeen(prev);
    try { window.localStorage.setItem(seenKey, new Date().toISOString()); } catch { /* storage blocked: nothing marked, header says "Latest changes" */ }
  }, [seenKey]);
  const [apPayId, setApPayId] = React.useState(null); // inline "mark paid" row in the AP drill
  const [apPayMethod, setApPayMethod] = React.useState("ach");
  // ★ C710 — "Paid from" here too: Home's bills panel took every payment from Cash, so a bill paid
  // by card lowered checking (and the toast named the card)
  const apPayFromOpts = usePayFromOptions();
  const [apPayFrom, setApPayFrom] = React.useState(null);
  const [apPayDate, setApPayDate] = React.useState(todayLocal());
  const goReports = () => { setReportType && setReportType("pl"); setView("reports"); };
  const cardHover = (on) => (e) => { e.currentTarget.style.borderColor = on ? "var(--sc-gold)" : "var(--sc-border)"; e.currentTarget.style.transform = on ? "translateY(-2px)" : "none"; };

  // ── UNIFIED DASHBOARD DRILL-DOWN (shared onion-nav stack, in-place) ──
  if (drill.current) {
    // A transaction is the deepest onion layer; it renders as a slide-in over its PARENT list
    // (so Back pops the txn → the exact list it came from, never home). `d` = the list layer.
    const cur = drill.current;
    const _stack = drill.state.stack;
    const isTxn = cur.type === "txn";
    const d = isTxn ? (_stack[_stack.length - 2] || cur) : cur;
    const fmt = fmtSignedMoney;   // C494 — the totals on this screen are leg-signed (C489–C491); a net credit must show its sign
    const today = new Date();
    const exp = invoices.filter(i => glIsExpense(i.gl_code) && i.status!=="voided");
    const rev = invoices.filter(i => glIsRevenue(i.gl_code) && i.status!=="voided");
    // The Net Income drill is the BREAKDOWN of the dashboard tile's number, so it MUST
    // use the same period boundary as the tile (current fiscal year). exp/rev above are
    // all-time (kept for the trailing-6-month burn chart, which crosses the year start);
    // the revenue/expenses/net DRILLS use these fiscal-year-scoped views so they tie to
    // the tile by construction (was all-time → pulled prior-period expenses).
    const fyYear = today.getFullYear();
    const fyFrom = currentPeriodRange("fy", { today: ymdLocal(today), fiscalYearEnd: companySettings?.fiscalYearEnd || "12-31", cutoffDate: cutoffDate || null }).from || `${fyYear}-01-01`, fyTo = ymdLocal(today);   // C726 — the tile's fiscal year   // C725 — the tile's own window (Jan 1 to today): a future-dated entry was in the drill and not the tile
    const inFY = i => i.date && i.date >= fyFrom && i.date <= fyTo;
    const expFY = exp.filter(inFY);
    const revFY = rev.filter(inFY);
    // Open payables/receivables: GL-truth — only entries that actually touch the A/P (A/R)
    // account leg and are still unpaid (uncollected), so the drill list matches the card's
    // count/total and ties to glAccountBalance. (Was "any expense/revenue not paid/collected",
    // which pulled in direct-cash entries — e.g. a Stripe payout booked Dr Cash / Cr Revenue —
    // that never created a payable/receivable.)
    const apCodeD = getAccountByRole?.("accounts_payable")?.code, arCodeD = getAccountByRole?.("accounts_receivable")?.code;   // C614
    const openAP = openPayablesGL(invoices, getAccountByRole?.("accounts_payable")?.code);
    const openAR = openReceivablesGL(invoices, getAccountByRole?.("accounts_receivable")?.code);

    // Breadcrumb + forward/back now come from the shared drill stack (drill.crumbs / drill.canBack…).

    // C614 — `amountOf`: what each row OWES (a taxed invoice's full receivable), for the open lists.
    const txnRows = (arr, color="var(--sc-text)", amountOf = (i) => i.amount) => arr.length===0
      ? <div style={{ padding:"28px 18px", fontSize:13, color:"var(--sc-text-2)", textAlign:"center" }}>No transactions here.</div>
      : [...arr].sort((a,b)=>(b.date||"").localeCompare(a.date||"")).map(inv=>(
          <div key={inv.id} onClick={()=>drill.push({ type:"txn", id: inv.id, label: inv.vendor||"Transaction" })}
            onMouseEnter={e=>e.currentTarget.style.background="var(--sc-surface-2)"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}
            style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12, padding:"11px 18px", cursor:"pointer", borderTop:"1px solid var(--sc-surface-2)" }}>
            <div style={{ display:"flex", alignItems:"center", gap:12, minWidth:0 }}>
              <span style={{ fontSize:11, color:"var(--sc-text-2)", width:80, flexShrink:0 }}>{fmtDate(inv.date)||"—"}</span>
              <span style={{ width:28, height:28, borderRadius:8, background:vendorColor(inv.vendor), display:"flex", alignItems:"center", justifyContent:"center", fontSize:10, fontWeight:700, color:"var(--sc-on-accent)", flexShrink:0 }}>{initials(inv.vendor)}</span>
              <div style={{ minWidth:0 }}>
                <div style={{ fontSize:13, fontWeight:500, color:"var(--sc-text)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{inv.vendor||"—"}</div>
                <div style={{ fontSize:11, color:"var(--sc-text-2)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{inv.description||"—"}</div>
              </div>
            </div>
            <div style={{ display:"flex", alignItems:"center", gap:12, flexShrink:0 }}>
              <span style={{ fontSize:10, color:"var(--sc-text-2)", fontFamily: cockpit ? "monospace" : undefined, background:"var(--sc-surface-2)", padding:"1px 6px", borderRadius:4 }}>{cockpit ? inv.gl_code : categoryLabel(inv.gl_code, inv.gl_name)}</span>
              <span style={{ fontSize:13, fontFamily:"'DM Mono',monospace", color, width:104, textAlign:"right" }}>{fmt(amountOf(inv))}</span>
            </div>
          </div>
        ));

    const clickableRow = (key, left, right, onClick) => (
      <div key={key} onClick={onClick} onMouseEnter={e=>e.currentTarget.style.background="var(--sc-surface-2)"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}
        style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12, padding:"13px 18px", cursor:"pointer", borderTop:"1px solid var(--sc-surface-2)" }}>
        {left}
        <span style={{ display:"flex", alignItems:"center", gap:8, flexShrink:0 }}>{right}<span style={{ color:"var(--sc-text-mut)" }}>›</span></span>
      </div>
    );

    let title, subtitle, body;
    if (d.type==="revenue") {
      title = "Revenue transactions"; subtitle = `${entryCount(revFY)} entr${entryCount(revFY)!==1?"ies":"y"} · ${fmt(revFY.reduce((s,i)=>s+signedPL(i),0))}`;
      body = txnRows(revFY, "var(--sc-success)");
    } else if (d.type==="expenses" && !d.cat) {
      const cats = Object.values(expFY.reduce((a,i)=>{const k=i.gl_name||"Uncoded"; if(!a[k])a[k]={name:k,total:0,count:0}; a[k].total+=signedPL(i); a[k].count++; return a;},{})).sort((x,y)=>y.total-x.total);   // C491
      title = "Expenses by category"; subtitle = `${plural(cats.length, "category", "categories")} · ${fmt(expFY.reduce((s,i)=>s+signedPL(i),0))}`;
      body = cats.length===0 ? <div style={{ padding:"28px 18px", fontSize:13, color:"var(--sc-text-2)", textAlign:"center" }}>No expenses yet.</div> :
        cats.map(c=>clickableRow(c.name,
          <span style={{ fontSize:13, color:"var(--sc-text-2)" }}>{c.name} <span style={{ fontSize:11, color:"var(--sc-text-mut)" }}>· {c.count}</span></span>,
          <span style={{ fontSize:13, fontFamily:"'DM Mono',monospace", color:"var(--sc-error)" }}>{fmt(c.total)}</span>,
          ()=>setDashDrill({type:"expenses",cat:c.name})));
    } else if (d.type==="expenses" && d.cat && !d.vendor) {
      const inCat = expFY.filter(i=>(i.gl_name||"Uncoded")===d.cat);
      const vends = Object.values(inCat.reduce((a,i)=>{const v=i.vendor||"Unknown"; if(!a[v])a[v]={vendor:v,total:0,count:0}; a[v].total+=signedPL(i); a[v].count++; return a;},{})).sort((x,y)=>y.total-x.total);   // C491
      title = `${d.cat} — by vendor`; subtitle = `${plural(vends.length, "vendor")} · ${fmt(inCat.reduce((s,i)=>s+signedPL(i),0))}`;
      body = vends.map(v=>clickableRow(v.vendor,
        <span style={{ fontSize:13, color:"var(--sc-text-2)", display:"flex", alignItems:"center", gap:9 }}><span style={{ width:24, height:24, borderRadius:6, background:vendorColor(v.vendor), display:"flex", alignItems:"center", justifyContent:"center", fontSize:9, fontWeight:700, color:"var(--sc-on-accent)" }}>{initials(v.vendor)}</span>{v.vendor} <span style={{ fontSize:11, color:"var(--sc-text-mut)" }}>· {v.count}</span></span>,
        <span style={{ fontSize:13, fontFamily:"'DM Mono',monospace", color:"var(--sc-error)" }}>{fmt(v.total)}</span>,
        ()=>setDashDrill({type:"expenses",cat:d.cat,vendor:v.vendor})));
    } else if (d.type==="expenses" && d.vendor) {
      const txns = expFY.filter(i=>(i.gl_name||"Uncoded")===d.cat && (i.vendor||"Unknown")===d.vendor);
      title = `${d.vendor} — ${d.cat}`; subtitle = `${plural(entryCount(txns), "transaction")} · ${fmt(txns.reduce((s,i)=>s+signedPL(i),0))}`;
      body = txnRows(txns, "var(--sc-error)");
    } else if (d.type==="net") {
      // SAME source/period as the Net Income (YTD) tile (computeNetIncome over the FY
      // range) → the breakdown ties to the tile by construction, not a parallel sum.
      const r = computeRevenue(invoices, { from: fyFrom, to: fyTo });
      const e = computeExpenses(invoices, { from: fyFrom, to: fyTo });
      title = "Net income"; subtitle = `Profit & loss summary · ${fmtDate(fyFrom)} to today`;   // C726
      body = (<div style={{ padding:"8px 0" }}>
        {clickableRow("rev", <span style={{ fontSize:14, color:"var(--sc-text-2)" }}>Total Revenue</span>, <span style={{ fontSize:14, fontFamily:"'DM Mono',monospace", color:"var(--sc-success)" }}>{fmt(r)}</span>, ()=>setDashDrill({type:"revenue"}))}
        {clickableRow("exp", <span style={{ fontSize:14, color:"var(--sc-text-2)" }}>Total Expenses</span>, <span style={{ fontSize:14, fontFamily:"'DM Mono',monospace", color:"var(--sc-error)" }}>({fmt(e)})</span>, ()=>setDashDrill({type:"expenses"}))}
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"16px 18px", borderTop:"2px solid var(--sc-border)", marginTop:4 }}>
          <span style={{ fontSize:16, fontWeight:700 }}>Net {r-e>=0?"Income":"Loss"}</span>
          <span style={{ fontSize:18, fontWeight:700, fontFamily:"'DM Mono',monospace", color:r-e>=0?"var(--sc-success)":"var(--sc-error)" }}>{fmt(r-e)}</span>{/* C725 — the formatter prints its own minus ("--$3,000.00") */}
        </div>
        <div style={{ padding:"12px 18px" }}><button onClick={goReports} style={{ padding:"8px 16px", borderRadius:9, fontSize:12, fontWeight:600, background:"var(--sc-gold)", border:"none", color:"var(--sc-on-accent)", cursor:"pointer" }}>Open full P&amp;L report →</button></div>
      </div>);
    } else if (d.type==="cash") {
      // ★ C725 — the money that went through the CASH accounts the tile adds up (was chosen by source or a paid flag:
      // card lines and bills flagged paid were in, receipts booked straight to cash were out)
      const cashSet = new Set([...(cashGlCodes || [])].map(String));
      const cashTxns = invoices.filter(i => i.status !== "voided" && !i.deleted_at && (cashSet.has(String(i.gl_code)) || (!String(i.id).includes("_") && cashSet.has(String(i.secondary_gl_code)))));
      const ACCOUNT_KIND = { checking: "Checking", savings: "Savings", credit_card: "Credit card", loan: "Loan", cash: "Cash" };
      title = "Cash & bank"; subtitle = `${fmt(glCash)} in your books · ${(bankAccounts||[]).length} account${(bankAccounts||[]).length!==1?"s":""} · ${entryCount(cashTxns)} cash transactions`;   // C725 — the tile's own figure
      body = (<div>
        <div style={{ padding:"12px 18px", display:"flex", gap:10, flexWrap:"wrap" }}>
          {(bankAccounts||[]).length===0 ? <span style={{ fontSize:13, color:"var(--sc-text-2)" }}>No bank accounts yet — add one in Settings.</span> :
            (bankAccounts||[]).map((b,i)=>(
              <div key={b.id||i} onClick={()=>setView("settings")} style={{ cursor:"pointer", border:"1px solid var(--sc-border)", borderRadius:10, padding:"10px 14px", background:"var(--sc-bg)" }}>
                <div style={{ fontSize:13, fontWeight:600 }}>{b.name||"Account"}</div>
                <div style={{ fontSize:12, fontFamily:"'DM Mono',monospace", marginTop:2 }}>{b.gl_code ? fmt(Math.abs(glAccountBalance(b.gl_code, invoices))) : "—"}{(b.type === "credit_card" || b.type === "loan") ? " owed" : ""}</div>
                <div style={{ fontSize:11, color:"var(--sc-text-2)" }}>{ACCOUNT_KIND[b.type] || "Bank account"} · Settings ›</div>
              </div>
            ))}
        </div>
        <div style={{ fontSize:10, letterSpacing:1.5, color:"var(--sc-text-2)", padding:"6px 18px", borderTop:"1px solid var(--sc-surface-2)" }}>RECENT CASH TRANSACTIONS</div>
        {txnRows(cashTxns.slice(0,40))}
      </div>);
    } else if (d.type==="burn" && !d.month) {
      // Drive the breakdown from the SAME source as the card/runway headline
      // (burnRateDetail): the "counted" months average EXACTLY to the value shown, and
      // the excluded ones (current partial month + one-off spikes) are shown struck-out
      // with the reason — so the list always reconciles to the number above it.
      const detail = burnRateDetail(invoices, { asOf: ymdLocal(today) });
      const mLabel = (key)=>{ const [y,m]=key.split("-").map(Number); return new Date(y,m-1,1).toLocaleDateString("en-US",{month:"long",year:"numeric"}); };
      const curKey = detail.asOfMonth;
      const curTotal = exp.filter(i=>i.date?.startsWith(curKey)).reduce((s,i)=>s+signedPL(i),0);
      const winKeys = new Set(detail.window.map(w=>w.ym));
      // The counted/dropped window, most-recent first, plus the current partial month.
      const rows = [];
      if (!winKeys.has(curKey)) rows.push({ key:curKey, label:mLabel(curKey), total:curTotal, excluded:true, note:"this month so far — not counted yet" });
      for (const w of [...detail.window].reverse()) rows.push({ key:w.ym, label:mLabel(w.ym), total:w.total, excluded:w.dropped, note:w.dropped?"one-off spike — excluded from the average":"counted in the average" });
      // A few earlier months for trend context (not part of the average).
      for (let cur=detail.window[0]?.ym, n=0; cur && n<3; n++){ const [y,m]=cur.split("-").map(Number); const dd=new Date(y,m-2,1); cur=`${dd.getFullYear()}-${String(dd.getMonth()+1).padStart(2,"0")}`; const t=exp.filter(i=>i.date?.startsWith(cur)).reduce((s,i)=>s+signedPL(i),0); if(t>0) rows.push({ key:cur, label:mLabel(cur), total:t, excluded:true, note:"earlier — outside the 3-month window" }); }
      const max = Math.max(1,...rows.map(m=>m.total));
      title = "Monthly burn"; subtitle = `Average ${fmt(detail.value)}/mo · trailing ${detail.window.length} complete month${detail.window.length===1?"":"s"} — one-off & current months excluded`;
      body = rows.map(m=>(
        <div key={m.key} onClick={()=>setDashDrill({type:"burn",month:m.key,monthLabel:m.label})} onMouseEnter={e=>e.currentTarget.style.background="var(--sc-surface-2)"} onMouseLeave={e=>e.currentTarget.style.background="transparent"}
          style={{ padding:"12px 18px", cursor:"pointer", borderTop:"1px solid var(--sc-surface-2)", opacity:m.excluded?0.55:1 }}>
          <div style={{ display:"flex", justifyContent:"space-between", marginBottom:2 }}>
            <span style={{ fontSize:13, color:"var(--sc-text-2)" }}>{m.label}</span>
            <span style={{ fontSize:13, fontFamily:"'DM Mono',monospace", color:"var(--sc-error)", textDecoration:m.excluded?"line-through":"none" }}>{fmt(m.total)} ›</span>
          </div>
          <div style={{ fontSize:10, color:"var(--sc-text-2)", marginBottom:6 }}>{m.note}</div>
          <div style={{ height:5, background:"var(--sc-surface-2)", borderRadius:3 }}><div className="sc-bar" style={{ height:"100%", width:`${Math.min(100,m.total/max*100)}%`, background:m.excluded?"var(--sc-surface-2)":"linear-gradient(90deg,var(--sc-error),var(--sc-warning))", borderRadius:3 }} /></div>
        </div>
      ));
    } else if (d.type==="burn" && d.month) {
      const txns = exp.filter(i=>i.date?.startsWith(d.month));
      title = `Burn — ${d.monthLabel||d.month}`; subtitle = `${plural(entryCount(txns), "transaction")} · ${fmt(txns.reduce((s,i)=>s+signedPL(i),0))}`;
      body = txnRows(txns, "var(--sc-error)");
    } else if (d.type==="runway") {
      // Compute from the SAME canonical source as the card face (computeBurnRate trailing 3-mo
      // over the months that HAVE expense data + computeRunway), so the breakdown ties to the
      // headline. The old inline math averaged a fixed last-3-CALENDAR-month window
      // (e.g. June/May/Apr); when activity sat in an earlier month (a Feb statement viewed in
      // June) that window was empty → avgBurn 0 → the drill showed "∞ / —" while the card
      // showed a real finite runway (same summary-vs-detail divergence as the report drill).
      const today=todayLocal();
      const avgBurn=computeBurnRate(invoices, { asOf: today });   // trailing 3-mo, canonical
      const cash=glCash;   // GL cash on hand — the one canonical source (no ad-hoc cash math)
      const runwayExact=computeRunway(cash, avgBurn);
      const runway=runwayExact===null?null:Math.floor(runwayExact);
      title="Runway"; subtitle="How long your cash lasts at the current burn rate";
      body=(<div style={{ padding:"18px 20px" }}>
        <div style={{ fontSize:30, fontWeight:700, fontFamily:"'DM Mono',monospace", color: runway===null?"var(--sc-text-2)":runway<6?"var(--sc-error)":runway<=12?"var(--sc-warning)":"var(--sc-success)", marginBottom:14 }}>{runway===null?"∞":`${runway} months`}</div>
        {[["Cash on hand", fmt(cash)],["Average monthly burn (trailing 3 complete mo, one-offs excluded)", fmt(avgBurn)],["Runway = cash ÷ monthly burn", runway===null?"—":`${fmt(cash)} ÷ ${fmt(avgBurn)} ≈ ${runway} mo`]].map(([k,v])=>(
          <div key={k} style={{ display:"flex", justifyContent:"space-between", padding:"10px 0", borderTop:"1px solid var(--sc-surface-2)", fontSize:13 }}><span style={{ color:"var(--sc-text-2)" }}>{k}</span><span style={{ fontFamily:"'DM Mono',monospace" }}>{v}</span></div>
        ))}
        <div style={{ marginTop:14, display:"flex", gap:10 }}>
          <button onClick={()=>setDashDrill({type:"burn"})} style={{ padding:"8px 14px", borderRadius:9, fontSize:12, fontWeight:600, background:"var(--sc-gold)", border:"none", color:"var(--sc-on-accent)", cursor:"pointer" }}>See burn breakdown →</button>
          <button onClick={()=>setView("opening-balances")} style={{ padding:"8px 14px", borderRadius:9, fontSize:12, background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", cursor:"pointer" }}>Update cash balance</button>
        </div>
      </div>);
    } else if (d.type==="ap") {
      // ★ C614 — THE HEADLINE READS THE SAME FIGURE AS THE TILE THAT OPENED IT. It summed the rows by
      // their income/expense sign (`signedPL`): a multi-line bill, listed by its bills-to-pay line,
      // counted NEGATIVE (−$520 for a $520 bill), and a taxed invoice counted without its tax
      // ($1,000 under a tile saying $1,086.25). Both now read the books' balance, as the tile does.
      title = "Bills you owe"; subtitle = `${openAP.length} unpaid · ${fmt(apCodeD ? glAccountBalance(apCodeD, invoices) : openAP.reduce((s,i)=>s+owedAmount(i),0))}`;
      const methodOpts = [["ach","ACH / Bank Transfer"],["check","Check"],["wire","Wire Transfer"],["card","Credit Card"],["zelle","Zelle"],["venmo","Venmo"],["paypal","PayPal"],["other","Other"]];
      body = openAP.length===0
        ? <div style={{ padding:"28px 18px", fontSize:13, color:"var(--sc-text-2)", textAlign:"center" }}>Nothing outstanding — you're all paid up.</div>
        : [...openAP].sort((a,b)=>(a.due_date||a.date||"9999").localeCompare(b.due_date||b.date||"9999")).map(inv=>(
            <div key={inv.id} style={{ borderTop:"1px solid var(--sc-surface-2)" }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:12, padding:"11px 18px" }}>
                <div style={{ display:"flex", alignItems:"center", gap:12, minWidth:0, cursor:"pointer" }} onClick={()=>{ setReturnTo({view:"home",label:"Home"}); setSelectedInvoice(inv); setView("detail"); }}>
                  <span style={{ fontSize:11, color:"var(--sc-text-2)", width:80, flexShrink:0 }}>{fmtDate(inv.date)||"—"}</span>
                  <span style={{ width:28, height:28, borderRadius:8, background:vendorColor(inv.vendor), display:"flex", alignItems:"center", justifyContent:"center", fontSize:10, fontWeight:700, color:"var(--sc-on-accent)", flexShrink:0 }}>{initials(inv.vendor)}</span>
                  <div style={{ minWidth:0 }}>
                    <div style={{ fontSize:13, fontWeight:500, color:"var(--sc-text)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{inv.vendor||"—"}</div>
                    <div style={{ fontSize:11, color:"var(--sc-text-2)" }}>{categoryLabel(inv.gl_code, inv.gl_name, { withCode: cockpit, sep: " " })}</div>
                  </div>
                </div>
                <div style={{ display:"flex", alignItems:"center", gap:12, flexShrink:0 }}>
                  <span style={{ fontSize:13, fontFamily:"'DM Mono',monospace", color:"var(--sc-error)", width:96, textAlign:"right" }} title={inv._paid ? `${fmt(inv._paid)} already paid` : undefined}>{fmt(owedAmount(inv))}</span>
                  {apPayId!==inv.id && <button onClick={()=>{ setApPayId(inv.id); setApPayMethod("ach"); setApPayDate(todayLocal()); }} style={{ padding:"6px 12px", borderRadius:8, fontSize:12, fontWeight:600, background:"var(--sc-success-soft)", border:"1px solid var(--sc-success-soft)", color:"var(--sc-success)", cursor:"pointer", whiteSpace:"nowrap" }}>Mark Paid</button>}
                </div>
              </div>
              {apPayId===inv.id && (
                <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap", padding:"0 18px 12px 110px" }}>
                  <input type="date" value={apPayDate} onChange={e=>setApPayDate(e.target.value)} style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", borderRadius:7, padding:"6px 9px", fontSize:12, color:"var(--sc-text)", outline:"none" }} />
                  {apPayFromOpts.length > 1 && <PayFromSelect value={apPayFrom} onChange={setApPayFrom} style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", borderRadius:7, padding:"6px 9px", fontSize:12, color:"var(--sc-text)" }} />}
                  <select value={apPayMethod} onChange={e=>{ setApPayMethod(e.target.value); setApPayFrom(k => payFromForMethod(apPayFromOpts, e.target.value, k)); }} style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", borderRadius:7, padding:"6px 9px", fontSize:12, color:"var(--sc-text)", outline:"none" }}>
                    {methodOpts.map(([v,l])=><option key={v} value={v}>{l}</option>)}
                  </select>
                  <button onClick={()=>{ markPaid(inv.id, apPayMethod, { date: apPayDate, payFrom: payFromByKey(apPayFromOpts, apPayFrom) }); setApPayId(null); }} style={{ padding:"6px 14px", borderRadius:7, fontSize:12, fontWeight:600, background:"var(--sc-success)", border:"none", color:"var(--sc-on-accent)", cursor:"pointer" }}>Confirm</button>
                  <button onClick={()=>setApPayId(null)} style={{ padding:"6px 12px", borderRadius:7, fontSize:12, background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", cursor:"pointer" }}>Cancel</button>
                </div>
              )}
            </div>
          ));
    } else if (d.type==="ar") {
      title = "Unpaid invoices from customers"; subtitle = `${openAR.length} uncollected · ${fmt(arCodeD ? glAccountBalance(arCodeD, invoices) : openAR.reduce((s,i)=>s+owedAmount(i),0))}`;
      body = txnRows(openAR, "var(--sc-success)", owedAmount);
    }

    return (
      <div className="sc-rise">
        {/* Shared onion-nav: ‹ back / › forward + breadcrumb, identical to every other drill. */}
        <div style={{ marginBottom:16 }}>
          <DrillNav crumbs={drill.crumbs} canBack={drill.canBack} canForward={drill.canForward}
            onBack={drill.back} onForward={drill.forward} onJump={drill.jumpTo} />
        </div>
        <div className="sc-card" style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:14, overflow:"hidden" }}>
          <div style={{ padding:"16px 18px", borderBottom:"1px solid var(--sc-surface-2)" }}>
            <div style={{ fontSize:15, fontWeight:600 }}>{title}</div>
            <div style={{ fontSize:12, color:"var(--sc-text-2)", marginTop:2 }}>{subtitle}</div>
          </div>
          {body}
        </div>
        {/* Transaction = the deepest onion layer: a slide-in over its parent list. onClose/onNavigate
            step the SAME stack, so Back returns to the exact list (never home). */}
        {isTxn && (
          <TransactionDetailPanel invoiceId={cur.id} onClose={drill.back}
            onNavigate={(id)=>{ const nx = invoices.find(x=>x.id===id); drill.push({ type:"txn", id, label: nx?.vendor||"Transaction" }); }}
            returnContext={{ view:"home", label:"Dashboard" }} />
        )}
      </div>
    );
  }

  // ── HOW YOUR BUSINESS IS DOING — the three numbers (cash, profit, set aside for taxes). C790: built once,
  // shown up top on the owner's Home (under the bank sync and the questions) and lower on the accountant's.
  // C790 — once a bank is connected the bank brings the transactions; the drop box shrinks to a receipts row.
  const compactDrop = !cockpit && hasLiveBankConnection(bankConnections);
  const numbersBlock = invoices.length > 0 && (() => {
                // U5 (C377) — the owner's four numbers; the two balances are GL-derived (§12)
                const bh = businessHealth(invoices, { cash: glCash,
                  owedToYou: getAccountByRole?.("accounts_receivable")?.code ? glAccountBalance(getAccountByRole("accounts_receivable").code, invoices) : null,
                  youOwe: getAccountByRole?.("accounts_payable")?.code ? glAccountBalance(getAccountByRole("accounts_payable").code, invoices) : null,
                  onCards: cardBalanceOwed(invoices, bankAccounts),   // C671
                  fiscalYearEnd: companySettings?.fiscalYearEnd || "12-31", cutoffDate: cutoffDate || null });   // C726 — the fiscal year, as Reports counts it
                // ★ C697 — what to keep back for taxes, from the same estimate the Taxes screen shows
                const yNow = new Date().getFullYear();
                const setAside = setAsideLine(taxEstimate(invoices, yNow, estPaidThisYear || 0, { chart: CHART_OF_ACCOUNTS || [], legalForm: companySettings?.legalForm || "", assets: taxAssets || null,
                  ...profileForYear(yNow, { current: filedDeadlines, prev: filedDeadlinesPrev }), priorProfile: profileForYear(yNow - 1, { current: filedDeadlines, prev: filedDeadlinesPrev }), cutoffDate: cutoffDate || null }));
                // ★ C704 — until April 15, last year's balance too (January's profit is tiny, so the
                // line above would vanish exactly when last year's bill is due)
                const lastYearLine = new Date() <= new Date(yNow, 3, 15, 23, 59) ? lastYearBalanceLine(taxEstimate(invoices, yNow - 1, estPaidPrevYear || 0, { chart: CHART_OF_ACCOUNTS || [], legalForm: companySettings?.legalForm || "", assets: taxAssets || null,
                  ...profileForYear(yNow - 1, { current: filedDeadlines, prev: filedDeadlinesPrev }), cutoffDate: cutoffDate || null }), yNow - 1, { cutoffDate: cutoffDate || null }) : null;   // C706
                const factColor = t => t === "good" ? "var(--sc-success)" : t === "watch" ? "var(--sc-warning)" : t === "concern" ? "var(--sc-error)" : "var(--sc-text)";
                // ★ C729/C730 — THE OWNER SEES THREE NUMBERS: cash, profit, and what to keep back for taxes
                // (operator, 2026-11-15: "make it leaner, just cash profit and taxes"). Owed-to-you and
                // you-owe are the first thing on Money; a credit-card balance rides under cash so card debt
                // never drops out of sight. Taxes always shows (even at $0) so the place is learned.
                {   // ★ C731 — both seats: the accountant sees the same three numbers, in the same words
                  const fact = k => bh.ownerFacts.find(f => f.key === k);
                  const cards = fact("cards");
                  const tiles = [
                    { ...fact("cash"), sub: cards ? `${cards.value} owed on credit cards` : null },
                    fact("profit"),
                    { key: "tax", label: "Set aside for taxes", value: fmtApprox(setAside ? setAside.amount : 0), tone: "neutral", go: "tax", sub: setAside ? null : "Nothing to keep back yet" },
                  ].filter(t => t && t.key);
                  return (
                    <div data-owner-numbers className="sc-card" style={{ marginBottom:24, background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:14, padding:"20px 24px" }}>
                      <div className="sc-owner-tiles" style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))", gap:18 }}>
                        {tiles.map(f => {
                          const open = f.go ? () => navTo(f.go) : f.drill ? () => setDashDrill({ type:f.drill }) : undefined;
                          return (
                            <div key={f.key} className="sc-owner-tile" data-owner-tile={f.key} onClick={open}
                              onMouseEnter={open ? e=>e.currentTarget.style.background="var(--sc-surface-2)" : undefined}
                              onMouseLeave={open ? e=>e.currentTarget.style.background="transparent" : undefined}
                              style={{ cursor:open?"pointer":"default", borderRadius:9, padding:"8px 10px", margin:"-8px -10px", transition:"background .1s" }}>
                              <div style={{ fontSize:12, color:"var(--sc-text-2)", fontWeight:600 }}>{f.label}</div>
                              <div style={{ fontSize:28, fontWeight:700, fontFamily:"'DM Mono',monospace", color:factColor(f.tone), marginTop:4, letterSpacing:-0.5 }}>{f.value}</div>
                              {f.sub && <div data-owner-tile-sub style={{ fontSize:12, color:"var(--sc-text-2)", marginTop:2 }}>{f.sub}</div>}
                            </div>
                          );
                        })}
                      </div>
                      {/* ★ C784 — what the bank itself says for each connected account, refreshed on every sync */}
                      {cockpit && (() => { const says = bankSaysLines(bankConnections, bankAccounts); return says.length ? (
                        <div data-bank-says style={{ marginTop:14, borderTop:"1px solid var(--sc-surface-2)", paddingTop:12 }}>
                          <div style={{ fontSize:12, color:"var(--sc-text-2)", fontWeight:600, marginBottom:6 }}>{BANK_FEED_COPY.bankSays}</div>
                          {says.map(b => (
                            <div key={b.key} data-bank-says-row style={{ display:"flex", justifyContent:"space-between", gap:12, fontSize:13, color:"var(--sc-text)", padding:"2px 0" }}>
                              <span style={{ minWidth:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{b.name}{b.needsReauth ? " — sign in again to update" : ""}</span>
                              <span style={{ fontFamily:"'DM Mono',monospace", flexShrink:0 }}>{fmtMoney(b.amount)}{b.owed ? " owed" : ""}</span>
                            </div>
                          ))}
                        </div>) : null; })()}
                      {lastYearLine && <div data-last-year-tax style={{ marginTop:14, borderTop:"1px solid var(--sc-surface-2)", paddingTop:12, fontSize:13, color:"var(--sc-text)" }}>{lastYearLine.text}</div>}
                    </div>
                  );
                }
              })();

  return (
            <div>
              {teachOpen && <VendorTeachIn onClose={()=>setTeachOpen(false)} />}
              {/* O90 — owner trust panel (CR-27): the owner's at-a-glance "my books are handled
                  and correct," a plain-language projection of the same trust data the CPA reviews.
                  Frame paints INSTANTLY: TrustPanel renders a shimmer skeleton while data loads
                  (never a blank gap, never a false all-clear), then fills in once companyDataLoaded.
                  companyDataLoaded is the safe readiness signal — it guarantees the ledger +
                  reconciliations (the panel's inputs) are loaded, so no green flashes prematurely. */}
              {/* ★ C729 — THE OWNER'S HOME IS THE DROP BOX AND THE KEY NUMBERS (operator, 2026-11-13: "brain dead
                  simple … all that other clutter is daunting"). The books panel moves to Reports for the owner.
                  ★ C731 — the accountant's Home is the SAME shape (operator: "make it easy for the accountant
                  too"): their books panel and "what's changed" come under the numbers, not above the drop box. */}
              {/* Depreciation is deterministic → it AUTO-POSTS when due (App.jsx autoPostDepreciation),
                  no owner nudge. (Removed the "N months due · Run depreciation now" prompt — accounting
                  machinery is Shadow's job, not the owner's; incomplete schedules flag to CPA review.) */}
              {/* ── ONBOARDING CHECKLIST (Item 54) ── */}
              {/* Gate on companyDataLoaded so the checklist never flashes its "0 of 4 done"
                  welcome card on refresh before companySettings/bankAccounts/invoices arrive
                  ("not loaded" ≠ "not done"). Once loaded, an onboarded company has
                  onboardingComplete=true and this stays hidden; a genuinely-new one shows it. */}
              {onboardingChecklistVisible({ companyDataLoaded, onboardingComplete: companySettings.onboardingComplete }) && (() => {
                // O132 (C352) — the statement comes BEFORE the opening balance, because the
                // statement is what answers it. Order and copy live in lib/onboarding.js.
                const stepByKey = {
                  biz:     { key:"biz",     done: obHasBiz,     ...CHECKLIST_COPY.biz,  go:()=>setBusinessModalOpen(true) },
                  bank:    { key:"bank",    done: obHasBank,    ...CHECKLIST_COPY.bank, go:()=>goToSection("settings","bank-accounts-section"), optional:true },
                  upload:  { key:"upload",  done: obHasUpload,  ...ONBOARDING_STEP_COPY.upload,  go:()=>scrollToUploadZone() },   // C583 — this scrolled to the HIDDEN file input, so the click did nothing
                  opening: { key:"opening", done: obHasOpening, ...ONBOARDING_STEP_COPY.opening, go:()=>goToSection("opening-balances","opening-balances-section") },
                };
                const steps = ONBOARDING_STEP_ORDER.map(k => stepByKey[k]);
                // ★★ C564 — THIS STEP SAID "TEAM INVITES ARE COMING SOON" — AND KEPT SAYING IT. Invites
                // shipped in August (C225, Settings → Team); clicking the step showed the sentence
                // and dismissed the step, so the false notice then sat on the checklist for good. It
                // now takes the owner to Team, and "Not now" hides it without claiming anything.
                // C739 — the "Connect with your accountant" step is gone: the Shadow team is every client's reviewer.
                const required = requiredDone;
                if (obAllDone) {
                  // The effect above persists onboarding_complete after a short delay.
                  return (
                    <div style={{ background:"var(--sc-success-soft)", border:"1px solid var(--sc-success-soft)", borderRadius:14, padding:"18px 20px", marginBottom:20, display:"flex", alignItems:"center", gap:12 }}>
                      <span style={{ width:30, height:30, borderRadius:"50%", background:"var(--sc-success)", color:"var(--sc-on-accent)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:16, flexShrink:0 }}>✓</span>
                      <div style={{ fontSize:14, fontWeight:600, color:"var(--sc-text)" }}>You're all set! Your books are ready.</div>
                    </div>
                  );
                }
                // ★ C733 — ONE STEP AT A TIME. Six rows looked equally important ("knock these out"); now the
                // three that matter, the next one highlighted with a real button, the optional ones folded.
                const nextKey = (steps.find(st => !st.done) || {}).key;
                const renderStep = (s) => (
                  <div key={s.key} data-onboarding-step={s.key} data-onboarding-next={s.key === nextKey ? "" : undefined} onClick={()=>{ if(!s.done) s.go && s.go(); }}
                    style={{ display:"flex", alignItems:"center", gap:12, padding: s.key === nextKey ? "12px 12px" : "11px 0", margin: s.key === nextKey ? "6px -12px" : 0, background: s.key === nextKey ? "var(--sc-gold-soft)" : "transparent", borderRadius: s.key === nextKey ? 10 : 0, borderTop: s.key === nextKey ? "none" : "1px solid var(--sc-surface-2)", cursor:s.done?"default":"pointer" }}>
                    <span style={{ width:22, height:22, borderRadius:"50%", flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, fontWeight:700, background:s.done?"var(--sc-success)":"var(--sc-surface)", color:s.done?"var(--sc-surface)":"var(--sc-text-mut)", border:s.done?"none":"2px solid var(--sc-border-2)" }}>{s.done?"✓":""}</span>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize: 13, fontWeight:500, color:s.done?"var(--sc-text-mut)":"var(--sc-text)", textDecoration:s.done?"line-through":"none" }}>{s.label}{s.optional?" (optional)":""}</div>
                      <div style={{ fontSize: 12, color:"var(--sc-text-mut)", marginTop:1 }}>{s.hint}</div>
                    </div>
                    {!s.done && (s.key === nextKey
                      ? <span style={{ fontSize:13, fontWeight:600, color:"var(--sc-on-accent)", background:"var(--sc-gold)", borderRadius:8, padding:"7px 14px", whiteSpace:"nowrap" }}>{s.actionLabel || "Start →"}</span>
                      : <span style={{ fontSize:13, color:"var(--sc-gold)", fontWeight:600 }}>{s.actionLabel || "Set up →"}</span>)}
                    {/* C739 — the accountant step's "Not now" went with the step */}
                  </div>
                );
                return (
                  <div style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-gold)", borderRadius:16, padding:"20px 22px", marginBottom:20 }}>
                    <div style={{ fontSize:17, fontWeight:700, color:"var(--sc-text)" }}>Welcome to Shadow — let's set up your books</div>
                    <div data-onboarding-progress style={{ fontSize:13, color:"var(--sc-text-2)", marginTop:3, marginBottom:6 }}>{onboardingProgressCopy({ done: required, total: steps.length })}</div>
                    {steps.map(renderStep)}
                    {/* C733 — the optional ones, folded: none of them is needed to start. */}
                    <details data-onboarding-optional style={{ marginTop:6, borderTop:"1px solid var(--sc-surface-2)" }}>
                    <summary style={{ padding:"11px 0 4px", fontSize:13, color:"var(--sc-text-2)", cursor:"pointer" }}>Optional — when you have a minute</summary>
                    {/* C563 — OPTIONAL, and offered here because the first month is when it pays. */}
                    {!isViewer && (
                      <div onClick={()=>setTeachOpen(true)} style={{ display:"flex", alignItems:"center", gap:12, padding:"11px 0", borderTop:"1px solid var(--sc-surface-2)", cursor:"pointer" }}>
                        <span style={{ width:22, height:22, borderRadius:"50%", flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, background:"var(--sc-gold-soft)", color:"var(--sc-gold)" }}>★</span>
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ fontSize: 13, fontWeight:500, color:"var(--sc-text)" }}>Teach us your vendors (optional)</div>
                          <div style={{ fontSize: 12, color:"var(--sc-text-mut)", marginTop:1 }}>Upload 2–3 old bank statements and confirm your vendors once — their bills then file themselves</div>
                        </div>
                        <span style={{ fontSize:13, color:"var(--sc-gold)", fontWeight:600 }}>Start →</span>
                      </div>
                    )}
                    {/* C586 — optional: the first upload does not wait on it, and once named it simply ticks. */}
                    {ONBOARDING_OPTIONAL_STEPS.map(k => renderStep(stepByKey[k]))}
                    {/* C739 — no "Connect with your accountant" step: the Shadow team is every client's reviewer */}
                    </details>
                  </div>
                );
              })()}

              {/* ── BUSINESS-TYPE MODAL (Item 54.5) — portaled to body to escape the
                   .sc-rise transform's containing-block trap ── */}
              {businessModalOpen && createPortal((
                <div onClick={()=>setBusinessModalOpen(false)} style={{ position:"fixed", inset:0, zIndex:1002, background:"rgba(16,24,40,0.45)", display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
                  <div onClick={e=>e.stopPropagation()} style={{ background:"var(--sc-surface)", borderRadius:16, width:420, maxWidth:"100%", boxShadow:"0 20px 60px rgba(16,24,40,0.25)", overflow:"hidden" }}>
                    <div style={{ padding:"18px 22px", borderBottom:"1px solid var(--sc-surface-2)", fontSize:16, fontWeight:700, color:"var(--sc-text)" }}>Tell us about your business</div>
                    <div style={{ padding:"20px 22px" }}>
                      <div data-biz-intro style={{ fontSize:13, color:"var(--sc-text-2)", lineHeight:1.5, marginBottom:16 }}>{BUSINESS_MODAL_INTRO}</div>
                      <label style={{ fontSize:12, fontWeight:600, color:"var(--sc-text-2)", display:"block", marginBottom:6 }}>What kind of business is it?</label>
                      <select value={bizType||companySettings.businessType||""} onChange={e=>setBizType(e.target.value)} style={{ width:"100%", padding:"10px 12px", borderRadius:10, border:"1px solid var(--sc-border-2)", fontSize:14, color:"var(--sc-text)", background:"var(--sc-surface)", marginBottom:16 }}>
                        <option value="">Select…</option>
                        {BUSINESS_TYPES.map(t=><option key={t} value={t}>{t}</option>)}
                      </select>
                      <label style={{ fontSize:12, fontWeight:600, color:"var(--sc-text-2)", display:"block", marginBottom:6 }}>When does your business year end?</label>
                      <select value={bizFye||companySettings.fiscalYearEnd||"12-31"} onChange={e=>setBizFye(e.target.value)} style={{ width:"100%", padding:"10px 12px", borderRadius:10, border:"1px solid var(--sc-border-2)", fontSize:14, color:"var(--sc-text)", background:"var(--sc-surface)" }}>
                        <option value="12-31">December 31</option>
                        <option value="03-31">March 31</option>
                        <option value="06-30">June 30</option>
                        <option value="09-30">September 30</option>
                      </select>
                      <div style={{ fontSize:11.5, color:"var(--sc-text-2)", marginTop:5, lineHeight:1.45 }}>The month your business's year ends for taxes. Most small businesses: December 31. Not sure? Leave it — it can be changed later.</div>
                      {/* O140/C559 — decides which tax deadlines this company is shown. Optional: an
                          unanswered question keeps the full calendar, never a shorter wrong one. */}
                      <label style={{ fontSize:12, fontWeight:600, color:"var(--sc-text-2)", display:"block", margin:"14px 0 6px" }}>How does your business file taxes?</label>
                      <select value={bizForm ?? (companySettings.legalForm || "")} onChange={e=>setBizForm(e.target.value)} style={{ width:"100%", padding:"10px 12px", borderRadius:10, border:"1px solid var(--sc-border-2)", fontSize:14, color:"var(--sc-text)", background:"var(--sc-surface)" }}>
                        <option value="">I'm not sure</option>
                        {LEGAL_FORMS.map(f=><option key={f.value} value={f.value}>{f.label}</option>)}
                      </select>
                    </div>
                    <div style={{ padding:"0 22px 20px", display:"flex", gap:10, justifyContent:"flex-end", alignItems:"center" }}>
                      {/* C583 — the disabled Save was painted exactly like the enabled one, with nothing to say why it did nothing. */}
                      {!(bizType||companySettings.businessType) && <span data-biz-save-hint style={{ fontSize:12, color:"var(--sc-text-mut)", marginRight:"auto" }}>{BUSINESS_SAVE_HINT}</span>}
                      <button onClick={()=>setBusinessModalOpen(false)} style={{ padding:"9px 16px", borderRadius:9, fontSize:13, background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", cursor:"pointer" }}>Cancel</button>
                      <button onClick={()=>saveBusinessProfile({ businessType: bizType||companySettings.businessType||"Other", fiscalYearEnd: bizFye||companySettings.fiscalYearEnd||"12-31", ...(bizForm !== null ? { legalForm: bizForm } : {}) })}
                        disabled={!(bizType||companySettings.businessType)}
                        style={{ padding:"9px 18px", borderRadius:9, fontSize:13, fontWeight:600, color:"var(--sc-on-accent)", background:(bizType||companySettings.businessType)?"var(--sc-gold)":"var(--sc-border-2)", border:"none", cursor:(bizType||companySettings.businessType)?"pointer":"not-allowed" }}>Save</button>
                    </div>
                  </div>
                </div>
              ), document.body)}

              {/* ★ C639 — ON THE OWNER'S HOME, WHAT NEEDS THEM COMES FIRST. The list of things waiting on
                  the owner sat below the drop zone and the Ask box — the one part of the page that is
                  their job was the fourth thing they saw. The accountant's layout is unchanged. */}
              {/* ★ C790 — THE OWNER'S HOME, IN ORDER (operator, 2026-11-29: "the sync should be prominent and on the
                  main screen along with these cards … this should really simplify the landing page"): the bank sync,
                  the questions as a stack of cards, the list of what's waiting, the three numbers — then the drop box
                  (smaller once a bank is connected: the bank brings the transactions; the box is for receipts). The
                  accountant's Home keeps its shape (drop box, the list, the numbers, the books panel). */}
              {!cockpit && <HomeBankSync />}
              {!cockpit && <OwnerBankLines />}
              {!cockpit && <HomeWaitingList navTo={navTo} />}
              {!cockpit && numbersBlock}
              {/* ── UNIVERSAL UPLOAD ZONE ── */}
              <style>{`
                .sc-dropzone{ transition: border-color .18s ease, background .18s ease, box-shadow .18s ease; }
                .sc-dropzone:hover{ border-color:var(--sc-gold) !important; background:var(--sc-bg) !important; box-shadow:0 0 0 4px rgba(236,235,231,0.042), 0 10px 30px rgba(236,235,231,0.06) !important; }
                .sc-dropzone:hover .sc-dropzone-icon{ opacity:1 !important; transform:translateY(-3px); }
                .sc-dropzone .sc-dropzone-icon{ transition: opacity .18s ease, transform .18s ease; }
                @keyframes scDropPulse{0%,100%{box-shadow:0 0 0 4px rgba(236,235,231,0.06),0 10px 32px rgba(236,235,231,0.096)}50%{box-shadow:0 0 0 9px rgba(236,235,231,0.03),0 10px 36px rgba(236,235,231,0.144)}}
                .sc-dropzone.dragging{ animation:scDropPulse 1.3s ease-in-out infinite; }
                .sc-phone-only{ display:none !important; }
                @media (pointer: coarse){ .sc-phone-only{ display:flex !important; } .sc-desk-only{ display:none !important; } .sc-dropzone{ padding:28px 18px !important; } .sc-dropzone.sc-dropzone-compact{ padding:16px 16px !important; } }
              `}</style>
              {/* C681 — a view-only teammate sees why there's no drop box, not one that fails */}
              {isViewer ? (
                <div data-view-only-upload style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:16, padding:"20px 24px", marginBottom:24, fontSize:13, color:"var(--sc-text-2)" }}>{VIEW_ONLY_UPLOAD_COPY}</div>
              ) : (
              <div
                id="universal-upload-zone"
                className={`sc-dropzone${universalDragOver?" dragging":""}${compactDrop?" sc-dropzone-compact":""}`}
                data-dropzone-compact={compactDrop ? "true" : undefined}
                onDragOver={e=>{e.preventDefault();setUniversalDragOver(true);}}
                onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))setUniversalDragOver(false);}}
                onDrop={e=>{e.preventDefault();setUniversalDragOver(false);handleUniversalUpload(e.dataTransfer.files);}}
                onClick={()=>document.getElementById("universal-upload").click()}
                style={{
                  border:`2px dashed ${universalDragOver?"var(--sc-gold)":"var(--sc-border-2)"}`,
                  borderRadius:16, padding:compactDrop?"18px 20px":"64px 32px", textAlign:"center", cursor:"pointer",
                  background:universalDragOver?"var(--sc-bg)":"var(--sc-surface)",
                  marginBottom:20,
                }}>
                <input id="universal-upload" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.csv,.xlsx,.xls" style={{display:"none"}} onChange={e=>{ handleUniversalUpload(e.target.files); e.target.value=""; }} />
                {/* ★ C736 — on a phone, the camera opens straight away (screenshots: the other button) */}
                <input id="universal-camera" type="file" accept="image/*" capture="environment" style={{display:"none"}} onChange={e=>{ handleUniversalUpload(e.target.files); e.target.value=""; }} />
                <div className="sc-dropzone-icon" style={{ width:compactDrop?40:64, height:compactDrop?40:64, margin:compactDrop?"0 auto 8px":"0 auto 18px", borderRadius:compactDrop?12:18, background:universalDragOver?"var(--sc-gold)":"var(--sc-gold-soft)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:28, color:universalDragOver?"var(--sc-surface)":"var(--sc-gold)", opacity: universalDragOver?1:0.92 }}><Icon name="upload" size={compactDrop?20:28} /></div>
                <div className="sc-desk-only" style={{ fontSize:compactDrop?16:22, fontWeight:700, color:"var(--sc-text)", marginBottom:compactDrop?4:8, letterSpacing:-0.4, justifyContent:"center" }}>
                  {universalDragOver ? DROPZONE_COPY.dragging : compactDrop ? DROPZONE_COPY.compactTitle : DROPZONE_COPY.title}
                </div>
                <div className="sc-phone-only" style={{ fontSize:compactDrop?16:22, fontWeight:700, color:"var(--sc-text)", marginBottom:8, letterSpacing:-0.4, justifyContent:"center" }}>{DROPZONE_COPY.phoneTitle}</div>
                {!compactDrop && <div className="sc-desk-only" style={{ fontSize:14, color:"var(--sc-text-mut)", marginBottom:6, lineHeight:1.5 }}>
                  {DROPZONE_COPY.sub}
                </div>}
                {!compactDrop && <div className="sc-phone-only" style={{ fontSize:14, color:"var(--sc-text-mut)", marginBottom:14, lineHeight:1.5, justifyContent:"center" }}>
                  {DROPZONE_COPY.phoneSub}
                </div>}
                <div data-phone-upload className="sc-phone-only" style={{ flexDirection:"column", gap:10, alignItems:"stretch", maxWidth:320, margin:"0 auto 14px" }}>
                  <button type="button" data-phone-camera onClick={e=>{ e.stopPropagation(); document.getElementById("universal-camera").click(); }}
                    style={{ padding:"14px 18px", borderRadius:12, fontSize:16, fontWeight:600, background:"var(--sc-gold)", color:"var(--sc-on-accent)", border:"none", cursor:"pointer", display:"inline-flex", alignItems:"center", justifyContent:"center", gap:8 }}><Icon name="camera" size={19} />{DROPZONE_COPY.camera}</button>
                  <button type="button" data-phone-library onClick={e=>{ e.stopPropagation(); document.getElementById("universal-upload").click(); }}
                    style={{ padding:"13px 18px", borderRadius:12, fontSize:15, fontWeight:600, background:"var(--sc-surface)", color:"var(--sc-text)", border:"1px solid var(--sc-border-2)", cursor:"pointer" }}>{DROPZONE_COPY.library}</button>
                </div>
                {/* C583 — "drop" is not something a phone can do; the box is also a button, and said nothing of it. */}
                <div data-dropzone-choose className="sc-desk-only" style={{ fontSize:13, color:compactDrop?"var(--sc-text-mut)":"var(--sc-gold)", fontWeight:500, marginBottom:compactDrop?0:18 }}>{compactDrop ? DROPZONE_COPY.compactSub : DROPZONE_COPY.choose}</div>
                {!compactDrop && <div className="sc-desk-only" style={{ display:"inline-flex", gap:8, flexWrap:"wrap", justifyContent:"center" }}>
                  {["PDF","JPG","PNG","CSV","XLSX"].map(f=>(
                    <span key={f} style={{ fontSize:10, fontWeight:600, color:"var(--sc-text-mut)", background:"var(--sc-surface-2)", border:"1px solid var(--sc-border)", borderRadius:6, padding:"3px 9px", letterSpacing:0.5 }}>{f}</span>
                  ))}
                </div>}
              </div>
              )}


              {/* ── UPLOAD QUEUE ── */}
              {/* U2 (C376) — once the batch has settled, the tiles fold behind ONE sentence
                  (`queueSummaryCopy`, read off the same census as the tiles). Details on request;
                  the tiles stay while anything is still being read. */}
              {uploadQueue.length > 0 && (() => {
                const settled = queueIsSettled(uploadQueue);
                const census = queueCensus(uploadQueue, { pendingReviewIds: (clarificationQueue || []).filter(c => !c.resolved).map(c => c.queueItemId) });
                const folded = settled && !queueDetailsOpen;
                return (
                <div style={{ marginBottom:24 }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12, gap:12, flexWrap:"wrap" }}>
                    <div style={{ fontSize: settled ? 13 : 11, color: settled ? "var(--sc-text)" : "var(--sc-text-2)", letterSpacing: settled ? 0 : 2, fontWeight: settled ? 600 : 400 }}>
                      {settled ? `${census.error ? "" : "✓ "}${queueSummaryCopy(census)}` : DROPZONE_COPY.reading}
                    </div>
                    {settled && (
                      <button onClick={()=>setQueueDetailsOpen(v => !v)} style={{ background:"none", border:"none", color:"var(--sc-text-2)", fontSize:12, cursor:"pointer", padding:0 }}>{queueDetailsOpen ? "Hide details" : "Show details"}</button>
                    )}
                    {/* ── O113b — HOW MUCH READING IS LEFT, IN DOCUMENTS ──────────────
                        The ceiling was only ever discoverable by hitting it: the limit is not
                        "20 documents", it is "20 documents minus whatever else you did this
                        hour", which nobody can compute. The proxy has been returning the
                        answer since O113a and nothing read it. Said in ADVANCE, and only when
                        it is worth saying — a count shown to someone dropping one receipt is
                        noise, and noise is how a warning stops being read. */}
                    {(() => {
                      const pending = uploadQueue.filter(q => q.status !== "done" && q.status !== "error").length;
                      const line = budgetCopy(aiBudget, { pending });
                      return line ? <span style={{ fontSize:11, color:"var(--sc-text-2)" }}>{line}</span> : null;
                    })()}
                    {queueIsSettled(uploadQueue) && (
                      <button onClick={()=>setUploadQueue(prev => keepUnanswered(prev))} style={{ background:"none", border:"none", color:"var(--sc-text-2)", fontSize:12, cursor:"pointer", padding:0 }}>Clear ×</button>
                    )}
                  </div>
                  {!folded && <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                    {uploadQueue.map(item => {
                      const typeConfig = {
                        invoice:       { icon:"receipt", label:"Invoice",         color:"var(--sc-gold)" },
                        bank_statement:{ icon:"bank", label:"Bank Statement",  color:"var(--sc-gold)" },
                        contract:      { icon:"clipboard", label:"Contract",        color:"var(--sc-warning)" },
                        unknown:       { icon:"help", label:"Not sure what this is", color:"var(--sc-error)" },
                      };
                      const tc = typeConfig[item.type] || { icon:"document", label:"Document", color:"var(--sc-text-2)" };
                      const pendingReview = item.status==="done" && clarificationQueue.some(c => c.queueItemId === item.id && !c.resolved);
                      // O97 — ONE reading of what this item's state means (`uploadQueueTile.js`).
                      // Five style expressions used to decide that independently, which is how a
                      // file that was merely waiting came to wear red on all five.
                      const tone = queueItemTone(item, { pendingReview });
                      const chip = queueItemChip(tone, item);
                      const toneColor = tone===QUEUE_TONE.ERROR ? "var(--sc-error)"
                        : tone===QUEUE_TONE.REVIEW ? "var(--sc-warning)"
                        : tone===QUEUE_TONE.SUCCESS ? tc.color
                        : "var(--sc-text-2)";            // ★ WAITING lands here: muted, not alarming.
                      const toneBorder = tone===QUEUE_TONE.ERROR ? "var(--sc-error-soft)"
                        : tone===QUEUE_TONE.REVIEW ? "var(--sc-warning-soft)"
                        : tone===QUEUE_TONE.SUCCESS ? "var(--sc-success-soft)"
                        : "var(--sc-border)";
                      return (
                        <div key={item.id} style={{ background:"var(--sc-surface)", border:`1px solid ${toneBorder}`, borderRadius:12, padding:"14px 18px", display:"flex", alignItems:"center", gap:14 }}>
                          {/* File icon */}
                          <div style={{ width:38, height:38, borderRadius:10, background:"var(--sc-border)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, flexShrink:0 }}>
                            <Icon name={queueItemIcon(tone, tc.icon)} size={18} />
                          </div>
                          {/* Info */}
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ fontSize:13, fontWeight:500, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{item.name}</div>
                            <div style={{ fontSize:11, marginTop:3, color:toneColor }}>
                              {(item.status==="classifying" || item.status==="processing") && !(item.status==="processing" && item.type==="bank_statement" && item.result?.to==="pipeline") && queueItemStatusCopy(item, { cockpit, hasAccountant })}
                              {item.status==="error" && item.error}
                              {item.status==="done" && item.type==="invoice" && item.result &&
                                // §9 — the sentence is a pure function of the recorded outcome
                                // (`src/lib/uploadOutcome.js`), so every clause can be shown to
                                // read a field of it. Was an inline closure; O128 lived in the
                                // gap between what it read and what actually happened.
                                invoiceOutcomeCopy(item.result, { pendingReview })}
                              {item.status==="processing" && item.type==="bank_statement" && item.result?.to==="pipeline" && (
                                <span>Adding these to your books…</span>
                              )}
                              {item.status==="done" && item.type==="bank_statement" && item.result && (
                                // C198·2b — a PIPELINE result narrates what the pipeline did. This
                                // must come FIRST: the live repro rendered the stash sentence ("your
                                // accountant will add these") over a run that had already booked all
                                // 21 lines, because a pipeline result has no txnCount and fell into
                                // the routed-to-Bank-Import fallback below. That fallback is now
                                // unreachable for to:"pipeline".
                                item.result.to === "pipeline" ? (
                                  cockpit ? (
                                    (item.result.exceptions || 0) > 0 ? (
                                      <span onClick={()=>navTo("bank")} style={{ cursor:"pointer", textDecoration:"underline", textUnderlineOffset:2 }} title="Open Bank Import">
                                        {statementSummaryCopy({ total:item.result.total||0, handled:(item.result.total||0)-(item.result.exceptions||0), needInput:item.result.exceptions||0 })} →
                                      </span>
                                    ) : (
                                      <span>{statementSummaryCopy({ total:item.result.total||0, handled:(item.result.total||0)-(item.result.exceptions||0), needInput:item.result.exceptions||0 })}</span>
                                    )
                                  ) : (
                                    <span>{dropZoneOutcomeCopy({ total:item.result.total||0, booked:item.result.booked||0, exceptions:item.result.exceptions||0, reconciled:!!item.result.reconciled, alreadyReconciled:!!item.result.alreadyReconciled, hasAccountant })}</span>
                                  )
                                ) :
                                item.result.to === "choose" ? (
                                  // C587 — the question itself is in the list at the top of Home, with a button per account.
                                  <span>One question before we add this: which account is it from? <span onClick={()=>document.getElementById("waiting-on-you")?.scrollIntoView({ behavior:"smooth", block:"center" })} style={{ cursor:"pointer", textDecoration:"underline", textUnderlineOffset:2 }}>Answer at the top of this page ↑</span></span>
                                ) :
                                item.result.txnCount == null ? (
                                  // Routed to Bank Import — matching/booking happens THERE (after the
                                  // user reviews), so there are no match numbers at upload time. Don't
                                  // fabricate a "Matched 0 of 0" summary; tell the truth + link there.
                                  // C197: a client can't open Bank Import, so they get the same truth
                                  // as status — what happened to their file and who has it next.
                                  cockpit ? (
                                    <span onClick={()=>navTo("bank")} style={{ cursor:"pointer", textDecoration:"underline", textUnderlineOffset:2 }} title="Open Bank Import">
                                      Ready in Bank Import — review &amp; book your transactions there →
                                    </span>
                                  ) : (
                                    <span>{hasAccountant ? "We've got your statement — our team will add these to your books." : "We've got your statement — our team will add these to your books."}</span>
                                  )
                                ) : (
                                  cockpit ? (
                                    <span onClick={()=>navTo("matching")} style={{ cursor:"pointer", textDecoration:"underline", textUnderlineOffset:2 }} title="Open matching detail">
                                      ✓ Matched {item.result.matchedCount||0} of {item.result.txnCount||0} transactions — ${ (item.result.stillOpenTotal||0).toLocaleString("en-US",{minimumFractionDigits:2}) } in open items still unmatched{item.result.newBooked>0?` · ${item.result.newBooked} new booked`:""}{item.result.needsReview>0?` · ${item.result.needsReview} match${item.result.needsReview!==1?"es":""} to review`:""}
                                    </span>
                                  ) : (
                                    <span>{statementSummaryCopy({ total:item.result.txnCount||0, handled:(item.result.matchedCount||0)+(item.result.newBooked||0), needInput:item.result.needsReview||0 })}</span>
                                  )
                                )
                              )}
                              {item.status==="done" && item.type==="contract" && item.result && `✓ ${tc.label} · ${item.result.counterparty} · ${item.result.entries} record${item.result.entries===1?"":"s"} created`}
                              {item.status==="done" && item.type==="unknown" && item.result && queueItemStatusCopy(item, { cockpit, hasAccountant })}
                              {/* ★ C763 — not a business document: one tap to tell the assistant it was a purchase */}
                              {item.status==="done" && item.type==="unknown" && item.result?.not_document && !cockpit && (
                                <div style={{ marginTop:6 }}>
                                  <button data-not-document-purchase onClick={()=>{ setChatPrefill && setChatPrefill({ at: Date.now(), text: NOT_DOCUMENT_ACTION.prefill(item.result.what) }); setChatOpen(true); }}
                                    style={{ padding:"5px 12px", borderRadius:8, fontSize:12, fontWeight:600, background:"transparent", border:"1px solid var(--sc-border-2)", color:"var(--sc-text)", cursor:"pointer" }}>{NOT_DOCUMENT_ACTION.label} →</button>
                                </div>
                              )}
                              {item.docError && (
                                <div style={{ marginTop:5, fontSize:11, color:"var(--sc-error)", background:"var(--sc-error-soft)", border:"1px solid var(--sc-error-soft)", borderRadius:7, padding:"6px 9px", lineHeight:1.45, whiteSpace:"normal" }}>
                                  Document not saved to cloud: {item.docError}
                                </div>
                              )}
                            </div>
                          </div>
                          {/* Status pill */}
                          <div style={{ flexShrink:0 }}>
                            {(item.status==="classifying"||item.status==="processing") && (
                              <div style={{ display:"flex", gap:3 }}>
                                {[0,1,2].map(i=><div key={i} style={{ width:5, height:5, borderRadius:"50%", background:"var(--sc-text-2)", animation:`pulse 1.2s ease-in-out ${i*0.2}s infinite` }} />)}
                              </div>
                            )}
                            {chip && (
                              <span
                                onClick={tone===QUEUE_TONE.REVIEW ? ()=>{ document.getElementById("clarification-section")?.scrollIntoView({behavior:"smooth"}); } : undefined}
                                style={{ fontSize:11, color:toneColor, background:tone===QUEUE_TONE.WAITING?"transparent":`var(--sc-${tone==="success"?"success":tone==="review"?"warning":"error"}-soft)`,
                                         border:`1px solid ${toneBorder}`, borderRadius:20, padding:"3px 10px",
                                         cursor:tone===QUEUE_TONE.REVIEW?"pointer":"default", fontWeight:tone===QUEUE_TONE.REVIEW?600:400 }}>
                                {chip}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>}
                </div>
                );
              })()}


              {/* U6 (C380) — the Ask box left Home for both seats (C729 owner, C731 accountant): Ask is in the menu. */}

              {/* ── U1 (C375) — ONE LIST OF THINGS WAITING ON YOU. Replaces nine banners; see lib/homeWaiting.js.
                  C729 — for the owner too, right under the drop box (it renders nothing when nothing waits). ── */}
              {cockpit && <HomeWaitingList navTo={navTo} />}
              {/* ★ C785 → C790 — "What were these for?" moved up, as a stack of cards, under the bank sync */}
              {/* ★ C755 — receipts still to add: purchases told to the assistant, and recent spending of $75+ */}
              <ReceiptsToAdd />
              {/* ★ C779 — "Were these personal?": a mixed account sorted in one tap a week */}
              <PersonalSort />

              {/* ★ C770 — on a phone, until it's installed or dismissed: how to put Shadow on the home screen */}
              <AddToHomeScreen />

              {/* ── CLARIFICATION QUEUE (conversational flow) ── */}
              {/* C790 — on the owner's Home these questions are in the stack up top (no pop-up); the accountant keeps both */}
              {cockpit && <ClarificationStepper />}
              {cockpit && <ClarificationFlow />}



              {/* C790 — the numbers, built once above; the owner sees them up top, the accountant here */}
              {cockpit && numbersBlock}

              {/* ★ C731 — the accountant's books panel: what needs review, which months are signed off. */}
              {cockpit && <TrustPanel loading={!companyDataLoaded} />}

              {/* C729 — the owner's one-line anomaly note moved with the books panel to Reports. */}

              {/* ── ANOMALY DETECTION (Item 32) — below the metric cards. CPA-only (C198·3b d). ── */}
              {cockpit && Array.isArray(anomalies) && anomalies.length > 0 && (() => {
                const SEV = { high:{ c:"var(--sc-error)", bg:"var(--sc-error-soft)", b:"var(--sc-error-soft)" }, medium:{ c:"var(--sc-warning)", bg:"var(--sc-warning-soft)", b:"var(--sc-warning-soft)" }, low:{ c:"var(--sc-info)", bg:"var(--sc-info-soft)", b:"var(--sc-info-soft)" } };
                // C197: the transaction itself stays open to both seats (it's the client's own
                // entry, reached from their own home page). The BOOKS fallback is cockpit-only —
                // a client never gets bounced into the workbench because a lookup missed.
                const openTxn = (a) => { const want=String((a.invoice_ids||[])[0]); const inv=(invoices||[]).find(i=>String(i.id)===want || String(i.db_entry_id)===want); if(inv){   /* C508 — a stored ref is the entry's db id; an expanded entry's rows carry it on db_entry_id */ setReturnTo && setReturnTo({view:"home"}); setSelectedInvoice(inv); setView("detail"); } else { navTo("books"); } };
                return (
                  <div style={{ background:"var(--sc-warning-soft)", border:"1px solid var(--sc-warning-soft)", borderRadius:14, marginBottom:24, overflow:"hidden" }}>
                    <div onClick={()=>setAnomExpanded(v=>!v)} style={{ padding:"14px 18px", display:"flex", justifyContent:"space-between", alignItems:"center", cursor:"pointer" }}>
                      <div style={{ fontSize: 13, fontWeight:600, color:"var(--sc-warning)", display:"flex", alignItems:"center", gap:6 }}><Icon name="alert" size={15} /> {anomalies.length} unusual {anomalies.length===1?"pattern":"patterns"} detected</div>
                      <span style={{ fontSize:12, color:"var(--sc-warning)", fontWeight:600 }}>{anomExpanded?"Hide ▲":"Review ▼"}</span>
                    </div>
                    {anomExpanded && (
                      <div style={{ borderTop:"1px solid var(--sc-warning-soft)", background:"var(--sc-surface)" }}>
                        {anomalies.map(a => {
                          const sev = SEV[a.severity] || SEV.low;
                          return (
                            <div key={a.id} style={{ display:"flex", gap:12, padding:"13px 18px", borderBottom:"1px solid var(--sc-surface-2)" }}>
                              <div style={{ width:4, borderRadius:3, background:sev.c, flexShrink:0 }} />
                              <div style={{ flex:1, minWidth:0 }}>
                                <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
                                  <span style={{ fontSize:10, fontWeight:700, letterSpacing:0.5, color:sev.c, background:sev.bg, border:`1px solid ${sev.b}`, borderRadius:6, padding:"1px 7px", textTransform:"uppercase" }}>{a.severity}</span>
                                  <span style={{ fontSize:13, fontWeight:600, color:"var(--sc-text)" }}>{a.title}</span>
                                </div>
                                <div style={{ fontSize:12, color:"var(--sc-text-2)", marginTop:4, lineHeight:1.5 }}>{a.description}</div>
                                <div style={{ display:"flex", gap:14, marginTop:7, alignItems:"center" }}>
                                  {(a.invoice_ids||[]).length>0 && <button onClick={()=>openTxn(a)} style={{ fontSize:12, fontWeight:600, color:"var(--sc-gold)", background:"none", border:"none", cursor:"pointer", padding:0 }}>View transaction →</button>}
                                  {/* Dismissal (with a required reason) is a reviewer action in the CPA Review
                                      queue — not a one-click here. These clear themselves once the underlying
                                      cause is fixed (auto-resolve). */}
                                  {cockpit
                                    ? <button onClick={()=>navTo("review")} style={{ fontSize:12, fontWeight:600, color:"var(--sc-warning)", background:"none", border:"none", cursor:"pointer", padding:0 }}>Review →</button>
                                    : <span style={{ fontSize:12, color:"var(--sc-text-2)" }}>{hasAccountant ? "Our team is taking a look at this." : "Our team is taking a look at this."}</span>}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* C731 — upcoming contract payments left Home for both seats: they're on Contracts. */}

              {/* ── WHAT'S CHANGED (C731) — the accountant's activity feed, marked from their last visit.
                  The owner's lists are on Money. ── */}
              {cockpit && (() => {
                const items = [];
                const apCode = getAccountByRole?.("accounts_payable")?.code, arCode = getAccountByRole?.("accounts_receivable")?.code;
                // C527 — one line per ENTRY at the entry's amount: a two-line bill listed as three
                // lines here, the third of them "Sysco — Accounts Payable −$520" (the offset leg,
                // an accounting word on the owner's first screen). Found the day the render
                // fixture started coming out of the real flatten.
                // C538 — a settlement is described as what it did, not by its own leg: a payment
                // read "Payment — Accounts Payable" (the A/P leg, an accounting word on the owner's
                // first screen) and a collection would have read as money OUT of "Cash". The
                // classifier the Transactions list uses decides the direction and the account.
                collapseExpandedRows(invoices).forEach(inv => {
                  const cls = classifyTxn(inv, { apCode, arCode });
                  const party = displayParty(inv, invoices);   // C539 — a settlement's own vendor is the word "Payment"
                  // C540 — a correction (C470) is not income from the supplier: it read 💰 "Bluebonnet — Linen & Laundry +$145".
                  const label = cls.opening ? "Starting balances recorded" : cls.correction ? `Corrected: ${party || "an entry"}` : cls.settle === "ap_payment" ? `Paid ${party || "a bill"}` : cls.settle === "ar_collection" ? `Received from ${party || "a customer"}` : `${inv.vendor||"Entry"} — ${cls.account?.name || inv.gl_name || "Booked"}`;
                  items.push({ ts: inv.booked_at||inv.date||"", inv, icon: cls.opening ? "flag" : cls.correction ? "return" : cls.inflow?"coins":"receipt", text:`${label}${inv._lineCount > 1 ? ` · ${inv._lineCount} lines` : ""}`, amount: listAmount(inv), rev: cls.inflow });
                });
                (auditLog||[]).forEach(a => { if (/paid|approv|reject|recode|void|flag|info_requested/i.test(a.action||"")) {
                  // ★ SCRUBBED, not rendered raw. The audit log is written for the CPA and
                  // carries bookkeeping notation on purpose; this is the owner's screen.
                  // `ownerActivityText` returns null for rows that are machinery rather
                  // than an event a person did — a half-readable line about a control
                  // total is worse than no line.
                  const text = ownerActivityText(a, { viewerEmail: session?.user?.email || "" });   // C747
                  if (!text) return;
                  items.push({ ts:a.ts||a.created_at||"", icon: /paid/i.test(a.action)?"check":/reject|void/i.test(a.action)?"ban":/flag|info/i.test(a.action)?"alert":"sparkle", text });
                } });
                items.sort((x,y)=>String(y.ts).localeCompare(String(x.ts)));
                const ago = ts => { if(!ts) return ""; const s=(Date.now()-new Date(ts).getTime())/1000; if(s<60)return "just now"; if(s<3600)return Math.floor(s/60)+"m ago"; if(s<86400)return Math.floor(s/3600)+"h ago"; if(s<604800)return Math.floor(s/86400)+"d ago"; return fmtDate(ts); };
                const since = markNewSince(items, lastSeen);
                const shown = since.items.slice(0, Math.max(feedCount, since.newCount));   // every new row shows
                return (
                  <div className="sc-card" style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:12, overflow:"hidden" }}>
                    <div data-changes-header style={{ padding:"16px 24px", borderBottom:"1px solid var(--sc-border)", display:"flex", alignItems:"baseline", gap:10, flexWrap:"wrap" }}>
                      <span style={{ fontSize:14, fontWeight:600, color:"var(--sc-text)" }}>What's changed</span>
                      <span style={{ fontSize:12, color: since.newCount ? "var(--sc-gold)" : "var(--sc-text-2)", fontWeight: since.newCount ? 600 : 400 }}>{sinceLastLookedHeader(since)}</span>
                    </div>
                    {shown.length===0 ? <div style={{ padding:"44px", textAlign:"center", color:"var(--sc-text-mut)", fontSize:13 }}>{companyDataLoaded ? "Nothing yet — drop a document above to get started." : "Loading your activity…"}</div> :
                      shown.map((it,idx)=>(
                        <div key={idx} onClick={()=>{ if(it.inv){ setReturnTo({view:"home",label:"Home"}); setSelectedInvoice(it.inv); setView("detail"); } }}
                          onMouseEnter={e=>{ if(it.inv) e.currentTarget.style.background="var(--sc-surface-2)"; }} onMouseLeave={e=>e.currentTarget.style.background="transparent"}
                          style={{ display:"flex", alignItems:"center", gap:14, padding:"14px 24px", borderTop: idx?"1px solid var(--sc-surface-2)":"none", cursor: it.inv?"pointer":"default", transition:"background 0.1s" }}>
                          <div style={{ width:36, height:36, borderRadius:10, background: it.amount!=null?(it.rev?"var(--sc-success-soft)":"var(--sc-error-soft)"):"var(--sc-surface-2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:16, flexShrink:0, color: it.amount!=null?(it.rev?"var(--sc-success)":"var(--sc-error)"):"var(--sc-text-2)" }}><Icon name={it.icon} size={17} /></div>
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ fontSize: 13, fontWeight:500, color:"var(--sc-text)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{it.text}</div>
                            <div style={{ fontSize:12, color:"var(--sc-text-mut)", marginTop:2 }}>{it.isNew && <span data-change-new style={{ color:"var(--sc-gold)", fontWeight:700, marginRight:6 }}>New</span>}{ago(it.ts)}</div>
                          </div>
                          {it.amount!=null && <div style={{ fontSize: 13, fontWeight:600, fontFamily:"'DM Mono',monospace", color: it.rev?"var(--sc-success)":"var(--sc-error)", flexShrink:0 }}>{it.rev?"+":"−"}${Math.abs(it.amount).toLocaleString("en-US",{minimumFractionDigits:2})}</div>}
                        </div>
                      ))
                    }
                    {items.length > shown.length && (
                      <div style={{ padding:"14px", textAlign:"center", borderTop:"1px solid var(--sc-border)" }}>
                        <button onClick={()=>setFeedCount(c=>Math.max(c, shown.length)+HOME_CHANGES_COUNT)} style={{ background:"none", border:"none", color:"var(--sc-gold)", fontSize:13, fontWeight:600, cursor:"pointer" }}>Show more</button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
  );
}


// ─────────────────────────────────────────────────────────────────────────────
// U1 (C375) — THE ONE LIST. Every item is one sentence and at most two buttons; the list
// is built purely (lib/homeWaiting.js) from the same inputs the nine old banners read, so
// nothing that was on Home is gone — it is in one place, in one order, in one style.
// Actions are dispatched here; the literals below are the doors the C312 guard counts.
// ─────────────────────────────────────────────────────────────────────────────
export function HomeWaitingList({ navTo }) {
  const { clarificationQueue, heldQuestions, heldUnreadable, heldPartial, heldInbound, releaseHeldInbound, ignoreHeldInbound,
    isAdmin, isOwner, bankMatch, invoices, contacts, CHART_OF_ACCOUNTS, recurringSuggestions, acceptRecurringSuggestion, dismissRecurringSuggestion,
    uploadQueue, navSeat, reloadHeldIntake, showNotification, getAccountByRole, filedDeadlines, companySettings, hasAttester, fileStatementTo, fileHeldStatementTo, intakeRows, bankAccounts,
    statementExceptions, setClarificationQueue, taxAssets, filedDeadlinesPrev, cutoffDate, estPaidThisYear, estPaidPrevYear, setArView, glCash, companyDataLoaded,
    canSoloAttest, signoffs, signOffReadinessFor, billingStateNow, bankConnections } = useERP();
  const [busy, setBusy] = React.useState(null);
  // C641 — for an owner with no accountant: the bank lines they can answer, as question cards.
  const soloOwner = !(navSeat ? navSeat.isReviewerSeat : true) && hasAttester === false;
  const bankQuestionCards = soloOwner ? bankLineQuestionCards(Array.isArray(statementExceptions) ? statementExceptions : [], {
    bankAccounts: Array.isArray(bankAccounts) ? bankAccounts : [], cashCode: getAccountByRole?.("cash")?.code || null, cashName: getAccountByRole?.("cash")?.name || null,
  }) : [];
  const cockpit = !!navSeat?.isReviewerSeat;
  const booksState = useCompletenessState(!cockpit);   // C760 — the specific statements we need (owner seat)
  const today = todayLocal();
  const apCode = getAccountByRole?.("accounts_payable")?.code;
  const unpaid = openPayablesGL(invoices || [], apCode);
  const overdueBills = unpaid.filter(i => i.due_date && i.due_date < today);
  // ★ C702 — customers late paying you, each with the reminder email already written (C574)
  const lateInvoices = openReceivablesGL(invoices || [], getAccountByRole?.("accounts_receivable")?.code)
    .filter(i => i.due_date && i.due_date < today)
    .map(i => {
      const amount = owedAmount(i);   // C725 — what's still owed (a part-paid invoice's reminder asked the customer for the whole of it)
      const daysLate = Math.max(1, Math.round((new Date(`${today}T00:00:00`) - new Date(`${i.due_date}T00:00:00`)) / 86400000));
      return { customer: i.vendor || "", amount, daysLate,
        mailto: reminderMailto({ email: customerEmail(contacts || [], i.vendor), customer: i.vendor, amount, daysOverdue: daysLate, companyName: companySettings?.name }) };
    })
    .sort((a, b) => b.amount - a.amount);
  const overdueTotal = overdueBills.reduce((t, i) => t + owedAmount(i), 0);   // C725 — what's left on each
  const weekOut = addDaysYMD(today, 7);   // C675
  const dueSoonBills = unpaid.filter(i => i.due_date && i.due_date >= today && i.due_date <= weekOut);
  // C618 — the first deadline that NEEDS something (C434/C435's rules), each estimate for the year
  // it is about. C559 — this company's deadlines. C388 — a deadline marked filed is not waiting.
  const waiting = React.useMemo(() => nextWaitingDeadline(new Date(), 30, {
    filed: { ...(filedDeadlinesPrev || {}), ...(filedDeadlines || {}) }, legalForm: companySettings?.legalForm || null,   // C704
    estimateFor: (y) => taxEstimate(invoices || [], y, paidForYear(y, { thisYear: estPaidThisYear, lastYear: estPaidPrevYear }), { chart: CHART_OF_ACCOUNTS || [], legalForm: companySettings?.legalForm || "", assets: taxAssets || null, ...profileForYear(y, { current: filedDeadlines, prev: filedDeadlinesPrev }), priorProfile: profileForYear(y - 1, { current: filedDeadlines, prev: filedDeadlinesPrev }), cutoffDate: cutoffDate || null }),   // C678, C683, C690, C693, C695, C698
    has1099sFor: (d) => plan1099ForYear({ invoices, contacts, chart: CHART_OF_ACCOUNTS, year: d.year - 1, bankAccounts: Array.isArray(bankAccounts) ? bankAccounts : [] }).outstanding > 0,
  }), [filedDeadlines, filedDeadlinesPrev, taxAssets, bankAccounts, cutoffDate, estPaidThisYear, estPaidPrevYear, companySettings?.legalForm, invoices, contacts, CHART_OF_ACCOUNTS]);   // C697, C698 — every input of the estimate
  const dl = waiting ? waiting.deadline : null;
  const est = waiting ? waiting.estimate : null;
  const taxEstimateText = dl && dl.est && est && est.quarterly > 0 ? ` — estimated amount ${fmtApprox(est.quarterly)}` : "";   // C698 — never "~$0"
  const items = homeWaitingList({
    openCards: cockpit ? (clarificationQueue || []).filter(c => !c.resolved) : [],   // C790 — the owner answers them in the stack right above
    heldQuestions: heldQuestions || [], heldUnreadable: heldUnreadable || [], heldPartial: heldPartial || [],
    heldInbound: Array.isArray(heldInbound) ? heldInbound : [], canDecideMail: !!(isAdmin || isOwner),
    bankMatch, taxDeadline: dl, taxEstimateText, overdueBills, overdueTotal, dueSoonBills, lateInvoices,
    recurringSuggestions: Array.isArray(recurringSuggestions) ? recurringSuggestions : [],
    heldStatements: cockpit ? [] : heldStatementQuestions({ intakeRows: Array.isArray(intakeRows) ? intakeRows : [], bankAccounts: Array.isArray(bankAccounts) ? bankAccounts : [], uploadQueue: uploadQueue || [] }),   // C588
    uploadQueue: uploadQueue || [], cockpit, hasAccountant: hasAttester !== false,   // C574 — defaults to "has one" while unknown
    ownerBankLines: bankQuestionCards.length,   // C641
    canInvite: !!(isOwner || isAdmin),   // C706 — a view-only teammate isn't offered an invite they can't send
    cashBelowZero: companyDataLoaded && Number(glCash) < -0.005 ? Number(glCash) : null,
    statementNeeds: cockpit ? [] : statementNeedsFrom(booksState),   // C760
    trial: cockpit ? null : trialReminder(billingStateNow),   // C771
    bankReauth: cockpit ? (Array.isArray(bankConnections) ? bankConnections : []).filter((c) => c && c.status === "needs_reauth").map((c) => c.institution_name || "bank") : [],   // C782; C790 — the owner's bank card says it, with the button
    onboarding: onboardingChecklistVisible({ companyDataLoaded, onboardingComplete: companySettings?.onboardingComplete }),   // C733
    monthReady: companyDataLoaded ? monthReadyToSign({ canSign: !cockpit && !!canSoloAttest, months: (invoices || []).map(i => String(i && i.date || "").slice(0, 7)), signoffs: signoffs || [], currentMonth: today.slice(0, 7),
      isReady: (p) => { const r = signOffReadinessFor ? signOffReadinessFor(p) : null; return !!(r && r.ok); }, label: ownerMonthLabel, firstUnsigned: firstUnsignedMonth }) : null,   // C735   // C731 — was a line in the health block both Homes dropped
  });
  if (!items.length) return null;
  // Every door goes through `navTo` — the seat-aware one — never a bare setView (C313).
  const go = navTo || (() => {});
  const doors = { tax: () => go("tax"), ap: () => go("ap"), ar: () => go("ar", () => setArView && setArView("collections")), contracts: () => go("contracts"), review: () => go("review"), matching: () => go("matching") };   // C702 — straight to the late ones
  const run = async (item, a) => {
    if (a.kind === "stepper") { window.dispatchEvent(new CustomEvent("sc:open-stepper")); return; }
    if (a.kind === "bank_answer") {   // C641 — the bank lines become question cards, then the stepper opens
      setClarificationQueue && setClarificationQueue(prev => { const have = new Set((prev || []).map(c => c.id)); return [...(prev || []), ...bankQuestionCards.filter(c => !have.has(c.id))]; });
      setTimeout(() => window.dispatchEvent(new CustomEvent("sc:open-stepper")), 0);
      return;
    }
    if (a.kind === "upload") { document.getElementById("universal-upload-zone")?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (a.kind === "nav") { (doors[a.view] || (() => go(a.view)))(); return; }
    setBusy(item.id);
    try {
      if (a.kind === "reload") { for (const id of a.intakeIds || []) { const r = await reloadHeldIntake(id); if (!r?.ok) showNotification(`Couldn't bring that back — nothing was changed. ${plainWriteError(r?.error, "Please try again.")}`, "error"); } }
      else if (a.kind === "mail_allow") await releaseHeldInbound(a.message);
      else if (a.kind === "mail_ignore") await ignoreHeldInbound(a.message);
      else if (a.kind === "recurring_yes") await acceptRecurringSuggestion(a.suggestion);
      else if (a.kind === "statement_account") await fileStatementTo(a.itemId, a.accountId);   // C587
      else if (a.kind === "statement_held") await fileHeldStatementTo(a.intakeId, a.accountId);   // C588
      else if (a.kind === "recurring_no") dismissRecurringSuggestion(a.suggestion, false);
    } finally { setBusy(null); }
  };
  const tone = (u) => u === WAIT.STOPS ? "var(--sc-warning)" : u === WAIT.NOW ? "var(--sc-warning)" : u === WAIT.SOON ? "var(--sc-gold)" : "var(--sc-text-2)";
  return (
    <div id="waiting-on-you" style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:14, padding:"14px 18px", marginBottom:24 }}>
      <div style={{ fontSize:13, fontWeight:700, color:"var(--sc-text)", marginBottom:6 }}>{cockpit ? waitingHeadline(items) : ownerNeedHeadline(items)}</div>
      {items.map(item => (
        <div key={item.id} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:12, flexWrap:"wrap", padding:"10px 0", borderTop:"1px solid var(--sc-border)" }}>
          <div style={{ flex:"1 1 320px", minWidth:0, display:"flex", gap:10, alignItems:"flex-start" }}>
            <span aria-hidden="true" style={{ width:8, height:8, borderRadius:"50%", background:tone(item.urgency), marginTop:6, flexShrink:0 }} />
            <div style={{ fontSize:13, color:"var(--sc-text)", lineHeight:1.5 }}>
              {item.text}
              {item.link && <> <a href={item.link.url} target="_blank" rel="noreferrer" style={{ color:"var(--sc-gold)", fontWeight:600 }}>{item.link.label} ↗</a></>}
              {item.note && <span style={{ color:"var(--sc-text-2)" }}> {item.note}</span>}
            </div>
          </div>
          {item.actions.length > 0 && (
            <div style={{ display:"flex", gap:8, flexShrink:1, flexWrap:"wrap", minWidth:0 }}>
              {item.actions.map(a => (
                <button key={a.kind + a.label} disabled={busy === item.id || a.busy} onClick={() => run(item, a)}
                  style={a.secondary
                    ? { padding:"6px 12px", borderRadius:8, fontSize:12, fontWeight:500, background:"transparent", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", cursor:"pointer", whiteSpace:"nowrap" }
                    : { padding:"6px 12px", borderRadius:8, fontSize:12, fontWeight:600, background:"var(--sc-gold)", border:"none", color:"var(--sc-on-accent)", cursor:"pointer", whiteSpace:"nowrap" }}>
                  {a.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
