import React, { useState, useMemo, useRef, useEffect, useCallback, useLayoutEffect } from "react";
import { holdNotProfitAndLoss, isCardAccount, notProfitAndLossKind } from "./lib/bankNotPL";
import { planHeldLine, findExistingMoves, pickUnclaimed, heldLineOutcome, planMoneyMoves, MONEY_MOVES_COPY, ownerEquityAccount, placeholderCardPayments } from "./lib/balanceSheetMoves";   // C797; C822
import { refFromSearch, storedRef, REF_KEY, referralSummary, claimStoredReferral, REFERRAL_COPY } from "./lib/referral";   // C805
import { fileSpecialLines, estimatedTaxPaidInBooks, effectiveEstPaid, specialAccounts, SPECIAL_COPY } from "./lib/specialLines";   // C803
import { platformDeposits, payoutFees, buildPayoutFeesEntry, payoutFeesDate, FEE_PLATFORMS, PAYOUT_COPY } from "./lib/platformPayouts";   // C804
import { categorizerBusinessContext } from "./lib/categorizerContext";   // C798
import { paidFromCopy, payFromOptions, receivedIntoOptions, receivedIntoCopy } from "./lib/payFrom";
import { ownerAccountName } from "./lib/categoryLabel";   // C710
import { OWNER_ANSWERABLE_REASONS } from "./lib/statementQuestions";   // C713
import { entryTotalOf } from "./lib/txnPresent";   // C712
import { plan1099ForYear } from "./lib/form1099";
import { settledFailures } from "./lib/loadFailures";
import { plainWriteError } from "./lib/plainWriteError";
import { supabase, getAuthHeaders } from "./lib/supabase";
import { DEFAULT_CHART_OF_ACCOUNTS, PROJECTS, AI_PROXY_URL, AI_CALL_TIMEOUT_MS, CAPITALIZE_THRESHOLD, shouldCapitalize, VIEW_ONLY_UPLOAD_COPY, CAPITALIZE_CHECK_THRESHOLD, MEALS_DEDUCTIBLE_RATE, DEFAULT_IBR, AI_CONFIDENCE_AUTO_BOOK, AI_CONFIDENCE_REVIEW, PLATFORM_ADMIN_EMAILS } from "./lib/constants";
import { useAccounts } from "./hooks/useAccounts";
import { glIsRevenue, glIsExpense, glIsBalSheet, glPLType, calcASC842, isCancelledOrCancelling, settledBases, categoryForCode, entryAmountsByBase, paidByBase, entryBaseOf } from "./lib/gl";
import { checkToldPurchase, buildToldPurchase, withEntryMetaFlag, RECEIPTS_COPY } from "./lib/toldPurchase";   // C755
import { initials, vendorColor, deriveDueDate, todayLocal, ymdLocal, addMonthsClampedYMD, addDaysYMD, fmtSignedMoney, fmtApprox, fmtMoney, fmtDate } from "./lib/format";
import { validateUpload } from "./lib/uploadGuard";
import { shrinkImageFile, HEIC_UNREADABLE_COPY } from "./lib/phoneImage";
import { classifyIntent, runAIBrain, okAIResponse, callAIProxy } from "./lib/ai";
import { buildMonthlyReport, priorPeriod, formatPeriod, computeRevenue, computeExpenses, liveEntries, glAccountBalance, glCashOnHand, cashOnHandCodes, cardBalanceOwed, openPayablesGL, isLiveEntry } from "./lib/reports";
import { loadClientProfile, learnFromBooking, learnFromCorrection, persistClientProfile, emptyProfile, addCustomRule, recallVendor } from "./lib/clientProfile";
import { draftClientQuestion, plainCategoryPhrase, describeBooking, containsOwnerJargon, gaapQuestionFitsAccount, mealsOverrideAllowed } from "./lib/clarify";
import { planStatementPipeline, pipelineStatementStatus } from "./lib/pipeline";
import { payrollRequestBody, payrollFailureCopy, isPdfFile, payrollEntryForImport, payrollAutoPostGate, payrollAutoPostNarration, payrollHistoryFromLedger, registerFromParsedPayroll, payrollImportMetadata, payrollRunsFromImports, netPayLinesReplacedBy } from "./lib/payroll";
import { validateComment } from "./lib/anomalyNotes";
import { buildAliasIndex, applyAlias, validateAlias, aliasExplainer } from "./lib/vendorAlias";
import { planOpeningRedo, redoAuditDetail } from "./lib/openingRedo";
import { usableExtraction, extractionToStore, EXTRACTION_VERSION, cacheHitCopy } from "./lib/extractionCache";
import { checkedRowUpdate, checkedIdsUpdate, getWriteFailures, resetWriteFailures, writeFailureSentence } from "./lib/checkedWrite";
import { planInvoiceArrival, withPaymentClaimed, ARRIVAL, ASK_REASON } from "./lib/invoicePayment";
import { DIRECTORY_SEED } from "./lib/vendorDirectory";
import { priorOutstandingCandidates, stillOutstandingSigned, candidatesToOutstandingBooks } from "./lib/outstandingItems";
import { owedAccount, reconBooksBalance, cashCarriedIntoPeriod, reconcileDifference, canCompleteReconciliation, statementBalanceVerified, supersedableOpenReconciliations } from "./lib/reconcile";
import { isAllowedAIAction, isMutatingAIAction, isDestructiveAIAction, AI_CAPABILITIES } from "./lib/aiCapabilities";
import { routeAIActions, buildPendingConfirmation, resolveActionTargets, resolvePayFrom, resolveIncome } from "./lib/aiActionGate";
import { checkToldIncome, buildToldIncome } from "./lib/toldIncome";   // C776
import { paymentSetAsideLine } from "./lib/taxSetAside";   // C780
import { personalSortPlan, PERSONAL_SORT_COPY } from "./lib/personalSort";   // C779
import { cleanPct, buildBusinessSplitEntry, SPLIT_COPY } from "./lib/billSplit";   // C819
import { unsortedAccount, buildUnsortedEntry, isUnsortedEntry, staleParked, UNSORTED_NAME } from "./lib/unsorted";   // C823
import { applyAccountUse, isUse, refileCandidates, leftOutPlan, leftOutAskText, ACCOUNT_USE_COPY, LEFT_OUT_COPY, BUSINESS_ROLES, EITHER_WAY_ROLES } from "./lib/accountUse";   // C812
import { findDuplicate, detectRecurringPatterns, runAnomalyDetection, perEntry } from "./lib/insights";
import { multiLineMetaPatch } from "./lib/entryMetaStamp";
import { reconcileAnomalies, anomalyInsertRow, openingDiscrepancyAnomaly, openingNotesSettledBy, statementTieAnomaly, statementTieNotesSettledBy, statementTieAlertEvent, cardStatementAnomaly, cardStatementNotesSettledBy, cardStatementAlertEvent, openHighAnomaliesInPeriod, applyPatternSuppression, anomaliesExpiredBySignoff, anomaliesReopenedByRevoke, ANOMALY_RESOLUTION, ATTESTED_NOTE, durableRefs } from "./lib/anomalies";
import { nextUrgentDeadline, nextWaitingDeadline, taxEstimate, deadlineIsWaiting, profileForYear, paidForYear } from "./lib/tax";
import { buildAccountInsert, buildCompanyUpdate, mapCompanyRow } from "./lib/writeShapes";
import { buildVendorRuleRow, buildRecurringRow, recurringRunPatch, normalizeContactType, insertVerified, updateVerified, deleteVerified } from "./lib/chatActions";
import { INTAKE_STATUS, buildIntakeRow, insertIntake, setIntakeStatus, fetchDroppedIntake, fetchIntakeRows, hashFile, setIntakeAlertHandler } from "./lib/documentIntake";
import OperatorAlertBadge from "./components/OperatorAlertBadge";
import { recordedEntryLinks } from "./lib/intakeEntryLinks";
import { payrollHoldDetail, heldPayrollCards, deferredToAccountantCards, signedPeriodHoldCards, signedPeriodHoldDetail, CLARIFICATION_HOLD_DETAIL, heldQuestionRows, heldUnreadableRows, heldPartialRows, partialHoldDetail, EXTRACT_FAILED_DETAIL, NOTHING_EXTRACTED_DETAIL, UNREADABLE_HOLD_PREFIX } from "./lib/waitingOnYou";
import { classifyFailure, drainProgressCopy, FAILURE_KIND } from "./lib/intakeDrain";
import { budgetCopy, getBudget } from "./lib/aiBudget";
import { buildUploadedInvoice } from "./lib/uploadedInvoice";
import { planLlmMatches } from "./lib/llmMatchFilter";
import { planContractEntries } from "./lib/contractEntries";
import { runShadowPass } from "./lib/shadowIo";
import { shadowReport, shadowReportCopy } from "./lib/shadowReport";
import { nameMatchCensus } from "./lib/nameMatch";
import { isDegradedMode, degradedBannerCopy, chatFailureCopy } from "./lib/aiFailure";
import { runIntakeDrain, fetchStoredFile } from "./lib/intakeDrainIo";
import { loadMailChannel, loadHeldInbound, createMailChannel, addAllowedSender, releaseInboundMessage, ignoreInboundMessage, sendMailViaFunction } from "./lib/mailClient";
import { flaggedForReview, reviewSummary, autoBookDecision, MISSING_FACT_REASONS, missingFact } from "./lib/confidenceFlag";
import { computeControlTotals, bankMatchStatus, signOffReadiness, bookedEntriesInPeriod, reconciliationCoversPeriod, periodReconciledForAccounts } from "./lib/controlTotals";
import { persistSignoff, revokeSignoff, fetchSignoffs, latestReviewedThrough, canAttestPeriod, canSelfAttest, companyHasAttester, selfAttestAcknowledgement, isPeriodSignedOff } from "./lib/signoff";
import { signedPeriodForDate, rebookedIntoOpenMonth, signedPeriodOwnerCopy, planEntryRemoval, REMOVAL, isOpeningEntry, OPENING_KEEP_SENTENCE } from "./lib/signedPeriod";
import { monthLabel as signedMonthLabel } from "./lib/ownerTrust";
import { ownerTrustState } from "./lib/ownerTrust";
import { planCoaTemplate, coaTemplateCopy } from "./lib/coaTemplates";
import { documentTypeFor, isDurableDocId, PLACEHOLDER_DOCUMENT_TYPE, dedupePatch, documentDateFromExtraction } from "./lib/docLibrary";
import { duplicateIsExpectedRhythm, deferDuplicateAsk, filesStillArriving } from "./lib/recurringVendor.js";
import { normalizeName as normVendorName } from "./lib/docDirection";
import { buildVendorSummary, scopeInvoicesToVendor } from "./lib/vendorSummary";
import { sentInvoiceFromRow } from "./lib/arInvoiceRows";
import { contactDbId, isDbId } from "./lib/contactIds";
import { settleIntakeAfterAnswers, ANSWER_OUTCOME } from "./lib/clarificationSettle";
import { findContactForName } from "./lib/contactMatch";
import { unknownDocRow, unknownDocFromRow, isDbUnknownDocId, UNKNOWN_DOC_SELECT } from "./lib/unknownDocs";
import { onboardingSteps } from "./lib/onboarding";
import { notificationTarget } from "./lib/notificationDoor";
import { makeKeyedInFlight } from "./lib/oneInFlight";
import { readDeclinedRecurring, writeDeclinedRecurring } from "./lib/declinedRecurring";
import { visibleNav, navRedirect, canSeeView, viewLabel, activeNavItem, MONEY_GROUP, ALL_VIEW_IDS, BOOKS_GROUP, SETTINGS_VIEW_IDS, GATED_VIEW_REDIRECT_COPY } from "./lib/nav";
import { deriveStatementOpening, statementTieOut, statementTieOutCopy, shouldProposeOpening, openingDiscrepancy, markAlreadyBooked, openingProposalCopy, periodMonthLabel, resolveAdoptedBalance, normalizeBankParse, bankTxnKey, bookedLineDirection } from "./lib/openingBalanceProposal";
import { ruleForVendor } from "./lib/vendorRules";   // C563 — one rule matcher
import { splitCsvForParse, mergeParsedPieces, readInHalves } from "./lib/statementChunks";   // C562
import { buildStatementRow, buildStatementLineRows, statementPeriod, filterLiveExceptions } from "./lib/bankStatements";
import { statementAdvanceStatus, planStatementReupload, statementReadyToReconcile, statementCardState, statementExceptionTarget, reconciliationCoversStatement, allLinesSettled, READY_TO_RECONCILE_COPY, OPEN_RECONCILE_LABEL, STATEMENT_COMPLETED_AUDIT, autoBindAccount, looksLikeCardStatementFile, looksLikeCardStatementContent, shouldAutoCompleteReconciliation, intakeAdvanceFromLines, dropZoneOutcomeCopy, buildStashDetail, pendingStatementStashes, AUTO_RECONCILED_AUDIT, autoReconciledAuditDetail, isFeedStatement } from "./lib/statementLifecycle";
import { fileSha256Hex } from "./lib/contentHash";
import { bookingToastCopy, statementExceptionCopy, autoResolvableIntake, statementSummaryCopy, bankImportToastCopy } from "./lib/workbench";
import { buildPaymentEntry } from "./lib/payments";
import { planBankImport, isArMatch, buildBankLineEntry, allClearingsPosted, matchAmountProblem, shouldRunApMatching, autoMatchBankLines, matchableOpenItems, resolveMatchedInvoices, isSettlementEntry } from "./lib/bankMatch";
import { planPayrollBankLines, flagIncompletePayroll } from "./lib/payroll";
import { glCodeForAccountType, dedicatedGlFor } from "./lib/bankAccounts";
import { enterSupportState, exitSupportState } from "./lib/supportMode";
import { pickActiveCompany } from "./lib/companies";
import { companyIdentityNames, classifyDocDirection } from "./lib/docDirection";
import { composeAssistantReply, guardUnmadeCard } from "./lib/chatReply";
import { buildReversalLines, buildJournalEntry } from "./lib/journalEntries";
// O96 — `planDepreciationRun` was imported here and never called. The manual
// "run depreciation through DATE" trigger was deliberately REMOVED from both Reports and
// Dashboard (depreciation is deterministic, so it auto-posts when due); the import and a
// matching destructure in DashboardView outlived it. The planner itself stays — it is the
// pure core `autoPostDepreciation` is built on and it is unit-tested.
import { buildDepreciationEntry, buildDepreciationSchedule, suggestUsefulLifeMonths, depreciationDue, planDepreciationAutoPost, postedDepreciationFor, leaseholdLifeMonths, buildAssetDisposalEntry } from "./lib/depreciation";
import { aiJson, aiTextOf, isCutOff } from "./lib/aiJson";
import { buildDeferredRevenueReceiptEntry, buildArInvoiceEntry } from "./lib/revenueEntries";
import { buildPrepaidCapitalizeEntry, buildPrepaidSchedule } from "./lib/prepaid";
import { detectFileType, TYPE_LABEL, planUniversalSpreadsheetRoute, classifyDocReply } from "./lib/fileDetect";
import { bankFallbackFor, openingRowsFromEntry } from "./lib/openingGrid";
import { chatContactPatch } from "./lib/chatContactPatch";
import { mergeCategorized } from "./lib/categorizedMerge";
import { nextRecurringDate } from "./lib/recurringSchedule";
import { buildOpeningBalanceEntry, isBeforeCutoff, preCutoffActivity, hasPreCutoffActivity, bookingBlockedReason, PRE_CUTOFF_MESSAGE, OBE_CODE, OBE_ROLE } from "./lib/openingBalances";
import { fetchLedger, resolveEntryDbId, alreadyReversed } from "./lib/ledger";
import { bookableAccounts, disableAccountBlocker } from "./lib/chart";
import { settlementTargetsIn, liveSettlementsFor, flagAfterSettlementChange } from "./lib/settlementFlag";
import { Sentry, setSentryUser, clearSentryUser, isSentryEnabled } from "./lib/sentry";
import { clearAppStorage } from "./lib/signOutCleanup.js";
import MfaScreen from "./components/MfaScreen";
import { mfaStep, MFA_STEP } from "./lib/mfa.js";   // C826
import ChatComposer from "./components/ChatComposer";
import ChatRichOutput from "./components/ChatRichOutput";
import AuthScreen, { UpdatePasswordScreen } from "./components/AuthScreen";
import ShadowAvatar from "./components/ShadowAvatar";   // C830 — the assistant's picture is the logo
import RevealText from "./components/RevealText";   // C833 — a new reply appears as if typed
import CompanySetup from "./components/CompanySetup";
import CompanySwitcher from "./components/CompanySwitcher";
import NavIcon from "./components/NavIcon";
import OwnerTabBar from "./components/OwnerTabBar";
import Icon from "./components/Icon";
import LegalView from "./components/LegalView";
import { ERPContext } from "./components/ERPContext";
import { usePersistedView } from "./hooks/usePersistedView";
import DashboardView from "./components/views/DashboardView";
import MoneyView from "./components/views/MoneyView";
import AskHint from "./components/AskHint";
import { ASK_FAB, ASK_NUDGE, ASK_NUDGE_KEY, showAskNudge } from "./lib/askHint";
import MoreSettingsView from "./components/views/MoreSettingsView";
import AddView from "./components/views/AddView";
import ApView from "./components/views/ApView";
import ArView from "./components/views/ArView";
import ReviewView from "./components/views/ReviewView";
import BankView from "./components/views/BankView";
import VendorsView from "./components/views/VendorsView";
import CustomersView from "./components/views/CustomersView";
import RulesView from "./components/views/RulesView";
import ReportsView from "./components/views/ReportsView";
import MatchingView from "./components/views/MatchingView";
import ContractsView from "./components/views/ContractsView";
import DetailView from "./components/views/DetailView";
import SettingsView from "./components/views/SettingsView";
import TeamView from "./components/views/TeamView";
import BillingView from "./components/views/BillingView";
import { billingState, isReadOnly, trialReminder, readOnlyCopy, BILLING_OFF_COPY } from "./lib/billing";
import { cardStatementChecks, CARD_STATEMENT_COPY, matchBankAccount, feedAccountName, feedGroups, feedPieces, feedRawTxns, feedOpening, feedCsv, feedFileName, syncDue, firstPullNext, FIRST_PULL_EVERY_MS, BANK_DAYS_DEFAULT, BANK_FROM_KEY, storedFrom, keepFrom, daysToRequest, hasLiveBankConnection, feedLineCounts, bankOpeningPlan, bankOpeningRepairPlan, BANK_OPENING_COPY, freshlySyncedAccountIds, BANK_FEED_COPY, bankTieOut, matchedConnectedIds } from "./lib/bankFeed";
import { openPlaidLink, resumePlaidLink, PENDING_LINK_KEY, BOOT_HREF, pendingLinkRecord, oauthReturnOf, pendingLinkFor, withoutOAuthState } from "./lib/plaidLink";
import { ownerLinePlan, ownerLineGroups, OWNER_LINES_COPY, ASKED_TEAM_REASON } from "./lib/bankLineSort";
import { fileKnownMerchants, knownMerchant } from "./lib/merchantDirectory";
import { fileByBankCategory } from "./lib/bankCategories";
import { fileMoneyIn, pastSpending, MONEY_IN_COPY } from "./lib/moneyIn";   // C801
import { readAnswerLocally, converseContext, converseChart, readConverseReply } from "./lib/bankLineChat";
import { PERSONAL_CHOICE, ASK_TEAM_CHOICE } from "./lib/bankLineSort";
import CoaView from "./components/views/CoaView";
import OpeningBalancesView from "./components/views/OpeningBalancesView";
import SendInvoiceView from "./components/views/SendInvoiceView";
import PayrollView from "./components/views/PayrollView";
import RecurringView from "./components/views/RecurringView";
import ReconView from "./components/views/ReconView";
import Tax1099View from "./components/views/Tax1099View";
import TaxView from "./components/views/TaxView";
import DocsView from "./components/views/DocsView";
import AuditView from "./components/views/AuditView";
import { readAllRows } from "./lib/pagedRead";
import { statementAccountChoices } from "./lib/statementLifecycle";
import { resolveChatView } from "./lib/chatNav";
import { readPdfStatementPieces, openPdfPages, statementReadFailureCopy } from "./lib/pdfStatement";
import { AUDIT_SCREEN_ROWS, auditRowFromDb, slimAuditState, readFullAuditLog as readFullAuditLogFrom } from "./lib/auditTrail";
import AdminView from "./components/views/AdminView";
import QBOImportView from "./components/views/QBOImportView";

// journal_entries.source has a CHECK constraint. The client uses richer internal
// source markers (e.g. "bank_feed", "contract", "gaap_classification") for app
// logic, so we normalize to the DB's allowed set only at the persistence boundary.
const VALID_JE_SOURCES = ["manual", "bank_import", "universal_upload", "recurring", "opening_balance", "ar_invoice", "payroll", "api", "qbo_import"];
const JE_SOURCE_MAP = {
  // document uploads (+ everything derived from an uploaded doc)
  universal_upload: "universal_upload", needs_review: "universal_upload", watch_trigger: "universal_upload",
  gaap_prepaid: "universal_upload", gaap_prepaid_amort: "universal_upload", gaap_classification: "universal_upload",
  contract: "universal_upload",                 // closest match per spec
  // bank-derived
  bank_statement: "bank_import", bank_feed: "bank_import", matching_engine: "bank_import",
  reconciliation: "bank_import", qbo_import: "qbo_import",   // QuickBooks import keeps its own source (migration 028)
  // already-valid / direct mappings
  recurring: "recurring", opening_balance: "opening_balance", payroll: "payroll",
  sent_invoice: "ar_invoice",
  reversal: "manual", manual: "manual",
};
const normalizeSource = (s) => {
  const v = String(s || "manual");
  return JE_SOURCE_MAP[v] || (VALID_JE_SOURCES.includes(v) ? v : "manual");
};

function AppWrapper() {
  const [session, setSession] = React.useState(undefined);
  const [companies, setCompanies] = React.useState([]);
  const [currentCompany, setCurrentCompany] = React.useState(null);
  const [showCompanySetup, setShowCompanySetup] = React.useState(false);
  const [appLoading, setAppLoading] = React.useState(true);
  // C420 — the membership read failed. `[]` from a failed read and `[]` from a new signup
  // are the same value, and the second one opens "Create your company" — so a returning
  // owner on a bad connection would have been walked into creating a SECOND company.
  const [companiesLoadError, setCompaniesLoadError] = React.useState(null);
  const [recovery, setRecovery] = React.useState(false); // arrived via password-reset link
  // ★★★ C826 — the session's assurance level (did this sign-in pass the authenticator code?). `undefined` while
  // loading; `null` if Supabase couldn't say — the admin account is then asked for the code (fail closed).
  const [aal, setAal] = React.useState(undefined);
  // View lives here so it survives ERP remounts on auth/company changes
  const [persistedView, setPersistedView] = usePersistedView();
  // ── Team invite acceptance (Item 20): ?invite=TOKEN in the URL ──
  // Persisted so it survives an email-confirmation round-trip (where the user
  // returns without the URL param).
  const [inviteToken, setInviteToken] = React.useState(() => {
    try {
      const t = new URLSearchParams(window.location.search).get("invite") || localStorage.getItem("cfai_pending_invite");
      if (t) localStorage.setItem("cfai_pending_invite", t);
      return t;
    } catch { return null; }
  });
  const [inviteInfo, setInviteInfo] = React.useState(null); // { companyName, role, expired, status } | { invalid } | { error }
  // ★ C805 — ?ref=CODE (a friend's share link): kept in browser storage until the new company claims it (the
  // email-confirmation round trip returns without the URL). lib/referral.js.
  const [referredCode] = React.useState(() => {
    try {
      const fromUrl = refFromSearch(window.location.search);
      if (fromUrl) localStorage.setItem(REF_KEY, JSON.stringify({ code: fromUrl, at: Date.now() }));
      return fromUrl || storedRef(localStorage.getItem(REF_KEY));
    } catch { return null; }
  });
  const inviteAcceptedRef = React.useRef(false);

  useEffect(() => {
    // Single source of truth: onAuthStateChange handles everything
    // getSession just primes the initial state
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // TOKEN_REFRESHED fires when tab regains focus — ignore completely
      if (_event === "TOKEN_REFRESHED") return;

      // Password-reset link: hold the recovery session and show the "set new password"
      // screen instead of dropping the user into the app.
      if (_event === "PASSWORD_RECOVERY") {
        setSession(session);
        setRecovery(true);
        setAppLoading(false);
        return;
      }

      if (session) {
        setSession(session);
        // Only load companies if not already loaded (prevents remount on tab switch)
        setCurrentCompany(prev => {
          if (prev) return prev; // already loaded — don't trigger reload
          loadCompanies(session);
          return prev;
        });
      } else {
        if (_event === "SIGNED_OUT") clearAppStorage();   // C825 — no company data left in the browser after sign-out
        setSession(null);
        setCompanies([]);
        setCurrentCompany(null);
        setAppLoading(false);
      }
    });

    // Prime with existing session on mount
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setSession(session);
        loadCompanies(session);
      } else {
        setAppLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // ★★★ C826 — re-read the assurance level whenever the session's token changes (sign-in, code verified, refresh).
  const refreshAal = React.useCallback(async () => {
    try {
      const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      setAal(error ? null : data);
    } catch { setAal(null); }
  }, []);
  useEffect(() => {
    if (!session) { setAal(undefined); return; }
    refreshAal();
  }, [session?.access_token, refreshAal]);

  // Tie Sentry errors to the signed-in user + active company (ids only — C825: no email);
  // clears automatically on logout (session becomes null).
  useEffect(() => {
    if (session?.user) setSentryUser(session.user, currentCompany);
    else clearSentryUser();
  }, [session?.user?.id, currentCompany?.id]);

  // Persist the ACTIVE company per user so a refresh restores it (was resetting to the
  // first company — a multi-company user could end up working in the wrong company's
  // books without noticing, a real data-integrity hazard). Durable across refresh;
  // restored + validated in loadCompanies. (A profile/DB store would add cross-device.)
  useEffect(() => {
    if (session?.user?.id && currentCompany?.id) {
      try { localStorage.setItem(`cfai_lastCompany_${session.user.id}`, String(currentCompany.id)); } catch {}
    }
  }, [session?.user?.id, currentCompany?.id]);

  // Look up the invite (company name + validity) for the pre-login banner.
  useEffect(() => {
    if (!inviteToken) return;
    supabase.rpc("invite_details", { p_token: inviteToken }).then(({ data }) => {
      const row = Array.isArray(data) ? data[0] : data;
      if (!row) { setInviteInfo({ invalid: true }); try { localStorage.removeItem("cfai_pending_invite"); } catch {} }
      else setInviteInfo({ companyName: row.company_name, role: row.role, status: row.status, expired: row.expired });
    }).catch(() => setInviteInfo({ invalid: true }));
  }, [inviteToken]);

  // Once authenticated, accept the invite, switch into the company, and welcome them.
  useEffect(() => {
    if (!inviteToken || !session?.user || inviteAcceptedRef.current) return;
    inviteAcceptedRef.current = true;
    (async () => {
      try {
        const { data: companyId, error } = await supabase.rpc("accept_invite", { p_token: inviteToken });
        if (error) throw error;
        // Reload memberships and switch to the joined company.
        const { data, error: le } = await supabase.from("company_users")
          .select("company_id, role, companies(*)").eq("user_id", session.user.id).not("accepted_at", "is", null);
        // C420 — the invite was accepted; if the re-read fails, say so rather than rendering
        // a blank page (no company selected, setup not shown).
        if (le) { console.error("[companies] reload after invite failed:", le.message); setCompaniesLoadError(le.message || "load failed"); setAppLoading(false); return; }
        const cos = (data || []).map(r => ({ ...r.companies, role: r.role }));
        setCompanies(cos);
        const joined = cos.find(c => c.id === companyId) || cos[0] || null;
        if (joined) { setCurrentCompany(joined); setShowCompanySetup(false); }
        try { localStorage.setItem("cfai_invite_welcome", joined?.name || "your new team"); } catch {}
        setAppLoading(false);
      } catch (e) {
        try { localStorage.setItem("cfai_invite_error", e?.message || "This invite link is invalid or has expired."); } catch {}
        setInviteInfo(prev => ({ ...(prev || {}), error: e?.message || "This invite link is invalid or has expired." }));
      } finally {
        try { localStorage.removeItem("cfai_pending_invite"); } catch {}
        try { const u = new URL(window.location.href); u.searchParams.delete("invite"); window.history.replaceState({}, "", u.toString()); } catch {}
        setInviteToken(null);
      }
    })();
  }, [session?.user?.id, inviteToken]);

  const loadCompanies = async (sess) => {
    setAppLoading(true);
    setCompaniesLoadError(null);
    try {
      const { data, error } = await supabase
        .from("company_users")
        .select("company_id, role, companies(*)")
        .eq("user_id", sess.user.id)
        .not("accepted_at", "is", null);
      if (error) {   // C420 — "could not ask" is not "no companies"; never open setup over it
        console.error("[companies] load failed:", error.message);
        setCompaniesLoadError(error.message || "load failed");
        return;
      }
      const cos = (data||[]).map(r=>({...r.companies, role:r.role}));
      setCompanies(cos);
      // Restore the last-selected company instead of always defaulting to the first —
      // pickActiveCompany validates it's still in the user's accepted list.
      let lastId = null;
      try { lastId = localStorage.getItem(`cfai_lastCompany_${sess.user.id}`); } catch {}
      const restored = pickActiveCompany(cos, lastId);
      setCurrentCompany(prev => prev || restored);
      if (cos.length === 0) setShowCompanySetup(true);
    } finally {
      setAppLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  if (session === undefined || appLoading) {
    return (
      <div style={{minHeight:"100vh",background:"var(--sc-bg)",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif"}}>
        <div style={{color:"var(--sc-text-2)",fontSize:14}}>Opening your books…</div>
      </div>
    );
  }

  if (recovery && session) {
    return <UpdatePasswordScreen onDone={()=>{ setRecovery(false); loadCompanies(session); }} />;
  }

  if (!session) return <AuthScreen onAuth={s=>setSession(s)} invite={inviteToken ? inviteInfo : null} referred={!!referredCode && !inviteToken}/>;

  // ★★★ C826 — two-step sign-in. The platform-admin account can open every company, so it may not enter the app
  // until it has an authenticator set up and has typed this sign-in's code; anyone who chose to add one is asked too.
  const isAdminAccount = PLATFORM_ADMIN_EMAILS.includes(String(session.user?.email || "").toLowerCase());
  if (aal === undefined) {   // a local read of the token — no network; waits so a code-protected account never flashes the app
    return (
      <div style={{minHeight:"100vh",background:"var(--sc-bg)",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif"}}>
        <div style={{color:"var(--sc-text-2)",fontSize:14}}>Opening your books…</div>
      </div>
    );
  }
  if (mfaStep({ isAdmin: isAdminAccount, aal }) !== MFA_STEP.NONE) {
    return <MfaScreen onDone={refreshAal} onSignOut={handleSignOut} />;
  }

  if (companiesLoadError) {
    return (
      <div style={{minHeight:"100vh",background:"var(--sc-bg)",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",padding:24}}>
        <div data-companies-load-failed style={{maxWidth:420,textAlign:"center",color:"var(--sc-text-2)",fontSize:14,lineHeight:1.6}}>
          <div style={{marginBottom:10,color:"var(--sc-warning)"}}><Icon name="alert" size={28} /></div>
          We couldn't load your companies just now — this isn't a sign that you don't have one. Check your connection and try again.
          <div style={{marginTop:16}}>
            <button onClick={()=>loadCompanies(session)} style={{padding:"9px 22px",borderRadius:9,fontSize:13,fontWeight:600,background:"var(--sc-gold)",border:"none",color:"var(--sc-on-accent)",cursor:"pointer"}}>Try again</button>
          </div>
        </div>
      </div>
    );
  }

  if (showCompanySetup) {
    // C583 — first company: offer a way out of the wrong account. Another company: a way back.
    const hasCompany = (companies || []).length > 0 && !!currentCompany;
    return <CompanySetup session={session} first={!hasCompany}
      onCancel={hasCompany ? () => setShowCompanySetup(false) : null}
      onSignOut={hasCompany ? null : handleSignOut}
      onComplete={company=>{
      setCompanies(prev=>[...prev,company]);
      setCurrentCompany(company);
      setShowCompanySetup(false);
    }}/>;
  }

  // C420 — reachable when the memberships loaded but none resolved to an openable company
  // (a `companies` row the join could not read). A blank page says nothing; this says what
  // to do.
  if (!currentCompany) {
    return (
      <div style={{minHeight:"100vh",background:"var(--sc-bg)",display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",padding:24}}>
        <div data-no-company-open style={{maxWidth:420,textAlign:"center",color:"var(--sc-text-2)",fontSize:14,lineHeight:1.6}}>
          We couldn't open your company just now. Try again, or sign out and back in.
          <div style={{marginTop:16,display:"flex",gap:10,justifyContent:"center"}}>
            <button onClick={()=>loadCompanies(session)} style={{padding:"9px 22px",borderRadius:9,fontSize:13,fontWeight:600,background:"var(--sc-gold)",border:"none",color:"var(--sc-on-accent)",cursor:"pointer"}}>Try again</button>
            <button onClick={handleSignOut} style={{padding:"9px 22px",borderRadius:9,fontSize:13,background:"var(--sc-surface)",border:"1px solid var(--sc-border-2)",color:"var(--sc-text-2)",cursor:"pointer"}}>Sign out</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Sentry.ErrorBoundary fallback={<SentryFallback />}>
      <ERP
        session={session}
        currentCompany={currentCompany}
        companies={companies}
        onSwitchCompany={setCurrentCompany}
        setCurrentCompany={setCurrentCompany}
        setCompanies={setCompanies}
        onNewCompany={()=>setShowCompanySetup(true)}
        onSignOut={handleSignOut}
        supabase={supabase}
        persistedView={persistedView}
        onViewChange={setPersistedView}
      />
    </Sentry.ErrorBoundary>
  );
}

// Clean fallback shown when a render error reaches the Sentry boundary (the error
// is already reported to Sentry by the boundary).
function SentryFallback() {
  return (
    <div style={{ minHeight:"100vh", background:"var(--sc-bg)", display:"flex", alignItems:"center", justifyContent:"center", padding:24, fontFamily:"'DM Sans', system-ui, sans-serif" }}>
      <div style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:16, boxShadow:"0 8px 28px rgba(17,24,39,0.10)", padding:32, maxWidth:480, width:"100%", textAlign:"center" }}>
        <div style={{ marginBottom:10, color:"var(--sc-warning)" }}><Icon name="alert" size={32} /></div>
        <h1 style={{ fontSize:20, fontWeight:700, margin:"0 0 8px", color:"var(--sc-text)" }}>Something went wrong</h1>
        <p style={{ fontSize:14, color:"var(--sc-text-2)", lineHeight:1.6, margin:"0 0 20px" }}>{isSentryEnabled() ? "Our team has been notified. Refreshing usually fixes it — nothing you've recorded is lost; it's saved on the server." : "Refreshing usually fixes it — nothing you've recorded is lost; it's saved on the server."}</p>
        <button onClick={()=>window.location.reload()}
          style={{ padding:"11px 22px", borderRadius:10, background:"var(--sc-gold)", border:"none", color:"var(--sc-on-accent)", fontSize:14, fontWeight:600, cursor:"pointer" }}>Refresh</button>
      </div>
    </div>
  );
}

function ERP({ session, currentCompany, companies, onSwitchCompany, setCurrentCompany, setCompanies, onNewCompany, onSignOut, supabase, persistedView, onViewChange }) {
  // ── Team roles (Item 20). owner < admin < member. Default to "owner" when a role
  // isn't present (single-user / legacy) so existing accounts keep full access.
  const userRole = currentCompany?.role || "owner";
  const isOwner = userRole === "owner";
  // `accountant` (the invited reviewer/CPA) is a write-capable role — treat it as admin
  // for UI write access (book/recode/review), same as an admin. (O83: separation of duties
  // is enforced only at ATTESTATION via canAttestPeriod, not by starving the CPA of access.)
  const isAdmin = userRole === "owner" || userRole === "admin" || userRole === "accountant";
  // ★★ THIS WAS `userRole === "member"`, AND NO USER CAN EVER HAVE THAT ROLE.
  // `company_users_role_check` allows exactly `owner | admin | accountant | viewer`. So
  // `isMember` was permanently FALSE, and every read-only protection built on it — the
  // delete/void controls on the transaction panel, the AI's mutating actions, the settings
  // sub-tabs — **has never once applied.** The database still refused a viewer's writes
  // (RLS role gates, C199), so nothing was corrupted; what a viewer got was a screen full
  // of buttons that would fail, which is the "refusing on click" anti-pattern by accident.
  //
  // The app's "member" and the database's "viewer" were the same idea under two names, and
  // only one of them existed. `isMember` is kept as an alias because callers read it, and
  // is now TRUE for the role that actually exists.
  const isViewer = userRole === "viewer";
  const isMember = isViewer;
  // ATTESTER: admin or accountant (reviewer roles) — NOT the plain client-owner. The write
  // path AND the CPA UI share this so the button, the write, and the DB policy can't disagree.
  const isReviewer = canAttestPeriod(userRole);
  // ── C197 IA COLLAPSE → ★ C792: ONE APP FOR EVERYONE. The owner's app is the app; the platform admin sees the
  // same app plus "Team queue" and "Admin" (lib/nav.js), and may open any screen. Write access is the database's.
  const isPlatformAdmin = PLATFORM_ADMIN_EMAILS.includes(session?.user?.email);
  // ★ C792 — no "Preview as owner": there is one app, and the admin already sees what the owner sees.
  // ★ C742 — an upload that didn't make it alerts the operator through Sentry (their alert rule emails
  // them). One issue per company and kind (the fingerprint), so a new client's problem is a new email.
  // Only ids travel — no filename, no contents.
  useEffect(() => {
    setIntakeAlertHandler(({ kind, intakeId, companyId }) => {
      try { Sentry.captureMessage("upload_not_recorded", { level: "error", fingerprint: ["upload_not_recorded", kind, String(companyId || "unknown")], tags: { kind, alert: "upload_not_recorded" }, extra: { intake_id: intakeId, company_id: companyId } }); } catch { /* never breaks a write */ }
    });
    return () => setIntakeAlertHandler(null);
  }, []);

  const [invoices, setInvoices] = useState([]);
  // C413 — THE COMPANY THE SCREEN IS ON, READABLE FROM INSIDE AN OLD CLOSURE. `loadAllData`
  // captures `currentCompany` (a prop) when it is created, so `currentCompany.id !== cid`
  // inside it compared a value to itself and the CR-19 mid-switch guard could never fire:
  // a slow load for the previous company landed its ledger over the next one. The ref is
  // assigned every render, so an in-flight load can ask which company is on screen NOW.
  const currentCompanyIdRef = useRef(null);
  currentCompanyIdRef.current = currentCompany?.id || null;
  const stillOn = (cid) => currentCompanyIdRef.current === cid;
  const invoicesRef = useRef([]); // always-current invoices for async lookups (e.g. doc relinking)
  const payrollSeenRef = useRef([]);   // C592 — this sitting's payroll registers, readable mid-flight
  useEffect(() => { invoicesRef.current = invoices; }, [invoices]);
  const [rules, setRules] = useState([]); // { vendor, gl_code, gl_name, project }
  // Contacts: { id, name, type:"vendor"|"customer", gl_code, gl_name, payment_terms, email, phone, notes, tags:[], min_expected, max_expected, created_at }
  const [contacts, setContacts] = useState([]);
  const [customProjects, setCustomProjects] = useState([]);
  // View is lifted to AppWrapper so it survives remounts — never resets on refresh or tab switch
  const [view, setViewRaw] = useState(persistedView || "dashboard");
  // ★ C756 — EVERY PAGE CHANGE IS A STEP IN THE PHONE'S HISTORY. Views were plain state, so the
  // iPhone's swipe-back (and the browser's back button) had nothing to go back to — a page felt
  // like a dead end. Now each change pushes a history entry and going back restores the view
  // (the popstate handler below). Same view → no entry, so a re-tap doesn't pile up steps.
  const viewRef = useRef(persistedView || "dashboard");
  const historyDepth = useRef(0);
  const setView = (v) => {
    if (v !== viewRef.current) {
      try { window.history.pushState({ scView: v }, ""); historyDepth.current += 1; } catch { /* no history API (tests) */ }
    }
    viewRef.current = v;
    setViewRaw(v); onViewChange?.(v);
  };
  useEffect(() => { viewRef.current = view; }, [view]);   // C756 — every way the view changes keeps the ref true

  // C312 — the SIDEBAR description. `inSettings` is derived from the current view so
  // the setup rows are present exactly while you are standing in them (you arrive via
  // the header gear, not the sidebar) and never sit over the nav the rest of the time.
  const navSeat = useMemo(
    () => visibleNav({ role: userRole, isPlatformAdmin, inSettings: SETTINGS_VIEW_IDS.includes(view), currentView: view }),
    [userRole, isPlatformAdmin, view]
  );

  // Sync if persistedView changes (e.g. company switch)
  useEffect(() => {
    if (persistedView && persistedView !== view) setViewRaw(persistedView);
  }, [persistedView]); // eslint-disable-line
  // ── CLARIFICATION QUEUE ── invoices waiting for user input before booking
  const [clarificationQueue, setClarificationQueue] = useState([]); // [{id, invoice, question, options, queueItemId}]
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  // Navigation context for the transaction detail view — where the user came from,
  // so the back button can return there with the right label. {view, label, contact?, reportType?}
  const [returnTo, setReturnTo] = useState(null);
  const goBackFromDetail = () => {
    const r = returnTo;
    setReturnTo(null);
    if (!r) { setBooksFilter("all"); setView("books"); return; }
    if (r.view === "books") { setBooksFilter("all"); setView("books"); return; }
    if (r.view === "vendors") { if (r.contact) setVendorsSelectedContact(r.contact); setView("vendors"); return; }
    if (r.view === "reports") { if (r.reportType) setReportType(r.reportType); setView("reports"); return; }
    setView(r.view);
  };
  // Filter/report UI state persists across refresh via sessionStorage.
  const ss = (k, fb) => { try { return sessionStorage.getItem(k) ?? fb; } catch { return fb; } };
  const [booksFilter, setBooksFilter] = useState(() => ss("cfai_booksFilter", "all")); // Books tab filter: all|revenue|expenses|unpaid|review
  const [isAILoading, setIsAILoading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [form, setForm] = useState({ vendor:"", description:"", amount:"", date:"", type:"expense", notes:"", project:"General", invoice_number:"", paidWithCash:false });
  const [aiSuggestion, setAiSuggestion] = useState(null);
  const [notification, setNotification] = useState(null);
  const notifTimerRef = useRef(null);
  // Platform-admin Support Mode: { company, adminCompany } when viewing a client as admin.
  const [supportMode, setSupportMode] = useState(null);
  const [adminFailedCount, setAdminFailedCount] = useState(0); // failed uploads (24h) for the nav red dot
  const [aiStep, setAiStep] = useState(null);
  const [vendorFilter, setVendorFilter] = useState(() => ss("cfai_vendorFilter", "all"));

  // Universal upload state
  const [uploadQueue, setUploadQueue] = useState([]); // { id, file, name, status, type, result, error }
  const [universalDragOver, setUniversalDragOver] = useState(false);
  const [unknownDocs, setUnknownDocs] = useState([]); // { id, name, uploaded_at, ai_explanation, raw_text }

  // Bank feed state
  const [bankDragOver, setBankDragOver] = useState(false);
  const [bankProcessing, setBankProcessing] = useState(false);
  const [bankTransactions, setBankTransactions] = useState([]);
  const [bankStep, setBankStep] = useState(null);
  const [bankProgress, setBankProgress] = useState(0);
  const [bankFileName, setBankFileName] = useState("");
  // O83 — the cash opening-balance PROPOSAL derived from an uploaded statement (never
  // silently booked): { openingBalance, periodStart, accountCode, accountName, mismatch,
  // stated, derived }. And a DISCREPANCY flag when an opening already exists and disagrees.
  const [pendingOpeningProposal, setPendingOpeningProposal] = useState(null);
  const [openingDiscrepancyFlag, setOpeningDiscrepancyFlag] = useState(null);

  // Reports state — reportType (P&L / Balance Sheet / Cash Flow / …) persists across refresh
  // so the chosen report sub-tab survives a reload (same pattern as booksFilter/reportRange).
  const [reportType, setReportType] = useState(() => ss("cfai_reportType", "pl"));
  // Report drill-down state LIFTED out of ReportsView so it survives the transaction-detail
  // round-trip: Back from a drilled transaction returns to the line-item LIST (one level up),
  // not the report top. plDrill = the Income-Statement drill (rev-acct → exp-acct → exp-vendor);
  // drill = the other reports (vendor/gl/cashflow/project/bsacct); drillSel = in-drill slide-in.
  // Each is one navigation LEVEL; Back pops exactly one (see reportNavBack / goBackFromDetail).
  const [plDrill, setPlDrill] = useState(null);
  const [drill, setDrill] = useState(null);
  const [drillSel, setDrillSel] = useState(null);
  const [reportRange, setReportRange] = useState(() => ss("cfai_reportRange", "custom"));
  const [reportDateFrom, setReportDateFrom] = useState(() => ss("cfai_reportDateFrom", new Date().getFullYear() + "-01-01"));
  const [reportDateTo, setReportDateTo] = useState(() => ss("cfai_reportDateTo", todayLocal()));
  // Persist filter/report UI state whenever it changes.
  useEffect(() => { try {
    sessionStorage.setItem("cfai_booksFilter", booksFilter);
    sessionStorage.setItem("cfai_vendorFilter", vendorFilter);
    sessionStorage.setItem("cfai_reportRange", reportRange);
    sessionStorage.setItem("cfai_reportDateFrom", reportDateFrom);
    sessionStorage.setItem("cfai_reportDateTo", reportDateTo);
    sessionStorage.setItem("cfai_reportType", reportType);
  } catch {} }, [booksFilter, vendorFilter, reportRange, reportDateFrom, reportDateTo, reportType]);
  const [basisMode, setBasisMode] = useState("accrual"); // "cash" | "accrual" | "comparison"

  // Contracts state
  const [contracts, setContracts] = useState([]);
  const [contractProcessing, setContractProcessing] = useState(false);
  const [contractDragOver, setContractDragOver] = useState(false);
  const [selectedContract, setSelectedContract] = useState(null);
  const [contractView, setContractView] = useState("list"); // list | detail

  // Matching engine state
  const [matchQueue, setMatchQueue] = useState([]); // pending matches awaiting confirmation
  const [matchHistory, setMatchHistory] = useState([]); // confirmed/cleared matches

  // ── AUDIT TRAIL ───────────────────────────────────────────────────────────────
  const [auditLog, setAuditLog] = useState([]);
  const [auditTotal, setAuditTotal] = useState(null);   // C568 — every event, not just the ones on screen
  // Non-dismissable banner shown if a booked entry isn't visible in the ledger (set by
  // flagBookingVisibilityFailure). Cleared only by a page refresh or a company switch.
  const [visibilityAlert, setVisibilityAlert] = useState(false);
  // C408 — the audit trail is a client Settings screen ("Audit trail"), so its sentences
  // are owner-facing; the technical fields stay in `after_state`. The GAAP answer type is
  // named in words here and kept verbatim in meta (`gaap_type`).
  const GAAP_TYPE_PLAIN = { capital: "equipment — cost spread over time", prepaid: "paid in advance — spread over time", deferred_revenue: "money received in advance", leasehold: "building improvement — cost spread over time", vehicle: "vehicle — cost spread over time" };
  // C568 — the download reads every event, not the newest window the screen holds.
  const readFullAuditLog = () => readFullAuditLogFrom(supabase, currentCompany?.id);
  const logAudit = (action, detail, before=null, after=null, performedBy=null) => {
    // During Support Mode, attribute every action to the platform admin (unless the
    // caller passed an explicit actor, e.g. "AI Chat").
    const who = performedBy || (supportMode ? `Platform Admin - ${session?.user?.email || "admin"}` : "owner");
    setAuditLog(prev => [{
      id: Date.now()+Math.random(), ts: new Date().toISOString(),
      action, detail, before, after, user: who
    }, ...prev]);
    setAuditTotal(t => (t == null ? t : t + 1));
    // Persist every audit entry to Supabase — fire-and-forget
    if (currentCompany?.id) {
      // Slim the before/after payload: strip any large fields (base64, line items) to keep row size small
      // C568 — `slimAuditState` keeps the first rows of a long list AND says how many it
      // left out; it used to keep five and drop the rest without a word.
      const slim = slimAuditState;
      supabase.from("audit_log").insert({
        company_id: currentCompany.id,
        action,
        detail,
        before_state: before ? slim(before) : null,
        after_state:  after  ? slim(after)  : null,
        performed_by: who,
      }).then(({ error }) => { if (error) console.error("Audit persist failed:", error.message, error.details); })
        .catch(e => console.error("Audit persist error:", e));
    }
  };
  // Convenience: log an action performed by the AI chat.
  const logAI = (action, detail, before=null, after=null) => logAudit(action, detail, before, after, "AI Chat");

  // ── PLATFORM ADMIN: Support Mode ──
  // Enter a client's context as admin (works because is_company_member() grants
  // platform admins access — migration 020 Option A). Remembers the admin's own
  // company so Exit returns cleanly.
  // Clear THIS session's upload/preview state so nothing the admin was looking at can
  // bleed across the support-mode boundary into the client view (O54a). resetCompanyState
  // (fired by the company-switch effect) also clears these, but doing it up front closes
  // the brief window during the transition.
  const clearTransientUploadState = () => {
    setUploadedFile(null); setUploadQueue([]); 
    setDocsPreview(null); fileStoreRef.current = {};
    uploadQueueRef.current = []; setDrainStatus(null);
  };
  const enterSupport = (company) => {
    if (!company?.id) return;
    // Never enter support with one of the admin's OWN uploads still processing — its
    // async result (storeDocument/bookToDb) would land in the CLIENT's context (O54a).
    if (uploadActiveRef.current) { showNotification("Finish the current upload before entering Support Mode.", "error"); return; }
    // Preserve the REAL admin company even when entering support from within support
    // (nested), so Exit always returns to the admin's own account (O54b).
    const next = enterSupportState(supportMode, company, currentCompany);
    clearTransientUploadState();
    setSupportMode(next);
    onSwitchCompany(company);
    setView("dashboard");
    showNotification(`Support Mode — viewing ${company.name}`);
  };
  const exitSupport = () => {
    const { back } = exitSupportState(supportMode);   // read target directly — no side effect in a setState updater (O54b)
    setSupportMode(null);
    clearTransientUploadState();
    if (back?.id) onSwitchCompany(back);
    else showNotification("Returned to admin — couldn't resolve your original company; pick it from the switcher.", "error");
    setView("admin");
  };
  // Red-dot badge: failed uploads across all companies in the last 24h.
  useEffect(() => {
    if (!PLATFORM_ADMIN_EMAILS.includes(session?.user?.email)) return;
    let alive = true;
    const load = () => supabase.rpc("get_admin_failed_uploads", { p_days: 1 })
      .then(({ data }) => { if (alive) setAdminFailedCount(Array.isArray(data) ? data.length : 0); })
      .catch(() => {});
    load();
    const t = setInterval(load, 120000);
    return () => { alive = false; clearInterval(t); };
  }, [session?.user?.email]); // eslint-disable-line

  // ── DOCUMENT STORAGE ─────────────────────────────────────────────────────────
  const [docLibrary, setDocLibrary] = useState([]);
  // Records a document-save failure permanently on its upload-queue item (so the
  // user can read it), and also flashes a notification. Falls back to just the
  // flash when there's no queue item to attach to.
  const reportDocError = (queueItemId, msg) => {
    if (queueItemId) setUploadQueue(prev => prev.map(q => q.id === queueItemId ? { ...q, docError: msg } : q));
    showNotification(`Document not saved to cloud: ${msg}`, "error");
  };

  // base64 → Blob fallback (when callers only have the encoded string).
  const b64ToBlob = (b64, mime) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime || "application/octet-stream" });
  };

  // Uploads the real file to Supabase Storage, then writes its metadata row —
  // atomically: if the metadata insert fails, the just-uploaded file is removed
  // so we never orphan a blob. Any failure is pinned to the upload-queue item.
  const storeDocument = async (name, base64, mediaType, type, linkedId=null, tags=[], queueItemId=null, file=null) => {
    const doc = { id: Date.now()+Math.random(), name, base64, mediaType, type, uploaded_at: new Date().toISOString(), linked_invoice_id: linkedId, tags, storage_path: null };
    let savedId = doc.id;   // C185: return the DURABLE documents.id when the insert resolves (both existing callers ignore the return; the bank-statement linkage needs the real id)
    setDocLibrary(prev => [doc, ...prev]);
    if (!currentCompany?.id) {
      console.warn("[documents] storeDocument: no currentCompany.id — NOT persisting", { name, type });
      reportDocError(queueItemId, "no active company — document was not saved.");
      return doc.id;
    }

    // ── C193 — CONTENT-HASH DEDUP: identical bytes link to the EXISTING document instead
    // of stacking another copy (the live library held 3× March + 3× Feb of one statement).
    // Scoped per company. A null hash (no WebCrypto / nothing to hash) simply means "not
    // deduped" — the partial unique index exempts NULL. Nothing is ever deleted.
    let contentHash = null;
    try {
      const hashBlob = file || (base64 ? b64ToBlob(base64, mediaType) : null);
      if (hashBlob) contentHash = await fileSha256Hex(hashBlob);
    } catch (e) { console.warn("[documents] hash skipped:", e?.message || e); }
    // Prefer the invoice's durable db_entry_id if booking has already resolved by now;
    // otherwise the in-session id is used and bookToDb's .then re-links it once it
    // resolves. Read at the moment of each write (the dedupe stamp and the insert), because
    // the file upload usually outlasts the booking RPC and a later read is a better one.
    const effectiveLink = () => {
      if (linkedId == null) return null;
      const inv = (invoicesRef.current || []).find(i => String(i.id) === String(linkedId) || String(i.db_entry_id) === String(linkedId));
      return inv?.db_entry_id ?? linkedId;
    };
    if (contentHash) {
      try {
        const { data: dupe } = await supabase.from("documents").select("id, document_type, linked_invoice_id")
          .eq("company_id", currentCompany.id).eq("content_hash", contentHash).limit(1).maybeSingle();
        if (dupe?.id) {
          // ★ STAMP WHAT WE NOW KNOW — THE TYPE **AND THE LINK**. O97 stores the bytes
          // before classification, so the first row carries the placeholder and no link;
          // the SECOND call — same bytes, real type, the invoice it belongs to — lands here.
          // C300 stamped the type. It did not stamp the link, so every invoice document
          // since then was stored UNLINKED: the relink after booking matched nothing, and
          // Transactions showed "no source document" beside a library holding the file.
          // `dedupePatch` keeps both monotone — placeholder → specific, null → link — and
          // never re-points a row that already backs an entry.
          const patch = dedupePatch(dupe, { type, linkedId: effectiveLink() });
          let stampOk = true;
          if (Object.keys(patch).length) {
            const r = await checkedRowUpdate({ supabase, table: "documents", id: dupe.id,
              companyId: currentCompany.id, patch, label: "document_dedupe_stamp" });
            stampOk = !!r.ok;
            if (!r.ok) {
              console.error("[documents] dedupe stamp failed:", r.message || r.reason);
              // Visible, like the insert-failure path — a console line is not a report.
              reportDocError(queueItemId, `the file is already stored but we couldn't ${patch.linked_invoice_id ? "link it to this transaction" : "label it"}.`);
            }
          }
          // Already stored — skip the storage upload AND the insert, drop the optimistic card,
          // and hand back the EXISTING id so callers (bank_statements.document_id) link to it.
          // The EXISTING card gets the same patch, so the in-session library agrees with the
          // row it will reload as (and the relink below can find it by its link).
          setDocLibrary(prev => prev.filter(d => d.id !== doc.id).map(d => String(d.id) !== String(dupe.id) ? d : {
            ...d,
            ...(stampOk && patch.document_type ? { type: patch.document_type } : {}),
            ...(stampOk && patch.linked_invoice_id ? { linked_invoice_id: patch.linked_invoice_id } : {}),
          }));
          // ★ A LINK THE CALLER ASKED FOR THAT DID NOT LAND IS NOT A SUCCESS FOR THAT CALLER.
          // The row exists, so callers that only wanted the id (bank statements, the
          // durable-first store — both pass no link) still get it. A caller that asked for
          // a link gets the in-session fallback, which `isDurableDocId` refuses — so the
          // attach button cannot say "attached ✓" over a file that is stored and unlinked,
          // which is the exact false success O136 was found through.
          if (!stampOk && patch.linked_invoice_id) return doc.id;
          if (queueItemId) setUploadQueue(prev => prev.map(q => q.id === queueItemId ? { ...q, docError: undefined } : q));
          return dupe.id;
        }
      } catch { /* column may not exist pre-059 → fall through and store normally */ }
    }

    // ── 1. Upload the actual file to Storage at {company_id}/{ts}_{safeName} ──
    let storagePath = null, fileSize = null;
    try {
      const blob = file || (base64 ? b64ToBlob(base64, mediaType) : null);
      if (blob) {
        const safeName = (name || "file").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120);
        const path = `${currentCompany.id}/${Date.now()}_${safeName}`;
        const { data: up, error: upErr } = await supabase.storage.from("documents")
          .upload(path, blob, { contentType: mediaType || undefined, upsert: false });
        if (upErr) {
          console.error("[documents] storage upload FAILED:", upErr.message, upErr);
          reportDocError(queueItemId, `file upload failed — ${upErr.message || "check the 'documents' storage bucket (migration 014)"}`);
          return doc.id;
        }
        storagePath = up?.path || path;
        fileSize = blob.size ?? null;
      }
    } catch (e) {
      console.error("[documents] upload threw:", e);
      reportDocError(queueItemId, e?.message || "file upload error.");
      return doc.id;
    }

    // ── 2. Insert the metadata row (with the storage path) ──
    const effLinkedId = effectiveLink();
    const payload = {
      company_id: currentCompany.id,
      name,
      mime_type: mediaType || null,
      // C534 — mapped to the column's vocabulary at the one insert. The panel's attach button
      // passed `inv.type` ("expense"/"revenue"), which `documents_document_type_check` refuses:
      // the O136 repair button had never stored a fresh file (a file already in the library
      // took the dedupe branch above and worked, which is why it looked repaired sometimes).
      document_type: documentTypeFor(type, "other"),
      uploaded_by: session?.user?.id || null,
      storage_path: storagePath,
      file_size_bytes: fileSize,
      linked_invoice_id: effLinkedId != null ? String(effLinkedId) : null,  // ties the doc to its invoice
      ...(contentHash ? { content_hash: contentHash } : {}),                 // C193
    };
    try {
      const { data, error } = await supabase.from("documents").insert(payload).select("id").single();
      if (error) {
        // C193 RACE BACKSTOP: two concurrent uploads of identical bytes collide on the partial
        // unique index (23505). The loser re-selects the winner's row, removes its own upload,
        // and returns the existing id — never a duplicate, never an orphaned blob.
        if (contentHash && /duplicate key|23505|unique constraint/i.test(error.message || "")) {
          if (storagePath) { try { await supabase.storage.from("documents").remove([storagePath]); } catch {} }
          try {
            const { data: won } = await supabase.from("documents").select("id")
              .eq("company_id", currentCompany.id).eq("content_hash", contentHash).limit(1).maybeSingle();
            if (won?.id) {
              setDocLibrary(prev => prev.filter(d => d.id !== doc.id));
              if (queueItemId) setUploadQueue(prev => prev.map(q => q.id === queueItemId ? { ...q, docError: undefined } : q));
              return won.id;
            }
          } catch { /* fall through to the normal error path */ }
        }
        console.error("[documents] insert FAILED:", error.message, error.details || "", error.hint || "", error);
        // ── 3. Roll back the uploaded file so it isn't orphaned ──
        if (storagePath) { try { await supabase.storage.from("documents").remove([storagePath]); } catch {} }
        reportDocError(queueItemId, error.message || "missing documents table — apply migration 002.");
        return doc.id;
      }
      if (queueItemId) setUploadQueue(prev => prev.map(q => q.id === queueItemId ? { ...q, docError: undefined } : q));
      if (data?.id) savedId = data.id;
      setDocLibrary(prev => prev.map(d => d.id === doc.id ? { ...d, id: data?.id || d.id, storage_path: storagePath, linked_invoice_id: effLinkedId != null ? String(effLinkedId) : d.linked_invoice_id } : d));
    } catch (e) {
      console.error("[documents] insert threw:", e);
      if (storagePath) { try { await supabase.storage.from("documents").remove([storagePath]); } catch {} }
      reportDocError(queueItemId, e?.message || "network error saving document.");
    }
    return savedId;
  };

  // ── PAYROLL ───────────────────────────────────────────────────────────────────
  const [payrollImports, setPayrollImports] = useState([]);
  const [payrollProcessing, setPayrollProcessing] = useState(false);
  const [payrollDragOver, setPayrollDragOver] = useState(false);

  // ── RECURRING TRANSACTIONS ────────────────────────────────────────────────────
  const [recurring, setRecurring] = useState([]);

  // ── RECONCILIATION ────────────────────────────────────────────────────────────
  const [reconciliations, setReconciliations] = useState([]); // bank-match sessions (table: reconciliations)

  // ── QBO ONBOARDING ────────────────────────────────────────────────────────────

  // ── SETTINGS ─────────────────────────────────────────────────────────────────
  const [companySettings, setCompanySettings] = useState({
    name: "", taxId: "", address: "", city: "", state: "", zip: "", country: "US",
    fiscalYearEnd: "12-31", // MM-DD
    defaultCashAccount: "1000",
    defaultAPAccount: "2000",
    defaultARAccount: "1100",
    currency: "USD",
    logoBase64: null,
    aliases: "",               // O75: self-identity (DBA/aka) for revenue-vs-expense direction
    businessType: "",          // SaaS | Consulting | Restaurant | ... (migration 025)
    salesTaxRate: 0,           // default blended sales-tax % (migration 042); pre-fills Send Invoice
    onboardingComplete: false, // hides the Home onboarding checklist when true
  });

  // ── CHART OF ACCOUNTS (customizable, loaded from Supabase via useAccounts) ───
  const { accounts: liveAccounts, loadOk: accountsLoadOk, loadedFor: accountsLoadedFor, reload: reloadAccounts, getAccountByRole, getAccountByCode, getAccountById } = useAccounts(currentCompany?.id);
  // C461 — a writer must not resolve roles against an empty chart. The chart read is small and
  // lands well before the ledger, but a drop in the first second after a switch (or the drain
  // resuming) could reach the writers first. Wait, briefly; refuse if it never arrives.
  const accountsReadyRef = useRef(false);
  accountsReadyRef.current = !!currentCompany?.id && accountsLoadedFor === currentCompany.id && accountsLoadOk !== false;
  const waitForChart = async (maxMs = 8000) => {
    for (let waited = 0; !accountsReadyRef.current && waited < maxMs; waited += 200) await new Promise((r) => setTimeout(r, 200));
    return accountsReadyRef.current;
  };
  // C505 — the chart as of NOW, for an async caller whose closure captured the render-time
  // value. `loadAllData` flattened the ledger against `CHART_OF_ACCOUNTS` at the moment its
  // fetch resolved — the BUILT-IN chart while the company's own was still loading — so a
  // company whose A/R is not numbered 1100 had no `ar_amount` stamped on any taxed invoice
  // (every one read ex-tax) until a reload happened to order the two reads the other way.
  const liveChartRef = useRef([]);
  liveChartRef.current = liveAccounts;
  // C416 — a booking against a chart that did not load would resolve every role through the
  // built-in fallback and materialise it (O108 finding 4), or reference the last company's
  // account ids. Both write paths refuse until the chart is read.
  const CHART_NOT_LOADED = "We couldn't load your categories, so nothing can be recorded right now — reload the page and try again. Nothing was changed.";
  // C457 — the company row carries the cutoff (Day One) and the fiscal year; a booking against a
  // company whose row did not load would run with no cutoff guard at all.
  const COMPANY_NOT_LOADED = "We couldn't load your company's settings, so nothing can be recorded right now — reload the page and try again. Nothing was changed.";
  // Live company chart; falls back to the default chart before the first load.
  const CHART_OF_ACCOUNTS = liveAccounts.length ? liveAccounts : DEFAULT_CHART_OF_ACCOUNTS;
  const customCOA = CHART_OF_ACCOUNTS; // backwards-compat alias for existing readers
  // C472 — THE CATEGORIES A PERSON (OR THE MODEL) MAY PICK FOR NEW WORK. "Disable" on the
  // Categories screen wrote `active: false` and nothing read it: every picker and all seven
  // AI chart slots still offered the account, so the control's only effect was a greyer
  // row. Historical rows keep resolving through the FULL chart (a name is still a name);
  // this is the list for choosing.
  const BOOKABLE_ACCOUNTS = React.useMemo(() => bookableAccounts(CHART_OF_ACCOUNTS), [CHART_OF_ACCOUNTS]);
  // Resolve a stable system_role to its CURRENT code / name (never hardcode codes).
  const rc = (role) => getAccountByRole(role)?.code || "";
  const rn = (role) => getAccountByRole(role)?.name || "";

  // ── ACCOUNT MUTATIONS (persist to Supabase, then refresh the live chart) ─────
  const addCustomAccount = async ({ code, name, category }) => {
    if (!currentCompany?.id || !code || !name) return false;
    if (CHART_OF_ACCOUNTS.find(a => a.code === code)) { showNotification("That category number is already in use — pick another.", "error"); return false; }
    const { data: addedRow, error } = await supabase.from("accounts").insert({
      company_id: currentCompany.id, code, name, category: categoryForCode(code, category),   // C536 — the code decides (§4); a stated word is normalised, never written raw
      active: true, is_system: false, system_role: null,
    }).select("id").single();   // C713 — the new id, for a caller that links to it before the chart reloads
    // C480 — `error.message` was appended raw (the C415 census keyed on `r.error`, and this is a
    // bare `error` off a Supabase call); routed through the same plain-language map.
    if (error) { console.warn("[accounts] add failed:", error.message); showNotification(`Couldn't add that category — nothing was changed. ${plainWriteError(error.message, "Please try again.")}`, "error"); return false; }
    logAudit("coa_added", `Category added: ${name} (${categoryForCode(code, category)})`, null, { code, name, category: categoryForCode(code, category) });
    await reloadAccounts();
    return addedRow?.id || true;   // truthy either way; the id when we have it (C713)
  };
  // ★ C713 — give a bank account or card its own category (one shared with another account can
  // never reconcile on its own). Used when one is created, and by Settings for one that shares.
  const giveBankAccountOwnCategory = async (acct) => {
    const plan = dedicatedGlFor(acct, bankAccounts, CHART_OF_ACCOUNTS);
    if (!plan) return { code: acct.gl_code, id: null };
    const made = await addCustomAccount(plan);
    if (made === false) return null;
    logAudit("bank_account_own_category", `${acct.name || "An account"} given its own category ${plan.name} (${plan.code})`, null, { bank_account_id: String(acct.id), code: plan.code });
    return { code: plan.code, id: typeof made === "string" ? made : null, name: plan.name };
  };
  const persistAccountEdit = async (account, updates) => {
    if (!account?.db_id || !currentCompany?.id) return false;
    // C472 — "Disable" is refused, with the reason, where it would change nothing that
    // matters or strand a rule pointing at the account.
    if (updates.active === false) {
      const why = disableAccountBlocker(account, { rules, recurring, bankAccounts });
      if (why) { showNotification(why, "error"); return false; }
    }
    if (updates.code && updates.code !== account.code && CHART_OF_ACCOUNTS.find(a => a.code === updates.code)) {
      showNotification("That account code is already in use.", "error"); return false;
    }
    // ★ C722 — A CATEGORY'S TYPE IS ITS NUMBER'S TYPE. Reports read the first digit; the
    // categories list, the starting-balances grid and the opening entry read the stored type —
    // so an expense re-typed "something the business has" took a starting balance and put it on
    // the profit and loss on day one, and Cash renumbered into the 5000s vanished from cash on
    // hand. The two can no longer disagree: a change that would make them is refused, and said.
    {
      const code = updates.code || account.code, wantType = updates.category || account.category;
      const byNumber = categoryForCode(code);
      if ((updates.code || updates.category) && byNumber && wantType && byNumber !== wantType) {
        const plain = { Assets: "something the business has", Liabilities: "something the business owes", Equity: "the owner's share", Revenue: "money coming in", Expenses: "spending" };
        showNotification(`${updates.name || account.name} would be numbered ${code}, which is a ${plain[byNumber] || byNumber} number, but typed as ${plain[wantType] || wantType}. A category's type has to match its number — add a new category of the type you want and move its transactions there.`, "error");
        return false;
      }
    }
    const payload = {};
    for (const k of ["code", "name", "category", "active"]) if (updates[k] != null) payload[k] = updates[k];
    const r = await checkedRowUpdate({
      supabase, table: "accounts", id: account.db_id, companyId: currentCompany.id,
      patch: payload, label: "persistAccountEdit",
    });
    if (!r.ok) { showNotification("Couldn't save that account change — nothing was updated. Please try again.", "error"); return false; }
    logAudit("coa_edited", `Account ${account.code} updated: ${updates.name || account.name}${updates.code && updates.code !== account.code ? ` (renumbered → ${updates.code})` : ""}`);
    await reloadAccounts();
    // C431 — the ledger carries each row's category NAME and CODE as a snapshot from the join
    // at load time. Reloading the chart alone left every transaction, every report and the
    // Balance Sheet reading the OLD name — and after a RENUMBER, role-keyed derivations
    // summed rows by the new code and found none: the account read $0 until the next reload.
    try { await loadAllData(); } catch (e) { console.warn("[accounts] ledger reload after edit failed:", e?.message || e); }
    return true;
  };
  const accountHasTransactions = async (account) => {
    if (!account?.db_id) return false;
    const { count } = await supabase.from("journal_entry_lines").select("id", { count: "exact", head: true }).eq("account_id", account.db_id);
    return (count || 0) > 0;
  };
  const deleteAccount = async (account) => {
    if (!account?.db_id || !currentCompany?.id) return false;
    if (account.system_role) { showNotification("System accounts can't be deleted — rename it instead.", "error"); return false; }
    if (await accountHasTransactions(account)) { showNotification("This account has transactions and can't be deleted.", "error"); return false; }
    // C722 — counted: a delete the database refused (a view-only seat) matched nothing, reported no
    // error, logged "deleted" and showed nothing at all
    const { data: gone, error } = await supabase.from("accounts").delete().eq("id", account.db_id).eq("company_id", currentCompany.id).select("id");
    if (error || !(gone || []).length) { console.warn("[accounts] delete failed:", error?.message || "no rows"); showNotification(`Couldn't remove that category — nothing was changed. ${plainWriteError(error?.message, isViewer ? "You have view-only access." : "Please try again.")}`, "error"); return false; }
    logAudit("coa_deleted", `Account deleted: ${account.code} – ${account.name}`);
    await reloadAccounts();
    return true;
  };

  // ── DELETE CONFIRMATION ───────────────────────────────────────────────────────
  const [deleteConfirm, setDeleteConfirm] = useState(null); // { id, label, onConfirm }
  // ── FILE MISROUTE PROTECTION (O37) ────────────────────────────────────────────
  const [misrouteConfirm, setMisrouteConfirm] = useState(null);   // { detected, expected, resolve }
  const [pendingImportFile, setPendingImportFile] = useState(null); // { type, file } — routed to a view-local importer

  // ── OPENING BALANCES ─────────────────────────────────────────────────────────
  // { account_code, account_name, balance, as_of_date, posted }
  const [openingBalances, setOpeningBalances] = useState([]);
  // ★ C683 — each equipment purchase and its posted depreciation, for the TAX figure (bonus
  // depreciation, lib/taxGuidance.js). null until loaded; the estimate then uses the books' figure.
  const [taxAssets, setTaxAssets] = useState(null);
  const taxAssetsRef = useRef(null); taxAssetsRef.current = taxAssets;
  const [cutoffDate, setCutoffDate] = useState(null);   // company conversion "Day One" (companies.cutoff_date)
  const cutoffDateRef = useRef(null); cutoffDateRef.current = cutoffDate;   // C698 — the bell's estimate reads it

  // ── BANK ACCOUNTS ────────────────────────────────────────────────────────────
  // { id, name, type:"checking"|"savings"|"credit_card"|"loan", gl_code, last4, institution }
  const [bankAccounts, setBankAccounts] = useState([
  // (C704 — bankAccountsRef mirrors this for the bell, below)
    { id:"default", name:"Primary Checking", type:"checking", gl_code:rc("cash"), last4:"", institution:"" }
  ]);

  // ── SEND INVOICE (outgoing to customers) ─────────────────────────────────────
  // { id, invoice_number, customer, customer_email, line_items:[], issue_date, due_date, notes, status:"draft"|"sent"|"paid", created_at }
  const [sentInvoices, setSentInvoices] = useState([]);
  const [sentInvoiceDraft, setSentInvoiceDraft] = useState(null); // invoice being created

  // AP state — apView persists across refresh (declared here, so its own persist effect)
  const [apView, setApView] = useState(() => ss("cfai_apView", "inbox")); // inbox | queue | approvals | aging
  useEffect(() => { try { sessionStorage.setItem("cfai_apView", apView); } catch {} }, [apView]);
  // C734 — the owner's words (C444/C583): "burn rate" and "P&L" were still in the chat's first message
  const CHAT_GREETING = "Hi — I'm Shadow. Drop your bills, receipts and bank statements on Home and I'll keep your books. Ask me anything about your money — what you're spending, whether you made money, who owes you — or tell me what happened and I'll record it.";
  const [chatOpen, setChatOpen] = useState(false);
  const [splitReady, setSplitReady] = useState(null);   // C819 — can a rule hold a business % (migration 109)? null = not known yet
  // C810 — the first-visit "Questions? Just ask." bubble beside the button: once per browser.
  const [askNudgeSeen, setAskNudgeSeen] = useState(() => { try { return !!localStorage.getItem(ASK_NUDGE_KEY); } catch { return true; } });
  const dismissAskNudge = () => { setAskNudgeSeen(true); try { localStorage.setItem(ASK_NUDGE_KEY, "1"); } catch { /* storage blocked */ } };
  useEffect(() => { if (chatOpen && !askNudgeSeen) dismissAskNudge(); }, [chatOpen]); // eslint-disable-line
  // ★ C756 — back/forward restore the page (and close the assistant); see setView.
  useEffect(() => {
    try { window.history.replaceState({ ...(window.history.state || {}), scView: viewRef.current }, ""); } catch { /* no history API */ }
    const onPop = (e) => {
      const st = (e && e.state) || {};
      if (!st.scChat) setChatOpen(false);
      historyDepth.current = Math.max(0, historyDepth.current - 1);
      if (st.scView && st.scView !== viewRef.current) { viewRef.current = st.scView; setViewRaw(st.scView); onViewChange?.(st.scView); }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // ★ C771 — PLAN & BILLING (lib/billing.js). The company's subscription row, written only by Stripe's
  // webhook once migration 102 is applied; read here. Stripe's hosted pages do the money.
  const [subscription, setSubscription] = useState(null);
  // ★ C805 — this company's share code and who has signed up with it (migration 107; absent before it → null)
  const [referral, setReferral] = useState(null);
  const loadReferral = async (cid) => {
    if (!cid) { setReferral(null); return; }
    try {
      const { data: rc, error } = await supabase.from("referral_codes").select("code").eq("company_id", cid).maybeSingle();
      if (error) { setReferral(null); return; }   // table may not exist yet (migration 107)
      const { data: rows } = await supabase.from("referrals").select("status, reward_kind, reward_amount_cents, created_at").eq("referrer_company_id", cid);
      setReferral({ code: rc?.code || null, ...referralSummary(rows || []) });
    } catch { setReferral(null); }
  };
  useEffect(() => { setReferral(null); loadReferral(currentCompany?.id); }, [currentCompany?.id]); // eslint-disable-line
  // Signed up from a friend's link: the new company claims it (30 extra trial days now; the friend's free month when
  // it subscribes). The server decides (claim_referral: owner of a company created in the last 14 days, never your
  // own code); a network failure or the change not applied yet keeps the code for the next visit.
  useEffect(() => {
    if (!currentCompany?.id) return;
    let storage = null; try { storage = window.localStorage; } catch { return; }
    claimStoredReferral(currentCompany.id, { client: supabase, storage }).then((r) => {
      if (r && r.ok) { showNotification(REFERRAL_COPY.claimed); loadSubscription(currentCompany.id); }
    }).catch(() => {});
  }, [currentCompany?.id]); // eslint-disable-line
  // C782 — bank connections (declared here, early, because the setup checklist and the books' coverage read them)
  const [bankConnections, setBankConnections] = useState([]);
  // ★ C802 — "something old keeps flashing onto the screen when I refresh": Home drew its NOT-CONNECTED layout (the
  // connect card, the big drop box, "drop your latest statement") for the second before the connection arrived.
  // Home now waits for this (and companyDataLoaded) before it draws anything that depends on the bank.
  const [bankConnectionsLoaded, setBankConnectionsLoaded] = useState(false);
  const bankConnectionsRef = useRef([]); bankConnectionsRef.current = bankConnections;   // C798 — read by the bank-match reminder
  const [bankFeedConfigured, setBankFeedConfigured] = useState(null);   // null = not asked yet
  const [bankFeedMaxDays, setBankFeedMaxDays] = useState(BANK_DAYS_DEFAULT);   // C817 — how far back a new connection can go (the service says)
  const [bankFeedLineRows, setBankFeedLineRows] = useState([]);
  const bankFeedLineRowsRef = useRef([]); bankFeedLineRowsRef.current = bankFeedLineRows;   // C815 — read inside the sync   // C784 — what came in (connection, status, date), for the counts in Settings
  // ★ C781 — the trial (or plan) has ended and billing is on: read-only. Checked at every door that
  // adds to the books — the upload, a statement, the two booking funnels, the assistant.
  const billingNow = billingState(subscription);
  const trialLocked = isReadOnly(billingNow, { reviewer: !!isPlatformAdmin });   // C792 — the Shadow team can still fix a locked company's books
  const loadSubscription = React.useCallback(async (cid) => {
    if (!cid) { setSubscription(null); return; }
    try {
      const { data, error } = await supabase.from("subscriptions").select("*").eq("company_id", cid).order("created_at", { ascending: false }).limit(1);
      if (!error) setSubscription((data || [])[0] || null);
    } catch { /* leave as is — the page says "No plan yet" rather than guessing */ }
  }, []);
  useEffect(() => { setSubscription(null); loadSubscription(currentCompany?.id); }, [currentCompany?.id, loadSubscription]);
  // Back from Stripe: say so, and re-read once the webhook has had a moment to write the row.
  useEffect(() => {
    let u; try { u = new URL(window.location.href); } catch { return undefined; }
    const b = u.searchParams.get("billing");
    if (!b || !currentCompany?.id) return undefined;
    u.searchParams.delete("billing"); try { window.history.replaceState(window.history.state, "", u.toString()); } catch { /* ignore */ }
    if (b === "success") {
      showNotification("Thanks — your plan is being set up. It shows here in a moment.");
      const timers = [3000, 8000, 15000].map((ms) => setTimeout(() => loadSubscription(currentCompany.id), ms));
      return () => timers.forEach(clearTimeout);
    }
    return undefined;
  }, [currentCompany?.id]); // eslint-disable-line
  const callBilling = async (body) => {
    if (!currentCompany?.id) return;
    try {
      const res = await fetch(AI_PROXY_URL.replace(/\/ai-proxy$/, "/billing"), { method: "POST", headers: getAuthHeaders(), body: JSON.stringify({ ...body, companyId: currentCompany.id, returnUrl: window.location.origin }) });
      if (res.status === 404) { showNotification(BILLING_OFF_COPY); return; }
      const j = await res.json().catch(() => ({}));
      if (j && j.error === "not_configured") { showNotification(BILLING_OFF_COPY); return; }
      if (!res.ok || !j || !j.url) { showNotification((j && j.message) || "Couldn't open billing — please try again.", "error"); return; }
      logAudit("billing_opened", `${body.action === "portal" ? "Opened Manage billing" : `Started checkout for ${body.plan}`}`, null, { action: body.action, plan: body.plan || null });
      window.location.href = j.url;
    } catch { showNotification("Couldn't open billing — please try again.", "error"); }
  };
  const startCheckout = (plan) => callBilling({ action: "checkout", plan });
  const openBillingPortal = () => callBilling({ action: "portal" });

  // ★ C756 — the assistant on a phone fills the VISIBLE screen: when the keyboard opens, the visible
  // area shrinks and the panel follows it, so the box you type in is never under the keyboard.
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!chatOpen || !vv) return;
    const root = document.documentElement;
    const fit = () => { root.style.setProperty("--sc-vvh", `${vv.height}px`); root.style.setProperty("--sc-vvtop", `${vv.offsetTop}px`); };
    fit(); vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit);
    return () => { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); root.style.removeProperty("--sc-vvh"); root.style.removeProperty("--sc-vvtop"); };
  }, [chatOpen]);
  // Opening the assistant is a step too, so swipe-back closes it instead of leaving the page.
  useEffect(() => {
    try {
      const st = window.history.state || {};
      if (chatOpen && !st.scChat) { window.history.pushState({ ...st, scView: viewRef.current, scChat: true }, ""); historyDepth.current += 1; }
      else if (!chatOpen && st.scChat) window.history.back();
    } catch { /* no history API */ }
  }, [chatOpen]);
  // ★ THE ONE THING THAT STILL HAS TO REACH THE CHAT BOX FROM OUTSIDE: a button elsewhere
  // (Reports) that pre-fills a question. It changes on a CLICK, not on a keystroke, so it
  // costs one re-render when someone uses it rather than one per character typed.
  const [chatPrefill, setChatPrefill] = useState(null);
  const [chatHistory, setChatHistory] = useState([
    { role: "assistant", content: CHAT_GREETING, id: 0 }
  ]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatHistoryView, setChatHistoryView] = useState(false); // History timeline toggle
  // Trust-layer third net (O59) + sign-off (O50): all intake rows (for the docs-recorded
  // control total) + persisted period sign-offs ("reviewed through …").
  const [intakeRows, setIntakeRows] = useState([]);
  const [intakeLoadOk, setIntakeLoadOk] = useState(true);   // O98 — did the document check run at all?
  const [signoffsLoadOk, setSignoffsLoadOk] = useState(null);   // C410 — did the sign-off read run? null = not yet (C429), false = failed; `[]` from either is not "no month signed"
  const [signoffs, setSignoffs] = useState([]);
  // O131 — is there anybody on this company who could sign a month off? Defaults TRUE so a
  // failed or not-yet-run query never manufactures the claim "you have no accountant".
  const [hasAttester, setHasAttester] = useState(true);
  // O113b — how much reading is left this hour, in documents. The proxy has been returning
  // it since O113a and nothing read it, so the ceiling was only discoverable by hitting it.
  const [aiBudget, setAiBudget] = useState(null);
  // O83 Trap 2 — a booking held because it dates into a signed-off period: { invoice, period }.
  // The decision modal (reopen / rebook / CPA) reads this; null when nothing is held.
  const [pendingSignedPeriodBooking, setPendingSignedPeriodBooking] = useState(null);
  // C403 — one run per key for every handler that moves money or attests a month (contract
  // posts, bank-match confirms/dismissals, opening balances, sign-off, the recurring
  // suggestion, the three signed-month decisions): a second press while the first is
  // writing runs nothing. Declared here, early, so no handler reaches it before it exists.
  const moneyMoves = useRef(makeKeyedInFlight());
  // C186 — the automatic pipeline's exceptions surfaced to the CPA Review queue: excepted
  // statement lines + attention statements, each with a plain-language reason.
  const [statementExceptions, setStatementExceptions] = useState([]);
  const loadStatementExceptions = async (companyId) => {
    const cid = companyId || currentCompany?.id;
    if (!cid) { setStatementExceptions([]); return; }
    const plain = statementExceptionCopy;   // C195(8) — plain-language copy lives in the lib (tested)
    try {
      const { data: lines } = await supabase.from("bank_statement_lines")
        .select("id, statement_id, line_date, description, vendor, amount, exception_reason, ai_gl_code, created_at, bank_category, journal_entry_id")   // C785 — the best guess and when it was asked; C789 — what the bank calls it
        .eq("company_id", cid).eq("status", "excepted");
      const { data: stmts } = await supabase.from("bank_statements")
        .select("id, source_filename, bank_account_id, period_start, period_end, stated_ending_balance")
        .eq("company_id", cid).eq("status", "attention");
      // C193 — SUPERSEDED parents produce ZOMBIE cards: their lines were resolved on a newer
      // upload but keep their own 'excepted' status (we never rewrite history). Exclude them.
      let supersededIds = [];
      try {
        const { data: dead } = await supabase.from("bank_statements").select("id").eq("company_id", cid).eq("status", "superseded");
        supersededIds = (dead || []).map((s) => String(s.id));
      } catch { /* column/status may not exist pre-059 */ }
      const withExc = new Set((lines || []).map((l) => String(l.statement_id)));
      const lineItems = (lines || []).map((l) => ({
        kind: "line", id: `sxl_${l.id}`, statement_id: l.statement_id, date: l.line_date,
        amount: l.amount, vendor: l.vendor, description: l.description, reason: l.exception_reason, ai_gl_code: l.ai_gl_code || null, created_at: l.created_at || null, bank_category: l.bank_category || null,
        title: l.vendor || l.description || "Statement line", plain: plain(l.exception_reason),
        parked: l.journal_entry_id ? String(l.journal_entry_id) : null,   // C823 — already in the books under "Not sorted yet"
      }));
      // An attention statement with NO excepted lines = a balance discrepancy (the ending balance
      // didn't net) — surface it once, plainly, without GL jargon.
      // C198·1 (k) — a statement-level card must know WHERE it points (account + period,
      // so Reconcile opens on the right month) and must not describe a RESOLVED state.
      // statementCardState decides: 'exception' (real open work), 'ready' (every line is
      // in the books — an invitation, not a problem), or 'none' (reconciled/finished →
      // render NOTHING; a card about a finished period is a lie with a button on it).
      let lineStatusByStmt = new Map();
      try {
        const { data: allLines } = await supabase.from("bank_statement_lines")
          .select("statement_id, status").eq("company_id", cid)
          .in("statement_id", (stmts || []).map((x) => x.id));
        for (const l of (allLines || [])) {
          const k = String(l.statement_id);
          if (!lineStatusByStmt.has(k)) lineStatusByStmt.set(k, []);
          lineStatusByStmt.get(k).push(l.status);
        }
      } catch { /* pre-058 */ }
      const stmtItems = (stmts || []).filter((s) => !withExc.has(String(s.id)) && !isFeedStatement(s)).map((s) => {   // C829 — a bank-connection piece gets no "check it against the bank" card
        const state = statementCardState({ statement: { ...s, status: "attention" }, lineStatuses: lineStatusByStmt.get(String(s.id)) || [], reconciliations });
        if (state === "none") return null;
        return {
          kind: "statement", id: `sxs_${s.id}`, statement_id: s.id,
          reason: state === "ready" ? "ready_to_reconcile" : "balance_discrepancy",
          state,
          bank_account_id: s.bank_account_id, period_start: s.period_start, period_end: s.period_end,
          stated_ending_balance: s.stated_ending_balance,
          title: s.source_filename || "Bank statement",
          plain: state === "ready" ? READY_TO_RECONCILE_COPY : statementExceptionCopy("balance_discrepancy"),
        };
      }).filter(Boolean);
      // C641 — each line carries its statement's bank account, so an owner's answer is filed against it.
      try {
        const lineStmtIds = [...new Set(lineItems.map((l) => String(l.statement_id)))];
        if (lineStmtIds.length) {
          const { data: owners } = await supabase.from("bank_statements").select("id, bank_account_id").eq("company_id", cid).in("id", lineStmtIds);
          const acctOf = new Map((owners || []).map((x) => [String(x.id), x.bank_account_id]));
          for (const l of lineItems) l.bank_account_id = acctOf.get(String(l.statement_id)) ?? null;
        }
      } catch { /* the line still shows; its answer falls back to the main cash account */ }
      const live = filterLiveExceptions({ lineItems, stmtItems, supersededIds });   // C193 — drop zombie cards
      if (!stillOn(cid)) return;   // C413
      setStatementExceptions([...live.lineItems, ...live.stmtItems]);
      setStatementExceptionsLoadFailed(false);
    } catch (e) {
      // ★ O98 — RECORD THAT THE CHECK DIDN'T RUN. This swallowed into `[]`, which the
      // Review queue reads as "no statement exceptions" — so a failed query could render
      // the same green "All clear — nothing needs review" as a genuinely clean month.
      // (The pre-058 degrade is preserved: the list still empties rather than throwing.
      // What changes is that the screen is told the difference.)
      console.error("[statement exceptions] load FAILED — this is NOT 'no exceptions':", e?.message || e);
      if (!stillOn(cid)) return;   // C413
      setStatementExceptions([]);
      setStatementExceptionsLoadFailed(true);
    }
  };
  const [statementExceptionsLoadFailed, setStatementExceptionsLoadFailed] = useState(false);   // O98
  // Destructive AI actions staged behind the human confirmation gate (CR-9). null =
  // nothing pending; else { actions:[…], items:[{type,description,targets}] }.
  const [pendingAIActions, setPendingAIActions] = useState(null);
  const [aiInfoOpen, setAiInfoOpen] = useState(false); // "What can the assistant do?" capability panel
  const [legalTab, setLegalTab] = useState("terms"); // which legal page to open (terms | privacy)
  const [hasUnread, setHasUnread] = useState(false);
  const chatBottomRef = useRef(null);
  const chatScrollRef = useRef(null);  // the scrollable chat messages container
  const mainContentRef = useRef(null);
  // Keeps File objects alive across view changes (File objects can't live in React state reliably)
  const fileStoreRef = useRef({}); // { [queueItemId]: File }
  const uploadActiveRef = useRef(false); // prevents concurrent processing
  const drainBusyRef = useRef(false);   // O97 step 2: one drain pass at a time
  const uploadQueueRef = useRef([]);    // always-current queue, so the drain can see what this tab is already working on
  const [aiDegraded, setAiDegraded] = useState(null);   // { kind, at } — document reading is paused
  const [drainStatus, setDrainStatus] = useState(null); // { plan, startedAt } — last drain census, for the owner copy
  // O82 — the email channel (C351). `mailChannel` is loadMailChannel's whole result so a
  // screen can tell "we could not ask" from "no channel" (O98); `heldInbound` is the messages
  // the sender wall refused, awaiting a person.
  const [mailChannel, setMailChannel] = useState(null);
  const [heldInbound, setHeldInbound] = useState([]);
  useEffect(() => { uploadQueueRef.current = uploadQueue; }, [uploadQueue]);
  const bankBookingRef = useRef(false);  // P0: prevents re-entrant bank booking (no N× duplication)

  const allProjects = useMemo(() => [...new Set([...PROJECTS, ...customProjects])], [customProjects]);

  // ── VIEW-LEVEL STATE (must be at top level, not inside view IIFEs) ────────────
  const [arAgingNarration, setArAgingNarration] = useState(null);
  const [arAgingLoading, setArAgingLoading] = useState(false);
  const [arView, setArView] = useState("inbox");
  const [vendorsSelectedContact, setVendorsSelectedContact] = useState(null);
  const [vendorsEditingId, setVendorsEditingId] = useState(null);
  const [vendorsEditDraft, setVendorsEditDraft] = useState({});
  const [customersEditingId, setCustomersEditingId] = useState(null);
  const [customersEditDraft, setCustomersEditDraft] = useState({});
  const [settingsDraft, setSettingsDraft] = useState(null);
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [settingsLogoPreview, setSettingsLogoPreview] = useState(null);
  const [coaEditingCode, setCoaEditingCode] = useState(null);
  const [coaEditDraft, setCoaEditDraft] = useState({});
  const [coaAddDraft, setCoaAddDraft] = useState({code:"",name:"",category:"Expenses"});
  const [coaShowAdd, setCoaShowAdd] = useState(false);
  const [openingBalBalances, setOpeningBalBalances] = useState({});
  const [sendInvoiceDraftState, setSendInvoiceDraftState] = useState(null);
  const [sendInvoiceShowPreview, setSendInvoiceShowPreview] = useState(false);
  const [recurringNewRec, setRecurringNewRec] = useState({name:"",vendor:"",amount:"",gl_code:rc("rent_occupancy"),gl_name:rn("rent_occupancy"),frequency:"monthly",next_date:todayLocal(),project:"General"});
  const [docsPreview, setDocsPreview] = useState(null);
  const [docsFilterType, setDocsFilterType] = useState("all");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditActionFilter, setAuditActionFilter] = useState("all");

  // Jump the chat to the bottom (most recent message). On open we snap instantly
  // (after layout settles, so charts/summaries are measured); on a new message we
  // do the same so the latest turn is always visible.
  const scrollChatToBottom = () => {
    const el = chatScrollRef.current;
    if (el) requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
  };
  useEffect(() => {
    if (chatOpen) { setHasUnread(false); scrollChatToBottom(); }
  }, [chatOpen]);
  useEffect(() => {
    if (chatOpen) scrollChatToBottom();
  }, [chatHistory, chatLoading, chatHistoryView]);

  // useLayoutEffect fires synchronously after DOM mutations but BEFORE the browser paints.
  // This guarantees the scroll position is reset before the user ever sees the new view,
  // preventing the "content appears at old scroll position" bug on tab switches.
  useLayoutEffect(() => {
    if (mainContentRef.current) mainContentRef.current.scrollTop = 0;
  }, [view]);
  // C585 — on a phone the menu is a strip that scrolls sideways; keep the screen you are on in
  // sight. "nearest" means a desktop sidebar that already shows the row does not move at all.
  useEffect(() => {
    try { document.querySelector(".sc-sidenav .sc-navtab.active")?.scrollIntoView({ block: "nearest", inline: "center" }); } catch { /* older browsers: the strip still scrolls by hand */ }
  }, [view]);

  // ── COMPANY STATE RESET ────────────────────────────────────
  // Wipe every piece of company-scoped state back to its initial value so nothing
  // from the previous company can bleed into the next one (a UI-layer complement to
  // the database's RLS isolation). Called whenever the active company changes, which
  // covers BOTH the company switcher AND Support Mode entry/exit — they all route
  // through onSwitchCompany → currentCompany.id changes → the effect below.
  // Deliberately NOT reset: auth state (session/companies/currentCompany), the
  // persisted `view`, Support Mode, and the platform-admin nav indicator.
  const resetCompanyState = () => {
    setCompanyDataLoaded(false);   // new company: data not loaded yet (gates the Home checklist flash)
    setMailChannel(null); setHeldInbound([]);
    setReferral(null);   // C805
    setBankConnections([]); setBankConnectionsLoaded(false); setBankFeedConfigured(null); setBankFeedLineRows([]);   // C782/C784 (C802: and Home waits for them) — the next company's connections load on their own
    // Loaded data sets (loadAllData refetches these for the new company)
    setInvoices([]); invoicesRef.current = [];
    setLoadFailures({});
    setVisibilityAlert(false); pendingVerifyRef.current.clear();
    setRules([]); setContacts([]); setCustomProjects([]); setSplitReady(null);   // C819
    setContracts([]); setRecurring([]); setAuditLog([]); setAuditTotal(null); setDocLibrary([]);
    setBankTransactions([]); setUnknownDocs([]); setUploadQueue([]);
    setPendingOpeningProposal(null); setOpeningDiscrepancyFlag(null);
    setMatchQueue([]); setMatchHistory([]); setPayrollImports([]); payrollSeenRef.current = []; contractDbIdsRef.current = new Map(); bankDbIdsRef.current = new Map(); freshReconsRef.current = [];
    setReconciliations([]); setOpeningBalances([]); setTaxAssets(null);   // C683
    setSentInvoices([]); setClarificationQueue([]);
    setBankAccounts([{ id:"default", name:"Primary Checking", type:"checking", gl_code:rc("cash"), last4:"", institution:"" }]);
    setCompanySettings({ name:"", taxId:"", address:"", city:"", state:"", zip:"", country:"US", fiscalYearEnd:"12-31", defaultCashAccount:"1000", defaultAPAccount:"2000", defaultARAccount:"1100", currency:"USD", logoBase64:null, aliases:"", salesTaxRate:0 });

    // Selections, drill-downs, previews
    setSelectedInvoice(null); setReturnTo(null); 
    setAiSuggestion(null); setAiStep(null);
    setSelectedContract(null); setContractView("list");
    
    setDeleteConfirm(null); setDocsPreview(null);
    setVendorsSelectedContact(null);

    // Filters / per-tab view selections. The PERSISTED ones (booksFilter, apView,
    // reportType — see the cfai_* sessionStorage writes) must RESTORE their saved value,
    // not snap to a hardcoded default: this reset runs on every company-load (incl. on
    // refresh, via the [currentCompany?.id] effect), so hardcoding here clobbered the value
    // the useState initializer just restored (then the persist effect wrote the default back
    // → the C103 persistence silently never worked). Non-persisted selections still default.
    setBooksFilter(ss("cfai_booksFilter", "all")); setVendorFilter("all");
    setApView(ss("cfai_apView", "inbox")); setArView("inbox");
    setDocsFilterType("all"); setAuditSearch(""); setAuditActionFilter("all");
    setBasisMode("accrual"); setReportType(ss("cfai_reportType", "pl"));
    setChatHistoryView(false);

    // In-progress wizards / processing flags / drag states
    setIsAILoading(false); setUploadedFile(null); 
    setDragOver(false); setUniversalDragOver(false);
    setBankProcessing(false); setBankStep(null); setBankProgress(0); setBankFileName(""); setBankDragOver(false);
    setContractProcessing(false); setContractDragOver(false);
    
    setPayrollProcessing(false); setPayrollDragOver(false);
    

    // Cached AI narrations (regenerated per company)
    
    setArAgingNarration(null); setArAgingLoading(false);

    // Drafts
    setForm({ vendor:"", description:"", amount:"", date:"", type:"expense", notes:"", project:"General", invoice_number:"", paidWithCash:false });
    setVendorsEditingId(null); setVendorsEditDraft({});
    setCustomersEditingId(null); setCustomersEditDraft({});
    setSettingsDraft(null); setSettingsSaved(false); setSettingsLogoPreview(null);
    setPlDrill(null); setDrill(null); setDrillSel(null);   // C722 — a Reports drill showed company A's vendor and total under company B
    setCoaEditingCode(null); setCoaEditDraft({}); setCoaAddDraft({ code:"", name:"", category:"Expenses" }); setCoaShowAdd(false);
    setOpeningBalBalances({});
    setSendInvoiceDraftState(null); setSendInvoiceShowPreview(false); setSentInvoiceDraft(null);
    setRecurringNewRec({ name:"", vendor:"", amount:"", gl_code:rc("rent_occupancy"), gl_name:rn("rent_occupancy"), frequency:"monthly", next_date:todayLocal(), project:"General" });

    // Notifications / toasts
    if (notifTimerRef.current) { clearTimeout(notifTimerRef.current); notifTimerRef.current = null; }
    setNotification(null);

    // Chat — reset to the greeting; AI memory reloads fresh from DB (effect below)
    setChatOpen(false); setChatPrefill(null); setChatLoading(false); setHasUnread(false);
    setChatHistory([{ role:"assistant", content: CHAT_GREETING, id: 0 }]);

    // Upload / session refs
    fileStoreRef.current = {};
    uploadActiveRef.current = false;
    // O97 step 2: the drain's census and copy are company-scoped — leaving them set would
    // narrate the PREVIOUS company's queue over the new one while its data loads (§3).
    uploadQueueRef.current = []; drainBusyRef.current = false; setDrainStatus(null);
    recentContactsRef.current = new Set();
    // Learned AI profile — drop the previous company's; loadAllData reloads the new one.
    if (profilePersistTimer.current) { clearTimeout(profilePersistTimer.current); profilePersistTimer.current = null; }
    clientProfileRef.current = emptyProfile();
    // Recurring-suggestion detection
    if (recurringScanTimer.current) { clearTimeout(recurringScanTimer.current); recurringScanTimer.current = null; }
    setRecurringSuggestions([]);
    dismissedRecurringRef.current = new Set();   // re-read for the incoming company by the scan (C389)
    // Anomalies, notifications, onboarding UI
    applyAnomalyRows([]); anomaliesLoadedRef.current = false; anomalyScanBusyRef.current = false; setAnomaliesLoadOk(true);
    setAnomalyComments([]);                 // §8 — company-scoped state is cleared on switch
    setFiledDeadlines({}); setFiledDeadlinesPrev({}); setEstPaidThisYear(null); setEstPaidPrevYear(0);   // C693, C701, C704
    setStatementExceptions([]); setStatementExceptionsLoadFailed(false);   // C186
    // C410 — the sign-off / intake effect loads these per company and never cleared them, so
    // a company whose read failed (or had not resolved yet) showed the PREVIOUS company's
    // signed months, held questions and attester — §3's UI-layer isolation, missed for every
    // load added after it was written. The cutoff is the same: a failed `companies` read
    // left the last company's Day One in force over this one's bookings.
    setSignoffs([]); setSignoffsLoadOk(null); setIntakeRows([]); setIntakeLoadOk(true); setHasAttester(true);
    setPendingSignedPeriodBooking(null); setCutoffDate(null);
    // C430 — in-flight DECISIONS are about the company they were raised on. A staged AI
    // delete/void/recode (the confirmation card), a file routed to a view-local importer, and
    // a reconciliation offer all survived a switch: Confirm on the card would have removed the
    // PREVIOUS company's entries while the screen showed the next one (the ids are the old
    // company's, and the writer is a member there, so nothing refuses it).
    setPendingAIActions(null); setPendingImportFile(null); setReconcileOffer(null); setShadowResult(null);
    clarificationHoldsRef.current = {}; partialHoldsRef.current = {};   // C430 — hold records keyed by the OLD company's upload items
    setNotifications([]); setNotifOpen(false);
    setOnboardingUploadDone(false); setBusinessModalOpen(false);
  };

  // ── SUPABASE DATA LOADING ──────────────────────────────────
  useEffect(() => {
    if (!currentCompany?.id) return;
    resetCompanyState();   // clear the previous company's state before loading the new one
    loadAllData();
  }, [currentCompany?.id]);

  // (Depreciation auto-post effect lives AFTER autoPostDepreciation + companyDataLoaded are
  // declared — see below — so its deps array can't hit a temporal dead zone at render time.)

  // Surface the team-invite welcome / error toast set by AppWrapper after accept.
  useEffect(() => {
    try {
      const w = localStorage.getItem("cfai_invite_welcome");
      if (w) { localStorage.removeItem("cfai_invite_welcome"); showNotification(`Welcome to ${w}! You've joined the team. ✓`); }
      const e = localStorage.getItem("cfai_invite_error");
      if (e) { localStorage.removeItem("cfai_invite_error"); showNotification(e, "error"); }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // C409 — the order of the settled reads below, by table, so a failure is named.
  const LOAD_TABLES = ["contacts", "vendor_rules", "companies", "opening_balances", "bank_accounts", "recurring_transactions", "ar_invoices", "audit_log", "documents", "reconciliations", "upload_log", "unknown_documents"];
  const loadAllData = async () => {
    const cid = currentCompany.id;

    // ── CRITICAL FETCH: the FULL ledger, paged + uncapped (CR-14/CR-15) ──────────
    // The whole posted ledger via the ONE shared loader (fetchLedger) — the same
    // dataset the AI path uses, so dashboard === AI === reports by construction.
    // A failure here must NOT masquerade as an empty company (CR-18): surface it +
    // Sentry and bail WITHOUT marking data loaded, so no view renders false
    // emptiness and no one books against a truncated/absent ledger.
    let mapped;
    try {
      // C505 — flatten against the COMPANY's chart, not the built-in one the closure saw
      // before it loaded: wait for it (briefly), then read it through the ref.
      await waitForChart();
      if (!stillOn(cid)) return;
      mapped = await fetchLedger(supabase, cid, liveChartRef.current.length ? liveChartRef.current : CHART_OF_ACCOUNTS);
    } catch (e) {
      console.error("[loadAllData] ledger load failed:", e?.message || e);
      try { Sentry.captureException(e, { tags: { kind: "ledger_load_failure" }, extra: { company_id: String(cid) } }); } catch {}
      showNotification("Couldn't load your books — please refresh. Your data is safe on the server.", "error");
      return;   // do NOT setCompanyDataLoaded(true) over a throw — failed ≠ empty
    }
    if (!stillOn(cid)) return;   // company switched mid-load (CR-19) — drop the stale result (C413: via the ref, not the captured prop)

    try {
      setInvoices(mapped);

      // ── ★★ ONE ROUND TRIP'S WAIT, NOT ELEVEN (O107 cause 1) ────────────────────
      // These eleven reads were awaited one after another. None needs another's result —
      // each fetches a table and sets its own state — so the wall-clock cost was the SUM
      // of eleven latencies where it can be the MAXIMUM. Measured as roughly 1-3 seconds
      // of pure waiting on every company load and every company switch.
      //
      // ★★ AND `allSettled`, NOT `all`, FOR A REASON THAT IS NOT SPEED: in the sequential
      // version a single failing table STARVED EVERY TABLE AFTER IT — a documents error
      // meant reconciliations, contracts and the audit log never loaded at all, silently.
      // `Promise.all` would keep that flaw (first rejection discards the rest). Settled
      // means each read succeeds or fails on its own merits, which is what the outer
      // catch's "degrades gracefully" comment always claimed was happening.
      const q = (b) => b;                                  // readability at the call sites
      const settled = await Promise.allSettled([
        readAllRows(() => supabase.from("contacts").select("*").eq("company_id", cid).eq("active", true).is("deleted_at", null).order("name").order("id")),   // C569 — every row, not the first 1,000
        q(supabase.from("vendor_rules").select("*, contacts(name), accounts(code,name)").eq("company_id", cid).eq("active", true)),
        q(supabase.from("companies").select("*").eq("id", cid).single()),
        q(supabase.from("opening_balances").select("*, accounts(code, name)").eq("company_id", cid)),
        q(supabase.from("bank_accounts").select("*, accounts(code)").eq("company_id", cid).eq("active", true).order("created_at").order("id")),   // C689 — a stable order, so the default "Paid from" doesn't move
        // ★ C766 — BY THE FOREIGN KEY'S NAME, NOT THE COLUMN'S. Migration 092 (2026-09-28) replaced each
        // single-column key with a (column, company_id) pair, and PostgREST can no longer resolve
        // `debit_account_id(code,name)` — it answered PGRST200 and this list failed to load for every
        // company from that day, showing "We couldn't load your recurring charges". The hint names the
        // constraint 092 created; tests/recurringLoadC766 pins the names against the migration.
        q(supabase.from("recurring_transactions").select("*, debit_account:accounts!recurring_transactions_debit_account_id_company_fkey(code,name), credit_account:accounts!recurring_transactions_credit_account_id_company_fkey(code,name), contacts(name)").eq("company_id", cid).order("next_date")),
        readAllRows(() => supabase.from("ar_invoices").select("*, ar_invoice_lines(*), contacts(name, email)").eq("company_id", cid).order("created_at", { ascending: false }).order("id")),
        // C568 — the screen shows the newest 1,000; the exact count says how many there are in all.
        q(supabase.from("audit_log").select("*", { count: "exact" }).eq("company_id", cid).order("created_at", { ascending: false }).limit(AUDIT_SCREEN_ROWS)),
        readAllRows(() => supabase.from("documents").select("*").eq("company_id", cid).order("created_at", { ascending: false }).order("id")),
        q(supabase.from("reconciliations").select("*").eq("company_id", cid).order("created_at", { ascending: false })),
        q(supabase.from("upload_log").select("id").eq("company_id", cid).eq("status", "done").limit(1)),
        readAllRows(() => supabase.from("unknown_documents").select(UNKNOWN_DOC_SELECT).eq("company_id", cid).eq("dismissed", false).order("created_at", { ascending: false }).order("id")),
      ]);
      // A rejected read yields `{}` so every consumer below sees `data: undefined` and takes
      // its existing "no data" branch — the same shape it would have seen before.
      const [
        contactsRes, rulesRes, coRes, obRes, banksRes, recRes, arRes, auditRes, docsRes, reconRes, ulRes, unkRes,
      ] = settled.map((r) => (r.status === "fulfilled" ? (r.value || {}) : {}));
      // C409 — and the failures are RECORDED, so the screen behind each table can say it could
      // not check rather than rendering its empty state over a read that never ran.
      const failures = settledFailures(settled, LOAD_TABLES);
      setLoadFailures(failures);
      for (const [t, msg] of Object.entries(failures)) console.warn(`[loadAllData] ${t} did not load:`, msg);
      // ★ The company may have been switched while all of that was in flight. Same guard the
      // ledger fetch already makes above, for the same reason (CR-19): applying a previous
      // company's contacts over the new one is exactly the bleed `resetCompanyState` exists
      // to prevent.
      if (!stillOn(cid)) return;   // C413

      // Load contacts
      const { data: contactsData } = contactsRes;
      if (contactsData) {
        setContacts(contactsData.map(c => ({
          ...c, fromContact: true, type: c.type,
          // ★ C361 — `persistContact` decides UPDATE-vs-UPSERT on `db_id`, and this mapping
          // never set it, so every edit to a loaded contact was an upsert that the
          // (company_id, name_key) index turned into ON CONFLICT DO NOTHING. Stamped here,
          // and `contactDbId` reads the uuid `id` as a second net.
          db_id: c.id,
          gl_code: null, gl_name: null,
          // ★★ TIER 1 #10 — THE 1099 FLAG NEVER SURVIVED A RELOAD, IN EITHER DIRECTION.
          // The column is `is_1099`; every reader in the UI asks for `is1099`. Spreading
          // `...c` carries the snake_case name only, so a flag genuinely set in the
          // database read back as `undefined` and rendered "Not flagged" — and the count
          // of vendors needing a 1099 was structurally zero. Mapped here, once, where the
          // rest of the row's aliases already live.
          is1099: !!c.is_1099,
          min_expected: c.expected_min, max_expected: c.expected_max
        })));
      }

      // Load vendor rules
      const { data: rulesData } = rulesRes;
      if (rulesData) {
        setRules(rulesData.map(r => ({
          id: r.id, vendor: r.contacts?.name, gl_code: r.accounts?.code,
          gl_name: r.accounts?.name, project: r.project, ...(cleanPct(r.business_pct) ? { business_pct: cleanPct(r.business_pct) } : {})   // C819
        })));
        setSplitReady(rulesData.length ? Object.prototype.hasOwnProperty.call(rulesData[0], "business_pct") : null);
      }

      // Load company settings
      const { data: co } = coRes;
      if (co) {
        setCompanySettings(mapCompanyRow(co));   // pure read-shape; pairs with buildCompanyUpdate (O13 round-trip)
        setCutoffDate(co.cutoff_date || null);
      }

      // Opening balances (table: opening_balances) — read back so they survive
      // refresh and drive the editor grid + the lock-after-post state. The opening
      // JE itself loads via the ledger (source='opening_balance').
      try {
        const { data: obRows } = obRes;
        if (Array.isArray(obRows)) {
          const obMapped = obRows.map(r => ({
            id: r.id, account_code: r.accounts?.code, account_name: r.accounts?.name,
            balance: Number(r.balance) || 0, as_of_date: r.as_of_date,
            journal_entry_id: r.journal_entry_id, posted: !!r.posted,
          }));
          // ★ C836 — no record rows: read the starting position from the posted opening ENTRY
          // (see openingRowsFromEntry). Without this, a company whose rows were refused looked
          // like it had never started, and Save would have posted the bank's month-end balance.
          setOpeningBalances(obMapped);
          // Not awaited: it runs only when the rows are missing, and must not hold up the load.
          if (!obMapped.length) {
            supabase.from("journal_entries")
              .select("id, entry_date, journal_entry_lines(debit, credit, accounts(code, name, category))")
              .eq("company_id", cid).eq("source", "opening_balance").eq("status", "posted").is("deleted_at", null)
              .order("created_at", { ascending: false }).limit(1)
              .then(({ data: oj, error: ojErr }) => {
                if (ojErr) { console.warn("[opening_balances] ledger fallback:", ojErr.message); return; }
                const fromLedger = openingRowsFromEntry(oj?.[0]);
                if (fromLedger.length && stillOn(cid)) setOpeningBalances(prev => (prev && prev.length ? prev : fromLedger));
              }, (e) => console.warn("[opening_balances] ledger fallback skipped:", e?.message || e));
          }
        }
      } catch (e) { console.warn("[opening_balances] load skipped:", e?.message || e); }

      // C683 — equipment and its posted depreciation, for the tax figure. A failed read leaves it
      // null, and the estimate falls back to the books' depreciation (smaller, never invented).
      try {
        const [faRes, dsRes] = await Promise.allSettled([   // allSettled: one failing table never starves the rest
          supabase.from("fixed_assets").select("id, cost, in_service_date, useful_life_months, status, source_journal_entry_id, vendor, description").eq("company_id", cid).is("deleted_at", null),   // C686; C699 — named in the tax summary
          supabase.from("depreciation_schedule").select("asset_id, period_date, amount, journal_entry_id").eq("company_id", cid).eq("status", "posted"),
        ]);
        const fa = faRes.status === "fulfilled" && !faRes.value.error ? faRes.value.data : null;
        const ds = dsRes.status === "fulfilled" && !dsRes.value.error ? dsRes.value.data : null;
        if (fa && ds && stillOn(cid)) setTaxAssets({ assets: fa, posted: ds });
      } catch (e) { console.warn("[fixed_assets] tax load skipped:", e?.message || e); }

      // Chart of accounts is loaded/refreshed by the useAccounts hook.

      // Load bank accounts
      const { data: banks } = banksRes;
      if (banks) {
        const mappedBanks = banks.map(b => ({ id: b.id, name: b.name, type: b.type, gl_code: b.accounts?.code, institution: b.institution||"", last4: b.last4||"", current_balance: Number(b.current_balance)||0,
        // Carried so `isPlaceholderBank` can ask whether a person ever saved this row rather
        // than guessing from its name (onboarding.js).
        created_at: b.created_at || null, updated_at: b.updated_at || null, used_for: b.used_for || null, used_for_ready: Object.prototype.hasOwnProperty.call(b, "used_for") }));   // C812 — ready = migration 108 applied
        setBankAccounts(mappedBanks);
      }

      // Load recurring transactions
      const { data: recData } = recRes;
      if (recData) {
        setRecurring(recData.map(r => ({
          id: r.id, name: r.name, vendor: r.contacts?.name||"", amount: r.amount,
          gl_code: r.debit_account?.code, gl_name: r.debit_account?.name,
          frequency: r.frequency, next_date: r.next_date, last_run: r.last_run_date,
          project: r.project || "General",   // C525 — written by the rule's own insert, never read back: a rule's project was lost on reload
          active: r.active, created_at: r.created_at
        })));
      }

      // Load sent invoices (AR)
      const { data: arData } = arRes;
      if (arData) {
        // C350 — one mapping, shared with the writer, so `ledger_id` survives a reload.
        setSentInvoices(arData.map(sentInvoiceFromRow));
      }

      // Load audit log
      const { data: auditData, count: auditCount } = auditRes;
      if (auditData) {
        setAuditLog(auditData.map(auditRowFromDb));
        setAuditTotal(Number.isFinite(auditCount) ? auditCount : null);
      }

      // Load documents (metadata only — base64 file content is not stored)
      const { data: docsData, error: docsErr } = docsRes;
      if (docsErr) console.error("[documents] loadAllData fetch error:", docsErr.message, docsErr.details || "", docsErr.hint || "");

      if (docsData) {
        // Map the documents table's columns back to the app's doc shape.
        setDocLibrary(docsData.map(d => ({
          id: d.id,
          name: d.name,                       // display name (DocsView reads doc.name)
          mediaType: d.mime_type,
          type: d.document_type,
          uploaded_at: d.created_at,
          storage_path: d.storage_path,       // actual file in Storage (migration 014)
          file_size_bytes: d.file_size_bytes,
          tags: d.tags || [],                 // present after migration 013
          ai_explanation: d.ai_explanation,
          entry_summary: d.entry_summary,
          linked_invoice_id: d.linked_invoice_id,
          document_date: d.document_date || null,   // C337 — 077's column, read by `documentDate`, carried at last
        })));
      }

      // Load contracts
      // Load bank reconciliation sessions (table from migration 005)
      const { data: reconData, error: reconErr } = reconRes;
      if (reconErr) console.warn("[reconciliations] load failed (apply migration 005?):", reconErr.message);
      if (reconData) setReconciliations(reconData);

      // Same treatment for the six helper loads: independent of one another, and of
      // everything above. Settled so one absent table cannot starve the rest.
      const helpers = await Promise.allSettled([
        loadContractsFromDB(),
        loadClientProfile(supabase, cid),
        loadNotifications(cid),
        loadAnomalies(cid),
        loadAnomalyComments(cid),       // the owner's context on those flags
        loadFiledDeadlines(cid),        // C388 — deadlines already marked filed
        loadStatementExceptions(cid),   // C186 — pipeline exceptions for the CPA Review queue
      ]);
      // ★ C613 — THE TAIL WAITED AND THEN WROTE WITHOUT LOOKING. Six loads are awaited above;
      // switch company while they run and everything below landed in the NEW company: the old
      // company's unclassified documents on its screen, and — worst — the old company's learned
      // profile in `clientProfileRef`, which the next booking would save AS the new company's.
      if (!stillOn(cid)) return;
      if (helpers[1].status === "fulfilled") clientProfileRef.current = helpers[1].value;
      for (const h of helpers) if (h.status === "rejected") console.warn("[loadAllData] a secondary load failed:", h.reason?.message || h.reason);

      // C364 — the catch-all's review records. A failed read leaves the in-session list alone
      // rather than emptying it (O98: "could not ask" is not "there are none").
      if (Array.isArray(unkRes.data)) setUnknownDocs(unkRes.data.map(unknownDocFromRow).filter(Boolean));
      else if (unkRes.error) console.warn("[loadAllData] unknown_documents read failed:", unkRes.error.message || unkRes.error);

      // Onboarding: has at least one upload ever completed? (upload_log, migration 019)
      const { data: ul } = ulRes;
      setOnboardingUploadDone(Array.isArray(ul) && ul.length > 0);

      // Load persisted notifications + anomaly records (defensive). Anomaly SCANNING
      // (reconcile/insert/auto-resolve) and notification generation are driven by effects
      // below (so they read fresh state, not stale refs). Loading the rows FIRST lets the
      // reconcile see existing open/dismissed rows (dedup + dismissal suppression) rather
      // than re-inserting everything on the first scan.

    } catch(e) { console.error("loadAllData (secondary) error:", e); }
    // The critical ledger loaded (we returned early otherwise), so views may now trust
    // the data. A secondary fetch failing (contacts/docs/etc.) degrades gracefully.
    //
    // ★ BUT NOT FOR A COMPANY WE ARE NO LONGER ON. The mid-flight switch guard above returns
    // from inside the `try`, which still runs this — and marking data "loaded" for a company
    // that has been switched away from is precisely the false-emptiness the CR-18 comment at
    // the top of this function refuses to allow. The incoming company's own load sets it.
    finally { if (stillOn(cid)) setCompanyDataLoaded(true); }   // C413 — via the ref
  };

  // ── SUPABASE PERSISTENCE ──────────────────────────────────────
  // Reclassify the debit line of an existing journal entry in Supabase. Returns TRUE
  // only when every targeted entry's line actually committed — callers must NOT report
  // success on a falsy return (the chatbot/panel false-success bug: it claimed "✓
  // reclassed" while this silently no-op'd on a not-yet-persisted entry or swallowed a
  // failed update).
  const persistRecode = async (recodedInvoices, newGlCode, newGlName) => {
    if (!currentCompany?.id) return false;
    const targets = recodedInvoices || [];
    if (targets.length === 0) return false;
    // C465 — a settlement (Dr A/P / Cr Cash, Dr Cash / Cr A/R) or an opening entry has no
    // category line to move; recoding one would re-point its A/P or A/R leg and break the link
    // to the bill it settles. Refused here as well as not offered in the panel.
    const notRecodable = targets.find(inv => isSettlementEntry(inv) || inv?.source === "opening_balance");
    if (notRecodable) { showNotification("That entry is a payment or a starting balance, so it has no category to change — change the category on the bill or invoice it settles.", "error"); return false; }
    // C469 — a correction mirrors the entry it cancels line for line. Recoding either one
    // alone leaves the cancellation on the old account, so the old category is no longer
    // canceled and the new one is charged out of nothing.
    const corrected = targets.find(inv => isCancelledOrCancelling(inv));
    if (corrected) { showNotification("That entry was corrected (or is the correction), so its category stays as it was — record the purchase again with the right category if it should still be in your books.", "error"); return false; }
    // SIGNED-PERIOD guard (O83 Trap 2): a recode changes a signed month's account mix — block
    // it (reopen first). Any mutation of an attested period must be deliberate, never silent.
    const recBlocked = targets.find(inv => signedPeriodForDate(inv?.date, signoffs, { source: inv?.source }));
    if (recBlocked) {
      const p = signedPeriodForDate(recBlocked.date, signoffs, { source: recBlocked.source });
      showNotification(`${signedMonthLabel(p) || "That month"} is signed off — reopen it first to recategorize entries in it.`, "error");
      logAudit("signed_period_mutation_blocked", `Blocked recode of an entry dated ${recBlocked.date} in signed period ${p}`, null, { period: p, date: recBlocked.date, action: "recode" });
      return false;
    }
    // Every target must have a DB id; otherwise we can't persist the change (the
    // "worked on retry" race — the entry hadn't finished saving on the first attempt).
    const withDbId = targets.filter(i => i.db_entry_id);
    if (withDbId.length !== targets.length) {
      console.warn("[persistRecode] not all entries persisted yet — recode not committed");
      return false;
    }
    try {
      // Ensure the new account exists in Supabase
      let { data: acctRow, error: acctErr } = await supabase.from("accounts")
        .select("id").eq("company_id", currentCompany.id).eq("code", newGlCode).single();
      if (acctErr && acctErr.code !== "PGRST116") { console.error("[persistRecode] account lookup:", acctErr.message); return false; }
      if (!acctRow) {
        const acctDef = CHART_OF_ACCOUNTS.find(a => a.code === newGlCode);
        const { data: created, error: insErr } = await supabase.from("accounts").insert(
          buildAccountInsert({ companyId: currentCompany.id, code: newGlCode, name: newGlName || acctDef?.name || newGlCode, category: acctDef?.category })
        ).select("id").single();
        if (insErr || !created) { console.error("[persistRecode] account insert:", insErr?.message); return false; }
        // O108 finding 4, FOURTH SITE — this is how 6520 and 6530 came to exist. A CPA recoded
        // a bank line to a code that was in no chart, and the recode created it. Origin was a
        // HUMAN CORRECTION, not machine invention; the account is still role-less and invisible.
        logAudit("account_materialized", `Added "${newGlName || newGlCode}" to the categories while recategorizing — it was not in this company's list`, null, { code: newGlCode, name: newGlName || newGlCode, site: "persistRecode" });
        acctRow = created;
      }
      if (!acctRow?.id) return false;
      // Update the primary (debit/credit) line of each journal entry — check EVERY write.
      for (const inv of withDbId) {
        const isDebit = inv.debit_credit !== "credit";
        // ★★★ C546 — MOVE THE LINE WE WERE HANDED, NOT "EVERY DEBIT LINE OF THE ENTRY".
        // This was keyed on `journal_entry_id` + a debit/credit filter because the flattened
        // row carried no line id. On a two-line bill (Dr Food 500 / Dr Freight 20 / Cr A/P)
        // that moved BOTH expense lines to the new account and reported success — the line
        // split destroyed silently, from the Transactions list as well as from the chat.
        // The row now carries `line_db_id`, so the update is keyed on the line itself.
        if (inv.line_db_id) {
          const r = await checkedRowUpdate({
            supabase, table: "journal_entry_lines", id: inv.line_db_id, companyId: currentCompany.id,
            patch: { account_id: acctRow.id }, label: "recodeLine",
          });
          if (!r.ok) { console.error("[persistRecode] line update:", r.error); return false; }
          continue;
        }
        // No line id (a row booked in this sitting, not yet reloaded): the old entry-wide key
        // is the only one available, so COUNT first — if it would touch more than one line we
        // refuse rather than collapse a split the person never asked us to collapse.
        const c = supabase.from("journal_entry_lines").select("id").eq("journal_entry_id", inv.db_entry_id);
        const { data: hits, error: cErr } = await (isDebit ? c.gt("debit", 0) : c.gt("credit", 0));
        if (cErr || !hits || !hits.length) { console.error("[persistRecode] line lookup:", cErr?.message || "no line matched"); return false; }
        if (hits.length > 1) {
          showNotification("That entry has more than one category line, so we've left it alone — open it and change the line you mean.", "error");
          return false;
        }
        const r = await checkedRowUpdate({
          supabase, table: "journal_entry_lines", id: hits[0].id, companyId: currentCompany.id,
          patch: { account_id: acctRow.id }, label: "recodeLine",
        });
        if (!r.ok) { console.error("[persistRecode] line update:", r.error); return false; }
      }
      // O67 — TEACH THE LEARNING LAYER. A human correction (this recode, and the CPA override
      // that routes through here) is the highest-quality signal: overwrite the vendor→GL
      // mapping to the corrected account, marked source:'human_correction' so it outranks any
      // AI booking and is trusted immediately by recallVendor. Best-effort; never fails the recode.
      try {
        let taught = false;
        for (const inv of withDbId) {
          if (!inv.vendor) continue;
          clientProfileRef.current = learnFromCorrection(clientProfileRef.current, { vendor: inv.vendor, gl_code: newGlCode, gl_name: newGlName, date: inv.date });
          taught = true;
        }
        if (taught) persistClientProfile(supabase, currentCompany.id, clientProfileRef.current);
      } catch (e) { console.warn("[persistRecode] learning update failed (non-fatal):", e?.message || e); }
      return true;
    } catch(e) { console.error("persistRecode error:", e); return false; }
  };

  // Write a journal entry to Supabase when an invoice is booked
  const persistJournalEntry = async (invoice) => {
    if (!currentCompany?.id || !session?.user?.id) return;
    if (trialLocked) { showNotification(readOnlyCopy(billingNow), "error"); return null; }   // C781
    if (!(await waitForChart())) { showNotification(CHART_NOT_LOADED, "error"); logAudit("booking_blocked_chart_unloaded", "Blocked a booking because the categories had not loaded", null, { vendor: invoice?.vendor, date: invoice?.date }); return null; }   // C461
    if (accountsLoadOk === false || loadFailures.companies) { showNotification(loadFailures.companies ? COMPANY_NOT_LOADED : CHART_NOT_LOADED, "error"); logAudit("booking_blocked_chart_unloaded", loadFailures.companies ? "Blocked a booking because the company's settings did not load" : "Blocked a booking because the categories did not load", null, { vendor: invoice?.vendor, date: invoice?.date }); return null; }   // C416/C457
    // Cutoff enforcement (hybrid): a transaction dated before the cutoff is part of
    // the opening position — reject it and redirect to opening balances. The opening
    // entry itself is exempt. No cutoff set (legacy) → no enforcement (handled by the
    // caller's warn path). Imports that hit this get null → skipped with a notice.
    if (cutoffDate && invoice?.source !== "opening_balance" && isBeforeCutoff(invoice?.date, cutoffDate)) {
      showNotification(PRE_CUTOFF_MESSAGE, "error");
      logAudit("pre_cutoff_booking_blocked", `Blocked booking dated ${invoice?.date} before cutoff ${cutoffDate}`, null, { date: invoice?.date, cutoff: cutoffDate, vendor: invoice?.vendor });
      return null;
    }
    // SIGNED-PERIOD guard (O83 Trap 2): NEVER silently post into a month a reviewer signed off —
    // the attestation would then vouch for numbers that changed. Hold the entry and route to the
    // decision surface. The reopen-and-book path re-invokes with _signedPeriodAck (after revoking
    // the sign-off), so the second pass posts. This is the single chokepoint (§8), so it covers
    // doc upload, bank import, manual, recurring and contract bookings at once.
    const heldPeriod = invoice?._signedPeriodAck ? null : signedPeriodForDate(invoice?.date, signoffs, { source: invoice?.source });
    if (heldPeriod) {
      setPendingSignedPeriodBooking({ invoice, period: heldPeriod });
      logAudit("signed_period_booking_held", `Held a booking dated ${invoice?.date} into signed period ${heldPeriod} — awaiting decision`, null, { date: invoice?.date, period: heldPeriod, vendor: invoice?.vendor });
      return null;
    }
    try {
      const ensureAccount = async (code, name) => {
        if (!code) return null;
        let { data } = await supabase.from("accounts")
          .select("id").eq("company_id", currentCompany.id).eq("code", code).single();
        if (data) return data;
        const acctDef = CHART_OF_ACCOUNTS.find(a => a.code === code);
        const { data: created } = await supabase.from("accounts").insert(
          buildAccountInsert({ companyId: currentCompany.id, code, name: name || acctDef?.name || code, category: acctDef?.category })
        ).select("id").single();
        // O108 finding 4 — SAY SO. This inserts a permanent account on the client's chart with
        // system_role NULL, invisible to every role lookup thereafter. It ran three times on
        // Franklin Ave across attested months and left no trace anywhere. Behaviour unchanged;
        // it is simply no longer silent. (`system_role IS NULL` + a late created_at is the
        // fingerprint — see the standing query in tests/accountMaterialization.test.js.)
        if (created) logAudit("account_materialized", `Added "${name || acctDef?.name || code}" to the categories on the fly — it was not in this company's list`, null, { code, name: name || acctDef?.name || code, in_default_chart: !!acctDef, site: "ensureAccount" });
        return created;
      };

      const isDebit = invoice.debit_credit !== "credit";
      const primaryAcct    = await ensureAccount(invoice.gl_code, invoice.gl_name);
      const secondaryAcct  = await ensureAccount(invoice.secondary_gl_code || rc("accounts_payable"), invoice.secondary_gl_name || rn("accounts_payable"));
      if (!primaryAcct) { console.error("persistJournalEntry: no primary account", invoice.gl_code); return null; }

      const amt = Number(invoice.amount) || 0;
      const memo = invoice.description;
      const entryDate   = invoice.date || todayLocal();
      // Balanced lines (no journal_entry_id — the RPC assigns it atomically).
      let lines = [];

      // SALES-TAX SPLIT (uploaded AR invoices): tax collected is a LIABILITY, not
      // revenue. A revenue invoice carrying `tax_amount` books the 3-line split — Dr A/R
      // (total) / Cr Revenue (subtotal) / Cr Sales Tax Payable (2350) — via the SAME
      // tested builder the Send-Invoice flow uses. (Was: full total lumped into revenue,
      // overstating income + omitting the tax liability — the Riverside shakedown bug.)
      const taxAmt = Number(invoice.tax_amount) || 0;
      if (!isDebit && taxAmt > 0 && glIsRevenue(invoice.gl_code) && secondaryAcct) {
        const arCode = invoice.secondary_gl_code || rc("accounts_receivable");
        const stCode = getAccountByRole("sales_tax_payable")?.code || "2350";
        const subtotal = Math.round((amt - taxAmt) * 100) / 100;
        const built = buildArInvoiceEntry({ subtotal, taxAmount: taxAmt, arCode, revenueCode: invoice.gl_code, salesTaxCode: stCode, date: entryDate, customer: invoice.vendor, invoiceNumber: invoice.invoice_number, memo });
        if (built && built.balanced) {
          const resolved = [];
          for (const l of built.lines) {
            const a = await ensureAccount(l.code, l.code === stCode ? "Sales Tax Payable" : (l.code === arCode ? "Accounts Receivable" : invoice.gl_name));
            if (!a) { resolved.length = 0; break; }
            resolved.push({ account_id: a.id, debit: l.debit, credit: l.credit, memo });
          }
          if (resolved.length === built.lines.length) lines = resolved;
        }
      }

      // ★★ C819 — A BILL SPLIT BETWEEN THE BUSINESS AND THE OWNER (a vendor rule's business share): one entry, three
      // lines — the business share to its category, the rest to Owner's Draw, the whole amount out of the bank or card.
      if (lines.length === 0 && isDebit && secondaryAcct && cleanPct(invoice.business_pct) && glIsExpense(String(invoice.gl_code || ""))) {
        const drawCode = getAccountByRole("owners_draw")?.code;
        const built = drawCode ? buildBusinessSplitEntry({ amount: amt, pct: invoice.business_pct, expenseCode: invoice.gl_code, drawCode, offsetCode: invoice.secondary_gl_code || secondaryAcct.code }) : null;
        if (built && built.balanced) {
          const resolved = [];
          for (const l of built.lines) {
            const a = l.code === String(invoice.gl_code) ? primaryAcct : l.code === String(drawCode) ? await ensureAccount(l.code, "Owner's Draw") : secondaryAcct;
            if (!a) { resolved.length = 0; break; }
            resolved.push({ account_id: a.id, debit: l.debit, credit: l.credit, memo: `${memo || ""}${memo ? " · " : ""}${SPLIT_COPY.memo(cleanPct(invoice.business_pct))}` });
          }
          if (resolved.length === built.lines.length) lines = resolved;
        }
      }

      if (lines.length === 0) {
        if (secondaryAcct) {
          if (isDebit) {
            lines.push({ account_id: primaryAcct.id,   debit: amt, credit: 0,   memo });
            lines.push({ account_id: secondaryAcct.id, debit: 0,   credit: amt, memo });
          } else {
            lines.push({ account_id: primaryAcct.id,   debit: 0,   credit: amt, memo });
            lines.push({ account_id: secondaryAcct.id, debit: amt, credit: 0,   memo });
          }
        } else {
          lines.push({ account_id: primaryAcct.id, debit: isDebit ? amt : 0, credit: isDebit ? 0 : amt, memo });
        }
      }

      const description  = `${invoice.vendor || ""} – ${invoice.description || invoice.vendor || ""}`;
      const source       = normalizeSource(invoice.source);  // satisfy journal_entries_source_check
      const meta = {
        ai_reasoning: invoice.reasoning || null,
        ai_confidence: invoice.confidence ?? null,
        approval_status: invoice.approval_status || null,
        payment_status: invoice.payment_status || null,
        payment_method: invoice.payment_method_used || invoice.payment_method || null,
        // O11: due date = explicit if set, else derived from the invoice's payment terms
        // (Net 30 → date+30, Due on receipt → date). Centralized here so every booking path
        // (upload, AR issue, bills) stores a real due date used by AR/AP aging. Column exists
        // (migration 003) — no migration needed.
        due_date: invoice.due_date || deriveDueDate(entryDate, invoice.payment_terms || invoice.terms) || null,
        // ▶ `tax_amount` AND `original_date` ARE NOT HERE ANY MORE, AND MUST NOT COME BACK.
        // `post_journal_entry` cherry-picks six named scalars out of `p_meta` and silently
        // discards everything else (`O95`), so a key added here is written nowhere and the
        // comment describing it becomes a description of an intention. Both are stamped by
        // the checked update below, after the post. Leaving them here "for clarity" is how
        // this looked correct for as long as the RPC has existed.
      };

      // ── Atomic, balance-validated post (migration 010) ──
      const { data: rpcData, error: rpcErr } = await supabase.rpc("post_journal_entry", {
        p_company_id: currentCompany.id, p_entry_date: entryDate, p_description: description,
        p_source: source, p_created_by: session.user.id, p_lines: lines, p_meta: meta,
      });
      if (!rpcErr) {
        const newId = rpcData?.id || rpcData?.entry?.id || null;
        // ── O95 — THE TAX FIGURE HAS TO BE STAMPED AFTER THE FACT ────────────────
        // `p_meta` above carries `tax_amount`, and `post_journal_entry` cherry-picks six
        // named scalars out of it and discards everything else — so this key has NEVER
        // reached the database, and the comment where it is built ("persisted INDEPENDENT
        // of how it was booked") has been describing an intention.
        //
        // ★★ AND THE COST IS NOT THAT THE CHECK DID NOTHING — IT IS THAT IT DID THE
        // OPPOSITE. `sales_tax_tie` compares "tax the invoices charged" against the
        // Sales-Tax-Payable balance. With the charged figure stuck at 0: correctly-booked
        // tax credits the liability and MISMATCHES, raising an accuracy flag that blocks
        // sign-off on books that are right — while tax mis-booked into revenue leaves both
        // sides at 0, TIES, and the one failure the net exists to catch passes silently.
        //
        // Same follow-up-checked-update shape ·3c used for payroll and depreciation, for
        // the same reason: changing the RPC's contract is its own decision (`O95`).
        const taxAmt2 = Number(invoice.tax_amount) || 0;
        // ── AND THE SECOND `O95` VICTIM ON THIS PATH, WHICH IS A BROKEN PROMISE ──────
        // When an entry is dated into a signed month, one of the three choices is "record
        // it in the current month instead", and the toast says **"the original date is kept
        // on file"**. `rebookedIntoOpenMonth` duly builds `original_date` — onto the invoice
        // object, which `persistJournalEntry` never forwarded into `p_meta`, and which the
        // RPC would have dropped had it done so. **So the date was kept nowhere, and the
        // sentence was a claim about a write that did not happen** (§9).
        const carried = (invoice && invoice.import_metadata) || {};
        const stamp = {
          ...(taxAmt2 > 0 ? { tax_amount: taxAmt2 } : {}),
          ...(carried.original_date ? { original_date: carried.original_date } : {}),
          ...(carried.rebooked_from_signed_period ? { rebooked_from_signed_period: carried.rebooked_from_signed_period } : {}),
          // C755 — a purchase told to the assistant: marked so its bank line and its receipt find it
          ...(carried.told ? { told: carried.told } : {}),
          ...(carried.receipt_to_come ? { receipt_to_come: true } : {}),
        };
        // C478 — the invoice number goes to `reference_number` (a baseline column the RPC
        // never writes). Both duplicate checks read `invoice_number` off the ledger rows,
        // and without this they could only ever match a row booked in the same sitting.
        const refNum = invoice && invoice.invoice_number ? String(invoice.invoice_number).trim().slice(0, 120) : "";
        if (newId && (Object.keys(stamp).length || refNum)) {
          const r = await checkedRowUpdate({
            supabase, table: "journal_entries", id: newId, companyId: currentCompany.id,
            patch: { ...(Object.keys(stamp).length ? { import_metadata: stamp } : {}), ...(refNum ? { reference_number: refNum } : {}) }, label: "entryMetaStamp",
          });
          // ★ A FAILED STAMP FAILS LOUD, NOT SAFE. The entry is correct either way, but the
          // control total then reads 0 against a real liability and blocks sign-off with a
          // mismatch nobody can explain — so say what happened rather than logging it.
          if (!r.ok) {
            logAudit("entry_meta_stamp_failed", `Booked the entry, but couldn't record ${[...Object.keys(stamp), ...(refNum ? ["invoice number"] : [])].join(", ")}`, null, { entry_id: String(newId), fields: Object.keys(stamp), reference_number: refNum || null });
            if (!Object.keys(stamp).length) { return newId; }   // a lost invoice number costs one duplicate check, not a wrong figure — audited, not toasted
            // The sentence names the consequence for THIS entry, so it cannot promise the
            // original date is on file when the write that would have put it there failed.
            showNotification(stamp.original_date
              ? `Saved in the current month — but we couldn't record its original date of ${stamp.original_date}. It's in the activity log, not on the entry.`
              : `Saved — but we couldn't record this invoice's sales tax for the monthly cross-check. Our team may see a sales-tax mismatch that isn't real.`, "error");
          }
        }
        // ── C477 — THE PROJECT IS STAMPED ON THE LINES AFTER THE POST ─────────────
        // `post_journal_entry` inserts (account_id, debit, credit, memo) per line and no
        // `project`, so the manual form's project picker, a supplier rule's project and a
        // recurring charge's project were carried on the in-session row, shown on the By
        // Project report until the next reload, and then read back as "General" — the
        // one writer of `journal_entry_lines.project` was the AI's retag action. Same
        // follow-up shape as the meta stamp above; `078`/`079` allow this column in a
        // signed month, since it moves no money.
        const proj = invoice && invoice.project && String(invoice.project).trim();
        if (newId && proj && proj !== "General") {
          const pr = await stampLineProject(newId, proj);
          if (!pr.ok) logAudit("entry_project_stamp_failed", `Booked the entry, but couldn't file it under ${proj} — it will show under General`, null, { entry_id: String(newId), project: proj, reason: pr.error || null });
        }
        return newId;
      }

      // ★ ONE WRITER, AND IT IS ATOMIC. This used to fall back to two separate inserts —
      //   a header, then its lines — whenever the error TEXT looked like "the function is
      //   missing". That text also matches a transient schema-cache error, so an ordinary
      //   hiccup could route a booking down a path that is not a transaction, does not
      //   check the balance, and returned the entry's id even when its lines were refused.
      //   Migration 010 has been live for months; a failed post is a failed post.
      console.error("post_journal_entry failed:", rpcErr.message);
      showNotification(`Couldn't save the entry — nothing was recorded. ${plainWriteError(rpcErr.message, "Please try again.")}`, "error");
      return null;
    } catch(e) { console.error("persistJournalEntry error:", e); return null; }
  };

  // Post ONE balanced journal entry with N lines (the canonical multi-line write
  // path). Takes a buildJournalEntry() result; resolves each line's code → account
  // id and writes a SINGLE journal_entries row via post_journal_entry. This replaces
  // the per-line expansion (which posted each line as its own 2-line JE and so
  // double-counted multi-line entries — revenue/expense landing on both a primary
  // and an offset leg). Refuses unbalanced entries before hitting the DB.
  // `background: true` means NO HUMAN IS WATCHING. See the signed-period branch below —
  // an automatic poster must never raise an interactive confirmation.
  const persistMultiLineEntry = async (entry, { background = false } = {}) => {
    if (!currentCompany?.id || !session?.user?.id) return null;
    if (trialLocked) { if (!background) showNotification(readOnlyCopy(billingNow), "error"); return null; }   // C781 — a background poster just waits
    if (!(await waitForChart())) { if (!background) showNotification(CHART_NOT_LOADED, "error"); logAudit("booking_blocked_chart_unloaded", "Blocked a booking because the categories had not loaded", null, { date: entry?.date, source: entry?.source }); return null; }   // C461
    if (accountsLoadOk === false || loadFailures.companies) { if (!background) showNotification(loadFailures.companies ? COMPANY_NOT_LOADED : CHART_NOT_LOADED, "error"); logAudit("booking_blocked_chart_unloaded", loadFailures.companies ? "Blocked a booking because the company's settings did not load" : "Blocked a booking because the categories did not load", null, { date: entry?.date, source: entry?.source }); return null; }   // C416/C457
    if (!entry || !entry.balanced) { console.error("persistMultiLineEntry: refusing unbalanced/empty entry", entry); showNotification("Entry doesn't balance — not posted.", "error"); return null; }
    if (cutoffDate && entry.source !== "opening_balance" && isBeforeCutoff(entry.date, cutoffDate)) {
      showNotification(PRE_CUTOFF_MESSAGE, "error");
      logAudit("pre_cutoff_booking_blocked", `Blocked multi-line entry dated ${entry.date} before cutoff ${cutoffDate}`, null, { date: entry.date, cutoff: cutoffDate });
      return null;
    }
    // SIGNED-PERIOD guard (O83 Trap 2) — same as persistJournalEntry; a multi-line entry
    // (deferred-revenue recognition, lease, payroll, sales-tax) dated into a signed month is held.
    const heldPeriodML = entry?._signedPeriodAck ? null : signedPeriodForDate(entry.date, signoffs, { source: entry.source });
    if (heldPeriodML) {
      // ★★ A BACKGROUND POSTER MUST NOT HIJACK AN INTERACTIVE DIALOG. This prompt is
      // written for someone who has JUST dropped a document into a closed month — it asks
      // them to choose. `autoPostDepreciation` runs on every company load with nobody
      // watching, so a depreciation row falling in a signed month would pop a decision
      // about something the user never did, get no answer, leave the row `pending`, and
      // **do it again on the next load, forever**.
      //
      // ★ AND `078` IS WHY THIS MATTERS NOW: the database refuses that insert regardless,
      // so the client-side hold is the only thing standing between a background job and a
      // raw trigger error. Found by the caller sweep `078`'s own rule demands.
      if (background) {
        logAudit("signed_period_booking_skipped", `Skipped an automatic entry dated ${entry.date} — ${heldPeriodML} is signed off`, null, { period: heldPeriodML, date: entry.date, source: entry.source || null });
        return null;
      }
      // ★★ C721 — REFUSED, NOT HELD. Every caller of this poster has work to do AFTER the entry
      // lands — payroll marks the run posted and stamps it, a contract records which month posted,
      // a prepaid or capitalized purchase links its document and builds its schedule. The hold
      // dialog posted the entry later WITHOUT that work: the payroll card kept "Post to Ledger" and
      // a second click booked the whole run again ($10,000 of wages became $20,000); "Post all"
      // on a contract overwrote one held month with the next. Nothing is recorded; the person is
      // told why and what to do, and the source (payroll card, contract, document) is unchanged.
      const label = signedMonthLabel(heldPeriodML) || heldPeriodML;
      showNotification(isReviewer
        ? `${label} is signed off, so this wasn't recorded. Reopen ${label} first (Review → that month → Reopen), or use a date in a month that's still open.`
        : `${label} is signed off, so this wasn't recorded. Our team can reopen it — or use a date in a month that's still open.`, "error");
      logAudit("signed_period_booking_refused", `Refused a multi-line entry dated ${entry.date} — ${heldPeriodML} is signed off`, null, { date: entry.date, period: heldPeriodML, source: entry.source || null });
      return null;
    }
    try {
      const ensureAccount = async (code, name) => {
        if (!code) return null;
        let { data } = await supabase.from("accounts")
          .select("id").eq("company_id", currentCompany.id).eq("code", code).single();
        if (data) return data;
        const acctDef = CHART_OF_ACCOUNTS.find(a => a.code === code);
        const { data: created } = await supabase.from("accounts").insert(
          buildAccountInsert({ companyId: currentCompany.id, code, name: name || acctDef?.name || code, category: acctDef?.category })
        ).select("id").single();
        // O108 finding 4 — SAY SO. This inserts a permanent account on the client's chart with
        // system_role NULL, invisible to every role lookup thereafter. It ran three times on
        // Franklin Ave across attested months and left no trace anywhere. Behaviour unchanged;
        // it is simply no longer silent. (`system_role IS NULL` + a late created_at is the
        // fingerprint — see the standing query in tests/accountMaterialization.test.js.)
        if (created) logAudit("account_materialized", `Added "${name || acctDef?.name || code}" to the categories on the fly — it was not in this company's list`, null, { code, name: name || acctDef?.name || code, in_default_chart: !!acctDef, site: "ensureAccount" });
        return created;
      };
      const resolved = [];
      for (const l of entry.lines) {
        const acct = await ensureAccount(l.code, l.name);
        if (!acct) { console.error("persistMultiLineEntry: no account for code", l.code); showNotification(`Couldn't resolve account ${l.code}`, "error"); return null; }
        resolved.push({ account_id: acct.id, debit: l.debit, credit: l.credit, memo: l.memo || entry.description });
      }
      const entryDate = entry.date || todayLocal();
      const description = entry.description || "";
      const source = normalizeSource(entry.source);
      const { data, error } = await supabase.rpc("post_journal_entry", {
        p_company_id: currentCompany.id, p_entry_date: entryDate, p_description: description,
        p_source: source, p_created_by: session.user.id, p_lines: resolved, p_meta: entry.meta || {},
      });
      if (error) { console.error("post_journal_entry (multi-line) failed:", error.message); showNotification(`Couldn't save the entry — nothing was recorded. ${plainWriteError(error.message, "Please try again.")}`, "error"); return null; }
      const newId = data?.id || data?.entry?.id || null;
      // ── C524 — THE RPC KEEPS SIX SCALARS OF `p_meta` AND DROPS THE REST (O95). This path
      // handed it the whole `entry.meta` and stamped nothing after, so a taxed invoice sent from
      // the app arrived with `import_metadata: null`: after a reload `taxChargedOnInvoices` read
      // $0 against a real Sales Tax Payable balance and `sales_tax_tie` failed HIGH — blocking
      // sign-off after every taxed invoice, on books that were right (C241's inverted guard, on
      // the A/R path; C517's fixture handed the check `tax_amount` directly, the ·3a shape).
      // The same follow-up checked update `persistJournalEntry` uses (C241/C478): the tax figure
      // under the key the control total reads, the entry's kind, and the invoice number into
      // `reference_number` so the flatten reads it back. A lost stamp is audited and said.
      const mp = multiLineMetaPatch(entry.meta);
      if (newId && mp) {
        const { taxAmt, fields, refNum, ...patch } = mp;
        const r = await checkedRowUpdate({
          supabase, table: "journal_entries", id: newId, companyId: currentCompany.id,
          patch, label: "multiLineMetaStamp",
        });
        if (!r.ok) {
          logAudit("entry_meta_stamp_failed", `Booked the entry, but couldn't record ${[...fields, ...(refNum ? ["invoice number"] : [])].join(", ")}`, null, { entry_id: String(newId), fields, reference_number: refNum || null });
          if (taxAmt > 0) showNotification("Recorded — but we couldn't record this invoice's sales tax for the monthly cross-check. Our team may see a sales-tax mismatch that isn't real.", "warning");
        }
      }
      return newId;
    } catch(e) { console.error("persistMultiLineEntry error:", e); return null; }
  };

  // ── OPENING BALANCES (clean-cutoff conversion, #6/#7) ───────────────────────
  // The opening position is ONE balanced JE as of the cutoff (Dr assets / Cr
  // liabilities / plug to Opening Balance Equity), persisted to journal_entries
  // (source='opening_balance') AND the opening_balances table (so it survives
  // refresh). Bank balances flow through the SAME entry (bank-as-source-of-truth).
  const openingPosted = openingBalances.some(b => b.posted);

  // ── "REDO OPENING SETUP" (§12 deferred) ──────────────────────────────────────
  // The cutoff locks once opening balances are posted, which is right — but it left no way
  // back from a starting position set up wrong, and that is a plausible week-one mistake
  // with permanent consequences.
  //
  // ★★★ IT UNLOCKS, IT DOES NOT DELETE. Reversing the opening entry now would leave the
  // books with NO starting position in between — every report in that window wrong in a new
  // way, and permanently so if the person walks away mid-repair. `postOpeningBalances`
  // already supersedes the previous entry when a new one is posted (tested, and hardened
  // today), so the old position stays live and coherent until a better one replaces it.
  const redoOpeningPlan = () => planOpeningRedo({
    openingPosted, cutoffDate, canEdit: !!(isOwner || isAdmin),
    signedPeriodOf: (d) => { const p = signedPeriodForDate(d, signoffs); return p ? (signedMonthLabel(p) || p) : null; },
  });
  const redoOpeningSetup = async () => {
    const plan = redoOpeningPlan();
    if (!plan.ok) { showNotification(plan.message, "error"); return false; }
    // Unlock by clearing the POSTED flag on the opening rows — `openingPosted` is derived
    // from them, and the cutoff guard reads that. The journal entry is untouched.
    const ids = (openingBalances || []).filter(b => b.posted && b.id).map(b => b.id);
    if (ids.length) {
      const r = await checkedIdsUpdate({
        supabase, table: "opening_balances", ids, companyId: currentCompany?.id,
        patch: { posted: false }, label: "redoOpeningSetup",
      });
      if (!r.ok) { showNotification("Couldn't unlock your start date — nothing was changed. Please try again.", "error"); return false; }
    }
    setOpeningBalances(prev => (prev || []).map(b => b.posted ? { ...b, posted: false } : b));
    logAudit("opening_setup_reopened", redoAuditDetail({ cutoffDate }), null, { cutoff: cutoffDate, rows: ids.length });
    showNotification("Start date unlocked — enter your starting balances again when you're ready. The current ones stay in your books until you replace them.");
    return true;
  };

  // ── `companies` IS KEYED BY `id` AND HAS NO `company_id` COLUMN ───────────────
  // `checkedRowUpdate` scopes every write by `company_id`, so it cannot be used here — it
  // would match nothing and fail every save. This is the same contract in the right shape:
  // `.select("id")` makes the affected rows observable, because PostgREST reports NO error
  // for an update that matched none.
  const updateCompanyRow = async (companyId, patch, label) => {
    try {
      const { data, error } = await supabase.from("companies").update(patch).eq("id", companyId).select("id");
      if (error || !data || !data.length) {
        console.error(`[${label}] company update failed:`, error?.message || "no rows updated");
        return false;
      }
      return true;
    } catch (e) {
      console.error(`[${label}] company update failed:`, e?.message || e);
      return false;
    }
  };

  const saveCutoffDate = async (date) => {
    if (!currentCompany?.id) return false;
    if (openingPosted) { showNotification("Cutoff is locked — opening balances are already posted", "error"); return false; }
    setCutoffDate(date || null);
    // ★ THE CUTOFF IS LOAD-BEARING (§12): no transaction may be dated before it, and the
    // whole starting position is one entry AT it. A cutoff that silently failed to save
    // leaves the screen showing one date and every guard enforcing another.
    if (!(await updateCompanyRow(currentCompany.id, { cutoff_date: date || null }, "cutoff"))) {
      setCutoffDate(cutoffDate || null);        // put the old value back on screen
      showNotification("Couldn't save that start date — nothing was changed. Please try again.", "error");
      return false;
    }
    logAudit("cutoff_date_set", `Cutoff (Day One) set to ${date || "—"}`, null, { cutoff: date || null });
    return true;
  };

  // Resolve a GL code to its account_id, creating the account (e.g. OBE 3400) if absent.
  const ensureAccountIdForCode = async (code) => {
    const existing = getAccountByCode(code)?.db_id;
    if (existing) return existing;
    const def = CHART_OF_ACCOUNTS.find(a => a.code === code);
    const { data, error } = await supabase.from("accounts").insert(buildAccountInsert({
      companyId: currentCompany.id, code,
      name: def?.name || (code === OBE_CODE ? "Opening Balance Equity" : code),
      category: def?.category || (code === OBE_CODE ? "Equity" : "Assets"),
    })).select("id").single();
    if (error) { console.warn("[opening] ensureAccount failed:", code, error.message); return null; }
    // O108 finding 4 — the path that materialised 3400 Opening Balance Equity on 2026-07-22.
    logAudit("account_materialized", `Added a category on the fly during starting balances — it was not in this company's list`, null, { code, site: "ensureAccountIdForCode" });
    await reloadAccounts();
    return data?.id || null;
  };

  // Post (or re-post) opening balances. `gridBalancesByCode` = { code: natural balance }
  // for the user-entered accounts; bank-linked cash is overridden from bank balances.
  const postOpeningBalances = (gridBalancesByCode, opts = {}) => moneyMoves.current.run("opening", () => postOpeningBalancesOnce(gridBalancesByCode, opts));
  const postOpeningBalancesOnce = async (gridBalancesByCode, { asOf = null } = {}) => {
    if (!currentCompany?.id || !session?.user?.id) { showNotification("No active company", "error"); return false; }
    // `asOf` (the statement-derived flow) overrides the company cutoff so the write isn't
    // blocked by not-yet-persisted cutoff state; the manual grid passes none and uses cutoffDate.
    const cutoff = asOf || cutoffDate;
    if (!cutoff) { showNotification("Choose the start date for your books first — the first day of your first bank statement works best.", "error"); return false; }   // C708
    // Footgun guard: live, non-opening transactions dated before the cutoff would
    // double-count retained earnings. Hard-block.
    const pre = preCutoffActivity(invoices, cutoff);
    if (pre.length) {
      showNotification(`Can't save starting balances yet — ${pre.length} transaction${pre.length === 1 ? " is" : "s are"} dated before your start date (${fmtDate(cutoff)}). Choose an earlier start date (the first day of your first bank statement), or remove those entries.`, "error");   // C708
      logAudit("opening_balance_blocked_precutoff", `Blocked: ${pre.length} pre-cutoff transactions exist`, null, { cutoff, count: pre.length });
      return false;
    }
    // Bank-as-source-of-truth, but as a FALLBACK only: a bank-linked cash GL code is
    // valued from the bank's recorded balance ONLY when the grid didn't provide one. If
    // the user entered (or the bank pre-fill carried) an opening cash amount, THAT wins —
    // so opening cash can actually be set, including for a brand-new business whose bank
    // `current_balance` hasn't been recorded yet. Avoids both the "locked to 0" dead-end
    // and double-opening the same GL account.
    // C590 — and ONLY on the first save: once a starting position exists, an empty cash field
    // means zero. The bank's balance by then is a later statement's ending balance, and
    // filling day one from it moved opening cash to the end of the month.
    const merged = bankFallbackFor(gridBalancesByCode, bankAccounts, { hasSavedOpening: (openingBalances || []).length > 0 });
    // C341 — the plug account by ROLE (§4). `083` backfilled `opening_balance_equity` on every
    // company precisely so a chart holding it under another number resolves here; the literal
    // is the fallback for a chart that has none, where `ensureAccountIdForCode` materialises it.
    const obeCode = getAccountByRole(OBE_ROLE)?.code || OBE_CODE;
    const { lines } = buildOpeningBalanceEntry(merged, { cutoffDate: cutoff, obeCode, accounts: CHART_OF_ACCOUNTS });
    if (!lines.length) { showNotification("Enter at least one opening balance first", "error"); return false; }

    // Edit = reverse/replace, done FAIL-SAFE (CR-16): POST THE NEW ENTRY FIRST, verify it,
    // and only THEN supersede the prior one. The old delete-first order meant a repost
    // failure left the company with NO opening position (the entire day-one foundation) —
    // a torn ledger from a transient error. Now a failure at any step leaves a VALID opening
    // position (worst case: briefly doubled, which the next successful edit reconciles;
    // never none). Mirrors markBillPaid's post-then-reconcile discipline.
    const cid = currentCompany.id;

    // 1) Resolve account ids and POST the new balanced entry.
    const rpcLines = [];
    for (const l of lines) {
      const aid = await ensureAccountIdForCode(l.code);
      if (!aid) { showNotification(`Couldn't resolve account ${l.code}`, "error"); return false; }  // prior untouched → still valid
      rpcLines.push({ account_id: aid, debit: l.debit, credit: l.credit, memo: "Opening balance" });
    }
    const { data: rpcData, error } = await supabase.rpc("post_journal_entry", {
      p_company_id: cid, p_entry_date: cutoff, p_description: `Opening balances as of ${cutoff}`,
      p_source: "opening_balance", p_created_by: session.user.id, p_lines: rpcLines, p_meta: {},
    });
    if (error) { showNotification(`Couldn't record your starting balances — nothing was changed. ${plainWriteError(error.message, "Please try again.")}`, "error"); return false; }
    const jeId = rpcData?.id || rpcData?.entry?.id || null;

    // 2) VERIFY the new entry actually committed before we touch the old one.
    if (!jeId) {
      try { Sentry.captureMessage("opening_post_no_id", { level: "error", tags: { kind: "opening_post_no_id" }, extra: { company_id: String(cid), cutoff } }); } catch {}
      showNotification("Couldn't confirm the opening entry saved — your previous opening balances are unchanged. Please try again.", "error");
      return false;   // prior opening entry NOT superseded → the company still has its old position
    }

    // 3) Write opening_balances rows for the NEW entry (natural balance, linked to the JE).
    let openingRowsSaved = true;
    let openingRowsRefused = false;   // C835 — refused by the database's permissions: pressing Save again cannot help
    try {
      const rows = [];
      for (const [code, val] of Object.entries(merged)) {
        const bal = Math.round((Number(val) || 0) * 100) / 100;
        if (bal === 0) continue;
        const aid = await ensureAccountIdForCode(code);
        if (aid) rows.push({ company_id: cid, account_id: aid, balance: bal, as_of_date: cutoff, journal_entry_id: jeId, posted: true });
      }
      const obe = lines.find(l => l.code === obeCode);
      if (obe) { const aid = await ensureAccountIdForCode(obeCode); if (aid) rows.push({ company_id: cid, account_id: aid, balance: (obe.credit || 0) - (obe.debit || 0), as_of_date: cutoff, journal_entry_id: jeId, posted: true }); }
      // C590 — UPSERT, AND READ THE ANSWER. The table allows one row per account
      // (`opening_balances_company_id_account_id_key`), so on any EDIT a plain insert was
      // refused whole — unread — and step 4 then deleted the old rows: the entry was right,
      // no row said "posted", the start date unlocked and this screen came back empty.
      if (rows.length) {
        let { data: wrote, error: rowsErr } = await supabase.from("opening_balances").upsert(rows, { onConflict: "company_id,account_id" }).select("id");
        // The repo cannot say whether that constraint is still live. Without it an upsert is
        // refused ("no unique constraint matching") and a plain insert is exactly right.
        if (rowsErr && /no unique or exclusion constraint/i.test(rowsErr.message || "")) {
          ({ data: wrote, error: rowsErr } = await supabase.from("opening_balances").insert(rows).select("id"));
        }
        if (rowsErr || !(wrote || []).length) throw new Error(rowsErr?.message || "no rows written");
      }
    } catch (e) {
      console.error("[opening] rows upsert:", e?.message || e);
      openingRowsSaved = false;
      logAudit("opening_rows_save_failed", "Starting balances were recorded in the books, but this screen's copy of them could not be saved", null, { je: String(jeId), error: String(e?.message || e).slice(0, 200) });
      openingRowsRefused = /row-level security|permission denied/i.test(String(e?.message || ""));
    }

    // 4) NOW supersede the OLD opening entry(ies) — everything except the one just posted.
    // A failure here leaves the new position live (never none); log loudly for cleanup.
    try {
      const { data: priorJEs } = await supabase.from("journal_entries").select("id")
        .eq("company_id", cid).eq("source", "opening_balance").is("deleted_at", null).eq("status", "posted").neq("id", jeId);
      // ★ A FAILURE HERE LEAVES **TWO** OPENING ENTRIES — the whole starting position
      // counted twice. Silent was the wrong default for the one write in the product whose
      // failure doubles the balance sheet.
      for (const je of (priorJEs || [])) {
        const r = await checkedRowUpdate({
          supabase, table: "journal_entries", id: je.id, companyId: cid,
          patch: { deleted_at: new Date().toISOString(), deleted_by: session.user.id }, label: "supersedePriorOpening",
        });
        if (!r.ok) {
          logAudit("opening_supersede_failed", `Couldn't retire the previous opening entry — your starting balances may now be counted twice`, null, { entry_id: String(je.id) });
          showNotification("Saved the new opening balances, but couldn't remove the previous ones — please let us know before relying on these figures.", "error");
        }
      }
      // Only once the new rows are in: deleting the old ones after a failed save would leave
      // NO row saying a starting position exists (the lock, and this screen, read them).
      if (openingRowsSaved) {
        await supabase.from("opening_balances").delete().eq("company_id", cid).neq("journal_entry_id", jeId);
        await supabase.from("opening_balances").delete().eq("company_id", cid).is("journal_entry_id", null);  // legacy rows w/o a JE link
      }
    } catch (e) {
      console.warn("[opening] supersede prior failed:", e?.message || e);
      try { Sentry.captureException(e, { tags: { kind: "opening_supersede_failure" }, extra: { company_id: String(cid), new_je: String(jeId) } }); } catch {}
      logAudit("opening_supersede_failure", `New opening entry ${jeId} posted, but couldn't remove the prior one — opening position may be doubled until re-saved`, null, { cutoff, je: String(jeId) });
    }

    logAudit("opening_balances_posted", `Opening balances posted as of ${cutoff} (${lines.length} lines)`, null, { cutoff, je: jeId ? String(jeId) : null });
    try { await loadAllData(); } catch {}
    setOpeningBalBalances({});   // the grid goes back to showing the record, not what was typed
    if (!openingRowsSaved && openingRowsRefused) { showNotification("Your starting balance is in your books, but this sign-in isn't allowed to save this company's starting-balances record, so this screen may still look unfinished. The company's owner can press Save to finish it.", "error"); return true; }
    if (!openingRowsSaved) { showNotification("Your starting balances are saved in your books, but this screen couldn't update its own copy — the figures shown here may be the previous ones. Press Save again in a moment.", "error"); return true; }
    showNotification(`Opening balances posted as of ${cutoff} ✓`);
    return true;
  };

  // O83 — CONFIRM the statement-derived opening balance (client confirmed the proposal).
  // Books it through the SAME canonical, verified-write path (postOpeningBalances →
  // post_journal_entry, source 'opening_balance', + opening_balances rows). `override` lets
  // the confirm UI adjust the amount. HARD double-booking guard: refuse if an opening already
  // exists for the account (or any opening is posted). Sets the cutoff to the period start.
  const confirmOpeningFromStatement = (override = {}) => moneyMoves.current.run("opening", () => confirmOpeningFromStatementOnce(override));
  const confirmOpeningFromStatementOnce = async (override = {}) => {
    const p = { ...(pendingOpeningProposal || {}), ...override };
    if (p.openingBalance == null || !p.accountCode || !p.periodStart) { showNotification("Nothing to confirm.", "error"); return false; }
    const obRow = (openingBalances || []).find(b => String(b.account_code) === String(p.accountCode) && b.posted);
    if (obRow || openingPosted) { showNotification("An opening balance is already recorded — not adding a second.", "error"); setPendingOpeningProposal(null); return false; }
    // Set the company cutoff (Day One) to the statement period start if not already set.
    // C708 — the statement's first day IS the start date: set it, or move one chosen earlier by
    // hand (still editable — nothing posted yet), so the statement's own lines aren't refused as
    // "before your start date"
    if (!cutoffDate || String(cutoffDate) !== String(p.periodStart)) { const okc = await saveCutoffDate(p.periodStart); if (!okc) return false; }
    // ★★ C834 — the UN-GUARDED body: this already holds the "opening" lock, and `postOpeningBalances`
    // asks for the same lock, so it was refused as a double-click and returned false with no message.
    // The start date was saved and the balance never was (EazyRepair, 2026-12-05: "Yes, start from
    // $3,005.93" did nothing, cutoff set, no opening entry). A nested guarded call is never right.
    const ok = await postOpeningBalancesOnce({ [p.accountCode]: Number(p.openingBalance) }, { asOf: p.periodStart });
    if (ok) {
      logAudit("opening_balance_from_statement", `Confirmed opening balance ${fmtSignedMoney(p.openingBalance)} for ${p.accountName || p.accountCode} as of ${p.periodStart} (from bank statement)`, null, { accountCode: p.accountCode, periodStart: p.periodStart, amount: Number(p.openingBalance) });
      // O83 — mark the account ADOPTED: write the statement's ENDING balance to the matched
      // account's current_balance (the period's reconciliation target, CLAUDE.md §12). This
      // clears the pristine-seed classification (isPlaceholderBank) so the "Add your bank
      // account" checklist step ticks. Guards: only the MATCHED account; NEVER overwrite a
      // non-zero balance the user already typed (a mismatch there is a discrepancy to review).
      const acct = (bankAccounts || []).find(b => (p.accountId && String(b.id) === String(p.accountId)) || String(b.gl_code) === String(p.accountCode));
      if (acct) {
        const decision = resolveAdoptedBalance({ existingBalance: acct.current_balance, endingBalance: p.endingBalance });
        if (decision.action === "set") {
          try {
            const r = await checkedRowUpdate({
              supabase, table: "bank_accounts", id: acct.id, companyId: currentCompany.id,
              patch: { current_balance: decision.value }, label: "bankBalanceFromStatement",
            });
            // The screen follows the database: painting first would show a balance the bank
            // record does not hold, and the next load would quietly revert it.
            if (!r.ok) { showNotification("Couldn't save that account's balance — please try again.", "error"); return; }
            setBankAccounts(prev => prev.map(b => b.id === acct.id ? { ...b, current_balance: decision.value } : b));
            logAudit("bank_balance_from_statement", `Set ${acct.name || p.accountName} balance to ${fmtSignedMoney(decision.value)} (statement ending balance) on opening confirm`, null, { accountId: acct.id, balance: decision.value });
          } catch (e) { console.warn("[bank_accounts] current_balance update failed:", e?.message || e); }
        } else if (decision.action === "mismatch") {
          // User already typed a DIFFERENT non-zero balance → LEAVE it; surface the difference
          // (a reconciliation question), never a silent auto-adjust.
          logAudit("bank_balance_statement_mismatch", `Kept existing ${acct.name || p.accountName} balance ${fmtSignedMoney(decision.value)}; statement ending is ${fmtSignedMoney(decision.ending)} (off by ${fmtSignedMoney(decision.diff)}) — not overwritten`, null, { accountId: acct.id, existing: decision.value, ending: decision.ending });
          showNotification(`Kept your ${acct.name || "account"} balance (${fmtSignedMoney(decision.value)}); the statement ends at ${fmtSignedMoney(decision.ending)} — worth a look.`, "info");
        }
      }
      setPendingOpeningProposal(null);
    }
    return ok;
  };
  const dismissOpeningProposal = () => setPendingOpeningProposal(null);
  const dismissOpeningDiscrepancy = () => setOpeningDiscrepancyFlag(null);

  // ── CLIENT AI PROFILE (adaptive learning) ──────────────────────────────────
  // A per-company business profile the AI grows over time (table: client_ai_profile).
  // Held in a ref (read into the system prompt on each chat) and persisted with a
  // short debounce so a burst of bookings is one write. All calls are defensive.
  const clientProfileRef = useRef(emptyProfile());
  const profilePersistTimer = useRef(null);
  // Fold a confirmed booking (auto-booked at high confidence OR user-confirmed via
  // the clarification flow / manual entry) into the learned profile. Reversals and
  // entries without a vendor+GL are ignored.
  const recordBookingLearning = (invoice) => {
    try {
      if (!invoice || !invoice.vendor || !invoice.gl_code || invoice.source === "reversal") return;
      // ★ C613 — ONE COMPANY'S LEARNING NEVER LANDS IN ANOTHER'S PROFILE. The profile lives in a
      // ref shared across company switches; a booking that finished after a switch taught the
      // NEW company's profile the OLD company's vendor and saved the result under the old id,
      // and the delayed save read the ref when it fired — a switch inside that 1.5s saved one
      // company's whole profile as the other's. Learn only while still on the company, and save
      // the snapshot taken now, to that company, only if still on it.
      const cid = currentCompany?.id;
      if (!stillOn(cid)) return;
      clientProfileRef.current = learnFromBooking(clientProfileRef.current, invoice);
      const snapshot = clientProfileRef.current;
      if (profilePersistTimer.current) clearTimeout(profilePersistTimer.current);
      profilePersistTimer.current = setTimeout(() => {
        if (stillOn(cid)) persistClientProfile(supabase, cid, snapshot);
      }, 1500);
    } catch { /* learning is best-effort — never block a booking */ }
  };

  // ── RECURRING EXPENSE DETECTION ─────────────────────────────────────────────
  // After bookings settle, look for vendors that look like undeclared monthly
  // recurring charges and surface them as Home-page suggestions. Lightweight:
  // runs on the already-loaded invoices, debounced 3s after the last booking.
  const [recurringSuggestions, setRecurringSuggestions] = useState([]);
  const recurringRef = useRef([]);
  useEffect(() => { recurringRef.current = recurring; }, [recurring]);
  const dismissedRecurringRef = useRef(new Set());  // vendorKeys the user said no to
  const recurringScanTimer = useRef(null);
  const runRecurringScan = () => {
    try {
      // C389 — the declined set is read back from this device before every scan, so a
      // reload does not turn "No thanks" back into a question.
      const stored = readDeclinedRecurring(typeof localStorage !== "undefined" ? localStorage : null, currentCompany?.id);
      for (const k of stored) dismissedRecurringRef.current.add(k);
      const declined = dismissedRecurringRef.current;
      const found = detectRecurringPatterns(invoicesRef.current, recurringRef.current)
        .filter(s => !declined.has(s.vendorKey));
      setRecurringSuggestions(found);
    } catch { /* best-effort */ }
  };
  const scheduleRecurringScan = () => {
    if (recurringScanTimer.current) clearTimeout(recurringScanTimer.current);
    recurringScanTimer.current = setTimeout(() => { runRecurringScan(); runAnomalyScan(); }, 3000);
  };
  // "Yes, set it up" → create the recurring entry + feed the pattern back into the profile.
  // ★ C362 — THE THIRD "ADD A RECURRING RULE" THAT NEVER WROTE ONE. The chat's add_recurring
  // has persisted since C112, the Recurring screen's "+ Add" since C360, and this card on Home
  // — "Yes, set it up" — was a `setRecurring` with a ✓. After a reload the rule was gone, the
  // scan found the same pattern, the card came back, and each "yes" appended one more custom
  // rule to the client profile. One writer now (`persistChatRecurring`, verified insert); a
  // refused write keeps the card and says so.
  const acceptRecurringSuggestion = (s) => moneyMoves.current.run(`recurring-suggestion:${s?.vendorKey}`, () => acceptRecurringSuggestionOnce(s));
  const acceptRecurringSuggestionOnce = async (s) => {
    if (!s) return;
    const res = await persistChatRecurring({
      name: s.vendor, vendor: s.vendor, amount: s.avgAmount, gl_code: s.gl_code, gl_name: s.gl_name,
      // C612 — the NEXT occurrence after the last one already in the books. It was today, so a
      // suggestion accepted on the 20th for a vendor booked on the 3rd was "due" at once for a
      // month already recorded, and "Post now" booked that month twice.
      frequency: "monthly", next_date: (s.lastDate && nextRecurringDate(s.lastDate, "monthly")) || todayLocal(), project: "General",
    });
    if (!res?.ok) {
      showNotification(`We couldn't set up ${s.vendor} as a recurring charge — nothing was created. ${plainWriteError(res?.error, "")}`.trim(), "error");
      return false;   // C796 — the stack brings the card back
    }
    logAudit("recurring_created", `Recurring set up from detected pattern: ${s.vendor} ~$${s.avgAmount}/mo → ${s.gl_name || s.gl_code}`, null, { vendor: s.vendor, amount: s.avgAmount, gl_code: s.gl_code, gl_name: s.gl_name, frequency: "monthly" });
    try {
      clientProfileRef.current = addCustomRule(clientProfileRef.current, `Recurring pattern detected: ${s.vendor} ~${fmtApprox(s.avgAmount)}/mo → ${s.gl_name || s.gl_code}`);
      persistClientProfile(supabase, currentCompany?.id, clientProfileRef.current);
    } catch {}
    dismissedRecurringRef.current.add(s.vendorKey);
    setRecurringSuggestions(prev => prev.filter(x => x.vendorKey !== s.vendorKey));
    showNotification(`Recurring set up: ${s.vendor} ~${fmtApprox(s.avgAmount)}/mo ✓`);
    return true;
  };
  // "No thanks" → never suggest this vendor again. "Remind me later" → just hide for now.
  const dismissRecurringSuggestion = (s, remindLater = false) => {
    if (!s) return;
    if (!remindLater) {
      dismissedRecurringRef.current.add(s.vendorKey);
      writeDeclinedRecurring(typeof localStorage !== "undefined" ? localStorage : null, currentCompany?.id, dismissedRecurringRef.current);   // C389
    }
    setRecurringSuggestions(prev => prev.filter(x => x.vendorKey !== s.vendorKey));
  };

  // ── BANK ACCOUNTS (persist incl. current_balance, migration 026) ────────────
  // C331 — a `cashFromBanks` helper (Σ bank_accounts.current_balance) was exposed on the
  // context and read by NOTHING. Removed rather than left: it computed exactly the figure
  // §12 says must never be shown as cash on hand (the bank's number is the reconciliation
  // TARGET; cash is GL-derived, `glCash`), so the next person reaching for a cash total
  // would have found a wired-looking function that produces the wrong one.
  // Upsert every bank account row (name/type/GL/institution/balance) and refresh the
  // dashboard cash balance from the sum. New rows (local numeric id) are inserted;
  // existing rows (uuid id) are updated. Best-effort and defensive.
  // ★ C611 — ONE SAVE AT A TIME, AND A NEW ACCOUNT'S ROW IS REMEMBERED THE MOMENT IT EXISTS.
  // Leaving the balance field saves (onBlur) and clicking Save saves again — two calls at once,
  // both holding a list in which the new account had no database id yet, so both INSERTED it:
  // every account added that way appeared twice after a reload. Serializing alone would not do
  // it (the second call's list is still the old one), so the inserted id is recorded by the
  // account's local id and every later save updates that row.
  const bankDbIdsRef = useRef(new Map());
  const bankSaveChainRef = useRef(Promise.resolve());
  const persistBankAccounts = (accts) => {
    const run = bankSaveChainRef.current.then(() => persistBankAccountsOnce(accts), () => persistBankAccountsOnce(accts));
    bankSaveChainRef.current = run.catch(() => {});
    return run;
  };
  const persistBankAccountsOnce = async (accts) => {
    const list = accts || bankAccounts;
    if (!currentCompany?.id) return { ok: false, failed: [] };
    const failed = [];
    for (let a of list) {
      if (!String(a.name || "").trim()) continue; // skip empty placeholder rows
      // C713 — a NEW account (not saved yet) that would share another's category gets its own
      let ownId = null;
      if (!bankDbIdsRef.current.get(String(a.id)) && !(typeof a.id === "string" && a.id.includes("-"))) {
        const own = await giveBankAccountOwnCategory(a);
        if (own && own.id) { ownId = own.id; a = { ...a, gl_code: own.code }; const keep = a; setBankAccounts(prev => prev.map(b => b.id === keep.id ? { ...b, gl_code: keep.gl_code } : b)); }
      }
      const glId = ownId || a._glId || getAccountByCode(a.gl_code)?.db_id || getAccountByRole("cash")?.db_id || null;   // C713 — a just-made category's id (the chart reloads after)
      const row = {
        company_id: currentCompany.id, name: a.name, type: a.type || "checking",
        gl_account_id: glId, institution: a.institution || null, last4: a.last4 || null,
        current_balance: Number(a.current_balance) || 0, active: true,
      };
      const knownId = bankDbIdsRef.current.get(String(a.id));
      const rowId = knownId || a.id;
      const isUuid = typeof rowId === "string" && rowId.includes("-");
      try {
        if (isUuid) {
          // ★ CHECKED. This was a bare `.update()` in a console.warn catch, and PostgREST
          // reports NO error for an update that matched nothing — so a save that silently
          // did nothing was indistinguishable from one that worked. What is being saved is
          // the USER'S OWN TYPING (the account name, the bank, the last four digits, the
          // balance), which is the worst thing to lose quietly: they have no reason to
          // suspect it and no way to notice until the value is simply gone.
          const r = await checkedRowUpdate({
            supabase, table: "bank_accounts", id: rowId, companyId: currentCompany.id,
            patch: row, label: "persistBankAccounts",
          });
          if (!r.ok) failed.push(a.name);
        } else {
          const { data, error } = await supabase.from("bank_accounts").insert(row).select("id").single();
          if (error || !data?.id) failed.push(a.name);
          else {
            bankDbIdsRef.current.set(String(a.id), data.id);
            setBankAccounts(prev => prev.map(x => x.id === a.id ? { ...x, id: data.id } : x));
          }
        }
      } catch (e) {
        failed.push(a.name);
        console.warn("[bank_accounts] persist failed:", e?.message || e);
      }
    }
    // §9 — say what actually happened, and name the accounts so the person knows which of
    // their edits did not survive rather than being told "something went wrong".
    if (failed.length) {
      showNotification(
        `We couldn't save ${failed.length === 1 ? failed[0] : `${failed.length} of your accounts`} — your changes are still on screen but haven't been stored. Try again.`,
        "error",
      );
      logAudit("bank_account_save_failed", `Could not save: ${failed.join(", ")}`, null, { accounts: failed });
    }
    return { ok: failed.length === 0, failed };
  };

  // Create ONE bank-account source inline (O63) — used by the import account-picker so
  // a user with a card statement but no card source set up doesn't dead-end at Settings.
  // The offset GL follows the type (credit_card → 2200, bank → 1000, loan → 2500) via the
  // shared role-resolved nudge. Inserts immediately, returns the new account (with its
  // real DB id) so the caller can auto-select it and import right away.
  const createBankAccountInline = async ({ name, type = "checking", institution = "", last4 = "" }) => {
    if (!currentCompany?.id) { showNotification("No active company.", "error"); return null; }
    const cleanName = String(name || "").trim();
    if (!cleanName) { showNotification("Give the account a name first.", "error"); return null; }
    let glCode = glCodeForAccountType(type, role => getAccountByRole(role)?.code);
    let glId = getAccountByCode(glCode)?.db_id || getAccountByRole("cash")?.db_id || null;
    // C713 — a second card / bank account gets its own category, not the first one's
    const own = await giveBankAccountOwnCategory({ id: "new", name: cleanName, type, gl_code: glCode });
    if (own === null) return null;
    if (own.id) { glCode = own.code; glId = own.id; }
    const row = {
      company_id: currentCompany.id, name: cleanName, type,
      gl_account_id: glId, institution: institution || null, last4: last4 || null,
      current_balance: 0, active: true,
    };
    try {
      const { data, error } = await supabase.from("bank_accounts").insert(row).select("id").single();
      if (error || !data?.id) { showNotification("Couldn't create the account — please try again.", "error"); return null; }
      const acct = { id: data.id, name: cleanName, type, gl_code: glCode, institution: institution || "", last4: last4 || "", current_balance: 0 };
      setBankAccounts(prev => [...prev, acct]);
      logAudit("bank_account_created", `Inline-created ${type.replace("_"," ")} account "${cleanName}" (offset GL ${glCode}) during bank import`);
      return acct;
    } catch (e) {
      console.warn("[bank_accounts] inline create failed:", e?.message || e);
      showNotification("Couldn't create the account — please try again.", "error");
      return null;
    }
  };

  // ── ANOMALY DETECTION → PERSISTED RECORDS (Item 32 / O83) ────────────────────
  // Detection (runAnomalyDetection) is a pure function of the ledger; results are now
  // RECONCILED against the `anomalies` table (migration 056) by stable fingerprint, so
  // anomalies persist, dedup, AUTO-RESOLVE when their condition disappears (clearing is
  // an event, not amnesia — the O83 fix), and feed the trust layer (owner panel + sign-off
  // gate + Review). localStorage dismissals are retired (device-local; unmigratable).
  //   anomalyRows — open + dismissed + ATTESTED rows: the reconcile source + the
  //     re-insert-suppression set. Attested rows (C198·3b f1) carry status 'resolved'
  //     but MUST be loaded — they are what stops the next scan re-opening every note a
  //     sign-off just retired, and what a revoke matches on to give them back.
  //     `anomalies` (derived) — the OPEN rows in view shape.
  const [anomalyRows, setAnomalyRows] = useState([]);
  const anomalyRowsRef = useRef([]);
  const anomaliesLoadedRef = useRef(false);
  // C418 — did the anomaly read RUN? `[]` from a failed read and `[]` from a clean company are
  // the same value; the trust header must not say "nothing needs your attention" over the first.
  const [anomaliesLoadOk, setAnomaliesLoadOk] = useState(true);
  const anomaliesLoadOkRef = useRef(true); anomaliesLoadOkRef.current = anomaliesLoadOk;   // C725 — read by the notification sweep
  const anomalyScanBusyRef = useRef(false);
  const applyAnomalyRows = (rows) => { const r = Array.isArray(rows) ? rows : []; anomalyRowsRef.current = r; setAnomalyRows(r); };
  const anomalies = useMemo(
    () => (anomalyRows || []).filter(r => r.status === "open")
      .map(r => ({ ...r, description: r.detail, invoice_ids: Array.isArray(r.entity_refs) ? r.entity_refs : [] })),
    [anomalyRows]
  );
  const openHighAnomalyCount = useMemo(() => anomalies.filter(a => a.severity === "high").length, [anomalies]);

  const loadAnomalies = async (companyId) => {
    const cid = companyId || currentCompany?.id;
    if (!cid) return;
    try {
      // C569 — dismissed rows accumulate forever, and they are what stops a dismissed
      // finding re-firing; past 1,000 the oldest dismissals silently stopped loading.
      const { data, error } = await readAllRows(() => supabase.from("anomalies").select("*")
        .eq("company_id", cid)
        .or(`status.eq.open,status.eq.dismissed,resolution.eq.${ANOMALY_RESOLUTION.ATTESTED}`)
        .order("created_at", { ascending: false }).order("id"));
      if (!stillOn(cid)) return;   // C413 — a late result for a company we have left
      if (error) { console.warn("[anomalies] load failed:", error.message); setAnomaliesLoadOk(false); return; }   // C418
      if (Array.isArray(data)) { applyAnomalyRows(data); anomaliesLoadedRef.current = true; setAnomaliesLoadOk(true); }
    } catch (e) { console.warn("[anomalies] load error:", e?.message || e); if (stillOn(cid)) setAnomaliesLoadOk(false); }
  };

  // Reconcile the freshly-detected set against the table: INSERT new open rows, AUTO-RESOLVE
  // open rows whose condition vanished. One read (in-memory rows) + batched writes; writes
  // ONLY fire on a real delta, so steady-state scans (every ledger change) are free.
  const runAnomalyScan = async () => {
    const cid = currentCompany?.id;
    if (!cid || !anomaliesLoadedRef.current || anomalyScanBusyRef.current) return;
    anomalyScanBusyRef.current = true;
    try {
      // C195(3) — PATTERN SUPPRESSION: a duplicate the reviewer already dismissed for the same
      // vendor+amount within 60 days is downgraded to 'low' (LOW never blocks sign-off — the gate
      // counts HIGH-in-period only), so a legitimately recurring charge stops re-alarming monthly.
      const detected = applyPatternSuppression(
        // C332 — the A/P code lets the flat-fee count rule tell an open bill from a charge by
        // its OFFSET leg (§9); without it that rule stays silent rather than guessing.
        // C474 — the contacts carry the amount bands a person declared per supplier.
        runAnomalyDetection(invoicesRef.current, recurringRef.current, new Date(), { apCode: rc("accounts_payable") || null, contacts: contactsRef.current || [] }),
        anomalyRowsRef.current
      );
      const { toInsert, toResolve } = reconcileAnomalies({ detected, rows: anomalyRowsRef.current });
      if (!toInsert.length && !toResolve.length) return;   // no delta → no writes
      let inserted = [];
      if (toInsert.length) {
        // ★ REFS ARE RESOLVED TO THEIR DURABLE ID BEFORE THEY ARE STORED. Detection ran on
        // whatever is in memory, which right after a booking is an in-session float; a
        // pointer that only works this session is not a pointer.
        const { data, error } = await supabase.from("anomalies")
          .insert(toInsert.map(d => anomalyInsertRow(cid, {
            ...d, invoice_ids: durableRefs(d.invoice_ids, invoicesRef.current),
          }))).select();
        if (error) { if (!/duplicate|unique|23505/i.test(error.message || "")) console.warn("[anomaly] insert:", error.message); }
        else if (Array.isArray(data)) inserted = data;
      }
      if (toResolve.length) {
        const ids = toResolve.map(r => r.id).filter(Boolean);
        if (ids.length) await supabase.from("anomalies").update({ status: "resolved", resolution: "auto", resolved_at: new Date().toISOString() }).in("id", ids).eq("company_id", cid);
        logAudit("anomaly_auto_resolved", `${ids.length} anomaly ${ids.length === 1 ? "condition" : "conditions"} cleared`, null, { fingerprints: toResolve.map(r => r.fingerprint) });
      }
      await loadAnomalies(cid);
      // Bell agrees with the table: alert on the newest new HIGH; clear stale anomaly
      // notifications once no open HIGH remains.
      const newHigh = inserted.find(r => r.severity === "high");
      if (newHigh) {
        const txn = (newHigh.entity_refs || [])[0];
        createNotification({ type: "anomaly", title: newHigh.title, description: newHigh.detail, link_view: txn != null ? `txn:${txn}` : "home" });
      }
      if (!anomalyRowsRef.current.some(a => a.status === "open" && a.severity === "high")) {
        try { await supabase.from("notifications").update({ dismissed: true }).eq("company_id", cid).eq("type", "anomaly").eq("dismissed", false); } catch { /* best-effort */ }
      }
    } catch (e) { console.warn("[anomaly] scan failed:", e?.message || e); }
    finally { anomalyScanBusyRef.current = false; }
  };

  // Human dismissal — the ONLY human verb (resolve is auto-only). Requires a reason,
  // persisted + durable across sessions/devices; the fingerprint is then suppressed from
  // re-insertion. PERMANENTLY reviewer-gated in the UI (not interim): dismissing is a
  // judgment that a flagged condition is ACCEPTABLE — a review act — so a client dismissing
  // their own anomalies would be self-attestation one anomaly at a time (the O83 separation-
  // of-duties line). The owner sees anomalies honestly in their trust panel but can't clear
  // them. Verified write (reload after).
  const dismissAnomaly = async (id, reason, evidenceDocIds = []) => {
    const cid = currentCompany?.id;
    const trimmed = String(reason || "").trim();
    if (!trimmed) return { ok: false, error: "a reason is required to dismiss an anomaly" };
    if (!cid || !id) return { ok: false, error: "missing company/anomaly" };
    // Evidence is OPTIONAL and stays optional (see `anomalyNotes.js`) — a hard requirement
    // produces attachments chosen for being nearest, which is worse than none because it
    // looks like support. Normalised to strings so the jsonb column holds one shape.
    const docIds = (Array.isArray(evidenceDocIds) ? evidenceDocIds : []).map(String).filter(Boolean);
    try {
      const { data: dismissed, error } = await supabase.from("anomalies")
        .update({ status: "dismissed", dismissed_reason: trimmed, resolution: "dismissed", evidence_doc_ids: docIds, resolved_at: new Date().toISOString(), resolved_by: session?.user?.id || null })
        .eq("id", id).eq("company_id", cid).select("id");
      // ★ THE DATABASE NOW HAS AN OPINION ABOUT THIS (`080`): a dismissal requires a
      // reviewer and a reason. A non-reviewer's attempt comes back as an RLS refusal, and
      // it is said in plain language rather than shown as a policy error — the UI already
      // hides the button, so anyone reaching this is coming from somewhere else.
      if (error || !dismissed || !dismissed.length) {
        // ★ ZERO ROWS IS A REFUSAL TOO. `080`'s policy filters a non-reviewer's dismissal
        // out with `USING`, which yields no error and no rows — so without this, the card
        // would say "dismissed", vanish from the screen, and be back on the next load.
        const denied = !error || /row-level security|violates row-level|policy/i.test(error.message || "");
        return { ok: false, error: denied ? "Only our team can dismiss a flag." : error.message };
      }
      logAudit("anomaly_dismissed", `Anomaly dismissed: ${trimmed}${docIds.length ? ` (${docIds.length} document${docIds.length === 1 ? "" : "s"} attached)` : ""}`, null, { anomaly_id: id, reason: trimmed, evidence_doc_ids: docIds });
      await loadAnomalies(cid);
      return { ok: true };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };

  // ── THE OWNER'S HALF OF THE CARD — context WITHOUT a clear verb ───────────────
  // The owner usually knows why a flagged charge is fine and had no way to say so; the
  // card's only verb is one they are permanently not allowed to use. A comment never
  // touches `status`, which is exactly what keeps the separation intact: they inform the
  // judgement, the reviewer makes it. Append-only in the database (`080` grants SELECT and
  // INSERT and nothing else) — an editable comment is not evidence of anything.
  const [anomalyComments, setAnomalyComments] = useState([]);
  // C388 — which tax deadlines this company has marked filed (tax_settings.filed_deadlines,
  // current tax year). Read once at load so Home's list and the bell can skip a deadline the
  // person already dealt with; TaxView writes the row and pushes the new map here.
  const [filedDeadlines, setFiledDeadlinesState] = useState({});
  // C409 — which secondary tables failed to load for this company (`{ table: message }`), so a
  // records screen can say "we couldn't check" instead of "there are none".
  const [loadFailures, setLoadFailures] = useState({});
  const filedDeadlinesRef = useRef({});
  // C559 — the bell reads deadlines from a callback that outlives renders (hence the refs here),
  // so the legal form it filters by is mirrored the same way, every render.
  const legalFormRef = useRef("");
  legalFormRef.current = companySettings.legalForm || "";
  // ★ C693 — last year's settings too: tax answers carry forward (taxProfileFrom), and January's
  // reminder for last year's 4th quarter is sized with last year's answers (profileForYear).
  const [filedDeadlinesPrev, setFiledDeadlinesPrev] = useState({});
  // ★ C701 — this year's estimated payments, so Home and the bell subtract what's been paid (the
  // Taxes screen saves it and pushes it here). null = not loaded.
  const [estPaidThisYear, setEstPaidThisYear] = useState(null);
  const [estPaidPrevYear, setEstPaidPrevYear] = useState(0);   // C704 — January's Q4 reminder is about last year
  // ★ C803 — "paid so far": what the owner typed on Taxes, or the federal tax payments the bank brought in (recorded as
  // the owner's own income tax — specialLines.js) — whichever is higher. Every estimate reads the effective figure.
  const estTaxCodes = [getAccountByRole?.("owners_draw")?.code, getAccountByRole?.("income_tax_expense")?.code].filter(Boolean).join(",");
  const estPaidFound = useMemo(() => {
    const y = new Date().getFullYear(), codes = estTaxCodes ? estTaxCodes.split(",") : [];
    return { thisYear: estimatedTaxPaidInBooks(invoices, y, { codes }), lastYear: estimatedTaxPaidInBooks(invoices, y - 1, { codes }) };
  }, [invoices, estTaxCodes]);
  const estPaidEffective = estPaidThisYear == null ? null : effectiveEstPaid(estPaidThisYear, estPaidFound.thisYear.total);
  const estPaidPrevEffective = effectiveEstPaid(estPaidPrevYear, estPaidFound.lastYear.total);
  const estPaidRef = useRef(null); estPaidRef.current = estPaidEffective;
  const estPaidPrevRef = useRef(0); estPaidPrevRef.current = estPaidPrevEffective;
  const bankAccountsRef = useRef([]); bankAccountsRef.current = bankAccounts;
  const filedDeadlinesPrevRef = useRef({}); filedDeadlinesPrevRef.current = filedDeadlinesPrev;
  const setFiledDeadlines = (m) => { const v = (m && typeof m === "object" && !Array.isArray(m)) ? m : {}; filedDeadlinesRef.current = v; setFiledDeadlinesState(v); };
  const loadFiledDeadlines = async (cid) => {
    if (!cid) return;
    try {
      const { data, error } = await supabase.from("tax_settings")
        .select("filed_deadlines, estimated_payments_made").eq("company_id", cid).eq("tax_year", new Date().getFullYear()).maybeSingle();   // C701
      if (error) { console.warn("[tax_settings] filed_deadlines load failed:", error.message); return; }   // leave the map alone: "could not ask" is not "none filed"
      if (!stillOn(cid)) return;   // C413
      setFiledDeadlines(data?.filed_deadlines || {});
      setEstPaidThisYear(Number(data?.estimated_payments_made) || 0);   // C701
      const { data: prev, error: prevErr } = await supabase.from("tax_settings")
        .select("filed_deadlines, estimated_payments_made").eq("company_id", cid).eq("tax_year", new Date().getFullYear() - 1).maybeSingle();   // C693, C704
      if (!prevErr && stillOn(cid)) { const v = prev?.filed_deadlines; setFiledDeadlinesPrev(v && typeof v === "object" && !Array.isArray(v) ? v : {}); setEstPaidPrevYear(Number(prev?.estimated_payments_made) || 0); }
    } catch (e) { console.warn("[tax_settings] filed_deadlines load error:", e?.message || e); }
  };
  const loadAnomalyComments = async (cid) => {
    if (!cid) return;
    try {
      const { data, error } = await supabase.from("anomaly_comments")
        .select("*").eq("company_id", cid).order("created_at", { ascending: true });
      if (error) { console.warn("[anomaly] comments load failed:", error.message); return; }
      if (!stillOn(cid)) return;   // C413
      setAnomalyComments(data || []);
    } catch (e) { console.warn("[anomaly] comments load error:", e?.message || e); }
  };
  const addAnomalyComment = async (anomalyId, body) => {
    const cid = currentCompany?.id;
    const v = validateComment(body);
    if (!v.ok) return { ok: false, error: v.error };
    if (!cid || !anomalyId) return { ok: false, error: "missing company/anomaly" };
    try {
      // `.select()` for the same reason every write here has it: without it a write that
      // stored nothing is indistinguishable from one that worked (C192).
      const { data, error } = await supabase.from("anomaly_comments")
        .insert({ company_id: cid, anomaly_id: anomalyId, body: v.text, author_id: session?.user?.id || null, author_name: session?.user?.email || null })
        .select("id");
      if (error) return { ok: false, error: error.message };
      if (!data || !data.length) return { ok: false, error: "The note didn't save — please try again." };
      logAudit("anomaly_commented", `Added context to a flagged item`, null, { anomaly_id: anomalyId });
      await loadAnomalyComments(cid);
      return { ok: true };
    } catch (e) { return { ok: false, error: e?.message || String(e) }; }
  };

  // ── C198·3b (f1) — ANOMALIES EXPIRE WITH THE MONTH, AND COME BACK IF IT REOPENS ──
  // 'attested' is its own resolution (migration 060), not a dismissal: nobody judged
  // THIS note, they attested the month over it — folding it into 'dismissed' would feed
  // priorDismissalFor and quietly downgrade later duplicates for the same vendor+amount.
  // And not 'auto' either: the condition is still in the ledger, so 'auto' would be
  // undone by the next scan (reconcileAnomalies only suppresses re-insert for a
  // dismissal or an attestation).
  const expireAnomaliesForSignedPeriod = async (period) => {
    const cid = currentCompany?.id;
    if (!cid || !period) return;
    try {
      const expiring = anomaliesExpiredBySignoff(anomalyRowsRef.current, period, invoicesRef.current);
      const ids = expiring.map(a => a.id).filter(Boolean);
      if (!ids.length) return;
      const { error } = await supabase.from("anomalies")
        .update({ status: "resolved", resolution: ANOMALY_RESOLUTION.ATTESTED, attested_period: period, resolved_at: new Date().toISOString(), resolved_by: null, dismissed_reason: null })
        .in("id", ids).eq("company_id", cid);
      if (error) { console.error("[anomaly] sign-off expiry failed:", error.message); return; }
      logAudit("anomaly_expired_on_signoff", `${ids.length} open ${ids.length === 1 ? "note" : "notes"} retired — ${ATTESTED_NOTE} (${period})`, null, { period, anomaly_ids: ids, fingerprints: expiring.map(a => a.fingerprint) });
      await loadAnomalies(cid);
    } catch (e) { console.error("[anomaly] sign-off expiry error:", e?.message || e); }
  };

  const reopenAnomaliesForRevokedPeriod = async (period) => {
    const cid = currentCompany?.id;
    if (!cid || !period) return;
    try {
      const reopening = anomaliesReopenedByRevoke(anomalyRowsRef.current, period);
      const ids = reopening.map(a => a.id).filter(Boolean);
      if (!ids.length) return;
      const { error } = await supabase.from("anomalies")
        .update({ status: "open", resolution: null, attested_period: null, resolved_at: null, resolved_by: null })
        .in("id", ids).eq("company_id", cid);
      if (error) { console.error("[anomaly] revoke reopen failed:", error.message); return; }
      logAudit("anomaly_reopened_on_revoke", `${ids.length} ${ids.length === 1 ? "note" : "notes"} reopened — ${period}'s sign-off was revoked`, null, { period, anomaly_ids: ids });
      await loadAnomalies(cid);
    } catch (e) { console.error("[anomaly] revoke reopen error:", e?.message || e); }
  };

  // ── NOTIFICATIONS (Item 55) ─────────────────────────────────────────────────
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadNotifs = notifications.filter(n => !n.read).length;
  const loadNotifications = async (companyId) => {
    const cid = companyId || currentCompany?.id;
    if (!cid) return;
    try {
      const { data } = await supabase.from("notifications")
        .select("*").eq("company_id", cid).eq("dismissed", false)
        .order("created_at", { ascending: false }).limit(50);
      if (!Array.isArray(data) || !stillOn(cid)) return;   // C413
      // Heal any pre-existing duplicates: keep the newest per type, dismiss the rest in
      // the DB so the 4×-same-alert backlog clears on first load.
      const seen = new Set(), keep = [], dupIds = [];
      for (const n of data) { if (seen.has(n.type)) dupIds.push(n.id); else { seen.add(n.type); keep.push(n); } }
      setNotifications(keep);
      if (dupIds.length) { try { await supabase.from("notifications").update({ dismissed: true }).in("id", dupIds); } catch { /* best-effort */ } }
    } catch { /* table may be absent */ }
  };
  // One ACTIVE notification per type. If a non-dismissed one already exists, refresh its
  // content in place instead of stacking a duplicate — several alert titles embed a
  // changing value (e.g. reconciliation "…in 36 days" → "37 days"), so a per-day/per-title
  // insert produced 3–4 near-identical copies. Dismissing/clearing lets a fresh one appear.
  const createNotification = async ({ type, title, description = null, link_view = null }) => {
    const cid = currentCompany?.id;
    if (!cid || !type || !title) return;
    try {
      const { data: existing } = await supabase.from("notifications")
        .select("id, title").eq("company_id", cid).eq("type", type).eq("dismissed", false)
        .order("created_at", { ascending: false }).limit(1);
      if (Array.isArray(existing) && existing.length) {
        const id = existing[0].id;
        // ★ C725 — A NEW MESSAGE IS NEW. Refreshed in place, a read alert stayed read: "Your November
        // summary is ready" landed silently on October's, with no unread badge. When the WORDS change,
        // it is unread again and moves to the top; a day count ticking over keeps the same title shape.
        const fresh = String(existing[0].title || "").replace(/\d+/g, "#") !== String(title).replace(/\d+/g, "#");
        const patch = { title, description, link_view, ...(fresh ? { read: false, created_at: new Date().toISOString() } : {}) };
        await supabase.from("notifications").update(patch).eq("id", id);
        setNotifications(prev => {
          const next = prev.map(n => n.id === id ? { ...n, ...patch } : n);
          return fresh ? [...next.filter(n => n.id === id), ...next.filter(n => n.id !== id)] : next;
        });
        return;
      }
      const { data, error } = await supabase.from("notifications")
        .insert({ company_id: cid, type, title, description, link_view }).select("*").single();
      if (!error && data) setNotifications(prev => [data, ...prev]);
    } catch { /* best-effort */ }
  };
  // ★ C725 — an alert whose condition has gone is taken down (they stayed in the bell forever: "3 items
  // need your input" after they were answered, a deadline already filed, books long since matched).
  const clearNotificationType = async (type) => {
    const cid = currentCompany?.id;
    if (!cid || !type) return;
    setNotifications(prev => prev.filter(n => n.type !== type));
    try { await supabase.from("notifications").update({ dismissed: true }).eq("company_id", cid).eq("type", type).eq("dismissed", false); } catch { /* best-effort */ }
  };
  const markNotifRead = async (id) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    try { await supabase.from("notifications").update({ read: true }).eq("id", id); } catch {}
  };
  const markAllNotifsRead = async () => {
    const cid = currentCompany?.id;
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    try { await supabase.from("notifications").update({ read: true }).eq("company_id", cid).eq("read", false); } catch {}
  };
  const clearAllNotifs = async () => {
    const cid = currentCompany?.id;
    setNotifications([]);
    try { await supabase.from("notifications").update({ dismissed: true }).eq("company_id", cid).eq("dismissed", false); } catch {}
  };
  const openNotification = (n) => {
    markNotifRead(n.id);
    if (n.type === "monthly_report") setReportType("monthly"); // land on the archive tab
    // `txn:<id>` link targets open the flagged entry in the detail panel (e.g. a
    // duplicate-payment alert) instead of a bare view string.
    // C381 — the row is shared by every seat on the company; the door is resolved for the
    // seat that clicked (a gated view lands Home, never a bounce). See notificationDoor.js.
    const target = notificationTarget(n, { role: userRole, isPlatformAdmin });
    const txnLink = target.kind === "txn" ? target.id : null;
    if (txnLink) {
      const inv = (invoices || []).find(i => String(i.id) === String(txnLink) || String(i.db_entry_id) === String(txnLink));
      if (inv) { setReturnTo({ view: "home" }); setSelectedInvoice(inv); setView("detail"); }
      else setView("home");
    } else setView(target.view);
    setNotifOpen(false);
  };
  // Check all triggers and create notifications (deduped) — run after data loads.
  const generateNotifications = () => {
    try {
      // Tax deadline within 30 days, with the estimated amount.
      // C618 — the same helper as Home: the first deadline that needs something, each estimate for its own year.
      const waitingDue = nextWaitingDeadline(new Date(), 30, {
        filed: { ...(filedDeadlinesPrevRef.current || {}), ...(filedDeadlinesRef.current || {}) }, legalForm: legalFormRef.current || null,   // C704 — a Q4 payment marked in December is in last year's row
        estimateFor: (y) => taxEstimate(invoicesRef.current, y, paidForYear(y, { thisYear: estPaidRef.current, lastYear: estPaidPrevRef.current }), { chart: CHART_OF_ACCOUNTS, legalForm: legalFormRef.current || "", assets: taxAssetsRef.current, ...profileForYear(y, { current: filedDeadlinesRef.current, prev: filedDeadlinesPrevRef.current }), priorProfile: profileForYear(y - 1, { current: filedDeadlinesRef.current, prev: filedDeadlinesPrevRef.current }), cutoffDate: cutoffDateRef.current || null }),   // C678, C683, C690, C693, C695, C698
        has1099sFor: (d) => plan1099ForYear({ invoices: invoicesRef.current, contacts: contactsRef.current || [], chart: CHART_OF_ACCOUNTS, year: d.year - 1, bankAccounts: bankAccountsRef.current || [] }).outstanding > 0,   // C704 — as Home and Taxes
      });
      const nextDue = waitingDue ? waitingDue.deadline : null;
      const est = waitingDue ? waitingDue.estimate : null;
      if (nextDue) {
        const amt = nextDue.est && est.quarterly > 0 ? ` — est. ${fmtApprox(est.quarterly)}` : "";
        createNotification({ type: "tax_deadline", title: `${nextDue.label} ${nextDue.days <= 0 ? "is due today" : `due in ${nextDue.days} day${nextDue.days === 1 ? "" : "s"}`}${amt}`, description: nextDue.plain, link_view: "tax" });   // C725 — not "due in 0 days"
      } else clearNotificationType("tax_deadline");   // C725
      // Bank match overdue — C387: ONE definition, the same `bankMatchStatus` Home's list and
      // the trust panel read. The bell used to count from any reconciliation row's created_at
      // (an abandoned session counted as a match) and nagged a company with no books at all,
      // while Home counted verified completions and stayed silent without books. Two readings
      // of one fact, on two surfaces a person sees in the same minute.
      const bm = bankMatchStatus({ reconciliations: reconciliationsRef.current || [], invoices: invoicesRef.current || [], checked: !loadFailuresRef.current.reconciliations, bankAccounts: bankAccountsRef.current || [], liveAccountIds: matchedConnectedIds(bankConnectionsRef.current || [], bankTieRef.current || []) });   // C455; C798; C820 — and agrees with the bank
      if (bm.overdue) {
        // C725 — its own type: "reconciliation" is also the opening-balance mismatch alert, which this overwrote
        createNotification({ type: "bank_match_overdue", title: bm.days == null ? "Your books haven't been matched to your bank yet" : `Books not matched to your bank in ${bm.days} days`, description: "Drop your latest bank statement and we'll match it to your books.", link_view: "recon" });
      } else clearNotificationType("bank_match_overdue");
      // Items waiting for review.
      const pendingClar = (clarificationQueueRef.current || []).filter(c => !c.resolved).length;
      if (pendingClar > 0) {
        // C725 — its own type ("needs_review" has two other producers that overwrote it and it them)
        createNotification({ type: "input_needed", title: `${pendingClar} item${pendingClar === 1 ? "" : "s"} need your input`, description: "Some uploaded documents are waiting for a quick answer before they're booked.", link_view: "home" });
      } else clearNotificationType("input_needed");
      // High-severity anomalies — from the PERSISTED open rows (single source, so the bell
      // agrees with the table + the trust panel). Asserts a notification for an existing open
      // HIGH loaded from a prior session (runAnomalyScan only fires on NEW inserts).
      const topAnom = (anomalyRowsRef.current || []).find(a => a.status === "open" && a.severity === "high");
      if (topAnom) {
        // Route the alert straight to the flagged transaction when the anomaly carries
        // one (e.g. "possible duplicate payment") — encode it in link_view as `txn:<id>`,
        // which openNotification opens in the detail panel. Falls back to home otherwise.
        const anomTxn = (topAnom.entity_refs || [])[0];
        createNotification({ type: "anomaly", title: topAnom.title, description: topAnom.detail, link_view: anomTxn != null ? `txn:${anomTxn}` : "home" });
      } else if (anomaliesLoadOkRef.current !== false) clearNotificationType("anomaly");   // C725 — only when the anomalies actually loaded
    } catch (e) { console.warn("[notifications] generate failed:", e?.message || e); }
  };

  // ── AUTOMATIC MONTHLY REPORTS (Item 11) ──────────────────────────────────────
  // AI-written 3-5 sentence executive summary; falls back to the templated one
  // baked into the payload by buildMonthlyReport if the proxy call fails.
  const generateExecSummary = async (period, payload) => {
    try {
      const pl = payload.pl;
      // The INSTRUCTIONS live server-side (profile "exec-summary"); the client sends only the
      // figures as DATA slots (PERIOD, FIGURES). The server wraps FIGURES in untrusted-data
      // delimiters, so even a hostile vendor name in the figures can't act as an instruction.
      const figures = [
        `Revenue: ${fmtMoney(pl.revenue.current)} (prior month ${fmtMoney(pl.revenue.prior)})`,
        `Total expenses: ${fmtMoney(pl.expenses_total.current)} (prior ${fmtMoney(pl.expenses_total.prior)})`,
        `Net income: ${fmtSignedMoney(pl.net_income.current)} (prior ${fmtSignedMoney(pl.net_income.prior)})`,
        `Cash on hand: ${fmtMoney(payload.cash.cash_on_hand)}; monthly burn: ${fmtMoney(payload.cash.burn_rate)}; runway: ${payload.cash.runway_months ?? "n/a"} months`,
        `Receivables: ${fmtMoney(payload.receivables.total)} (${fmtMoney(payload.receivables.overdue)} overdue); Payables: ${fmtMoney(payload.payables.total)} (${fmtMoney(payload.payables.overdue)} overdue)`,
        `Top vendors: ${payload.top_vendors.map(v => `${v.vendor} ${fmtMoney(v.total)}`).join(", ") || "none"}`,
        `Business health: ${payload.health.headline || payload.health.tone || "n/a"}`,
        payload.anomalies.length ? "Flags: " + payload.anomalies.map(a => a.title).join("; ") : "No anomalies flagged.",
      ].join("\n");
      const data = await callAIProxy({
        profile: "exec-summary",
        slots: { PERIOD: formatPeriod(period), FIGURES: figures },
        messages: [{ role: "user", content: "Write the executive summary from the figures in the instructions." }],
      });
      const text = aiTextOf(data).trim();
      return text || null;
    } catch (e) { console.warn("[monthly_report] AI summary failed, using template:", e?.message || e); return null; }
  };

  // After data loads: generate the just-ended month's report if one doesn't exist
  // yet and there's been activity. The unique (company_id, period) DB constraint
  // makes double-generation impossible — a conflict is swallowed silently.
  const maybeGenerateMonthlyReport = async () => {
    const cid = currentCompany?.id;
    if (!cid) return;
    try {
      const now = new Date();
      const thisPeriod = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const target = priorPeriod(thisPeriod);                       // the most recently completed month
      const { data: existing } = await supabase.from("monthly_reports").select("id").eq("company_id", cid).eq("period", target).limit(1);
      if (Array.isArray(existing) && existing.length) return;       // already generated

      const live = (invoicesRef.current || []).filter(i => i && i.status !== "voided" && i.status !== "deleted" && !i.deleted_at);
      const cutoff = `${target}-31`;
      if (!live.some(i => String(i.date || "") <= cutoff)) return;   // no posted activity in/before the month → skip (new company)

      const payload = buildMonthlyReport(target, {
        invoices: live, cashBalance: glCashOnHand(invoices, cashGlCodes, { asOf: `${target}-31` }),
        apCode: rc("accounts_payable"), arCode: rc("accounts_receivable"),   // one definition of "money you owe" / "owed to you" (§12)
        reconciliations: reconciliationsRef.current,
        anomalies, onboardingComplete: companySettings.onboardingComplete,
        fiscalYearEnd: companySettings.fiscalYearEnd || "12-31",
      });
      const aiSummary = await generateExecSummary(target, payload);
      if (aiSummary) payload.summary = aiSummary;

      const { error } = await supabase.from("monthly_reports").insert({ company_id: cid, period: target, data: payload });
      if (error) {
        if (!/duplicate|unique|conflict|23505/i.test(error.message || "")) console.warn("[monthly_report] insert:", error.message);
        return;                                                      // conflict = generated elsewhere; nothing to do
      }
      logAudit("monthly_report_generated", `Monthly financial summary generated for ${formatPeriod(target)}`, null, { period: target, net_income: payload.pl.net_income.current });
      createNotification({
        type: "monthly_report",
        title: `Your ${formatPeriod(target)} financial summary is ready`,
        description: "Your monthly P&L, cash position, KPIs, and an executive summary — ready to review.",
        link_view: "reports",
      });
    } catch (e) { console.warn("[monthly_report] generate failed:", e?.message || e); }
  };

  // ── ONBOARDING (Item 54) ────────────────────────────────────────────────────
  const [onboardingUploadDone, setOnboardingUploadDone] = useState(false);
  // False until the FIRST loadAllData for the current company has finished. Lets views
  // distinguish "data not loaded yet" from "genuinely empty/incomplete" — e.g. the Home
  // onboarding checklist must not flash its "0 of 4 done" welcome card on refresh before
  // companySettings/bankAccounts/invoices have arrived. Reset to false on company switch.
  const [companyDataLoaded, setCompanyDataLoaded] = useState(false);
  const [businessModalOpen, setBusinessModalOpen] = useState(false);
  // (moved below `companyDataLoaded`'s declaration — a hook dep in the temporal dead zone throws at render, C318)
  useEffect(() => {
    // Initialize settings draft when entering settings view.
    // C427 — ONLY ONCE THE COMPANY HAS LOADED. Reloading the app while on Settings ran this
    // before `loadAllData` resolved, so the draft was seeded from the reset defaults (name
    // "", address "") and stayed that way when the real settings arrived — the form showed
    // blanks over a company that has a name, and a save would have written them.
    if (view === "settings" && !settingsDraft && companyDataLoaded && !loadFailures.companies) {   // C456 — and only when the company row itself loaded
      setSettingsDraft(companySettings);
    }
    // ★ C722 — and DROPPED on leaving. A draft seeded once lived on while the business profile
    // (type, fiscal year end) was answered on Home; the next Settings save wrote the old values
    // back over it — the year end drives the retained-earnings split.
    if (view !== "settings" && settingsDraft) { setSettingsDraft(null); setSettingsLogoPreview(null); }
  }, [view, companyDataLoaded, loadFailures.companies]); // eslint-disable-line

  // C739 — the "add your accountant" checklist step is gone (the Shadow team is every client's reviewer), and its per-company dismissal with it (was C424).
  // Persist the business-type + fiscal-year answers to the company record.
  // ★★ O140/C559 — HOW THE BUSINESS FILES ITS TAXES, saved ON ITS OWN. The column arrives with
  // migration `093`; written in the same update as business_type, a database without it would
  // refuse the WHOLE write and lose the business type and fiscal year too. Kept apart, a
  // missing column costs only this field — and the sentence says exactly that.
  const saveLegalForm = async (legalForm) => {
    const cid = currentCompany?.id;
    const value = legalForm || null;
    setCompanySettings(prev => ({ ...prev, legalForm: value || "" }));
    if (!cid) return false;
    const ok = await updateCompanyRow(cid, { legal_form: value }, "legal-form");
    if (!ok) {
      showNotification("We couldn't save how your business files taxes just now — until it saves, the tax calendar shows every deadline.", "error");
      logAudit("legal_form_save_failed", "Couldn't save the business's tax filing type — the tax calendar keeps showing every deadline", null, { legal_form: value });
      return false;
    }
    logAudit("legal_form_set", `Tax filing type set to ${value || "not sure"}`, null, { legal_form: value });
    return true;
  };

  const saveBusinessProfile = async ({ businessType, fiscalYearEnd, legalForm }) => {
    const cid = currentCompany?.id;
    // ★ C708 — the screen follows the database: on a failed save the step must NOT tick (a ✓
    // made setup look done, then "onboarding complete" was saved with no business type and the
    // checklist never came back). Save first, then show it; on failure keep the form open.
    if (!cid) return;
    // `fiscal_year_end` drives the retained-earnings split on the balance sheet, so a
    // silent failure here is a wrong figure later, not just a missing preference.
    if (!(await updateCompanyRow(cid, { business_type: businessType, fiscal_year_end: fiscalYearEnd }, "onboarding-profile"))) {
      showNotification("Couldn't save your business details — nothing was changed. Please try again.", "error");
      return;
    }
    setCompanySettings(prev => ({ ...prev, businessType, fiscalYearEnd }));
    setBusinessModalOpen(false);
    if (legalForm !== undefined) await saveLegalForm(legalForm);
    await applyCoaTemplate(businessType);
  };

  // ── TIER 1 #6 — GIVE THE CHART THE ACCOUNTS THIS BUSINESS ACTUALLY NEEDS ─────
  // Runs the moment we LEARN the business type, which is here and not at company creation:
  // setup asks only for a name, so the generic chart is necessarily already seeded. That
  // makes an overlay the correct shape rather than a workaround.
  //
  // ★★ THE SEED RPC IS NOT TOUCHED. §6: the repo holds five definitions of
  // `seed_company_accounts` and the highest-numbered was never applied and could not be, so
  // any `create or replace` must start from `pg_get_functiondef` against live. This adds
  // accounts through the same audited path a human uses — no migration, no RPC change.
  //
  // ★ WHY IT MATTERS BEYOND TIDINESS: the categoriser is CONSTRAINED TO THE CHART IT IS
  // GIVEN. A restaurant with no food-cost account does not get a blank — it gets a wrong
  // account, which is how a Toast merchant fee reached `6500 Technology & Software` and
  // `Alamo Ice & Beverage` reached `7100 Miscellaneous`.
  const applyCoaTemplate = async (businessType) => {
    const cid = currentCompany?.id;
    if (!cid || !businessType) return { ok: false };
    try {
      const { data: existing } = await supabase.from("accounts")
        .select("id, code, name, active").eq("company_id", cid);
      // Codes that already carry transactions — derived from the LEDGER, so an account with
      // history can never be deactivated by a template.
      const usedCodes = [...new Set((invoicesRef.current || [])
        .flatMap(i => [i.gl_code, i.secondary_gl_code]).filter(Boolean).map(String))];

      const plan = planCoaTemplate(businessType, existing || [], usedCodes);
      if (!plan.add.length && !plan.hide.length) return { ok: true, plan };

      // The add is audited immediately after ITS write, and the hide after ITS loop — two
      // events, each describing only what actually happened (§9). One `buildAccountInsert`
      // site: the pre-070 fallback strips `origin` from the rows already built rather than
      // building them again, so the O108 guard has one door to account for, not two.
      const failCopy = "Couldn't finish setting up your chart of accounts — you can add accounts in Settings.";
      if (plan.add.length) {
        const rows = plan.add.map(a => buildAccountInsert({ ...a, companyId: cid, origin: "seed" }));
        let { error } = await supabase.from("accounts").insert(rows);
        if (error && /origin|column/i.test(error.message || "")) {
          ({ error } = await supabase.from("accounts").insert(rows.map(({ origin, ...r }) => r)));
        }
        if (error) { console.error("[coa-template]", error.message); showNotification(failCopy, "error"); return { ok: false, error: error.message }; }
        logAudit("coa_template_applied",
          `${businessType}: added ${plan.add.length} account(s) — ${plan.add.map(a => a.code).join(", ")}`,
          null, { business_type: businessType, added: plan.add.map(a => a.code), skipped: plan.skipped });
      }
      const hidden = [];
      for (const code of plan.hide) {
        const row = (existing || []).find(a => String(a.code) === String(code));
        if (!row) continue;
        const r = await checkedRowUpdate({ supabase, table: "accounts", id: row.id, companyId: cid, patch: { active: false }, label: "coa-template:hide" });
        if (r.ok) hidden.push(code);
      }
      if (hidden.length) {
        logAudit("coa_template_applied", `${businessType}: hid ${hidden.length} unused account(s) — ${hidden.join(", ")}`,
          null, { business_type: businessType, hidden });
      }
      try { await reloadAccounts(); } catch {}
      const copy = coaTemplateCopy({ ...plan, hide: hidden });
      if (copy) showNotification(copy);
      return { ok: true, plan };
    } catch (e) {
      console.error("[coa-template]", e?.message || e);
      return { ok: false, error: String(e?.message || e) };
    }
  };
  // Mark onboarding finished once the required steps are done (persist the flag).
  const completeOnboarding = async () => {
    const cid = currentCompany?.id;
    setCompanySettings(prev => ({ ...prev, onboardingComplete: true }));
    if (!cid) return;
    // A silent failure here means onboarding greets them again on every load, with no
    // explanation and nothing they can do about it.
    if (!(await updateCompanyRow(cid, { onboarding_complete: true }, "onboarding-complete"))) {
      setCompanySettings(prev => ({ ...prev, onboardingComplete: false }));
      showNotification("Couldn't finish setting up — please try again.", "error");
    }
  };

  // Refs kept current for the scans (avoid stale closures). Declared AFTER the
  // invoicesRef sync (top of the component) so the effects below see fresh data.
  const reconciliationsRef = useRef([]);
  const loadFailuresRef = useRef({});   // C455 — the bell reads refs
  useEffect(() => { loadFailuresRef.current = loadFailures || {}; }, [loadFailures]);
  const contactsRef = useRef([]);   // C435 — the bell's generator runs on a timer and reads refs
  useEffect(() => { contactsRef.current = contacts; }, [contacts]);
  const clarificationQueueRef = useRef([]);
  useEffect(() => { reconciliationsRef.current = reconciliations; }, [reconciliations]);
  useEffect(() => { clarificationQueueRef.current = clarificationQueue; }, [clarificationQueue]);

  // Re-run anomaly detection whenever the ledger or recurring rules change (covers
  // initial load and every booking). Declared after the ref-sync effects above so it
  // reads fresh data; runAnomalyScan reconciles against the persisted table and only
  // writes on a real delta (no-op once loaded + steady-state).
  useEffect(() => {
    if (currentCompany?.id) runAnomalyScan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices, recurring, currentCompany?.id]);

  // Generate notifications once per company (after a delay so synced refs/state are
  // current). createNotification de-dups within 24h, so re-runs are harmless.
  const notifGenRef = useRef(null);
  useEffect(() => {
    const cid = currentCompany?.id;
    if (!cid || notifGenRef.current === cid) return;
    notifGenRef.current = cid;
    const t = setTimeout(() => generateNotifications(), 800);
    // Generate the just-ended month's report a beat later, once invoices/cash refs are synced.
    const t2 = setTimeout(() => maybeGenerateMonthlyReport(), 1600);
    return () => { clearTimeout(t); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCompany?.id]);

  // ── POST-BOOKING VISIBILITY INVARIANT ───────────────────────────────────────
  // A booked entry that doesn't show up in the ledger must NEVER fail silently.
  // After every bookToDb (and the QBO import batch), we re-fetch the flattened
  // ledger and confirm the new entry id(s) are actually present/visible. Any miss
  // → Sentry error (ids/source/status only, no financials) + audit_log row +
  // a non-dismissable amber banner.
  const pendingVerifyRef = useRef(new Map());   // db_entry_id(str) → { source, status }
  const verifyTimerRef = useRef(null);
  const flagBookingVisibilityFailure = (info = {}) => {
    // Sentry — ids/source/status/counts ONLY (beforeSend scrubbing forbids financials).
    try {
      Sentry.captureMessage("booking_visibility_failure", {
        level: "error",
        tags: { kind: "booking_visibility_failure", booking_source: info.source || "unknown" },
        extra: {
          entry_id: info.entry_id || null,
          booking_source: info.source || null,
          entry_status: info.status || null,
          import_batch: info.batch_id || null,
          expected_count: info.expected ?? null,
          actual_count: info.actual ?? null,
        },
      });
    } catch { /* Sentry is a no-op without a DSN */ }
    const detail = info.batch_id
      ? `QuickBooks import batch ${info.batch_id}: only ${info.actual} of ${info.expected} inserted entries are visible (source qbo_import).`
      : `Entry ${info.entry_id} was saved but is not visible in the ledger (source ${info.source || "?"}, status ${info.status || "?"}).`;
    logAudit("booking_visibility_failure", detail, null, {
      entry_id: info.entry_id || null, source: info.source || null, status: info.status || null,
      batch_id: info.batch_id || null, expected: info.expected ?? null, actual: info.actual ?? null,
    });
    setVisibilityAlert(true);
  };

  // Debounced batch verifier — one re-fetch covers a burst of bookings.
  const runVisibilityCheck = async () => {
    const cid = currentCompany?.id;
    const expected = new Map(pendingVerifyRef.current);
    pendingVerifyRef.current.clear();
    if (!cid || expected.size === 0) return;
    let rows;
    try { rows = await fetchLedger(supabase, cid, CHART_OF_ACCOUNTS); }
    catch (e) { console.warn("[visibility] verify fetch failed — not alarming:", e?.message || e); return; } // can't verify ≠ failure
    const visible = new Set((rows || []).map(r => String(r.db_entry_id)));
    for (const [id, meta] of expected) {
      if (!visible.has(String(id))) flagBookingVisibilityFailure({ entry_id: id, ...meta });
    }
  };
  const queueVisibilityCheck = (jeId, invoice) => {
    if (!jeId) return;
    pendingVerifyRef.current.set(String(jeId), { source: invoice?.source || null, status: invoice?.status || null });
    if (verifyTimerRef.current) clearTimeout(verifyTimerRef.current);
    verifyTimerRef.current = setTimeout(() => runVisibilityCheck(), 1500); // let the burst + state settle
  };

  // Persist a journal entry and write the returned Supabase ID back into invoices state
  // so that deleteJournalEntry can find and mark it deleted later.
  const bookToDb = (invoice) => {
    return persistJournalEntry(invoice).then(jeId => {
      if (jeId) {
        setInvoices(prev => prev.map(i => i.id === invoice.id ? { ...i, db_entry_id: jeId } : i));
        // Re-link any source document that was attached using the in-session id,
        // so it survives a refresh (matched by the durable db_entry_id).
        relinkDocsForInvoice(invoice.id, jeId);
        // Teach the client profile from every confirmed booking.
        recordBookingLearning(invoice);
        // Look for new recurring-charge patterns (debounced).
        scheduleRecurringScan();
        // Post-booking visibility invariant — verify it actually shows in the ledger.
        queueVisibilityCheck(jeId, invoice);
      } else {
        // Defense in depth: persistJournalEntry rejected/failed (e.g. a pre-cutoff
        // booking blocked by the DB-layer guard, or an RPC error). Roll back the
        // optimistic add so the UI never shows a transaction that isn't in the ledger.
        setInvoices(prev => prev.filter(i => i.id !== invoice.id));
      }
      return jeId;
    });
  };

  // Pre-flight booking gate (cutoff enforcement, up front): call BEFORE the
  // optimistic setInvoices and any "Booked ✓" toast. Returns false (and toasts the
  // redirect message) for a pre-cutoff date; true when bookable. The DB-layer guard
  // in persistJournalEntry remains as a backstop for any path that skips this.
  const assertBookable = (date) => {
    const reason = bookingBlockedReason(date, cutoffDate);
    if (reason) {
      showNotification(reason, "error");
      logAudit("pre_cutoff_booking_blocked", `Blocked booking dated ${date} before cutoff ${cutoffDate}`, null, { date, cutoff: cutoffDate });
      return false;
    }
    return true;
  };

  // Move any document linked to a transient invoice id over to its durable
  // db_entry_id, in both local state and Supabase.
  const relinkDocsForInvoice = async (fromId, toId) => {
    if (fromId == null || toId == null) return;
    const from = String(fromId), to = String(toId);
    if (from === to) return;
    let hadLocal = false;
    setDocLibrary(prev => prev.map(d => {
      if (String(d.linked_invoice_id) === from) { hadLocal = true; return { ...d, linked_invoice_id: to }; }
      return d;
    }));
    if (!currentCompany?.id) return;
    // ★ C728 — checked: supabase-js RETURNS its error, so the catch never saw a refused relink; the
    // document kept the in-session link and the transaction read "no source document" after a reload.
    try {
      const { data: moved, error } = await supabase.from("documents").update({ linked_invoice_id: to })
        .eq("company_id", currentCompany.id).eq("linked_invoice_id", from).select("id");
      if (error || (hadLocal && !(moved || []).length)) {
        console.error("[documents] relink failed:", error?.message || "no rows");
        logAudit("document_relink_failed", `A document couldn't be linked to its entry — it will show as unattached after a reload`, null, { from, to, reason: error?.message || "no rows" });
      }
    } catch (e) { if (hadLocal) console.warn("[documents] relink failed:", e?.message || e); }
  };

  // Remove a journal entry from Supabase so it never reloads.
  // Soft-deletes a journal entry (sets deleted_at/deleted_by) so it vanishes from
  // every view but stays fully recoverable. Returns the DB entry ids touched so the
  // Undo toast can restore them. The audit_log keeps the immutable record.
  // ── C466 — THE PAID FLAG FOLLOWS THE SETTLEMENT IT RECORDS ──────────────────
  // `rows` are settlement rows just removed, reversed, or restored; `excludeIds` are the
  // ids to treat as gone regardless of what the (possibly lagging) ledger says. For each
  // bill or invoice they settle, the flag becomes what the LIVE settlements say. A lost
  // write is audited: the GL is right either way, and the flag is the display hint.
  const resyncSettledFlags = async (rows, { excludeIds = [], entries = null } = {}) => {
    const targets = settlementTargetsIn(rows);
    if (!targets.length) return true;
    const ledger = entries || invoicesRef.current || [];
    let allOk = true;
    for (const t of targets) {
      const remaining = liveSettlementsFor(ledger, t.targetId, { excludeIds }).length;
      const status = flagAfterSettlementChange(t.kind, remaining);
      const patch = remaining ? { payment_status: status } : { payment_status: status, paid_at: null, payment_method: null };
      const r = await persistApStatus(t.targetId, patch);
      if (!r.ok) {
        allOk = false;
        logAudit("settled_flag_resync_failed", `A payment was removed or restored, but its bill couldn't be marked ${status} (${r.error || `matched ${r.matched} rows`}) — "Bills to pay" may disagree with the balance until the next payment`, null, { target_entry_id: t.targetId, status, remaining });
      }
      setInvoices(prev => prev.map(i => String(i.db_entry_id || i.id) === t.targetId ? { ...i, payment_status: status, ...(remaining ? {} : { paid_at: null, payment_method_used: null, matched: false }) } : i));
    }
    return allOk;
  };
  const softDeleteJournalEntry = async (invoice) => {
    if (!currentCompany?.id) return [];
    // C467 — the opening entry is superseded by the starting-balances screen, never deleted
    // alone: its `opening_balances` rows would keep saying "posted" over a ledger with none.
    if (isOpeningEntry(invoice)) {
      showNotification(OPENING_KEEP_SENTENCE, "error");
      logAudit("opening_entry_delete_refused", "Refused to delete the opening-balance entry from the transactions list — starting balances are changed on their own screen", null, { entry_id: invoice?.db_entry_id ? String(invoice.db_entry_id) : null });
      return [];
    }
    // SIGNED-PERIOD guard (O83 Trap 2): deleting/voiding an entry inside a signed month removes
    // value the attestation vouches for — block it (reopen first). Opening entries exempt.
    const delPeriod = signedPeriodForDate(invoice?.date, signoffs, { source: invoice?.source });
    if (delPeriod) {
      showNotification(`${signedMonthLabel(delPeriod) || "That month"} is signed off — reopen it first to remove entries from it.`, "error");
      logAudit("signed_period_mutation_blocked", `Blocked delete/void of an entry dated ${invoice?.date} in signed period ${delPeriod}`, null, { period: delPeriod, date: invoice?.date, action: "delete" });
      return [];
    }
    const uid = session?.user?.id || null;
    const ids = [];
    // ★★★ THIS FUNCTION'S RETURN VALUE IS WHAT EVERY CALLER GATES "✓ DELETED" ON, AND IT
    // WAS BUILT FROM AN UNCHECKED WRITE. `mark` pushed the id whenever there was no error —
    // and PostgREST reports NO error for an update that matched zero rows. So a delete that
    // touched nothing (an id that no longer resolves, a row RLS filters out — the C191
    // id-seam class) came back as a successful id, `allIds.length` passed, and the screen
    // said "Deleted ✓".
    //
    // ★ THE GATE WAS CORRECT AND ITS INPUT WAS NOT. O124(c) hardened `softDeleteInvoices`
    // to check `allIds.length`, and C240 built the partial-refusal report on the same list;
    // both were reasoning about ids that could be phantoms. Same shape as the reversal guard
    // that was only correct by virtue of something upstream — the guard is not where the
    // defect was.
    const mark = async (jeId) => {
      const r = await checkedRowUpdate({
        supabase, table: "journal_entries", id: jeId, companyId: currentCompany.id,
        patch: { deleted_at: new Date().toISOString(), deleted_by: uid }, label: "softDeleteJournalEntry",
      });
      if (r.ok) ids.push(jeId);
    };
    try {
      if (invoice?.db_entry_id) {
        await mark(invoice.db_entry_id);
      } else if (invoice?.vendor && invoice?.date) {
        // Fallback for entries booked this session before db_entry_id was written back.
        const prefix = (invoice.vendor || "").split(" ")[0];
        const { data: matches } = await supabase.from("journal_entries")
          .select("id")
          .eq("company_id", currentCompany.id)
          .eq("entry_date", invoice.date)
          .eq("status", "posted")
          .is("deleted_at", null)
          .ilike("description", `${prefix}%`);
        // ★ C602 — ONLY WHEN IT IS UNAMBIGUOUS. This deleted EVERY same-day entry whose
        // description began with the vendor's first word: removing one "Home Depot" receipt
        // took every other "Home …" entry booked that day with it. One match is this entry;
        // several means we cannot tell, and deleting a guess is worse than deleting nothing.
        if (matches?.length === 1) await mark(matches[0].id);
        else if ((matches?.length || 0) > 1) {
          logAudit("delete_ambiguous_refused", `Didn't delete ${invoice.vendor} on ${invoice.date} — ${matches.length} entries that day could be it`, null, { vendor: invoice.vendor, date: invoice.date, candidates: matches.length });
          showNotification(`We couldn't tell which ${invoice.vendor} entry on that day this is, so nothing was deleted. Reload the page and try again.`, "error");
        }
      }
    } catch(e) { console.error("softDeleteJournalEntry error:", e); }
    // Step 1 integrity: reverse any GL payment entry linked to a deleted/voided bill,
    // so a paid bill's Dr AP/Cr Cash movement never outlives the bill. Linked payment
    // JEs are added to `ids` (via mark) so Undo restores them together with the bill.
    try {
      for (const billId of [...ids]) {
        const { data: pays } = await supabase.from("journal_entries").select("id")
          .eq("company_id", currentCompany.id)
          .eq("import_metadata->>payment_for", String(billId))
          .is("deleted_at", null).eq("status", "posted");
        for (const p of (pays || [])) await mark(p.id);
      }
    } catch (e) { console.warn("reverse linked payments on delete failed:", e?.message || e); }
    // ★ C602 — AND THE CORRECTION THAT CANCELLED IT. A dated correction is a second, mirror
    // entry pointing at the original (`import_metadata.reverses`). Deleting an original that
    // had already been corrected left the correction live with nothing to cancel — the books
    // went NEGATIVE by the full amount (income below zero, a supplier owed back). The two are
    // removed together, and restored together (they join `ids`, which the Undo reads).
    try {
      const deleted = [...ids].map(String);
      if (deleted.length) {
        const { data: revs } = await supabase.from("journal_entries").select("id")
          .eq("company_id", currentCompany.id).in("import_metadata->>reverses", deleted)
          .is("deleted_at", null).eq("status", "posted");
        for (const r of (revs || [])) if (!ids.map(String).includes(String(r.id))) await mark(r.id);
      }
    } catch (e) {
      console.error("remove linked correction on delete failed:", e?.message || e);
      logAudit("delete_correction_left_behind", "An entry was deleted, but we couldn't check for a correction that canceled it — your totals may be off by that amount until it is removed too", null, { entry_ids: [...ids].map(String) });
    }
    // O76 display-sync (CLASS fix): drop every just-deleted entry from the live ledger
    // immediately, anchored HERE at the single DB-delete function — so EVERY delete path
    // (the Undo-batch wrapper, the AI chat delete_invoice, any future caller) re-syncs the
    // read-model without re-implementing removal. Soft-deleted rows otherwise lingered in the
    // list until a manual refresh (loadAllData filters deleted_at, but nothing invalidated
    // the in-memory `invoices`). Idempotent with softDeleteInvoices' own optimistic filter.
    if (ids.length) {
      const idset = new Set(ids.map(String));
      setInvoices(prev => prev.filter(i => !idset.has(String(i.db_entry_id)) && !idset.has(String(i.id))));
      // C466 — a deleted payment un-pays the bill it settled (unless another live one remains).
      await resyncSettledFlags([invoice], { excludeIds: ids });
    }
    return ids;
  };
  // Restore soft-deleted journal entries (clears deleted_at) — used by Undo and admins.
  //
  // ★★ RETURNS WHETHER IT LANDED, because the caller ten lines below used to say
  // "Restored ✓" without asking. That is the exact defect the DELETE path above was
  // hardened against yesterday (O124(c)) — same function, same file, the opposite
  // direction, and the mirror image went unnoticed because a failed undo LOOKS like a
  // successful one: the rows are put back on screen either way, by local state.
  //
  // ★ AND `078` MADE IT REACHABLE RATHER THAN THEORETICAL. The database now refuses to
  // clear `deleted_at` on an entry inside a signed month, so an Undo of a delete whose
  // month was signed in the meantime raises — and used to land in a bare `console.error`.
  const restoreJournalEntries = async (ids) => {
    if (!currentCompany?.id || !ids?.length) return false;
    const r = await checkedIdsUpdate({
      supabase, table: "journal_entries", ids, companyId: currentCompany.id,
      patch: { deleted_at: null, deleted_by: null }, label: "restoreJournalEntries",
    });
    return !!r.ok;
  };
  // Back-compat name used across call sites.
  const deleteJournalEntry = softDeleteJournalEntry;

  // Centralized invoice delete with a single 30-second Undo toast that restores the
  // whole batch. byAI tags the audit rows as performed by the AI chat.
  const softDeleteInvoices = async (list, byAI=false) => {
    const items = (list || []).filter(Boolean);
    if (!items.length) return;
    const snaps = items.map(i => ({ ...i }));
    // C507 — an expanded entry is several rows and the caller hands over ONE (the list shows
    // one row per entry since C503). Snapshot the whole family, so a refusal or an Undo puts
    // every line back: restoring only the row handed over left a taxed invoice's A/R and tax
    // lines out of state until a reload — GL A/R understated by the invoice meanwhile.
    const baseOf = (i) => String(i.db_entry_id != null ? i.db_entry_id : String(i.id).split("_")[0]);
    const bases = new Set(snaps.map(baseOf));
    const family = (invoicesRef.current || []).filter(i => i && bases.has(baseOf(i))).map(i => ({ ...i }));
    const familyOf = (rows) => { const b = new Set(rows.map(baseOf)); return family.filter(f => b.has(baseOf(f))); };
    const idset = new Set(family.map(s => String(s.id)).concat(snaps.map(s => String(s.id))));
    setInvoices(prev => prev.filter(i => !idset.has(String(i.id))));

    // ★★ THE AUDIT ROWS USED TO BE WRITTEN HERE, BEFORE THE WRITE — so a refused delete
    // left `Deleted: Roma $551.20` permanently in the audit trail beside the
    // `invoice_delete_failed` row that contradicts it. **The audit trail is the one record
    // an accountant is entitled to trust**, and it was being told what we intended rather
    // than what happened (§9). They are now written per entry, after, and only for entries
    // that actually went.
    const results = [];
    for (let i = 0; i < items.length; i++) {
      const ids = await softDeleteJournalEntry(items[i]);
      results.push({ snap: snaps[i], ids });
    }
    const gone = results.filter(r => r.ids.length);
    const kept = results.filter(r => !r.ids.length);
    const allIds = gone.flatMap(r => r.ids);
    gone.forEach(({ snap: s }) => logAudit("invoice_deleted", `Deleted: ${s.vendor} ${fmtMoney(s.amount)} on ${s.date} (${s.gl_name||""})`, s, null, byAI ? "AI Chat" : "owner"));

    // ★★ AND A PARTIAL REFUSAL WAS REPORTED AS A CLEAN SUCCESS. `allIds.length` is a
    // BATCH-level test: delete five entries, have two refused because their month is signed,
    // and it said "Deleted 5 entries ✓" while those two sat removed from the screen and
    // present in the books. The Books screen pre-splits signed months, so this was reachable
    // only from the AI chat path — which is exactly the caller with nobody checking its work.
    if (kept.length) {
      setInvoices(prev => {
        const have = new Set(prev.map(i => String(i.id)));
        const back = familyOf(kept.map(r => r.snap));
        return [...(back.length ? back : kept.map(r => r.snap)).filter(s => !have.has(String(s.id))), ...prev];
      });
      logAudit("invoice_delete_failed", `Couldn't delete ${kept.length} of ${items.length} — left in the books`, null,
        { attempted: items.length, refused: kept.length, vendors: kept.map(r => r.snap.vendor || null) }, byAI ? "AI Chat" : "owner");
    }
    const label = items.length === 1 ? (snaps[0].vendor || "entry") : `${items.length} entries`;

    // ★★ O124(c) — SAY "DELETED" ONLY IF SOMETHING WAS DELETED. This function's own comment
    // (a few lines down) records that callers gate "✓ done" on a non-empty result (O78) —
    // and then it announced success without ever looking. `softDeleteJournalEntry` returns
    // [] on a signed-period block or a DB error, so a refused delete was indistinguishable
    // from a completed one. C194 class, one surface over.
    //
    // ★ AND THE OPTIMISTIC REMOVAL MADE IT WORSE, NOT BETTER: the rows were filtered out of
    // `invoices` BEFORE the write, so a failed delete also LOOKED done — the entry vanished
    // from the screen while remaining in the books. Put them back, or the next reload
    // resurrects a row the user believes they removed. (§9: an action whose effect is
    // invisible will be repeated — here the effect was visible and had not happened.)
    if (!allIds.length) {
      setInvoices(prev => {
        const have = new Set(prev.map(i => String(i.id)));
        return [...(family.length ? family : snaps).filter(s => !have.has(String(s.id))), ...prev];
      });
      logAudit("invoice_delete_failed", `Couldn't delete ${label} — nothing was removed`, null, { attempted: items.length }, byAI ? "AI Chat" : "owner");
      showNotification(`Couldn't delete ${label} — it's still in your books. If the month has been signed off, our team needs to reopen it.`, "error");
      return [];
    }

    // The sentence counts what was WRITTEN, not what was asked for.
    const doneLabel = kept.length
      ? `Deleted ${gone.length} of ${items.length} — ${kept.length} left in your books (a signed-off month has to be reopened first)`
      : `Deleted ${label} — tap Undo to restore`;
    showNotification(doneLabel, kept.length ? "info" : "success", async () => {
      // ★ THE SCREEN FOLLOWS THE DATABASE, NOT THE CLICK. Putting the rows back in local
      // state first and then writing would show a restore that did not happen — and the
      // next reload would take it away again, which is the worst order to learn it in.
      const ok = await restoreJournalEntries(allIds);
      if (!ok) {
        logAudit("invoice_restore_failed", `Couldn't restore ${label} — it is still deleted`, null, { attempted: allIds.length }, byAI ? "AI Chat" : "owner");
        showNotification(`Couldn't undo that — ${label} is still deleted. If the month has since been signed off, our team needs to reopen it.`, "error");
        return;
      }
      const back = familyOf(gone.map(r => r.snap));
      const restored = back.length ? back : gone.map(r => r.snap);
      setInvoices(prev => { const have = new Set(prev.map(i => String(i.id))); return [...restored.filter(s => !have.has(String(s.id))), ...prev]; });
      // C466 — a restored payment re-pays its bill. The snapshots are counted with the
      // ledger because the ref lags the setInvoices above by a render.
      await resyncSettledFlags(restored, { entries: [...(invoicesRef.current || []), ...restored] });
      // ★ C604 — THE DELETE TOOK MORE THAN THE ROWS IT SNAPSHOTTED: a paid bill's payment, and
      // (C602) a correction, went with it and came back in the database here — but nothing put
      // them back on screen, so the payment was missing until a reload and the bill read unpaid
      // meanwhile. When the restore covered entries outside the snapshot, read the books again.
      const snapBases = new Set(restored.map(baseOf));
      if (allIds.some(id => !snapBases.has(String(id)))) { try { await loadAllData(); } catch {} }
      logAudit("invoice_restored", `Restored ${items.length} entr${items.length===1?"y":"ies"}`, null, null);
      showNotification("Restored ✓");
    });
    return allIds;   // committed journal_entry ids — callers (AI chat) gate "✓ done" on a non-empty result (O78)
  };
  const softDeleteInvoice = (invoice, byAI=false) => softDeleteInvoices([invoice], byAI);

  // ── O130 — THE ONE "REMOVE THIS" ACTION THE OWNER SEES ───────────────────────
  // Replaces the Void/Delete pair. `planEntryRemoval` decides which mechanism is correct
  // from the ONE input that actually determines it — has the month been signed off — and
  // returns the plain-language sentence alongside the decision, so a caller cannot render
  // "Deleted" over a correction or the reverse (§9).
  //
  // Both mechanisms are unchanged and still tested; what changes is that the OWNER no
  // longer picks between them. "Void" and "reversal" are bookkeeper words, and being wrong
  // about which one to press is how one invoice ended up reversed three times (O123).
  // ★ C717 — A BILL THAT WAS PAID, OR AN INVOICE THAT WAS COLLECTED, IS NOT REMOVED WHILE ITS PAYMENT
  // STAYS. Removing only the invoice took the receivable back out while the collection kept clearing
  // it: "Owed to you" read -$1,000 (shown as $1,000, the minus dropped) with no invoice listed. The
  // payment goes first — named, with its date — then the bill or invoice.
  const paidRemovalBlock = (invoice) => {
    const base = String(resolveEntryDbId(invoice) || invoice?.db_entry_id || "");
    if (!base || !settledBases(invoicesRef.current || []).has(base)) return null;
    const pay = (invoicesRef.current || []).find(r => r && r.import_metadata && String(r.import_metadata.payment_for) === base && !r.reversed_by);
    const ar = String(invoice.secondary_gl_code) === String(rc("accounts_receivable")) || String(invoice.gl_code) === String(rc("accounts_receivable")) || !!invoice.ar_amount;
    const what = ar ? "collected" : "paid";
    return `${invoice.vendor || "This"} was already ${what}${pay?.date ? ` (${fmtDate(pay.date)})` : ""}. Delete that ${ar ? "collection" : "payment"} first — it's in Transactions${pay?.description ? ` as "${pay.description}"` : ""} — then delete this.`;
  };
  const removeEntry = async (invoice, byAI = false) => {
    if (!invoice) return { ok: false };
    const paidBlock = paidRemovalBlock(invoice);
    if (paidBlock) { showNotification(paidBlock, "error"); return { ok: false, blocked: "paid" }; }
    const plan = planEntryRemoval(invoice, signoffs, { monthLabel: signedMonthLabel });
    if (plan.mode === REMOVAL.KEEP) {   // C467 — the opening entry is changed on its own screen
      showNotification(plan.blocked, "error");
      return { ok: false, mode: plan.mode };
    }
    if (plan.mode === REMOVAL.CORRECT) {
      const revId = await reverseJournalEntry(invoice, `Correction — ${plan.period} already signed off`, byAI);
      if (!revId) return { ok: false, mode: plan.mode };   // reverseJournalEntry already said why
      if (revId.already) {                                 // C603
        showNotification(`${invoice.vendor || "That entry"} was already removed — nothing changed.`, "info");
        return { ok: true, mode: plan.mode, already: true, id: revId.id };
      }
      try { await loadAllData(); } catch {}
      showNotification(plan.done, "success");
      await removeAssetDepreciation(invoice);   // C723
      return { ok: true, mode: plan.mode, id: revId };
    }
    const ids = await softDeleteInvoices([invoice], byAI);   // owns its own Undo toast
    const done = Array.isArray(ids) && ids.length > 0;
    if (done) await removeAssetDepreciation(invoice);   // C723
    return { ok: done, mode: plan.mode, ids };
  };
  // ★ C724 — SOLD OR GOT RID OF IT. The equipment that purchase created leaves the books: its cost and
  // the wear and tear recorded against it come off, anything received comes in, and the difference is
  // a gain or a loss. No more wear and tear is recorded after it. A date before the last month already
  // recorded is refused (that month's wear and tear would have to come out first).
  const disposeAsset = (invoice, opts = {}) => moneyMoves.current.run(`dispose:${invoice?.db_entry_id || invoice?.id}`, () => disposeAssetOnce(invoice, opts));
  const disposeAssetOnce = async (invoice, { date = todayLocal(), proceeds = 0, intoCode = null, intoName = null } = {}) => {
    const src = String(resolveEntryDbId(invoice) || invoice?.db_entry_id || "");
    if (!src || !currentCompany?.id) return { ok: false };
    const { data: assets, error } = await supabase.from("fixed_assets").select("id, cost, asset_account_code, accum_dep_code, status, vendor, description")
      .eq("company_id", currentCompany.id).eq("source_journal_entry_id", src).is("deleted_at", null);
    const asset = (assets || []).find(a => a.status !== "disposed");
    if (error || !asset) { showNotification(error ? "We couldn't look up that equipment — nothing was changed." : "There's no equipment recorded from this purchase to sell or dispose of.", "error"); return { ok: false }; }
    const posted = postedDepreciationFor(invoicesRef.current || [], [asset.id]);
    const accumulated = Math.round(posted.reduce((s, d) => s + (Number(d.amount) || 0), 0) * 100) / 100;
    const lastPosted = posted.map(d => String(d.date || "")).sort().pop() || "";
    if (lastPosted && String(date) < lastPosted) { showNotification(`Wear and tear is already recorded for it through ${fmtDate(lastPosted)} — pick a date on or after that.`, "error"); return { ok: false }; }
    const je = buildAssetDisposalEntry({ cost: Number(asset.cost), accumulated, proceeds: Number(proceeds) || 0, date,
      assetCode: asset.asset_account_code || rc("fixed_assets"), accumDepCode: asset.accum_dep_code || rc("accumulated_depreciation"),
      cashCode: intoCode || rc("cash"), gainLossCode: rc("gain_loss_disposal"),
      description: `${asset.vendor || invoice?.vendor || "Equipment"} — sold or disposed of` });
    if (!je || !je.balanced) { showNotification("Couldn't build that entry — check the amount received.", "error"); return { ok: false }; }
    const jeId = await persistMultiLineEntry(je);
    if (!jeId) return { ok: false };   // said already (a signed month, the cutoff)
    const stamp = await checkedRowUpdate({ supabase, table: "journal_entries", id: jeId, companyId: currentCompany.id, patch: { import_metadata: { kind: "asset_disposal", asset_id: asset.id } }, label: "asset-disposal:stamp" });
    const flag = await checkedRowUpdate({ supabase, table: "fixed_assets", id: asset.id, companyId: currentCompany.id, patch: { status: "disposed" }, label: "asset-disposal:status" });
    const gain = Math.round(((Number(proceeds) || 0) + accumulated - Number(asset.cost)) * 100) / 100;
    logAudit("asset_disposed", `${asset.vendor || "Equipment"} sold or disposed of on ${date} for ${fmtMoney(Number(proceeds) || 0)} — ${gain >= 0 ? `a gain of ${fmtMoney(gain)}` : `a loss of ${fmtMoney(-gain)}`}`, null, { asset_id: asset.id, journal_entry_id: String(jeId), proceeds: Number(proceeds) || 0, accumulated, stamped: stamp.ok });
    try { await loadAllData(); } catch {}
    showNotification(`Recorded: ${asset.vendor || "the equipment"} ${Number(proceeds) > 0 ? `sold for ${fmtMoney(Number(proceeds))}` : "disposed of"} — ${gain > 0 ? `a gain of ${fmtMoney(gain)}` : gain < 0 ? `a loss of ${fmtMoney(-gain)}` : "no gain or loss"}.`
      + (flag.ok ? "" : " We couldn't mark it as gone, so its monthly wear and tear may keep being added — let us know."), flag.ok ? "success" : "error");
    return { ok: true, gain, jeId };
  };
  // ★ C723 — when the purchase of a piece of equipment is removed, the depreciation already recorded
  // for it goes too: deleted in an open month, corrected (a dated reversal) in a signed one. Said.
  const removeAssetDepreciation = async (invoice) => {
    try {
      const src = String(resolveEntryDbId(invoice) || invoice?.db_entry_id || "");
      if (!src || !currentCompany?.id) return;
      const { data: assets } = await supabase.from("fixed_assets").select("id").eq("company_id", currentCompany.id).eq("source_journal_entry_id", src);
      const rows = postedDepreciationFor(invoicesRef.current || [], (assets || []).map(a => a.id));
      if (!rows.length) return;
      let removed = 0, failed = 0;
      for (const d of rows) {
        const id = resolveEntryDbId(d) || d.db_entry_id;
        if (signedPeriodForDate(d.date, signoffs)) {
          const r = await reverseJournalEntry(d, "Correction — the equipment it depreciated was removed");
          if (r && !r.already) removed++; else if (!r) failed++;
        } else {
          const r = await checkedRowUpdate({ supabase, table: "journal_entries", id, companyId: currentCompany.id,
            patch: { deleted_at: new Date().toISOString(), deleted_by: session?.user?.id || null }, label: "asset-removed:depreciation" });
          if (r.ok) removed++; else failed++;
        }
      }
      logAudit("asset_depreciation_removed", `Removed ${removed} month${removed === 1 ? "" : "s"} of wear and tear recorded for ${invoice?.vendor || "removed equipment"}${failed ? ` (${failed} couldn't be removed)` : ""}`, null, { source_entry_id: src, removed, failed });
      try { await loadAllData(); } catch {}
      showNotification(failed
        ? `${removed} month${removed === 1 ? "" : "s"} of wear and tear for ${invoice?.vendor || "it"} ${removed === 1 ? "was" : "were"} removed too, but ${failed} couldn't be — our team will remove ${failed === 1 ? "it" : "them"}.`
        : `The ${removed} month${removed === 1 ? "" : "s"} of wear and tear already recorded for ${invoice?.vendor || "it"} ${removed === 1 ? "was" : "were"} removed too.`, failed ? "error" : "info");
    } catch (e) { console.warn("[asset removal] depreciation clean-up:", e?.message || e); }
  };
  // The confirmation text for a given entry — the SAME planner, so the modal can never
  // promise one outcome while the action performs the other.
  const removalPlanFor = (invoice) => planEntryRemoval(invoice, signoffs, { monthLabel: signedMonthLabel });

  // Centralized void with Undo. Void is client-session state (matching existing behavior).
  // GAAP reversal (#14): post a balanced OFFSETTING entry that mirrors every line of
  // the original, through the canonical post_journal_entry RPC. The original entry is
  // KEPT (audit trail) and stays live; the reversal cancels its GL effect (net zero) —
  // we do NOT also set status="voided" (that would double-remove). Linked to the
  // original via import_metadata.reverses and idempotent (one live reversal per entry).
  const reverseJournalEntry = async (invoice, reason, byAI = false) => {
    if (!invoice || !currentCompany?.id || !session?.user?.id) return null;
    if (isOpeningEntry(invoice)) { showNotification(OPENING_KEEP_SENTENCE, "error"); return null; }   // C467
    { const paidBlock = paidRemovalBlock(invoice); if (paidBlock) { showNotification(paidBlock, "error"); return null; } }   // C717
    const origId = resolveEntryDbId(invoice) || invoice.db_entry_id || null;
    if (!origId) { showNotification("Can't reverse — entry isn't saved yet", "error"); return null; }
    // Idempotency (CR-17). GL-TRUTH first: a live reversing entry already in the loaded
    // ledger makes a repeat provably inert (no double-negation), and it can't depend on a
    // post-write that might have failed. The DB probe is a belt-and-suspenders backstop for
    // entries outside the loaded window.
    // ★ C603 — "ALREADY REVERSED" IS SAID AS SUCH, NOT RETURNED AS A NEW REVERSAL. The existing
    // correction's id used to come back exactly like a fresh one, so "Void" on an entry that was
    // already voided showed "Reversed — tap Undo", and that Undo deleted the EARLIER correction:
    // one click to un-void something the person never meant to touch. Callers read `already`.
    if (alreadyReversed(invoicesRef.current, origId)) {
      const ex = (invoicesRef.current || []).find(r => r.import_metadata && String(r.import_metadata.reverses) === String(origId));
      return { already: true, id: ex ? resolveEntryDbId(ex) : null };
    }
    try {
      const { data: existing } = await supabase.from("journal_entries").select("id")
        .eq("company_id", currentCompany.id).eq("import_metadata->>reverses", String(origId))
        .is("deleted_at", null).eq("status", "posted").limit(1);
      if (Array.isArray(existing) && existing.length) return { already: true, id: existing[0].id };
    } catch { /* probe failed — GL-truth guard above already covers the common repeat */ }

    const { data: orig, error: loadErr } = await supabase.from("journal_entries")
      .select("entry_date, description, journal_entry_lines(account_id, debit, credit, memo)")
      .eq("id", origId).eq("company_id", currentCompany.id).single();
    if (loadErr || !orig) { showNotification("Couldn't load the entry to reverse", "error"); return null; }
    const lines = buildReversalLines(orig.journal_entry_lines);
    if (!lines.length) { showNotification("Nothing to reverse on that entry", "error"); return null; }

    // ── O123 — THE MARKER IS WRITTEN AFTER THE POST, BECAUSE THE RPC DROPS IT ──────
    // WHAT THIS COMMENT USED TO SAY WAS FALSE, AND THE FALSEHOOD WAS THE BUG. It read:
    // "p_meta persists to import_metadata … no separate, swallowable update: the
    // idempotency marker is written iff the entry is posted." Every clause of that is
    // wrong. `post_journal_entry` (migration 010) cherry-picks SIX named scalars out of
    // p_meta — ai_reasoning, ai_confidence, approval_status, payment_status,
    // payment_method, due_date — and never writes `import_metadata` at all (O95). So
    // `reverses` was discarded on every reversal this product has ever posted, BOTH
    // idempotency guards above have been permanently false, and the O8 display marker
    // has had nothing to read. Live cost: one Hill Country invoice reversed THREE times,
    // −937.00, three clicks twenty seconds apart because nothing on screen changed.
    //
    // ★ AND THIS IS THE p_meta VICTIM THAT FAILS **OPEN**. Payroll and depreciation failed
    // closed — a missed feature and a refused post. This one CREATES WRONG ENTRIES, one
    // per click, with no ceiling. The remedy is the follow-up checked update ·3c applied
    // to both of those; the reversal path was missed in that sweep.
    const { data: rpcData, error: rpcErr } = await supabase.rpc("post_journal_entry", {
      p_company_id: currentCompany.id, p_entry_date: todayLocal(),
      p_description: `REVERSAL: ${orig.description || invoice.vendor || "entry"}${reason ? ` — ${reason}` : ""}`,
      p_source: "manual", p_created_by: session.user.id, p_lines: lines,
      p_meta: { kind: "reversal", reverses: String(origId) },
    });
    if (rpcErr) { console.error("[reverse] post failed:", rpcErr.message); showNotification(`Couldn't record the correction — nothing was changed. ${plainWriteError(rpcErr.message, "Please try again.")}`, "error"); return null; }
    const revId = rpcData?.id || rpcData?.entry?.id || null;

    // ★★ HERE THE STAMP IS THE **ONLY** GUARD, WHICH IS NOT TRUE OF ITS PRECEDENTS.
    // Depreciation has `status='pending'` behind it and payroll only loses norm history.
    // Nothing else stops a second reversal — so a failed stamp is not a degraded feature,
    // it is a live double-post hazard, and it must be SAID rather than logged and hidden.
    if (revId) {
      const stamp = await checkedRowUpdate({
        supabase, table: "journal_entries", id: revId, companyId: currentCompany.id,
        patch: { import_metadata: { kind: "reversal", reverses: String(origId) } },
        label: "reversal:stamp-import-metadata",
      });
      if (!stamp.ok) {
        logAudit("reversal_stamp_failed",
          `Reversed ${invoice.vendor || orig.description || "entry"}, but the link back to the original wasn't saved (${stamp.reason}) — a second Void on that entry would post a SECOND reversal`,
          null, { journal_entry_id: String(revId), reverses: String(origId), reason: stamp.reason });
        // Owner-facing, no jargon, and it states the consequence rather than the mechanism.
        showNotification("Reversed — but we couldn't record that it's been reversed. Don't press Void on it again; let us know.", "error");
      }
    }
    logAudit("entry_reversed", `Reversed ${invoice.vendor || orig.description || "entry"} · ${fmtMoney(invoice.amount || 0)}${reason ? ` — ${reason}` : ""}`,
      null, { reverses: String(origId), reversal_id: revId ? String(revId) : null }, byAI ? "AI Chat" : "owner");
    // C466 — a reversed payment un-pays the bill it settled (the reversal is not in the
    // ledger yet, so the settlement is excluded by id rather than found reversed).
    await resyncSettledFlags([invoice], { excludeIds: [String(origId)] });
    return revId;
  };

  // "Void" now posts a persisted reversing entry (was local-only, never durable).
  // Undo soft-deletes the reversal so the original stands alone again.
  const voidInvoiceWithUndo = async (invoice, reason, byAI=false) => {
    if (!invoice) return null;
    const snap = { ...invoice };
    const revId = await reverseJournalEntry(invoice, reason || "Voided", byAI);
    if (!revId) return null;                           // failure already toasted; caller must not claim success
    if (revId.already) {                               // C603 — nothing changed, so no Undo to offer
      showNotification(`${invoice.vendor || "That entry"} was already removed — nothing changed.`, "info");
      return revId;                                    // { already: true } — truthful to the caller, no Undo
    }
    try { await loadAllData(); } catch {}              // original + reversal both visible, net zero
    showNotification(`Reversed ${snap.vendor || "entry"} — tap Undo to restore`, "success", async () => {
      // ★★ AN UNDO THAT FAILS SILENTLY IS THE WORST BUTTON IN THE PRODUCT. This was an
      // unchecked update inside a `console.warn` catch: a zero-row write (no error in
      // PostgREST) and a refusal both left the toast dismissed, the reversal still in the
      // books, and the person believing they had undone it. §9 — an action whose effect is
      // invisible will be repeated, and here the repeat is another Void.
      //
      // ★ AND `078` MADE IT REACHABLE: the database now refuses to remove an entry in a
      // signed month, so an Undo on a reversal posted into one raises — straight into that
      // silent catch. Found by the caller sweep, not by a failure.
      const undoRes = await checkedRowUpdate({
        supabase, table: "journal_entries", id: revId, companyId: currentCompany.id,
        patch: { deleted_at: new Date().toISOString(), deleted_by: session?.user?.id || null },
        label: "reverse:undo",
      });
      if (!undoRes.ok) {
        logAudit("reversal_undo_failed", `Couldn't undo the correction for ${snap.vendor || "entry"} (${undoRes.reason})`, null, { journal_entry_id: String(revId), reason: undoRes.reason });
        showNotification("Couldn't undo that — the correction is still in your books. Nothing was lost; try removing it from the transaction itself.", "error");
        return;   // C466 — this fell through to "Restored ✓" after the error toast
      }
      // C466 — the settlement stands alone again, so its bill is paid again. The reversal
      // is excluded by id: the ledger still holds it until the reload below.
      await resyncSettledFlags([snap], { excludeIds: [String(revId)] });
      try { await loadAllData(); } catch {}
      logAudit("entry_reversal_undone", `Undid reversal of ${snap.vendor || "entry"}`, null, { reversal_id: String(revId) });
      showNotification("Restored ✓");
    });
    return revId;   // the committed reversal id — caller gates "✓ voided" on this (O78)
  };

  // Soft-delete one or more contracts with a single Undo toast that restores the batch.
  const softDeleteContracts = async (list, byAI=false) => {
    const items = (list || []).filter(Boolean);
    if (!items.length) return;
    const uid = session?.user?.id || null;
    const snaps = items.map(c => ({ ...c }));
    // ★ C362 — WRITE FIRST, THEN REMOVE FROM SCREEN, AND ONLY WHAT LANDED. This filtered the
    // rows out of state, ran an UNCHECKED update per row (`error` only — zero rows counted
    // as committed), and said "Deleted — tap Undo" whatever happened: O124(c) on contracts.
    let committed = 0, anyError = false;
    const gone = [];
    for (const s of snaps) {
      const sDbId = s.db_id || contractDbIdsRef.current.get(String(s.id)) || null;   // C595
      if (!sDbId) { committed++; gone.push(s); continue; }   // session-only contract (never persisted) — already gone for good
      if (!currentCompany?.id) { anyError = true; continue; }
      const r = await checkedRowUpdate({
        supabase, table: "contracts", id: sDbId, companyId: currentCompany.id,
        patch: { deleted_at: new Date().toISOString(), deleted_by: uid }, label: "softDeleteContracts",
      });
      if (!r.ok) { anyError = true; continue; }
      committed++; gone.push(s.db_id ? s : { ...s, db_id: sDbId });   // the undo restores by this id
    }
    // The audit row says what happened, written after it did (C240): before this every
    // snapshot was audited as deleted BEFORE the write, beside the failure that contradicted it.
    gone.forEach(s => logAudit("contract_deleted", `Deleted contract: ${s.counterparty || s.contract_type || "contract"}`, s, null, byAI ? "AI Chat" : "owner"));
    const idset = new Set(gone.map(s => String(s.id)));
    setContracts(prev => prev.filter(c => !idset.has(String(c.id))));
    if (anyError) {
      const kept = snaps.length - gone.length;
      logAudit("contract_delete_failed", `Couldn't delete ${kept} of ${snaps.length} contract${snaps.length===1?"":"s"} — still in place`, null, { attempted: snaps.length, deleted: gone.length });
      showNotification(gone.length
        ? `Removed ${gone.length} of ${snaps.length} — ${kept} couldn't be removed and ${kept === 1 ? "is" : "are"} still here.`
        : `Couldn't remove ${snaps.length === 1 ? "that contract" : "those contracts"} — nothing was changed.`, "error");
      if (!gone.length) return { ok: false, committed: 0 };
    }
    const label = gone.length === 1 ? (gone[0].counterparty || "contract") : `${gone.length} contracts`;
    showNotification(`Deleted ${label} — tap Undo to restore`, "success", async () => {
      // Same shape as the invoice undo above: write first, and only claim it once the
      // database agrees. The old order put the contracts back on screen and THEN wrote,
      // inside a loop whose result nobody read.
      const dbIds = gone.map((s) => s.db_id).filter(Boolean);
      if (currentCompany?.id && dbIds.length) {
        const r = await checkedIdsUpdate({
          supabase, table: "contracts", ids: dbIds, companyId: currentCompany.id,
          patch: { deleted_at: null, deleted_by: null }, label: "restoreContracts",
        });
        if (!r.ok) {
          logAudit("contract_restore_failed", `Couldn't restore ${label} — still deleted`, null, { attempted: dbIds.length });
          showNotification(`Couldn't undo that — ${label} is still deleted.`, "error");
          return;
        }
      }
      setContracts(prev => { const have = new Set(prev.map(c => String(c.id))); return [...gone.filter(s => !have.has(String(s.id))), ...prev]; });
      logAudit("contract_restored", `Restored ${gone.length} contract${gone.length===1?"":"s"}`, null, null);
      showNotification("Restored ✓");
    });
    return { ok: !anyError && committed > 0, committed };   // caller gates "✓ removed" on this (O78)
  };
  const softDeleteContract = (contract, byAI=false) => softDeleteContracts([contract], byAI);
  const contractDbIdsRef = useRef(new Map());   // C595 — local contract id → its database row

  // ── Chat-action persistence (O78 / O51) ────────────────────────────────────
  // Every AI chat mutation must DURABLY write + be VERIFIED, then re-sync the local
  // read-model from DB truth. These resolve the normalized FKs the tables require, then
  // route through the verified write helpers (src/lib/chatActions.js). On failure they
  // return { ok:false } so the chat reply surfaces it honestly (never a false "✓ done").
  const _norm = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  // vendor name → contacts.id (vendor_rules.contact_id is NOT NULL). create=true makes one
  // when absent (adding a rule for a not-yet-known vendor); delete paths pass create=false.
  const resolveContactId = async (name, type = "vendor", create = true) => {
    if (!currentCompany?.id || !name) return null;
    try {
      const { data } = await readAllRows(() => supabase.from("contacts").select("id, name").eq("company_id", currentCompany.id).is("deleted_at", null).order("id"));   // C569 — a match past row 1,000 was missed, minting a duplicate
      const hit = (data || []).find(c => _norm(c.name) === _norm(name));
      if (hit) return hit.id;
      if (!create) return null;
      const { data: made, error } = await supabase.from("contacts")
        .insert({ company_id: currentCompany.id, name, type: type || "vendor" }).select("id").single();
      if (error || !made) { console.warn("[resolveContactId] create failed:", error?.message); return null; }
      return made.id;
    } catch (e) { console.warn("[resolveContactId]", e?.message); return null; }
  };
  // gl_code → accounts.id, creating the account if missing (mirrors persistRecode).
  // ── REUSING WHAT WE ALREADY READ FROM A DOCUMENT (O113 proposal 3) ───────────
  // Identical bytes re-uploaded used to re-run the whole pipeline. C193 already hashes every
  // document to dedupe the library, so the key costs nothing new.
  //
  // ★ ONLY THE BYTE-DERIVED ANSWERS COME BACK — what kind of document it is, and what was on
  // it. The ACCOUNT it belongs to is never reused: that depends on the company's chart, which
  // changes, and reusing it would book a re-uploaded document to a chart that no longer
  // exists — silently, and looking identical to a correct answer.
  const priorExtraction = async (contentHash) => {
    if (!contentHash || !currentCompany?.id) return null;
    try {
      const { data } = await supabase.from("documents")
        .select("id, name, extraction, extraction_version")
        .eq("company_id", currentCompany.id).eq("content_hash", contentHash)
        .not("extraction", "is", null).limit(1).maybeSingle();
      if (!data) return null;
      const check = usableExtraction(data);
      // A miss REPORTS why. "We re-read it" and "we had nothing usable" are different facts,
      // and a stale-version miss is the one worth seeing after a prompt change.
      if (!check.ok) { console.info(`[extraction] re-reading — ${check.reason}`); return null; }
      return { doc: data, ...check };
    } catch (e) { console.warn("[extraction] cache lookup skipped:", e?.message || e); return null; }
  };
  const storeExtraction = async (documentId, { classify = null, extract = null } = {}) => {
    const payload = extractionToStore({ classify, extract });
    if (!documentId || !payload) return;
    // Best-effort and non-blocking: a failure here costs one AI call next time, nothing more.
    // It is logged rather than swallowed so "the cache never hits" has somewhere to look.
    const r = await checkedRowUpdate({
      supabase, table: "documents", id: documentId, companyId: currentCompany?.id,
      patch: { extraction: payload, extraction_version: EXTRACTION_VERSION }, label: "storeExtraction",
    });
    if (!r.ok) console.warn("[extraction] not stored — the next upload of these bytes will re-read them");
  };

  const resolveAccountId = async (glCode, glName) => {
    if (!currentCompany?.id || !glCode) return null;
    const live = getAccountByCode(glCode)?.db_id;
    if (live) return live;
    try {
      const { data: row } = await supabase.from("accounts").select("id").eq("company_id", currentCompany.id).eq("code", glCode).maybeSingle();
      if (row?.id) return row.id;
      // ── O109 — THE ASSISTANT MAY RECOGNISE AN ACCOUNT, NEVER INVENT ONE ────────
      // This is reached from the AI action path (`add_rule` / `set_contact_rule` /
      // `add_recurring`), so **a number the model made up could mint a permanent account on
      // a client's chart** — and the client asked a question in chat, not for their chart to
      // be reorganised. It used to create whatever it was handed, audibly but silently to
      // the user.
      //
      // ★★ THE SPLIT IS BETWEEN RECOGNISING AND INVENTING, and it is not "always refuse":
      //   · a code in the CANONICAL chart but missing from this company is a RECOGNISABLE
      //     account an older company simply predates (exactly what the `O35` audit found for
      //     merchant fees on eight of eleven). Refusing it would break "make a rule for
      //     Marketing" on a company that lacks 6300 — real work, refused for a bookkeeping
      //     reason the person cannot see. It is created, and now SAID OUT LOUD, because §9's
      //     rule is that an action whose effect is invisible will be repeated.
      //   · a code in NEITHER chart is a number the model produced from nothing. **REFUSED.**
      //     There is no reading under which inventing a general-ledger account on someone's
      //     books is the right answer to a chat message.
      const def = CHART_OF_ACCOUNTS.find(a => a.code === glCode);
      if (!def) {
        logAudit("ai_account_invention_refused", `Refused to create account ${glCode} "${glName || glCode}" — it is not in the chart of accounts`, null, { code: glCode, name: glName || null, site: "resolveAccountId" });
        showNotification(`I don't have an account numbered ${glCode} for you, and I won't add one on my own. Add it in Settings first, or tell me which existing account to use.`, "error");
        return null;
      }
      const { data: made, error } = await supabase.from("accounts")
        .insert(buildAccountInsert({ companyId: currentCompany.id, code: glCode, name: glName || def?.name || glCode, category: def?.category })).select("id").single();
      if (error || !made) { console.warn("[resolveAccountId] create failed:", error?.message); return null; }
      logAudit("account_materialized", `Added "${glName || def?.name || glCode}" to the categories while setting up a rule — it was not in this company's list`, null, { code: glCode, name: glName || def?.name || glCode, in_default_chart: true, site: "resolveAccountId" });
      showNotification(`Added ${def.name} to your categories — you didn't have one.`);
      return made.id;
    } catch (e) { console.warn("[resolveAccountId]", e?.message); return null; }
  };

  // add_rule / set_contact_rule (rule part): one active vendor→account rule per contact.
  const persistChatRule = async ({ vendor, gl_code, gl_name, project, business_pct = null }) => {
    if (!currentCompany?.id) return { ok: false, error: "no company" };
    const contactId = await resolveContactId(vendor, "vendor", true);
    const accountId = await resolveAccountId(gl_code, gl_name);
    if (!contactId || !accountId) return { ok: false, error: "couldn't resolve vendor or account" };
    // replace any existing active rule for this contact, then insert+verify the new one.
    await deleteVerified(supabase, "vendor_rules", { company_id: currentCompany.id, contact_id: contactId });
    const pct = cleanPct(business_pct);   // C819 — a bill split between the business and the owner (migration 109)
    const res = await insertVerified(supabase, "vendor_rules", { ...buildVendorRuleRow({ companyId: currentCompany.id, contactId, accountId, project }), ...(pct ? { business_pct: pct } : {}) });
    if (res.ok) setRules(prev => [...prev.filter(r => _norm(r.vendor) !== _norm(vendor)), { id: res.row.id, vendor, gl_code, gl_name, project: project || null, ...(pct ? { business_pct: pct } : {}) }]);
    return res;
  };
  // delete_rule: scoped delete (O51) of this vendor's rule — verified gone, resynced.
  const deleteChatRule = async (vendor) => {
    if (!currentCompany?.id) return { ok: false, error: "no company" };
    const contactId = await resolveContactId(vendor, "vendor", false);
    if (!contactId) { setRules(prev => prev.filter(r => _norm(r.vendor) !== _norm(vendor))); return { ok: true, deleted: false }; } // no contact → no rule
    const res = await deleteVerified(supabase, "vendor_rules", { company_id: currentCompany.id, contact_id: contactId });
    if (res.ok) setRules(prev => prev.filter(r => _norm(r.vendor) !== _norm(vendor)));
    return res;
  };
  // add_recurring: expense recurring net-to-cash (debit expense / credit cash).
  const persistChatRecurring = async ({ name, vendor, amount, gl_code, gl_name, frequency, next_date, project }) => {
    if (!currentCompany?.id) return { ok: false, error: "no company" };
    const debitAccountId = await resolveAccountId(gl_code, gl_name);
    const creditAccountId = getAccountByRole("cash")?.db_id || await resolveAccountId(rc("cash"), rn("cash"));
    if (!debitAccountId || !creditAccountId) return { ok: false, error: "couldn't resolve accounts" };
    const row = buildRecurringRow({
      companyId: currentCompany.id, name, contactId: null, amount, debitAccountId, creditAccountId,
      frequency, nextDate: next_date || todayLocal(), project,
    });
    // C537 — a frequency we cannot represent is refused with the reason, not quietly made monthly.
    if (!row) return { ok: false, error: `I can't set up a charge "${frequency}" — I can do weekly, monthly, quarterly or annual.` };
    const contactId = vendor ? await resolveContactId(vendor, "vendor", true) : null;
    const res = await insertVerified(supabase, "recurring_transactions", { ...row, contact_id: contactId || null });
    if (res.ok) setRecurring(prev => [{ id: res.row.id, name, vendor: vendor || "", amount: parseFloat(amount) || 0, gl_code, gl_name, frequency: res.row.frequency, next_date: res.row.next_date, last_run: null, active: true, created_at: res.row.created_at }, ...prev]);
    return res;
  };
  // ★ C360 — THE RECURRING SCREEN WRITES THROUGH THE SAME PATH THE CHAT DOES. Its "+ Add"
  // was a setState and its "Post now" put an entry in React state, wrote an audit row saying
  // it had posted, and never called `bookToDb` — the C288 shape, on a screen a client can
  // reach through Settings. One writer for a rule (`persistChatRecurring`, verified insert),
  // and the run is RECORDED on the row so a reload cannot offer the same month again.
  const createRecurring = (args) => persistChatRecurring(args);
  // ★ C364 — the posted/dismissed markers on an unknown-document record are written back.
  // An in-session-only record (no durable document) returns ok — there is no row to keep in
  // step, and the marker is honest for this sitting.
  const persistUnknownDocPatch = async (doc, patch) => {
    if (!isDbUnknownDocId(doc?.db_id)) return { ok: true, inSession: true };
    return checkedRowUpdate({ supabase, table: "unknown_documents", id: doc.db_id, companyId: currentCompany?.id, patch, label: "unknownDocPatch" });
  };
  const recordRecurringRun = async (id, { last_run, next_date }) => {
    if (id == null || typeof id === "number") return { ok: false, error: "recurring isn't saved yet" };
    return updateVerified(supabase, "recurring_transactions", id, recurringRunPatch({ last_run, next_date }));   // C525 — the column is last_run_date
  };
  // C398 — the Recurring screen's Pause/Resume and Delete were `setRecurring` only (the
  // C360/C397 shape a third time on one screen): the row came back on reload, still active,
  // and a "deleted" charge kept posting. Both write through the chat's verified helpers.
  const setRecurringActive = async (r, active) => {
    if (r?.id == null || typeof r.id === "number") return { ok: false, error: "this recurring charge isn't saved yet" };
    const res = await updateVerified(supabase, "recurring_transactions", r.id, { active: !!active });
    if (res.ok) setRecurring(prev => prev.map(x => x.id === r.id ? { ...x, active: !!active } : x));
    return res;
  };
  const removeRecurring = async (r) => {
    if (r?.id == null || typeof r.id === "number") { setRecurring(prev => prev.filter(x => x.id !== r?.id)); return { ok: true, local: true }; }
    const res = await deleteVerified(supabase, "recurring_transactions", { id: r.id, company_id: currentCompany?.id });
    if (res.ok) { setRecurring(prev => prev.filter(x => x.id !== r.id)); logAudit("recurring_deleted", `Deleted recurring charge: ${r.name}`, { name: r.name, amount: r.amount }, null); }
    return res;
  };
  // C398 — the bank-accounts × on Settings filtered local state; the row was back on reload
  // (the load reads active=true, so "removed" is `active: false`, checked).
  const removeBankAccount = async (ba) => {
    if (!isDbId(ba?.id)) { setBankAccounts(prev => prev.filter(b => b.id !== ba?.id)); return { ok: true, local: true }; }
    // ★ C722 — an account the books still hold money in is not removed: its category dropped out of
    // "cash on hand" while the balance sheet kept it, so Home's cash fell by the balance (§12: Home's
    // cash IS the balance sheet's). Shared categories (the main Cash) are not this account's alone.
    {
      const code = ba?.gl_code;
      const shared = !code || String(code) === String(rc("cash")) || (bankAccounts || []).some(b => b && b.id !== ba.id && String(b.gl_code) === String(code));
      const bal = !shared ? glAccountBalance(code, invoicesRef.current || []) : 0;
      if (!shared && Math.abs(bal) >= 0.005) {
        showNotification(`${ba.name || "This account"} still shows ${fmtMoney(Math.abs(bal))} in your books, so it can't be removed yet — record the transfer that emptied it (or its closing statement) first.`, "error");
        return { ok: false, error: "balance" };
      }
    }
    const r = await checkedRowUpdate({ supabase, table: "bank_accounts", id: ba.id, companyId: currentCompany?.id, patch: { active: false }, label: "removeBankAccount" });
    if (r.ok) { setBankAccounts(prev => prev.filter(b => b.id !== ba.id)); logAudit("bank_account_removed", `Bank account removed: ${ba.name || ba.id}`, { name: ba.name, gl_code: ba.gl_code }, null); }
    return r;
  };
  // pause_recurring: flip active=false on the persisted row, verified.
  const pauseChatRecurring = async (name) => {
    const target = (recurring || []).find(r => _norm(r.name) === _norm(name));
    if (!target) return { ok: false, error: "no matching recurring" };
    if (target.id == null || typeof target.id === "number") return { ok: false, error: "recurring isn't saved yet" };
    const res = await updateVerified(supabase, "recurring_transactions", target.id, { active: false });
    if (res.ok) setRecurring(prev => prev.map(r => r.id === target.id ? { ...r, active: false } : r));
    return res;
  };
  // retag_project: project lives on journal_entry_lines.project (per line), so update every
  // line of the target entries, then VERIFY the read-back. (flatten now reads project back so
  // a refresh shows the tag — src/lib/ledger.js.)
  // C477 — ONE WRITER for `journal_entry_lines.project`, read back to verify the VALUE
  // (a read-back is the stronger check here — see C274). Used by the AI retag and by the
  // booking paths, so a project reaches the database by exactly one route.
  const stampLineProject = async (jeIds, project) => {
    const dbIds = [...new Set((Array.isArray(jeIds) ? jeIds : [jeIds]).filter(Boolean).map(String))];
    if (!currentCompany?.id) return { ok: false, error: "no company" };
    if (!dbIds.length) return { ok: false, error: "entries aren't saved yet" };
    const { error } = await supabase.from("journal_entry_lines").update({ project }).in("journal_entry_id", dbIds).eq("company_id", currentCompany.id);
    if (error) return { ok: false, error: error.message };
    const { data: chk } = await supabase.from("journal_entry_lines").select("journal_entry_id, project").in("journal_entry_id", dbIds).eq("company_id", currentCompany.id);
    if (!Array.isArray(chk) || !chk.length || !chk.every(r => r.project === project)) return { ok: false, error: "project did not persist on the entry lines" };
    return { ok: true };
  };
  const persistChatRetagProject = async (invoiceIds, project) => {
    if (!currentCompany?.id) return { ok: false, error: "no company" };
    const ids = new Set((invoiceIds || []).map(String));   // C546 — string-normalised, as the resolver is
    const dbIds = [...new Set(invoices.filter(i => ids.has(String(i.id))).map(i => i.db_entry_id).filter(Boolean))];
    if (!dbIds.length) return { ok: false, error: "entries aren't saved yet" };
    const w = await stampLineProject(dbIds, project);
    if (!w.ok) return w;
    setInvoices(prev => prev.map(inv => ids.has(String(inv.id)) ? { ...inv, project } : inv));
    if (!allProjects.includes(project)) setCustomProjects(p => [...p, project]);
    return { ok: true };
  };
  // add_contact / update_contact / set_contact_rule (contact part): write + verify a contact.
  const persistChatContact = async ({ name, contact_type, email, phone, payment_terms, notes, tags, min_expected, max_expected, gl_code, gl_name }, updates) => {
    if (!currentCompany?.id || !name) return { ok: false, error: "missing company/name" };
    try {
      const { data: list } = await readAllRows(() => supabase.from("contacts").select("*").eq("company_id", currentCompany.id).order("id"));   // C569
      const existing = (list || []).find(c => _norm(c.name) === _norm(name));
      const ALLOWED = ["email", "phone", "payment_terms", "notes", "tags", "type", "expected_min", "expected_max"];
      const payload = updates
        ? Object.fromEntries(Object.entries(updates).filter(([k]) => ALLOWED.includes(k)).map(([k, v]) => [k, k === "type" ? normalizeContactType(v) : v]))   // C535
        : { company_id: currentCompany.id, name, type: normalizeContactType(contact_type), email: email || null, phone: phone || null, payment_terms: payment_terms || null, notes: notes || null, tags: tags || [], expected_min: min_expected || null, expected_max: max_expected || null };
      if (updates && !Object.keys(payload).length) return { ok: false, error: "no recognized fields to update" };
      // ★ C609 — AN EXISTING CONTACT IS UPDATED WITH WHAT WAS SAID, NEVER WITH BLANKS. Without
      // `updates`, `payload` is a whole NEW record — email, phone, terms and notes null, tags
      // empty — and it was written over the existing contact. "Always put Ace Plumbing under
      // Repairs" (a vendor rule, which comes here with only a name and a category) erased Ace's
      // saved email, phone and payment terms. On an existing row only the fields actually given
      // are written; name and company never change.
      const writePayload = existing && !updates ? chatContactPatch(payload, { typeGiven: !!contact_type }) : payload;
      let row, error;
      if (existing && !Object.keys(writePayload).length) ({ data: row, error } = await supabase.from("contacts").select("*").eq("id", existing.id).single());
      else if (existing) ({ data: row, error } = await supabase.from("contacts").update(writePayload).eq("id", existing.id).select().single());
      else ({ data: row, error } = await supabase.from("contacts").insert(payload).select().single());
      if (error || !row?.id) return { ok: false, error: error?.message || "no row returned" };
      const { data: confirmed } = await supabase.from("contacts").select("*").eq("id", row.id).maybeSingle();
      if (!confirmed) return { ok: false, error: "contact missing after write" };
      setContacts(prev => {
        const i = prev.findIndex(c => _norm(c.name) === _norm(name));
        const merged = { ...(i >= 0 ? prev[i] : {}), ...confirmed, id: confirmed.id, db_id: confirmed.id, fromContact: true, min_expected: confirmed.expected_min, max_expected: confirmed.expected_max };
        if (i >= 0) { const u = [...prev]; u[i] = merged; return u; }
        return [merged, ...prev];
      });
      // optional GL rule (add_contact / set_contact_rule with a gl_code)
      if (gl_code) { await persistChatRule({ vendor: name, gl_code, gl_name, project: null }); }
      return { ok: true, row: confirmed };
    } catch (e) { return { ok: false, error: String(e?.message || e) }; }
  };

  // ── TIER 1 #10 — SETTING A VENDOR'S 1099 FLAG, FOR REAL ─────────────────────
  // ★★ THE TOGGLE NEVER WROTE TO THE DATABASE. It called `setContacts` and `logAudit` and
  // stopped — so flagging a vendor for a 1099 LOOKED done (the badge flipped, an audit row
  // appeared) and was gone on the next reload. The §9 rule this breaks is the harshest one
  // in the file: an action whose effect is invisible will be repeated — except here the
  // effect was visible and had simply not happened.
  //
  // ★ WHY IT MATTERS MORE THAN A NORMAL LOST WRITE: this flag decides who gets a 1099 filed
  // under the accountant's name at year end. A silent revert means a vendor the CPA
  // deliberately marked comes back unmarked, and nobody is told.
  //
  // ▶ DELIBERATELY NOT DERIVED. Eligibility (services vs goods, the payee's entity type,
  // the $600 threshold) is TIER 3 and is NOT computed here. The flag stays OFF by default —
  // which the database already enforces (`is_1099 boolean default false not null`) — and
  // goes on only when a human sets it. An automatic guess would be exactly the wrong thing
  // to be confidently wrong about.
  // ★★★ `setVendor1099` REMOVED (C316) — IT WROTE A FIELD NOBODY READS. Since C256 made
  // 1099 eligibility a DERIVATION, `contacts.is_1099` is consulted by nothing: the Tax
  // page, `form1099.js` and the AI context all read `is_1099_exempt` and `business_type`
  // instead. So the badge it drove was a control that changed nothing — and could show
  // "1099 ✓" on a vendor the Tax page correctly reports as goods-only. The human's real
  // levers into the derivation are the two fields that ARE read, and both already have UI.

  // ── O111 — THE ALIAS INDEX ───────────────────────────────────────────────────
  // Built from `contacts`, so it changes when a person adds or removes an alias and never
  // otherwise. `applyAlias` is a Map lookup by design: no scoring, no fuzzy match, no "did
  // you mean". A suggestion engine is O106 — a different feature with a different risk
  // profile — and this one only ever applies a merge a human has already asserted.
  const aliasIndex = useMemo(() => buildAliasIndex(contacts), [contacts]);

  const persistContact = async (contact) => {
    if (!currentCompany?.id) return { ok: false, error: "no company", row: null };
    try {
      const base = {
        company_id: currentCompany.id, name: contact.name,
        type: contact.type||"vendor", email: contact.email||null,
        phone: contact.phone||null, payment_terms: contact.payment_terms||null,
        is_1099: contact.is1099||false, ein: contact.ein||null,
        expected_min: contact.min_expected||null, expected_max: contact.max_expected||null,
        notes: contact.notes||null, tags: contact.tags||[],
        // O111 — other names this supplier appears under. Asserted by a person; never
        // inferred. Dropped by the pre-migration fallback below if `082` isn't applied yet.
        aliases: Array.isArray(contact.aliases) ? contact.aliases : [],
      };
      // Extra fields need migrations 004 + 007 — include them but fall back
      // (drop them) if the columns don't exist yet, so contact saving never breaks.
      const extra = {
        website: contact.website||null, payment_url: contact.payment_url||null,
        business_type: contact.business_type||null, ein_ssn: contact.ein_ssn||null,
        mailing_address: contact.mailing_address||null,
        is_1099_exempt: contact.is_1099_exempt ?? false, sent_1099_2025: contact.sent_1099_2025 ?? false,
        ...(Array.isArray(contact.sent_1099_years) ? { sent_1099_years: contact.sent_1099_years } : {}),   // C573 — migration 094
        vendor_account_number: contact.vendor_account_number||null, tax_id: contact.tax_id||null,
      };
      const normKey = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const dbId = contactDbId(contact);
      let conflictNoop = false;
      const run = async (payload) => {
        if (dbId) return await supabase.from("contacts").update(payload).eq("id", dbId).select().single();
        // New contact: upsert on the (company_id, name_key) unique index (migration 012)
        // so two concurrent uploads of the same vendor can't both insert.
        // ignoreDuplicates → ON CONFLICT DO NOTHING (never overwrites an existing row).
        let res = await supabase.from("contacts")
          .upsert(payload, { onConflict: "company_id,name_key", ignoreDuplicates: true })
          .select().maybeSingle();
        if (res.error && /name_key|on conflict|unique or exclusion/i.test(res.error.message || "")) {
          // Migration 012 not applied — fall back to a plain insert.
          return await supabase.from("contacts").insert(payload).select().single();
        }
        if (res.error || res.data) return res;
        // Conflict (row already existed) returned no row — fetch it to recover its id.
        // ★ C361 — and SAY that nothing was written: the fields the caller handed us were
        // dropped by ON CONFLICT DO NOTHING. For an invoice-driven enrichment that is the
        // intended never-overwrite; for a form it is a lost edit, and `ok` must not be true.
        conflictNoop = true;
        return await supabase.from("contacts").select("*")
          .eq("company_id", currentCompany.id).eq("name_key", normKey(payload.name)).maybeSingle();
      };
      let { data, error } = await run({ ...base, ...extra });
      if (error && /website|payment_url|business_type|ein_ssn|mailing_address|is_1099_exempt|sent_1099|vendor_account_number|tax_id|column/i.test(error.message||"")) {
        console.warn("contacts missing extra columns; saving core fields only. Apply migrations 004 + 007.");
        ({ data, error } = await run(base));
      }
      if (error) {
        // Surface the real reason (RLS, NOT NULL, etc.) instead of failing silently.
        console.error(`[contacts] persist FAILED (company_id=${currentCompany.id}):`, error.message || error, error.hint || "");   // C825 — no contact name; `details` can echo row values
      }
      if (!dbId && data) setContacts(prev => prev.map(c => c.id===contact.id ? {...c, db_id: data.id} : c));
      if (!error && conflictNoop) {
        return { ok: false, error: `A contact named "${contact.name}" already exists — nothing was changed.`, row: data || null, conflict: true };
      }
      // ★ RETURNS A VERDICT NOW. It returned nothing, so every caller wanting to say "saved ✓"
      // had to assume — and an assumed success on a write that silently did nothing is the
      // class this codebase keeps finding. Existing callers ignore the value and are
      // unaffected; the new ones gate their sentence on it.
      return { ok: !error, error: error ? (error.message || String(error)) : null, row: data || null };
    } catch(e) {
      console.error("persistContact error:", e);
      return { ok: false, error: e?.message || String(e), row: null };
    }
  };

  // Auto-create or enrich a vendor/customer contact from an uploaded invoice's extracted details.
  const recentContactsRef = useRef(new Set());
  const createOrUpdateContact = (data) => {
    
    if (!data || !(data.name||"").trim()) { console.warn("[contacts] skipped — no vendor name in extracted data"); return; }
    const name = data.name.trim();
    const norm = s => (s||"").toLowerCase().replace(/[^a-z0-9]/g,"");
    const n = norm(name); if (!n) return;   // still the dedupe key for the in-flight race guard below
    const fields = {
      email: data.email||"", phone: data.phone||"", website: data.website||"",
      payment_terms: data.payment_terms||"", mailing_address: data.address||"",
      vendor_account_number: data.account_number||"", tax_id: data.tax_id||"",
      gl_code: data.gl_code||"", gl_name: data.gl_name||"",
    };
    // ★ C366 — EXACT canonical key through the alias index (the Vendors tab's own join),
    // never substring containment: "SYSCO FUEL" used to find "SYSCO" and pour its details in.
    const existing = findContactForName(contacts, name, aliasIndex);
    if (existing) {
      // Update empty fields only — never overwrite existing data.
      const merged = { ...existing }; let changed = false;
      Object.entries(fields).forEach(([k,v]) => { if (v && !merged[k]) { merged[k] = v; changed = true; } });
      
      if (!changed) return;
      setContacts(prev => prev.map(c => c.id===existing.id ? merged : c));
      // ★ C361 — the audit row says "updated" only when the write landed; before this the
      // enrichment of a LOADED contact was silently dropped and still audited as done.
      persistContact(merged).then(r => {
        if (r?.ok) logAudit("contact_updated", `Contact ${name} updated from invoice`, null, { name });
        else console.warn(`[contacts] enrichment of "${name}" did not land: ${r?.error || "unknown"}`);
      });
    } else {
      if (recentContactsRef.current.has(n)) {  return; }
      recentContactsRef.current.add(n);
      
      const created = { id: Date.now()+Math.random(), name, type: data.type||"vendor", ...fields, fromContact: true, created_at: new Date().toISOString() };
      setContacts(prev => [created, ...prev]);
      persistContact(created);
      logAudit("contact_created", `Contact ${name} auto-created from invoice upload`, null, { name });
      showNotification(`Added ${name} to your contacts`);
    }
  };

  // ── SMART GAAP CLASSIFICATION ──────────────────────────────────────────────
  // Detects expenses that need a clarifying question before they can be booked
  // correctly under GAAP, and books the answer (incl. prepaid amortization).
  const fmtMoney = fmtSignedMoney;
  // Resolve a GL name from the company's actual chart of accounts (falls back to a label).
  const glName = (code, fallback="") => (CHART_OF_ACCOUNTS.find(a=>a.code===code)?.name) || fallback;
  // Tight, specific asset keywords — the capital check requires BOTH amount >= $2,000 AND
  // one of these. A dollar amount alone never triggers it (e.g. a $3,000 Stripe payout).
  const GAAP_ASSET_RE = /\b(laptop|computer|macbook|imac|ipad|iphone|tablet|monitor|printer|server|camera|equipment|machinery|furniture|desk|chair|vehicle|truck|forklift|appliance)\b|\bcar\b|software license|perpetual license/i;
  const GAAP_PREPAID_RE = /\b(annual|yearly|12[\s-]?months?|retainer)\b|insurance|maintenance contract|service agreement/i;
  const GAAP_LEASEHOLD_RE = /renovation|build[\s-]?out|leasehold|improvement|installation|flooring|remodel|contractor|construction|electrical work|plumbing/i;
  const GAAP_VEHICLE_RE = /\b(gas|fuel|mileage|auto|gasoline)\b/i;
  const GAAP_MEALS_RE = /\b(restaurant|meal|meals|dining|cafe|café|coffee|catering|lunch|dinner|bar|grill)\b|grubhub|doordash|uber eats|seamless/i;
  // Revenue received before the service is delivered → deferred revenue (#11). Conservative
  // signals only, so normal sales don't get asked.
  const GAAP_DEFERRED_REV_RE = /\b(deposit|retainer|advance|prepaid|prepayment|up[\s-]?front|paid in advance)\b/i;

  const buildGaapClarification = (invoice) => {
    // Revenue-side GAAP review (#11): a receipt that's an advance/deposit is deferred
    // revenue (a liability), not earned revenue. Ask only on clear advance signals.
    if (invoice.type === "revenue") {
      const rtext = `${invoice.description||""} ${invoice.vendor||""} ${invoice.notes||""}`.toLowerCase();
      if (GAAP_DEFERRED_REV_RE.test(rtext)) {
        return { gaap: true, invoice, gaapType: "deferred_revenue",
          question: `Is this payment for work you've already delivered, or paid in advance?`,
          explanation: `When a customer pays before you've done the work, that money isn't income yet — it becomes income as you deliver. If this was paid ahead, we'll count it as you earn it.`,
          options: [
            { label: "I've already done the work — count it as income now", bookAsIs: true,
              reasoning: `Recognized as revenue now — the performance obligation was already satisfied.` },
            { label: "They paid ahead of the work — count it as I deliver", deferredRevenueReceipt: true,
              reasoning: `Recorded as Deferred Revenue (2300): cash received before the service is delivered; recognize as revenue when earned.` },
          ] };
      }
      return null;
    }
    const amt = Number(invoice.amount) || 0;
    const text = `${invoice.description||""} ${invoice.vendor||""} ${invoice.notes||""}`.toLowerCase();
    const base = { gaap: true, invoice, suggestedCode: invoice.gl_code, suggestedName: invoice.gl_name };

    // A) Capital vs expense (ASC 360 materiality threshold)
    if (amt >= CAPITALIZE_CHECK_THRESHOLD && GAAP_ASSET_RE.test(text)) {
      const capitalize = shouldCapitalize(amt);   // C680 — the IRS de minimis safe harbor: $2,500 or less per item is expensed
      return { ...base, gaapType:"capital",
        question:`This looks like a larger purchase — how will you use it?`,
        explanation:`Bigger equipment you'll use for years gets spread across those years instead of counting all at once — that keeps your monthly profit accurate and matters for your taxes. So we just need to know how you'll use it and for how long.`,
        options:[
          { label: capitalize ? "Business use, and I'll use it more than a year" : "Business use, more than a year",
            gl_code: capitalize?rc("fixed_assets"):rc("office_supplies"), gl_name: capitalize?rn("fixed_assets"):rn("office_supplies"), depreciate: capitalize,
            usefulLifeMonths: capitalize ? suggestUsefulLifeMonths(text) : undefined,
            reasoning: capitalize
              ? `Capitalized as fixed asset per ASC 360 — user confirmed business use >1 year, amount ${fmtMoney(amt)} exceeds $2,500 threshold. Flagged for depreciation.`
              : `Expensed to de minimis equipment — business use but amount ${fmtMoney(amt)} is $2,500 or less (the IRS de minimis safe harbor).` },
          { label:"It's a subscription, or I'll use it under a year", gl_code:rc("technology_software"), gl_name:rn("technology_software"),
            reasoning:`Expensed to Technology — subscription or useful life under one year, so ASC 360 capitalization does not apply.` },
          { label:"Mostly personal use", gl_code:rc("office_supplies"), gl_name:rn("office_supplies"), nondeductible:true,
            reasoning:`Booked but flagged as primarily personal use — not deductible as a business expense.` },
        ] };
    }

    // B) Prepaid expenses (matching principle, ASC 340)
    if (GAAP_PREPAID_RE.test(text)) {
      return { ...base, gaapType:"prepaid",
        question:`How many months does this cover? If it's more than a few, we'll spread it out so your monthly profit stays accurate.`,
        explanation:`When you pay for several months up front, we spread the cost evenly across those months so a single month doesn't look artificially expensive.`,
        options:[
          { label:"3 months or less — just count it now", gl_code: invoice.gl_code, gl_name: invoice.gl_name,
            reasoning:`Expensed immediately — coverage is 3 months or less, so prepaid treatment isn't needed.` },
          { label:"6 months", prepaidMonths:6, reasoning:`Recorded as Prepaid Expenses (1300) and amortized evenly over 6 months from ${invoice.date} to ${invoice.gl_name}.` },
          { label:"12 months (annual)", prepaidMonths:12, reasoning:`Recorded as Prepaid Expenses (1300) and amortized evenly over 12 months from ${invoice.date} to ${invoice.gl_name}.` },
        ] };
    }

    // C) Leasehold improvements
    if (amt >= 1000 && GAAP_LEASEHOLD_RE.test(text)) {
      return { ...base, gaapType:"leasehold",
        question:`Is this a permanent improvement, and to a space you lease or own?`,
        explanation:`Permanent upgrades to your space get spread over the years you'll benefit from them; routine repairs just count right away. Is this a lasting improvement, and is the space rented or owned?`,
        options:[
          // ★ C723 — SPREAD, AS THE REASONING ALWAYS SAID. This booked to an asset with no schedule, so the
          // improvement sat on the balance sheet forever and never reached the profit and loss. A leasehold
          // improvement is equipment (ASC 360), spread over the SHORTER of its life and the lease: the lease
          // on file when there is one, else 15 years (the recovery period for qualified improvements).
          { label:"Permanent improvement to a space I LEASE", gl_code:rc("fixed_assets"), gl_name:rn("fixed_assets"), depreciate:true,
            usefulLifeMonths: leaseholdLifeMonths(contracts, todayLocal()),
            reasoning:`Capitalized as a leasehold improvement (fixed assets, ASC 360) — permanent improvement to leased space, spread over the shorter of its life and the remaining lease (${leaseholdLifeMonths(contracts, todayLocal())} months).` },
          { label:"Permanent improvement to a space I OWN", gl_code:rc("fixed_assets"), gl_name:rn("fixed_assets"), depreciate:true,
            reasoning:`Capitalized to Fixed Assets (1500) — permanent improvement to owned property, depreciate over its useful life.` },
          { label:"It's a repair / maintenance", gl_code:rc("repairs_maintenance"), gl_name:rn("repairs_maintenance"),
            reasoning:`Expensed as repairs & maintenance (6250) — routine upkeep, not a capital improvement.` },
        ] };
    }

    // D) Vehicle operating costs (business-use percentage)
    // ★ THE ACCOUNT DECIDES WHETHER THIS QUESTION IS EVEN COHERENT. `GAAP_VEHICLE_RE`
    // matches the word "fuel", and a dumpster invoice's "Fuel surcharge" line asked a
    // waste-services bill whether the VEHICLE is used for business (Red River drive).
    // A charge booked to Waste Removal is not a vehicle expense however the text reads.
    if (GAAP_VEHICLE_RE.test(text) && gaapQuestionFitsAccount("vehicle", invoice)) {
      const mk = pct => ({ label: pct===100?"100% business use":`Mixed — about ${pct}% business`, vehiclePct:pct, gl_code: invoice.gl_code, gl_name: invoice.gl_name,
        reasoning: pct===100 ? `Fully deductible — user confirmed 100% business use.`
          : `Business use ${pct}% — deductible portion ${fmtMoney(amt*pct/100)} of ${fmtMoney(amt)}; remainder is personal and not deductible.` });
      return { ...base, gaapType:"vehicle",
        question:`Is this vehicle used only for business, or mixed personal/business?`,
        explanation:`Only the business-use portion of vehicle costs is deductible. Roughly how much of this vehicle's use is for business?`,
        options:[ mk(100), mk(75), mk(50) ] };
    }

    return null;
  };

  // Books a prepaid invoice through the deterministic builders + canonical multi-line
  // path: capitalize (Dr Prepaid 1300 / Cr A/P) then post the full straight-line
  // amortization schedule (Dr expense / Cr Prepaid, monthly, last month absorbs
  // rounding so Σ === the capitalized amount). Was inline + via bookToDb with a
  // round(amt/months) per-month that left a few cents stranded in 1300.
  const bookPrepaid = async (inv, months, opt = {}) => {
    const amt = Number(inv.amount) || 0;
    const prepaidCode = rc("prepaid_expenses"), prepaidName = rn("prepaid_expenses");
    const startDate = inv.date || todayLocal();

    const capEntry = buildPrepaidCapitalizeEntry({
      amount: amt, prepaidCode, offsetCode: rc("accounts_payable"),
      date: startDate, vendor: inv.vendor,
      description: `Prepaid – ${inv.vendor || inv.gl_name || "expense"}`,
      meta: { kind: "prepaid_capitalize", prepaid_months: months },
    });
    if (!capEntry || !capEntry.balanced) { showNotification("Couldn't record the prepaid asset.", "error"); return; }
    const capId = await persistMultiLineEntry(capEntry);   // cutoff-guarded
    if (!capId) return;                                    // failure already surfaced
    try { relinkDocsForInvoice(inv.id, capId); } catch {}  // keep the source doc linked
    if (inv._contact) createOrUpdateContact({ ...inv._contact, gl_code: prepaidCode, gl_name: prepaidName });

    const sched = buildPrepaidSchedule({
      total: amt, months, startDate, expenseCode: inv.gl_code, prepaidCode,
      label: inv.description || inv.gl_name || "Prepaid",
    });
    // ★ C363 — each month's result is read. A schedule row that failed to post left its
    // share stranded in Prepaid forever with the ✓ saying the whole spread was recorded.
    const missed = [];
    for (const je of sched.entries) { const id = await persistMultiLineEntry(je); if (!id) missed.push(je); }
    if (missed.length) {
      const stranded = missed.reduce((t, je) => t + (je.lines || []).reduce((u, l) => u + (Number(l.debit) || 0), 0), 0);
      logAudit("prepaid_schedule_incomplete", `${inv.vendor} · ${fmtMoney(amt)} recorded as paid in advance, but ${missed.length} of ${sched.entries.length} monthly entries did not post — ${fmtMoney(stranded)} has not been spread yet`, null, { vendor: inv.vendor, amount: amt, months, missed: missed.length, stranded, capitalize_entry_id: String(capId) });
      try { await loadAllData(); } catch {}
      showNotification(`Recorded as prepaid — but ${missed.length} of ${sched.entries.length} monthly entries couldn't be posted, so ${fmtMoney(stranded)} will stay in Prepaid until they're added. Let us know.`, "error");
      return capId;   // the document IS recorded (the capitalization landed); what is missing is said above
    }

    logAudit("invoice_booked", `${inv.vendor} · ${fmtMoney(amt)} recorded as paid in advance, spread over ${months} months`, null, { vendor: inv.vendor, amount: amt, gl_code: prepaidCode, months });
    try { await loadAllData(); } catch {}
    showNotification(`Recorded as prepaid — spread over ${months} months ✓`);
    return capId;
  };

  // Applies the user's answer to a GAAP clarification card and books the entry.
  // #11 deferred-revenue receipt: cash received in advance → Dr Cash / Cr Deferred
  // Revenue (a liability), via the canonical multi-line path. Recognition to revenue
  // happens later when the obligation is satisfied.
  const bookDeferredRevenueReceipt = async (inv, opt = {}) => {
    const amount = Number(inv.amount) || 0;
    const je = buildDeferredRevenueReceiptEntry({
      amount, cashCode: rc("cash"), deferredRevCode: rc("deferred_revenue"),
      date: inv.date, vendor: inv.vendor,
      description: `Advance payment – ${inv.vendor || "customer"}`,
    });
    if (!je || !je.balanced) { showNotification("Couldn't book the advance payment.", "error"); return; }
    const jeId = await persistMultiLineEntry(je);   // also enforces the cutoff guard
    if (!jeId) return;                               // failure already surfaced
    if (inv._contact) createOrUpdateContact({ ...inv._contact, type: "customer" });
    logAudit("deferred_revenue_received", `Advance payment from ${inv.vendor || "customer"} ${fmtMoney(amount)} — recorded as money received in advance`, null, { vendor: inv.vendor, amount, gl_code: rc("deferred_revenue") });
    try { await loadAllData(); } catch {}
    showNotification("Recorded as money received in advance ✓");
    return jeId;
  };

  const applyGaapAnswer = async (item, opt) => {
    // ★ C728 — the date the person gave when the document showed none (the card asks it first now);
    // never booked on "today" by default.
    const inv = opt.date ? { ...item.invoice, date: opt.date } : item.invoice;
    // ★ C728 — the card comes BACK when its booking fails. It was removed before the write and never
    // restored, so a refused booking (the start date, a signed month, a failed write) left nothing to
    // answer — and on a two-invoice document the other card's success marked the file "recorded".
    const restore = () => setClarificationQueue(prev => prev.some(c => c.id === item.id) ? prev : [{ ...item, invoice: inv }, ...prev]);
    if (!inv.date) { showNotification("We need the date on this document before it can be recorded — answer the date question first.", "error"); return; }
    setClarificationQueue(prev => prev.filter(c => c.id !== item.id));
    // C367 — each branch reports what it landed so the document's intake row can settle.
    if (opt.prepaidMonths) { const capId = await bookPrepaid(inv, opt.prepaidMonths, opt); if (capId) settleClarification(item, { kind: ANSWER_OUTCOME.BOOKED, jeId: capId }); else restore(); return; }
    if (opt.deferredRevenueReceipt) { const drId = await bookDeferredRevenueReceipt(inv, opt); if (drId) settleClarification(item, { kind: ANSWER_OUTCOME.BOOKED, jeId: drId }); else restore(); return; }
    if (opt.bookAsIs) {
      // Revenue earned now — book the receipt in its normal shape (Dr Cash/AR / Cr Revenue),
      // preserving the invoice's own coding rather than the expense-shaped path below.
      const ri = { ...inv, confidence: 100, status: "booked", booked_at: new Date().toISOString(),
        source: "gaap_classification", reasoning: opt.reasoning || inv.reasoning };
      setInvoices(prev => [ri, ...prev]);
      // ★ C362 — the ✓ reads the write. `bookToDb` rolls the optimistic row back on a refusal
      // (cutoff, signed month, RPC) and the refusal is said by the writer; a ✓ on top of it
      // was a success sentence about a booking that did not happen.
      const jeId = await bookToDb(ri);
      if (!jeId) { restore(); return; }   // C728
      settleClarification(item, { kind: ANSWER_OUTCOME.BOOKED, jeId });
      if (ri._contact) createOrUpdateContact({ ...ri._contact, type: "customer", gl_code: ri.gl_code, gl_name: ri.gl_name });
      logAudit("invoice_booked", `${ri.vendor} · ${fmtMoney(ri.amount)} → ${ri.gl_name} (revenue recognized now)`, null, { vendor: ri.vendor, amount: ri.amount, gl_code: ri.gl_code });
      showNotification(`Booked to ${ri.gl_name} ✓`);
      return;
    }
    // Capitalize → book Dr Fixed Asset / Cr AP, then create the real fixed_assets
    // record + straight-line depreciation schedule (replaces the dead
    // `needs_depreciation` flag, which never produced any depreciation entry).
    // ★ C728 — THE ANSWER CHANGES THE BOOKING. "Mostly personal use" and a vehicle's business share were
    // set on the in-session object only and read by nothing: the full amount booked as a business cost
    // while its stored reasoning said "not deductible". Personal use is money taken out of the business
    // (Owner's Draw); a vehicle's personal share is too, and only the business share is a cost.
    if (opt.vehiclePct && opt.vehiclePct < 100) {
      const total = Math.round((Number(inv.amount) || 0) * 100) / 100;
      const biz = Math.round(total * opt.vehiclePct) / 100, personal = Math.round((total - biz) * 100) / 100;
      const je = buildJournalEntry({ lines: [
          { code: opt.gl_code || inv.gl_code, debit: biz, credit: 0 },
          { code: rc("owners_draw"), debit: personal, credit: 0 },
          { code: rc("accounts_payable"), debit: 0, credit: total },
        ], date: inv.date, description: `${inv.vendor || "Vehicle"} – ${inv.description || "vehicle cost"} (${opt.vehiclePct}% business)`,
        source: "manual", meta: { ai_reasoning: opt.reasoning || inv.reasoning, ai_confidence: 100 } });
      const jeId = je && je.balanced ? await persistMultiLineEntry(je) : null;
      if (!jeId) { restore(); return; }
      try { relinkDocsForInvoice(inv.id, jeId); } catch {}
      logAudit("invoice_booked", `${inv.vendor} · ${fmtMoney(total)} — ${fmtMoney(biz)} as a business vehicle cost, ${fmtMoney(personal)} as personal use (money taken out)`, null, { vendor: inv.vendor, amount: total, business: biz, personal, pct: opt.vehiclePct });
      settleClarification(item, { kind: ANSWER_OUTCOME.BOOKED, jeId });
      try { await loadAllData(); } catch {}
      showNotification(`Recorded: ${fmtMoney(biz)} as a business cost, ${fmtMoney(personal)} as personal use ✓`);
      return;
    }
    const personalUse = !!opt.nondeductible;
    const finalInv = { ...inv,
      gl_code: personalUse ? rc("owners_draw") : (opt.gl_code || inv.gl_code), gl_name: personalUse ? rn("owners_draw") : (opt.gl_name || inv.gl_name),
      secondary_gl_code:rc("accounts_payable"), secondary_gl_name:rn("accounts_payable"), debit_credit:"debit",
      confidence:100, status:"booked", booked_at:new Date().toISOString(), source:"gaap_classification",
      reasoning: opt.reasoning || inv.reasoning,
      nondeductible: opt.nondeductible ? true : undefined,
      business_use_pct: opt.vehiclePct || undefined,
      deductible_amount: opt.vehiclePct ? (Number(inv.amount)||0)*opt.vehiclePct/100 : undefined };
    setInvoices(prev => [finalInv, ...prev]);
    const jeId = await bookToDb(finalInv);
    // C392 — the audit row and the contact enrichment follow the WRITE, not the click. Both
    // used to fire before `jeId` was read, so a refused booking left "invoice_booked" in the
    // one record an accountant is entitled to trust (C240's shape, on the GAAP card).
    if (jeId) {
      if (finalInv._contact) createOrUpdateContact({ ...finalInv._contact, gl_code: finalInv.gl_code, gl_name: finalInv.gl_name });
      logAudit("invoice_booked", `${finalInv.vendor} · ${fmtMoney(finalInv.amount)} → ${finalInv.gl_name} (${GAAP_TYPE_PLAIN[item.gaapType] || "recorded"})`, null, { vendor:finalInv.vendor, amount:finalInv.amount, gl_code:finalInv.gl_code, gl_name:finalInv.gl_name, gaap_type: item.gaapType, reasoning: finalInv.reasoning });
    }
    if (opt.depreciate) {
      // A capitalized asset with no depreciation schedule must be impossible. If the
      // booking didn't post, or the asset/schedule write fails, COMPENSATE (reverse the
      // capitalization JE) so we never leave a Dr Fixed Asset / Cr AP with no schedule —
      // same discipline as the payment-posting compensation. Never report success.
      if (!jeId) {
        showNotification("Couldn't record that purchase — nothing was saved. Please try again.", "error");
        restore();   // C728
        return;
      }
      const res = await createFixedAssetWithSchedule({
        invoice: finalInv, sourceJournalEntryId: jeId,
        usefulLifeMonths: opt.usefulLifeMonths || suggestUsefulLifeMonths(`${finalInv.description||""} ${finalInv.vendor||""}`),
        salvageValue: Number(opt.salvageValue) || 0,
        inServiceDate: opt.inServiceDate || finalInv.date,
      });
      if (!res.ok) { await compensateCapitalization(jeId, finalInv, res.error); return; }
      settleClarification(item, { kind: ANSWER_OUTCOME.BOOKED, jeId });
      showNotification(`Recorded — its cost will be spread over time ✓`);
    } else {
      if (!jeId) { restore(); return; }   // C728 — the writer said why; the card comes back to answer again
      settleClarification(item, { kind: ANSWER_OUTCOME.BOOKED, jeId });
      showNotification(personalUse ? `Recorded as personal use — money taken out of the business, not a business cost ✓` : `Booked to ${finalInv.gl_name} ✓`);
    }
  };

  // Reverse a just-posted capitalization JE when the asset/schedule couldn't be
  // created, so the books never hold a capitalized asset with no depreciation set up.
  // Best-effort with loud telemetry if the reversal itself fails (mirrors markBillPaid).
  const compensateCapitalization = async (jeId, finalInv, reason) => {
    // Same shape as `markBillPaid`'s compensation (C245): this reversal is the only thing
    // keeping the books from holding a capitalized asset with no depreciation set up, so it
    // cannot be the one write nobody checks.
    const comp = await checkedRowUpdate({
      supabase, table: "journal_entries", id: jeId, companyId: currentCompany.id,
      patch: { deleted_at: new Date().toISOString(), deleted_by: session?.user?.id || null },
      label: "compensateCapitalization",
    });
    if (!comp.ok) {
      logAudit("capitalization_rollback_failed", `${finalInv.vendor || "An entry"} is in the books, but its cost spread couldn't be set up and the entry couldn't be undone`, null, { je_id: String(jeId) });
      try { Sentry.captureMessage("capitalization_rollback_failure", { level: "error", tags: { kind: "capitalization_rollback_failure" }, extra: { je_id: String(jeId) } }); } catch {}
      // C392 — the sentence reads the rollback's RESULT. It used to say "rolled back … try
      // again" whatever `comp.ok` was, and a retry on top of an un-rolled-back entry books the
      // purchase twice (C245's shape: a failure that cannot be retried must never be described
      // as one). The entry stays on screen because it IS in the books.
      showNotification(`${finalInv.vendor || "That purchase"} is in your books, but we couldn't set up its cost spread and couldn't undo the entry either. Don't try again — let us know and we'll sort it out.`, "error");
      return;
    }
    setInvoices(prev => prev.filter(i => i.id !== finalInv.id && String(i.db_entry_id) !== String(jeId)));
    logAudit("fixed_asset_setup_failed",
      `Entry undone — couldn't set up the cost spread for ${finalInv.vendor || ""} ${fmtMoney(finalInv.amount)}: ${reason || "unknown"}`,
      null, { je_id: String(jeId), reason: reason || null });
    try { Sentry.captureMessage("fixed_asset_setup_failure", { level: "error",
      tags: { kind: "fixed_asset_setup_failure" }, extra: { je_id: String(jeId), reason: reason || null } }); } catch {}
    showNotification(`We couldn't set up the cost spread for ${finalInv.vendor || "that purchase"}, so we undid the entry — nothing is in your books.${plainWriteError(reason) ? ` ${plainWriteError(reason)}` : ""} Please try again.`, "error");   // C448 — `reason` is the schedule insert's raw error
  };

  // Create the fixed_assets master + generate its straight-line depreciation_schedule
  // (pending rows). ATOMIC: builds the schedule first (so we never create an asset we
  // can't schedule), and if the schedule insert fails it deletes the asset row it just
  // created. Returns { ok, assetId?, error? } — NEVER throws a false success; the caller
  // compensates the capitalization JE when ok is false. Posting happens later via the
  // silent auto-post effect (autoPostDepreciation). Also the reusable path for back-filling an existing JE
  // (pass sourceJournalEntryId; this posts NO capitalization entry of its own).
  // ── REMOVING A HALF-CREATED ASSET ────────────────────────────────────────────
  // Called from BOTH failure paths in `createFixedAssetWithSchedule` — the schedule insert
  // failing, and anything else throwing. One function because the two were byte-identical
  // and only one of them got fixed the first time: a test looking for the checked version
  // found the OTHER one and failed, which is how the second was noticed at all.
  //
  // ★ If this cannot remove the row, the books hold a fixed asset with NO depreciation
  // schedule — it will never depreciate and nothing would have said why.
  const rollbackFixedAsset = async (assetId, companyId) => {
    if (!assetId || !companyId) return;
    try {
      const { data, error } = await supabase.from("fixed_assets")
        .delete().eq("id", assetId).eq("company_id", companyId).select("id");
      if (error || !data || !data.length) {
        console.error("[fixed_asset] rollback failed:", error?.message || "no rows deleted");
        logAudit("fixed_asset_rollback_failed", `Couldn't remove a half-created equipment record — it is in the books with no cost spread`, null, { asset_id: String(assetId) });
      }
    } catch (e) { console.error("[fixed_asset] rollback failed:", e?.message || e); }
  };

  const createFixedAssetWithSchedule = async ({ invoice, sourceJournalEntryId, usefulLifeMonths, salvageValue = 0, inServiceDate }) => {
    if (!currentCompany?.id) return { ok: false, error: "no active company" };
    const cost = Number(invoice.amount) || 0;
    const depExpCode = rc("depreciation_amortization") || "6900";
    const accumCode = rc("accumulated_depreciation") || "1510";
    const inService = inServiceDate || invoice.date || todayLocal();
    const lifeMonths = Math.max(1, Math.round(Number(usefulLifeMonths) || 60));
    const salvage = Math.max(0, Number(salvageValue) || 0);

    // Build the schedule FIRST (pure). A non-empty schedule is a precondition for the
    // asset — an asset we can't schedule must never be created.
    const sched = buildDepreciationSchedule({
      cost, salvage, lifeMonths, inServiceDate: inService,
      depExpCode, accumDepCode: accumCode,
      assetLabel: invoice.vendor || invoice.description || "asset", assetId: "pending",
    });
    if (!sched.entries.length) return { ok: false, error: "empty depreciation schedule (check cost / useful life)" };

    let assetId = null;
    try {
      const { data: asset, error } = await supabase.from("fixed_assets").insert({
        company_id: currentCompany.id,
        description: invoice.description || invoice.vendor || "Fixed asset",
        vendor: invoice.vendor || null, cost, salvage_value: salvage,
        useful_life_months: lifeMonths, in_service_date: inService, method: "straight_line",
        asset_account_code: invoice.gl_code || rc("fixed_assets"),
        dep_expense_code: depExpCode, accum_dep_code: accumCode,
        source_journal_entry_id: sourceJournalEntryId || null, status: "active",
        created_by: session?.user?.id || null,
      }).select("id").single();
      if (error || !asset) { console.error("fixed_assets insert:", error?.message); return { ok: false, error: error?.message || "fixed_assets insert failed (is migration 041 applied?)" }; }
      assetId = asset.id;

      const rows = sched.entries.map((je, i) => ({
        company_id: currentCompany.id, asset_id: assetId,
        period_index: i + 1, period_date: je.date, amount: je.lines[0].debit, status: "pending",
      }));
      const { error: schedErr } = await supabase.from("depreciation_schedule").insert(rows);
      if (schedErr) {
        // Compensate inside the function: remove the asset row so we never leave an
        // asset with no schedule.
        console.error("depreciation_schedule insert:", schedErr.message);
        await rollbackFixedAsset(assetId, currentCompany.id);
        return { ok: false, error: schedErr.message || "depreciation_schedule insert failed" };
      }
      logAudit("fixed_asset_created",
        `Recorded ${invoice.vendor || ""} ${fmtMoney(cost)} as equipment — cost spread evenly over ${lifeMonths} months${salvage ? `, worth ${fmtMoney(salvage)} at the end` : ""}`,
        null, { asset_id: assetId, cost, life_months: lifeMonths, salvage, in_service: inService });
      return { ok: true, assetId };
    } catch (e) {
      console.error("createFixedAssetWithSchedule error:", e);
      // ★ THE ROLLBACK OF A HALF-CREATED ASSET. If it fails, the books hold a fixed asset
      // with no depreciation schedule — it will never depreciate and nothing will say why.
      // It was an empty catch inside a catch: two layers of not knowing.
      if (assetId) await rollbackFixedAsset(assetId, currentCompany.id);
      return { ok: false, error: e?.message || String(e) };
    }
  };

  // "Run depreciation through DATE": post every PENDING schedule row due on/before the
  // date as Dr Depreciation Expense / Cr Accumulated Depreciation (canonical multi-line
  // path), stamp it posted, and auto-flip an asset to fully_depreciated once its last
  // pending row posts. Idempotent (only pending rows). Returns { posted }.
  // O129 — THE "DEPRECIATION IS DUE" SIGNAL IS GONE, AND IT HAD BEEN DEAD FOR A WHILE.
  // `depreciationDueInfo` existed to feed a dashboard nudge ("N months due · Run
  // depreciation now"). That nudge was REMOVED when depreciation became automatic — a
  // deterministic accounting task is not something to prompt a human about — but the
  // signal behind it was left running: a Supabase query on EVERY company load, writing
  // state that exactly one file destructured and no file read.
  //
  // ★ Same class as O96, with a bill attached: dead plumbing that merely reads oddly costs
  // nothing, but this one made a database round-trip per load, forever, to answer a
  // question nobody was asking.

  // AUTO-POST due depreciation — depreciation is deterministic, so there's no decision to nudge
  // a human about: due periods post themselves silently on company open. Idempotency is
  // GL-DERIVED (a live depreciation JE for asset+period), not the schedule flag, so it can never
  // double-post. Incomplete/ambiguous rows are NOT guessed — they're flagged to review. Runs
  // once per company session (autoDepRunRef guard) so re-renders don't re-trigger.
  const autoDepRunRef = useRef(null);
  const depreciationHoldToldRef = useRef(false);   // C600 — said once a session, recorded every load
  const autoPostDepreciation = async () => {
    if (!currentCompany?.id) return { posted: 0, flagged: 0 };
    let rows;
    try {
      const { data, error } = await supabase.from("depreciation_schedule")
        .select("id, asset_id, period_index, period_date, amount, status, fixed_assets!inner(vendor, description, dep_expense_code, accum_dep_code, useful_life_months, source_journal_entry_id, status)")
        .eq("company_id", currentCompany.id).eq("status", "pending");   // status is a fast prefilter; the GL is the real guard
      if (error) throw error;
      rows = (data || []).filter(r => !(r.fixed_assets && r.fixed_assets.status === "disposed"));   // C724 — sold or scrapped: no more wear and tear
    } catch (e) { console.warn("[depreciation] auto-post load skipped:", e?.message || e); return { posted: 0, flagged: 0 }; }
    if (!rows.length) return { posted: 0, flagged: 0 };

    const ledger = invoicesRef.current || invoices;
    const today = todayLocal();
    const { post, incomplete, assetsToFlip, orphaned } = planDepreciationAutoPost(rows, ledger, today);
    // C600 — held back, and said: the purchase each of these came from is no longer in the books.
    if (orphaned.length) {
      const names = [...new Set(orphaned.map(r => (r.fixed_assets && (r.fixed_assets.vendor || r.fixed_assets.description)) || "an asset"))];
      logAudit("depreciation_held_source_removed", `Stopped spreading the cost of ${names.join(", ")} over time — the purchase it came from was removed or reversed`, null, { asset_ids: [...new Set(orphaned.map(r => String(r.asset_id)))], rows: orphaned.length });
      if (!depreciationHoldToldRef.current) {
        depreciationHoldToldRef.current = true;
        showNotification(`We've stopped spreading the cost of ${names.length === 1 ? names[0] : `${names.length} purchases`} over time — the purchase ${names.length === 1 ? "it" : "they"} came from is no longer in your books. Restore that purchase to continue, or ask us to remove it from your equipment list.`, "info");
      }
    }

    let posted = 0;
    for (const row of post) {
      const a = row.fixed_assets || {};
      const je = buildDepreciationEntry({
        amount: row.amount, depExpCode: a.dep_expense_code || rc("depreciation_amortization") || "6900", accumDepCode: a.accum_dep_code || "1510",
        date: row.period_date, description: `Depreciation — ${a.vendor || a.description || "asset"} (${row.period_index}/${a.useful_life_months || "?"})`,
        meta: { kind: "depreciation", asset_id: row.asset_id, period: row.period_index },
      });
      if (!je) { incomplete.push(row); continue; }   // couldn't build → treat as incomplete, don't guess
      // ★ THE ONLY BACKGROUND CALLER. Everything else that posts a multi-line entry is
      // something a person just did; this runs on company load.
      const jeId = await persistMultiLineEntry(je, { background: true });
      if (!jeId) {
        // Counted, not silently skipped: a row that can never post while its month stays
        // signed would otherwise be retried on every load with nobody told why.
        incomplete.push(row);
        continue;
      }
      // C198·3c (i, blast radius) — the SAME follow-up stamp the payroll path needs, for the
      // same reason. `depreciationAlreadyPosted` derives idempotency from a LIVE JE carrying
      // import_metadata {kind:'depreciation', asset_id, period} — and post_journal_entry drops
      // every p_meta key it has no column for, so that guard has ALWAYS returned false and the
      // `status='pending'` prefilter above has been the only thing preventing a double-post.
      // The comment there ("the GL is the real guard") described an intention, not the code.
      // Restoring it matters because the flag write on the next line is precisely the failure
      // it was meant to survive: the GL entry commits, the flag write doesn't, the row stays
      // pending, and the next session posts the same asset-period again.
      const depStamp = await checkedRowUpdate({ supabase, table: "journal_entries", id: jeId, companyId: currentCompany.id,
        patch: { import_metadata: { kind: "depreciation", asset_id: row.asset_id, period: row.period_index } },
        label: "depreciation:stamp-import-metadata" });
      if (!depStamp.ok) logAudit("depreciation_stamp_failed", `Depreciation posted, but its duplicate guard wasn't recorded (${depStamp.reason}) — the schedule flag is now the only thing stopping a repeat`, null, { journal_entry_id: String(jeId), asset_id: String(row.asset_id), period: row.period_index, reason: depStamp.reason });
      // C198·3c (D3) — CHECKED, per §9. This was a row-targeted `.update()` with no
      // `.select()` inside a `catch` — the exact anti-pattern the standing rule names,
      // and the one that matters most here: PostgREST reports NO ERROR for an update
      // that matched nothing, so a zero-row flag write never even reached that catch.
      // The row then stays 'pending' while its GL entry is committed, and the next
      // session re-posts the same asset-period. The stamp above is the backstop for
      // that; this makes the failure visible instead of leaving the backstop to
      // absorb something nobody knew had happened.
      const flagRes = await checkedRowUpdate({ supabase, table: "depreciation_schedule", id: row.id, companyId: currentCompany.id,
        patch: { status: "posted", journal_entry_id: jeId, posted_at: new Date().toISOString() }, label: "depreciation:schedule-flag" });
      if (!flagRes.ok) logAudit("depreciation_flag_write_failed", `Depreciation posted correctly, but its schedule row still reads "pending" (${flagRes.reason}) — the GL entry is the record; the duplicate guard will stop a repeat`, null, { schedule_row_id: String(row.id), journal_entry_id: String(jeId), asset_id: String(row.asset_id), period: row.period_index, reason: flagRes.reason });
      posted++;
    }
    for (const assetId of assetsToFlip) {
      try { await supabase.from("fixed_assets").update({ status: "fully_depreciated" }).eq("id", assetId).eq("company_id", currentCompany.id); }
      catch (e) { console.warn("fully_depreciated flip failed:", e?.message || e); }
    }
    if (incomplete.length) {
      // Don't auto-post something wrong — surface it to the CPA review side (O49/O50).
      logAudit("depreciation_incomplete", `${incomplete.length} due depreciation row(s) are incomplete/ambiguous — NOT auto-posted; needs review`);
      try { createNotification?.({ type: "needs_review", title: `${incomplete.length} scheduled asset ${incomplete.length === 1 ? "entry needs" : "entries need"} a look`, description: "A scheduled cost spread is due but its schedule is incomplete — the asset needs a look before it posts.", link_view: "review" }); } catch {}
    }
    if (posted > 0) {
      logAudit("depreciation_autoposted", `Recorded ${posted} equipment cost-spread ${posted === 1 ? "entry" : "entries"} that came due${assetsToFlip.length ? ` · ${assetsToFlip.length} item(s) now fully spread` : ""}`);
      try { await loadAllData(); } catch {}
    }
    return { posted, flagged: incomplete.length };
  };

  // AUTO-POST due depreciation once the ledger has loaded (so the GL-truth idempotency guard can
  // see existing entries). Declared HERE — after companyDataLoaded / autoDepRunRef /
  // autoPostDepreciation — so the deps array can't hit a temporal dead zone at render time (the
  // P0 crash when this effect sat above those declarations). Once per company (the ref guard).
  useEffect(() => {
    if (!companyDataLoaded || !currentCompany?.id) return;
    if (autoDepRunRef.current === currentCompany.id) return;
    autoDepRunRef.current = currentCompany.id;
    autoPostDepreciation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyDataLoaded, currentCompany?.id]);

  // Attach depreciation to an ALREADY-capitalized asset whose Dr Fixed Asset / Cr AP
  // entry already exists — for back-filling assets capitalized before a schedule was
  // created (e.g. the 041-not-yet-applied case), and the path every real-client
  // migration will use. Posts NO new capitalization JE (reuses the existing one via
  // source_journal_entry_id); derives cost from the JE's debit to the asset account;
  // routes through the SAME tested createFixedAssetWithSchedule. Idempotent (skips if a
  // fixed_assets row already links the JE). Returns { ok, assetId?, skipped?, error? }.
  // ▶ NO CALLER SINCE 2026-08-29 (O129). Its only door was the Reports "attach to existing
  // asset" form, removed at the operator's call — it asked for a raw `journal_entries.id`,
  // typed by hand, on the tab where you go to read your statements. The LOGIC is sound and
  // repairs a real (rare) case the normal capitalize flow misses, so it is kept rather
  // than deleted on my own initiative — but it is kept OUT of `erpCtx`, and named here as
  // unreachable, because the thing O96 punished was dead plumbing that LOOKED wired.
  // Tracked on the ledger as a decision to make, not as code that quietly rots.
  const attachDepreciationToExistingAsset = async ({ journalEntryId, usefulLifeMonths = 60, salvageValue = 0, inServiceDate = null, assetCode = null }) => {
    if (!currentCompany?.id) return { ok: false, error: "no active company" };
    if (!(isOwner || isAdmin)) return { ok: false, error: "only an owner/admin can attach depreciation" };
    const jeId = String(journalEntryId || "").trim();
    if (!jeId) return { ok: false, error: "missing journal entry id" };
    try {
      // Idempotent: skip if an asset already links to this JE.
      const { data: existing } = await supabase.from("fixed_assets")
        .select("id").eq("company_id", currentCompany.id).eq("source_journal_entry_id", jeId).limit(1);
      if (Array.isArray(existing) && existing.length) {
        showNotification("An asset is already linked to that entry — nothing to do.", "error");
        return { ok: false, skipped: true, error: "already linked" };
      }
      // Load the JE + lines (RLS-scoped) to derive the cost (its debit to the asset GL).
      const { data: je, error: jeErr } = await supabase.from("journal_entries")
        .select("id, entry_date, description, deleted_at, journal_entry_lines(debit, credit, accounts(code, name))")
        .eq("id", jeId).eq("company_id", currentCompany.id).single();
      if (jeErr || !je) { showNotification("That transaction couldn't be found.", "error"); return { ok: false, error: "journal entry not found" }; }
      if (je.deleted_at) { showNotification("That entry is voided/deleted.", "error"); return { ok: false, error: "entry voided/deleted" }; }

      const code = assetCode || rc("fixed_assets") || "1500";
      const name = getAccountByCode?.(code)?.name || rn("fixed_assets") || null;
      const assetLine = (je.journal_entry_lines || []).find(l => l.accounts?.code === code && Number(l.debit) > 0);
      if (!assetLine) { showNotification(`That transaction isn't a purchase of equipment (${name || code}), so there is no cost to spread.`, "error"); return { ok: false, error: `no debit to ${code}` }; }
      const cost = Number(assetLine.debit) || 0;
      const vendor = (je.description || "").split(" – ")[0] || je.description || "Asset";
      const inService = inServiceDate || je.entry_date;

      const res = await createFixedAssetWithSchedule({
        invoice: { amount: cost, gl_code: code, gl_name: assetLine.accounts?.name || "Fixed Assets", vendor, description: je.description || vendor, date: inService },
        sourceJournalEntryId: jeId, usefulLifeMonths, salvageValue, inServiceDate: inService,
      });
      if (res.ok) {
        try { await loadAllData(); } catch {}
        logAudit("fixed_asset_backfilled", `Set up a cost spread for an existing entry — ${vendor} ${fmtMoney(cost)}, evenly over ${usefulLifeMonths} months`, null, { je_id: jeId, asset_id: res.assetId, cost, life_months: usefulLifeMonths });
        showNotification("Cost spread set up ✓");
      } else {
        showNotification(`Couldn't set up the cost spread — nothing was changed. ${plainWriteError(res.error, "Please try again.")}`, "error");
      }
      return res;
    } catch (e) { console.error("attachDepreciationToExistingAsset:", e); showNotification("Couldn't set up the cost spread — nothing was changed.", "error"); return { ok: false, error: e?.message || String(e) }; }
  };

  // ★ C362 — RETURNS A VERDICT, AND THE UPDATE IS CHECKED. `posted_entries` is the marker
  // that stops a contract's entry being posted twice; the callers painted it into local
  // state and fired this unawaited, so a lost write left the screen saying "posted" and the
  // next load offering the same entry again (the C207 shape). The unchecked-write guard had
  // excused `contracts` as "a failed edit leaves the contract visibly unchanged" — untrue
  // for this marker, which is painted before the write. Excuse removed.
  const persistContract = async (contract) => {
    if (!currentCompany?.id || !session?.user?.id) return { ok: false, error: "no company" };
    try {
      const payload = {
        company_id: currentCompany.id,
        file_name: (contract.file_name || "Contract").slice(0, 500),
        contract_type: contract.contract_type || "unknown",
        counterparty: contract.counterparty || "",
        description: contract.description || "",
        total_value: contract.total_value || 0,
        start_date: contract.start_date || null,
        end_date: contract.end_date || null,
        payment_amount: contract.payment_amount || 0,
        payment_frequency: contract.payment_frequency || "monthly",
        interest_rate: contract.interest_rate || 0,
        lease_type: contract.lease_type || null,
        rou_asset_value: contract.rou_asset_value || 0,
        lease_liability_current: contract.lease_liability_current || 0,
        lease_liability_noncurrent: contract.lease_liability_noncurrent || 0,
        discount_rate_used: contract.discount_rate_used || 0,
        lease_term_months: contract.lease_term_months || 0,
        monthly_straight_line_expense: contract.monthly_straight_line_expense || 0,
        accounting_treatment: contract.accounting_treatment || "",
        key_terms: contract.key_terms || [],
        journal_entries: contract.journal_entries || [],
        posted_entries: contract.posted_entries || [],
      };
      // ★ C593b/C595 — THE DATABASE ID IS LOOKED UP, NOT CARRIED. The upload saved the contract
      // and wrote its id onto the LIST copy only; the detail view held a copy without it, so
      // the first "Post" there inserted a SECOND contract (the original kept offering every
      // entry), and Delete there removed nothing from the database.
      const dbId = contract.db_id || contractDbIdsRef.current.get(String(contract.id)) || null;
      if (dbId) {
        const { data, error } = await supabase.from("contracts")
          .update(payload).eq("id", dbId).eq("company_id", currentCompany.id).select("id");
        if (error) { console.error("persistContract UPDATE error:", JSON.stringify(error)); return { ok: false, error: error.message || "update failed" }; }
        if (!(data || []).length) { console.error("persistContract UPDATE matched no row:", dbId); return { ok: false, error: "no contract row updated" }; }
        return { ok: true, id: dbId };
      }
      const { data, error } = await supabase.from("contracts")
        .insert(payload).select("id").single();
      if (error) { console.error("persistContract INSERT error:", JSON.stringify(error)); return { ok: false, error: error.message || "insert failed" }; }
      if (data?.id) {
        contractDbIdsRef.current.set(String(contract.id), data.id);
        setContracts(prev => prev.map(c => c.id === contract.id ? {...c, db_id: data.id} : c));
        setSelectedContract(prev => prev && prev.id === contract.id ? { ...prev, db_id: data.id } : prev);
      }
      return { ok: !!data?.id, id: data?.id || null, error: data?.id ? null : "no id returned" };
    } catch(e) { console.error("persistContract exception:", e); return { ok: false, error: e?.message || String(e) }; }
  };

  const loadContractsFromDB = async () => {
    if (!currentCompany?.id) return;
    const cid = currentCompany.id;
    try {
      const { data, error } = await supabase.from("contracts")
        .select("*")
        .eq("company_id", currentCompany.id)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      if (error) { console.error("loadContractsFromDB error:", JSON.stringify(error)); return; }
      if (!stillOn(cid)) return;   // C413
      if (data && data.length > 0) {
        const loaded = data.map(row => {
          let c = {
            ...row,
            db_id: row.id,
            id: row.id,
            posted_entries: row.posted_entries || [],
            journal_entries: row.journal_entries || [],
            key_terms: row.key_terms || [],
          };
          // Always recalculate ASC 842 values — never trust stored AI numbers
          if (c.contract_type === "lease" && c.payment_amount > 0) {
            const term = c.lease_term_months ||
              (c.start_date && c.end_date
                ? Math.round((new Date(c.end_date) - new Date(c.start_date)) / (1000*60*60*24*30.44))
                : 0);
            if (term > 0) {
              const ibr = c.discount_rate_used || DEFAULT_IBR;
              const asc842 = calcASC842(c.payment_amount, term, ibr);
              
              c.rou_asset_value = asc842.rouAsset;
              c.lease_liability_current = asc842.currentPortion;
              c.lease_liability_noncurrent = asc842.nonCurrentPortion;
              c.lease_term_months = term;
              // Also patch Day 1 entry if it has wrong values
              if (c.journal_entries?.[0]) {
                c.journal_entries[0].lines = [
                  { account_code:rc("rou_asset"), account_name:rn("rou_asset"), debit: asc842.rouAsset, credit: 0 },
                  { account_code:rc("lease_liability_current"), account_name:rn("lease_liability_current"), debit: 0, credit: asc842.currentPortion },
                  { account_code:rc("lease_liability_noncurrent"), account_name:rn("lease_liability_noncurrent"), debit: 0, credit: asc842.nonCurrentPortion },
                ];
              }
            }
          }
          return c;
        });
        setContracts(loaded);
        
      } else {
        setContracts([]);
      }
    } catch(e) { console.error("loadContractsFromDB error:", e); }
  };

  const dismissNotification = () => {
    if (notifTimerRef.current) { clearTimeout(notifTimerRef.current); notifTimerRef.current = null; }
    setNotification(null);
  };
  // When `undo` is provided the toast shows an Undo button and stays for 30 seconds.
  const showNotification = (msg, type="success", undo=null) => {
    if (notifTimerRef.current) clearTimeout(notifTimerRef.current);
    setNotification({ msg, type, undo });
    // Errors are easy to miss in 3.5s and are usually action-worthy — keep them up longer.
    const ms = undo ? 30000 : (type==="error" ? 9000 : 3500);
    notifTimerRef.current = setTimeout(() => setNotification(null), ms);
  };

  // ── C197 ROUTE GUARD ───────────────────────────────────────────────────────
  // Someone can arrive on a screen they may not open without ever clicking a
  // row: a restored `persistedView` from before the collapse, a notification
  // deep-link, or a company switch. In every case the
  // answer is the same — go Home, in plain language. Never an error screen, and
  // never a blank one. (Placed after `showNotification` so the toast is defined.)
  useEffect(() => {
    const to = navRedirect(view, { role: userRole, isPlatformAdmin });
    if (!to || to === view) return;
    try { window.history.replaceState({ scView: to }, ""); } catch { /* no history API */ }   // C756 — back never returns to a page this seat can't see
    setViewRaw(to);
    onViewChange?.(to);
    showNotification(GATED_VIEW_REDIRECT_COPY);
  }, [view, userRole, isPlatformAdmin]); // eslint-disable-line

  const fileToBase64 = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(",")[1]);
    r.onerror = rej;
    r.readAsDataURL(file);
  });

  // ★ C755 — RECEIPTS TO ADD (lib/toldPurchase.js). Two writes, both checked: a receipt photo filed
  // with an entry already in the books, and "I don't have one" (or "receipt to come") on that entry.
  const stampReceiptMeta = async (entry, { waive = false } = {}) => {
    if (!entry || !currentCompany?.id) return false;
    const base = entry.import_metadata || {};
    const r = await checkedRowUpdate({ supabase, table: "journal_entries", id: entry.db_entry_id ?? entryBaseOf(entry), companyId: currentCompany.id,
      patch: waive ? { import_metadata: { ...base, receipt_waived: true } } : { import_metadata: { ...base, receipt_to_come: true } },
      label: waive ? "receiptWaived" : "receiptToCome" });
    if (!r.ok) return false;
    const mark = (rows) => withEntryMetaFlag(rows, entryBaseOf(entry), waive ? "receipt_waived" : "receipt_to_come");
    setInvoices(mark); invoicesRef.current = mark(invoicesRef.current);
    return true;
  };
  const waiveReceipt = async (entry) => {
    const ok = await stampReceiptMeta(entry, { waive: true });
    if (ok) { logAudit("receipt_waived", `No receipt for ${entry.vendor} · ${fmtMoney(entry.amount)} (${entry.date}) — the owner said they don't have one`, null, { entry_id: entryBaseOf(entry) }); showNotification(RECEIPTS_COPY.waived(entry.vendor)); }
    else showNotification("Couldn't save that — please try again.", "error");
    return ok;
  };
  const attachReceipt = async (file, entry) => {
    if (!file || !entry) return false;
    if (isViewer) { showNotification(VIEW_ONLY_UPLOAD_COPY, "error"); return false; }
    const f = await shrinkImageFile(file);   // C736 — a phone photo made readable first
    const v = validateUpload(f, "document");
    if (!v.ok) { showNotification(/\.(heic|heif)$/i.test(f?.name || "") ? HEIC_UNREADABLE_COPY : v.error, "error"); return false; }
    try {
      const base64 = await fileToBase64(f);
      const storedId = await storeDocument(f.name, base64, f.type, "receipt", entry.db_entry_id ?? entryBaseOf(entry), ["source"], null, f);
      if (!isDurableDocId(storedId)) return false;   // storeDocument already said what went wrong
      logAudit("receipt_attached", `Receipt added for ${entry.vendor} · ${fmtMoney(entry.amount)}`, null, { entry_id: entryBaseOf(entry), document_id: String(storedId) });
      showNotification(RECEIPTS_COPY.saved(entry.vendor));
      return true;
    } catch (e) { console.error("[receipt] attach failed:", e?.message || e); showNotification("Couldn't save that receipt — please try again.", "error"); return false; }
  };

  const handleFileSelect = async (file) => {
    if (!file) return;
    const v = validateUpload(file, "document");   // size + type guard (CR-34) before any processing
    if (!v.ok) { showNotification(v.error, "error"); return; }
    const base64 = await fileToBase64(file);
    setUploadedFile({ base64, mediaType: file.type, name: file.name });
    setAiSuggestion(null);
    setForm({ vendor:"", description:"", amount:"", date:"", type:"expense", notes:"", project:"General", invoice_number:"", paidWithCash:false });
    runFullAI(base64, file.type);
  };

  const runFullAI = async (base64, mediaType) => {
    setIsAILoading(true); setAiStep("extracting"); setAiSuggestion(null);
    try {
      const extractRes = await fetch(AI_PROXY_URL, {
        method: "POST", headers: getAuthHeaders(),
        body: JSON.stringify({
          profile: "extract-invoice",   // model/max_tokens/system server-owned (ai-proxy/aiProfiles.js)
          messages: [{ role:"user", content:[
            { type: mediaType==="application/pdf"?"document":"image", source:{ type:"base64", media_type:mediaType, data:base64 }},
            { type:"text", text:"Extract all invoice fields. Capture exact vendor name." }
          ]}]
        })
      });
      const extractData = await okAIResponse(extractRes);
      const extracted = aiJson(extractData, {});

      // Check if a rule exists for this vendor
      const rule = ruleForVendor(rules, extracted.vendor, { aliasIndex });
      if (rule) {
        extracted.project = rule.project || "General";
        setAiSuggestion({ gl_code: rule.gl_code, gl_name: rule.gl_name, secondary_gl_code: rc("accounts_payable"), secondary_gl_name: rn("accounts_payable"), confidence: 99, reasoning: `Applied your vendor rule: ${extracted.vendor} → ${rule.gl_name}${rule.project ? ` (Project: ${rule.project})` : ""}` });
        setForm(extracted);
        setIsAILoading(false); setAiStep(null);
        showNotification(`Vendor rule applied: ${rule.gl_name} ✓`);
        return;
      }

      setForm(extracted);
      setAiStep("coding");
      const codeRes = await fetch(AI_PROXY_URL, {
        method: "POST", headers: getAuthHeaders(),
        body: JSON.stringify({
          profile: "code-transaction",   // model/max_tokens/system server-owned; data via untrusted slots
          slots: {
            TXN: `Vendor: ${extracted.vendor}\nDescription: ${extracted.description}\nAmount: $${extracted.amount}\nType: ${extracted.type}`,
            CHART: BOOKABLE_ACCOUNTS.map(a=>`${a.code} - ${a.name} (${a.category})`).join("\n"),
          },
          messages: [{ role:"user", content:"Suggest the best GL coding for the transaction in the instructions." }]
        })
      });
      const codeData = await okAIResponse(codeRes);
      const coding = aiJson(codeData, {});
      setAiSuggestion(coding);
      showNotification("Invoice read and coded ✓");
    } catch(e) { showNotification("AI processing failed.", "error"); }
    setIsAILoading(false); setAiStep(null);
  };

  const handleFormChange = (field, value) => setForm(f => ({...f, [field]:value}));

  const handleBookInvoice = (force = false) => {
    if (!form.vendor?.trim()) { showNotification("Vendor name is required.", "error"); return; }
    if (!form.description || !form.amount || !form.date) { showNotification("Please fill all fields.", "error"); return; }
    if (!aiSuggestion) { showNotification("Waiting for AI coding.", "error"); return; }

    // C433 — one manual booking at a time: a double click on "Book" ran this twice and booked
    // the entry twice (the form clears only after the write lands). Same gate as the other
    // fourteen money-moving handlers (C402).
    const doBook = () => moneyMoves.current.run("manual-entry", doBookOnce);
    const doBookOnce = async () => {
      if (!assertBookable(form.date)) return;   // pre-cutoff → reject up front, no optimistic add, no success toast
      const invoice = {
        id: Date.now(), ...form, vendor: form.vendor.trim(),
        amount: parseFloat(form.amount), project: form.project || "General",
        invoice_number: form.invoice_number?.trim() || "",
        gl_code: aiSuggestion.gl_code, gl_name: aiSuggestion.gl_name,
        secondary_gl_code: aiSuggestion.secondary_gl_code, secondary_gl_name: aiSuggestion.secondary_gl_name,
        debit_credit: aiSuggestion.debit_credit, confidence: aiSuggestion.confidence,
        reasoning: aiSuggestion.reasoning, status: "booked", booked_at: new Date().toISOString(),
        // C195(4) — "already paid" manual entry: the money is GONE, so the offset is cash and the
        // entry is stamped paid. Without the stamp it would leak into the open-bills sub-ledger and
        // break ap_tie (the §9 cash-settled-write anti-pattern, C189).
        ...(form.paidWithCash ? {
          secondary_gl_code: rc("cash"), secondary_gl_name: rn("cash"),
          payment_status: "paid", payment_method_used: "cash",
          paid_at: (form.date ? new Date(form.date + "T12:00:00").toISOString() : new Date().toISOString()),
        } : {}),
      };
      // Signed-period guard UP FRONT (no false "Booked ✓" toast): a manual entry dated into a
      // reviewed month opens the decision modal instead of posting. The persistJournalEntry
      // chokepoint is the backstop for every other path.
      const spManual = signedPeriodForDate(invoice.date, signoffs, { source: invoice.source });
      if (spManual) {
        setPendingSignedPeriodBooking({ invoice, period: spManual });
        logAudit("signed_period_booking_held", `Held a manual entry dated ${invoice.date} into signed period ${spManual} — awaiting decision`, null, { date: invoice.date, period: spManual, vendor: invoice.vendor });
        return;
      }
      setInvoices(prev => [invoice, ...prev]);
      // ★ C362 — write first; the form is cleared and the screen left only once the entry is
      // in the books. Before this a refused booking cleared what the person had typed, sent
      // them Home, and said "Booked ✓" over the writer's own refusal.
      const jeId = await bookToDb(invoice);
      if (!jeId) return;
      checkWatchTriggers([invoice], unknownDocs);
      logAudit("invoice_booked", `Manual entry: ${invoice.vendor} ${fmtMoney(invoice.amount)} → ${invoice.gl_name}${form.paidWithCash ? " (already paid — cash out)" : ""}`, null, invoice);
      setForm({ vendor:"", description:"", amount:"", date:"", type:"expense", notes:"", project:"General", invoice_number:"", paidWithCash:false });
      setAiSuggestion(null); setUploadedFile(null);
      setView("home");
      showNotification(`Booked to ${aiSuggestion.gl_name} ✓`);
    };

    // Duplicate invoice number check for manual entry
    const invNum = form.invoice_number?.trim();
    if (!force && invNum) {
      const dup = invoices.find(ex =>
        ex.invoice_number &&
        ex.invoice_number.toLowerCase() === invNum.toLowerCase() &&
        ex.vendor?.toLowerCase() === form.vendor.trim().toLowerCase()
      );
      if (dup) {
        setDeleteConfirm({
          title: "Duplicate Invoice Detected",
          label: `Invoice #${invNum} from ${form.vendor.trim()} was already booked on ${dup.date} for ${fmtMoney(dup.amount)} (${dup.gl_name}). Are you sure this is a different charge?`,
          confirmLabel: "Book Anyway",
          confirmBg: "var(--sc-success-soft)", confirmBorder: "1px solid var(--sc-success-soft)", confirmColor: "var(--sc-success)",
          onConfirm: doBook,
        });
        return;
      }
    }
    doBook();
  };

  // ── UNIVERSAL UPLOAD ENGINE ───────────────────────────────────────────────────
  // Step 1: Classify what each file is
  const classifyFile = async (base64, mediaType, fileName) => {
    const ext = fileName.split(".").pop().toLowerCase();
    if (["csv","xlsx","xls"].includes(ext)) return "bank_statement";
    const res = await fetch(AI_PROXY_URL, {
      // x-rate-kind:upload — counts this file once against the 20-uploads/hour limit
      method:"POST", headers:{ ...getAuthHeaders(), "x-rate-kind":"upload" },
      body: JSON.stringify({
        profile: "classify-document",   // model/max_tokens/system server-owned
        messages:[{role:"user", content:[
          {type: mediaType==="application/pdf"?"document":"image", source:{type:"base64",media_type:mediaType,data:base64}},
          {type:"text", text:"Classify this document."}
        ]}]
      })
    });
    const d = await okAIResponse(res);
    const t = aiTextOf(d);
    // O44: route an unsure/unrecognized classification to "unknown" (held for review),
    // not a forced "invoice" guess. Recognizes invoice/receipt/bill positively.
    return classifyDocReply(t);
  };

  // ── UPLOAD LOG ───────────────────────────────────────────────────────────────
  // One persistent row per uploaded file (migration 019), updated as it processes.
  // Fire-and-forget so it never blocks the upload pipeline (works even pre-migration).
  const logUploadStart = (logId, meta) => {
    if (!currentCompany?.id || !logId) return;
    supabase.from("upload_log").insert({
      id: logId,
      company_id: currentCompany.id,
      uploaded_by: session?.user?.id || null,
      file_name: meta.file_name,
      file_type: meta.file_type || null,
      file_size_bytes: meta.file_size_bytes ?? null,
      status: "processing",
    }).then(({ error }) => { if (error) console.error("upload_log insert failed:", error.message); })
      .catch(e => console.error("upload_log insert error:", e));
  };
  const logUploadUpdate = (logId, patch) => {
    // ★ C708 — the checklist's upload step ticks the moment an upload finishes, not on the next
    // full reload: "All 21 transactions are in your books" beside an unticked step invites a
    // second upload (§9 — an invisible effect is repeated)
    if (patch && patch.status === "done") setOnboardingUploadDone(true);
    if (!currentCompany?.id || !logId) return;
    const done = patch.status === "done" || patch.status === "error";
    supabase.from("upload_log")
      .update({ ...patch, ...(done ? { completed_at: new Date().toISOString() } : {}) })
      .eq("id", logId).eq("company_id", currentCompany.id)
      .then(({ error }) => { if (error) console.error("upload_log update failed:", error.message); })
      .catch(e => console.error("upload_log update error:", e));
  };

  // ── O60 Document Completeness: the INDEPENDENT intake ledger ────────────────
  // Log a document's ARRIVAL to document_intake FIRST — before any AI/parsing/booking —
  // with a known client-generated id so the pipeline can annotate its status later. Write
  // is dead-simple (a hash + insert); on failure we SURFACE it (never block the upload
  // silently — a failed intake log is itself a completeness signal).
  const logIntake = async (intakeId, file, source = "upload") => {
    if (!currentCompany?.id || !intakeId || !file) return;
    try {
      const contentHash = await hashFile(file);
      const row = { id: intakeId, ...buildIntakeRow({ companyId: currentCompany.id, filename: file?.name || null, contentHash, source, uploadedBy: session?.user?.id || null }) };
      const res = await insertIntake(supabase, row);
      if (!res.ok) {
        console.error("[document_intake] arrival log FAILED:", res.error);
        showNotification("Heads up — we couldn't log this upload. It may still process, but tell us if your books look short.", "error");
      }
    } catch (e) { console.error("[document_intake] logIntake error:", e); }
  };
  // Annotate the intake row as the doc moves through (best-effort: a missed update just
  // leaves it non-terminal, so reconciliation still surfaces it — fail-safe by design).
  const markIntake = (intakeId, status, opts = {}) => {
    if (!currentCompany?.id || !intakeId) return;
    setIntakeStatus(supabase, intakeId, status, opts).then(res => {
      if (!res.ok) { console.warn("[document_intake] status update failed:", status, res?.error); return; }
      // ★ C367 — the in-session snapshot follows the write. `intakeRows` is loaded once per
      // company; a row re-read and answered in this sitting would otherwise still read HELD
      // here, and C365's card would offer the question again the moment its card closed.
      if (res.row) setIntakeRows(prev => (prev || []).some(r => String(r.id) === String(intakeId)) ? prev.map(r => String(r.id) === String(intakeId) ? res.row : r) : prev);
    }).catch(e => console.warn("[document_intake] markIntake error:", e));
  };
  // ★ C367 — WHEN A QUESTION IS ANSWERED, THE DOCUMENT'S ROW MOVES. The hold site records
  // (per upload item) which intake row is waiting and which entries the batch had already
  // landed; every answered card reports its outcome here; when the last card for that
  // upload resolves the row settles (RECORDED / HELD-deferred / REJECTED) — decided purely.
  const clarificationHoldsRef = useRef({});   // queueItemId → { intakeId, existingIds, outcomes: [] }
  // ★ C373 — a document some of whose transactions did NOT land (a signed-month hold, an RPC
  // refusal) is HELD "N of M saved"; when a later decision lands one, the row moves.
  const partialHoldsRef = useRef({});          // queueItemId → { intakeId, ids, expected }
  const settlePartialHold = (invoice, jeId) => {
    const key = String(invoice?._queueItemId ?? "");
    const hold = partialHoldsRef.current[key];
    if (!hold || !hold.intakeId || !jeId) return { ok: false };
    hold.ids = [...new Set([...hold.ids.map(String), String(jeId)])];
    if (hold.ids.length >= hold.expected) {
      markIntake(hold.intakeId, INTAKE_STATUS.RECORDED, { journalEntryIds: hold.ids, detail: `${hold.ids.length} transaction(s) recorded — the last after a decision about a signed month` });
      delete partialHoldsRef.current[key];
      return { ok: true, settled: true };
    }
    markIntake(hold.intakeId, INTAKE_STATUS.HELD, { journalEntryIds: hold.ids, detail: partialHoldDetail(hold.ids.length, hold.expected) });   // C390 — the second writer of the same sentence, found by the guard
    return { ok: true, settled: false };
  };
  const settleClarification = (item, outcome) => {
    const key = String(item?.queueItemId ?? "");
    // ★ C623 — THE TILE HEARS THE ANSWER. It flipped to "✓ Booked" when its question left the
    // queue, whatever the answer was — "skip it", "it's personal", "send to my accountant" all
    // read as booked. Each answer's outcome is recorded on the tile; the sentence reads it.
    if (key && outcome && outcome.kind) setUploadQueue(prev => prev.map(q => String(q.id) !== key ? q
      : { ...q, result: { ...(q.result || {}), answers: [ ...(((q.result || {}).answers) || []), { kind: outcome.kind, landed: outcome.jeId != null } ] } }));
    const hold = clarificationHoldsRef.current[key];
    if (!hold || !hold.intakeId) return { ok: false, reason: "no held intake row for this card" };
    hold.outcomes.push(outcome);
    const remainingCards = (clarificationQueueRef.current || [])
      .filter(c => c && String(c.queueItemId ?? "") === key && !c.resolved && c.id !== item.id).length;
    const plan = settleIntakeAfterAnswers({ outcomes: hold.outcomes, existingIds: hold.existingIds, remainingCards });
    if (!plan.status) return { ok: true, settled: false };
    markIntake(hold.intakeId, plan.status, { journalEntryIds: plan.journalEntryIds, detail: plan.detail });
    delete clarificationHoldsRef.current[key];
    return { ok: true, settled: true, status: plan.status };
  };
  // ── O97 STEP 2 — THE DRAIN ───────────────────────────────────────────────────
  // Step 1 made the bytes durable BEFORE the first AI call. This is the half that acts on
  // that: work stored but not finished — a closed tab, a refresh, a throttled hour — gets
  // picked back up on its own instead of dying where the user last saw it.
  //
  // ★ THE DEFECT THIS CLOSES IS NOT THE CEILING'S HEIGHT. It is that the ceiling was
  // enforced synchronously while a human watched: 200 files in, 20 succeed and 180 turn
  // red. Onboarding is a batch job; nobody needs January categorised in ninety seconds.
  //
  // ★★ THE RETRY CARRIES THE ORIGINAL `intake_id` AND DOES NOT CALL `logIntake`. A second
  // arrival row for one document would corrupt the completeness ledger's population — the
  // one table whose entire value is that it independently knows what came in (O60).
  const enqueueDrainedItem = ({ intakeId, file, filename }) => {
    const id = Date.now() + Math.random();
    fileStoreRef.current[id] = file;
    setUploadQueue(prev => (
      // Belt to the io shell's braces: never two live queue items for one intake row.
      prev.some(q => q.intake_id && String(q.intake_id) === String(intakeId) && q.status !== "done" && q.status !== "error")
        ? prev
        : [{ id, name: filename, status: "pending", type: null, result: null, error: null,
             upload_log_id: null, intake_id: intakeId, resumed: true }, ...prev]
    ));
  };

  // ── O135 — REBUILD A HELD PAYROLL REGISTER FROM ITS STORED BYTES ─────────────
  // The parsed register is React state and dies with the tab; the intake row and the
  // stored file do not. Putting the bytes back through the normal pipeline — under the
  // ORIGINAL intake id, so no second arrival row — re-parses, re-runs the gate, and lands
  // the hold in-session where the override card can act on it. One AI call. The proper
  // end-state is a persisted register (a migration); this is the no-migration door.
  const reloadHeldIntake = async (intakeId) => {
    const row = (intakeRows || []).find(r => String(r.id) === String(intakeId));
    if (!row) return { ok: false, error: "that intake row is not loaded" };
    if (!row.document_id) return { ok: false, error: "no stored file for this document — it predates durable intake; drop the file again" };
    const got = await fetchStoredFile({ supabase, documentId: row.document_id });
    if (!got.ok) return { ok: false, error: got.error };
    enqueueDrainedItem({ intakeId: row.id, file: got.file, filename: row.filename || got.document?.name || "payroll" });
    logAudit("intake_reloaded", `Re-reading ${row.filename || "a document"} from its stored file so it can be reviewed (${row.detail || "held"})`, null, { intake_id: String(row.id), document_id: String(row.document_id) });
    return { ok: true };
  };

  // ── O102 — SHADOW MODE: THE LADDER COMPUTES, AND BOOKS NOTHING ──────────────
  // The signed spec's sequencing decision, in its own words: the ladder computes its verdict
  // ALONGSIDE confidence, recording what it WOULD have booked, for at least one full drive
  // before it books anything — *because C198·3a shipped a gate that could never fire and a
  // green suite could not tell.*
  //
  // ★★ THE RUNNER HAS EXISTED SINCE C201 AND WAS INVOKED BY NOTHING, which is the same state
  // as not existing: C195(7)'s lesson is that a mechanism nobody triggers is indistinguishable
  // from one with nothing to do. This is the trigger and the scoring, and NOTHING ELSE — no
  // booking path consults any of it.
  const [shadowResult, setShadowResult] = useState(null);
  const shadowBusyRef = useRef(false);
  const runShadowCalibration = async ({ from, to } = {}) => {
    if (!currentCompany?.id || shadowBusyRef.current) return null;
    if (!from || !to) return { ok: false, error: "a date range is required" };
    shadowBusyRef.current = true;
    setShadowResult({ running: true });
    try {
      // ★ TWO PASSES OVER THE SAME INPUT, ON PURPOSE. §4.1(3) makes a verdict that varies
      // across runs an automatic fail — KNOWN is a persistent STATE, not a recomputation —
      // and a single pass cannot detect that at all. One run would look identical to two
      // agreeing runs, which is precisely the check that would then never fire.
      // ★ `run_id` IS A `uuid` COLUMN (migration `072`). It was built as
      // `companyId-from-to`, which is not one, so Postgres rejected the very first insert and
      // the whole pass died before scoring a single line. Two real uuids: only the first pass
      // writes, but the second carries its own so a stored run can never be ambiguous.
      const newRunId = () => (typeof crypto !== "undefined" && crypto.randomUUID)
        ? crypto.randomUUID()
        : `${Date.now().toString(16)}-0000-4000-8000-${Math.floor(Math.random() * 1e12).toString(16).padStart(12, "0").slice(0, 12)}`;
      const first = await runShadowPass({ supabase, companyId: currentCompany.id, runId: newRunId(), from, to });
      const second = await runShadowPass({ supabase, companyId: currentCompany.id, runId: newRunId(), from, to, dryRun: true });
      const attestedMonths = (signoffs || []).filter(so => so && !so.revoked_at).map(so => so.period);
      const report = shadowReport({ runs: [first, second], attestedMonths });
      setShadowResult({ report, copy: shadowReportCopy(report), at: new Date().toISOString() });
      logAudit("shadow_calibration_run", `Shadow pass ${from}..${to}: ${report.scored} lines scored, verdict ${report.verdict}`, null,
        { from, to, verdict: report.verdict, scored: report.scored, counts: report.counts });
      return { ok: true, report };
    } catch (e) {
      // ★ A FAILED PASS IS REPORTED AS A FAILED PASS, never as an empty one. A partial write
      // makes the denominator wrong, and a wrong denominator is how a weak result reads as a
      // strong one (Amendment A §2) — so `runShadowPass` throws rather than returning short,
      // and this must not turn that into a quiet zero.
      console.error("[shadow] pass failed:", e?.message || e);
      setShadowResult({ error: e?.message || String(e) });
      return { ok: false, error: e?.message || String(e) };
    } finally { shadowBusyRef.current = false; }
  };

  // ── O82 — THE EMAIL CHANNEL, CLIENT SIDE (C351) ─────────────────────────────
  const refreshMailState = async () => {
    if (!currentCompany?.id) return;
    const cid = currentCompany.id;
    const [ch, held] = await Promise.all([loadMailChannel(supabase, cid), loadHeldInbound(supabase, cid)]);
    if (!stillOn(cid)) return;   // C413 — the captured prop could never differ from cid
    setMailChannel(ch);
    setHeldInbound(held.ok ? held.rows : []);
  };
  useEffect(() => {
    if (!companyDataLoaded || !currentCompany?.id) return;
    refreshMailState();
  }, [companyDataLoaded, currentCompany?.id]); // eslint-disable-line

  const setupMailChannel = async () => {
    if (!currentCompany?.id) return { ok: false, error: "no company" };
    const r = await createMailChannel(supabase, { companyId: currentCompany.id, fromName: companySettings?.name || currentCompany?.name || null });
    if (r.ok) { logAudit("mail_channel_created", `Documents address set up for ${companySettings?.name || currentCompany?.name || "this company"}`); await refreshMailState(); }
    else showNotification(`Couldn't set up the documents address — ${plainWriteError(r.error, "")}`, "error");
    return r;
  };
  const allowMailSender = async (email) => {
    if (!currentCompany?.id) return { ok: false };
    const r = await addAllowedSender(supabase, { companyId: currentCompany.id, current: mailChannel?.channel?.allowed_senders || [], email });
    if (r.ok) { logAudit("mail_sender_allowed", `${String(email).toLowerCase()} may now send documents by email`); await refreshMailState(); }
    else showNotification(r.error || "Couldn't add that address.", "error");
    return r;
  };
  const releaseHeldInbound = async (message) => {
    if (!currentCompany?.id) return { ok: false };
    const r = await releaseInboundMessage(supabase, { companyId: currentCompany.id, message, allowedSenders: mailChannel?.channel?.allowed_senders || [] });
    if (r.ok) {
      logAudit("mail_message_released", `Allowed ${message.from_email} — ${r.intakeIds.length} document${r.intakeIds.length === 1 ? "" : "s"} queued from their email`);
      showNotification(`${message.from_email} can send documents now — ${r.intakeIds.length} saved from that email.`);
      await refreshMailState();   // the drain's poll picks the new intake rows up within minutes
    } else showNotification(`Couldn't allow that sender — ${plainWriteError(r.error, "")}`, "error");
    return r;
  };
  const ignoreHeldInbound = async (message) => {
    if (!currentCompany?.id) return { ok: false };
    const r = await ignoreInboundMessage(supabase, { companyId: currentCompany.id, message });
    if (r.ok) { logAudit("mail_message_ignored", `Ignored an email from ${message.from_email}`); await refreshMailState(); }
    else showNotification(`Couldn't ignore that message — ${plainWriteError(r.error, "")}`, "error");
    return r;
  };
  // A send says "sent" only on the function's own verdict (C194).
  const sendChannelMail = async (args) => sendMailViaFunction({ companyId: currentCompany?.id, ...args });

  const runDrain = async ({ limit = 5 } = {}) => {
    if (!currentCompany?.id || drainBusyRef.current) return null;
    drainBusyRef.current = true;
    try {
      // Rows this tab is already working on. Without it, a file whose lease expired while
      // it is genuinely still running HERE would be picked up again and processed twice.
      const busy = (uploadQueueRef.current || [])
        .filter(q => q.intake_id && q.status !== "done" && q.status !== "error")
        .map(q => q.intake_id);
      const res = await runIntakeDrain({
        supabase, companyId: currentCompany.id, now: new Date().toISOString(),
        limit, enqueue: enqueueDrainedItem, excludeIntakeIds: busy,
      });
      if (!res?.ok) { console.warn("[o97 drain] pass failed:", res?.error); return null; }
      if (res.started.length || res.held.length) {
        console.info("[o97 drain]", { resumed: res.started.length, held: res.held.length, census: res.plan.counts });
      }
      // Only ever describe what a pass actually returned (§9 — describe from the record).
      // `perHour` is deliberately null: the AI budget is shared, so something else may be
      // consuming it (O113b) and we do not hold a rate we could honestly divide by. The
      // copy states the counts and OMITS the finish time rather than inventing one.
      setDrainStatus({
        plan: res.plan, started: res.started.length, held: res.held.length,
        census: res.census,
        copy: res.census?.ok
          ? drainProgressCopy({ stored: res.census.stored, done: res.census.done, plan: res.plan, perHour: null })
          : null,
      });
      return res;
    } catch (e) {
      console.warn("[o97 drain] error:", e?.message || e);
      return null;
    } finally { drainBusyRef.current = false; }
  };

  // Runs on company load and then on a slow poll. The poll is deliberately faster than the
  // planner's retry spacing — the planner owns the pacing, this only offers it a chance to
  // decide. It also stays out of the way while the queue is busy: the drain exists to
  // resume abandoned work, not to compete with the file a user just dropped.
  useEffect(() => {
    if (!companyDataLoaded || !currentCompany?.id) return;
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const live = (uploadQueueRef.current || []).some(q => q.status === "pending" || q.status === "classifying" || q.status === "processing");
      if (!live) runDrain();
    };
    const first = setTimeout(tick, 4000);          // let the initial load settle
    const iv = setInterval(tick, 60000);
    return () => { cancelled = true; clearTimeout(first); clearInterval(iv); };
  }, [companyDataLoaded, currentCompany?.id]); // eslint-disable-line

  // The completeness check — surface every document that fell through (received/processing
  // stuck, or failed). Independent of the recording pipeline (reads the intake population).
  // ★★ O98 — RETURNS WHETHER THE CHECK RAN, NOT JUST WHAT IT FOUND. This used to return a
  // bare array and `console.warn` a failed query, so "we could not ask" and "nothing fell
  // through" were the SAME VALUE — an empty array — to every caller. That is the payroll
  // lie's exact shape ("this is the first payroll we've recorded" when the query returned
  // nothing), on the net whose entire purpose is to independently catch dropped documents.
  //
  // The array is still returned as `dropped` so nothing has to re-derive it, but `ok` now
  // travels with it and the callers below are required to read it.
  const reconcileDroppedDocs = async (opts = {}) => {
    if (!currentCompany?.id) return { ok: false, checked: false, dropped: [], error: "no company" };
    const res = await fetchDroppedIntake(supabase, currentCompany.id, opts);
    if (!res.ok) {
      console.error("[document_intake] completeness check FAILED — this is NOT 'nothing dropped':", res.error);
      return { ok: false, checked: false, dropped: [], error: res.error };
    }
    let dropped = res.dropped || [];
    // C195(7) — AUTO-RESOLVE ORPHANS: a re-upload of a file we ALREADY recorded nagged as
    // "received but never recorded" for an hour. document_intake carries content_hash (047) and
    // documents carry it too (C193), so a hash match means the document IS accounted for — retire
    // the intake row instead of surfacing it. Best-effort; never blocks the read.
    if (dropped.length) {
      try {
        const hashes = [...new Set(dropped.map(d => d && d.content_hash).filter(Boolean))];
        if (hashes.length) {
          const { data: docs } = await supabase.from("documents").select("id, content_hash")
            .eq("company_id", currentCompany.id).in("content_hash", hashes);
          const resolvable = autoResolvableIntake({ droppedRows: dropped, recordedHashes: docs || [] });
          if (resolvable.length) {
            const done = new Set();
            for (const r of resolvable) {
              await markIntake(r.intakeId, INTAKE_STATUS.HELD, { detail: "duplicate upload — this file is already recorded in your documents" });
              done.add(String(r.intakeId));
            }
            logAudit("intake_duplicate_auto_resolved", `${done.size} duplicate upload${done.size === 1 ? "" : "s"} matched an already-recorded document and ${done.size === 1 ? "was" : "were"} cleared`, null, { intake_ids: [...done] });
            dropped = dropped.filter(d => !done.has(String(d.id)));
          }
        }
      } catch (e) { console.warn("[document_intake] duplicate auto-resolve skipped:", e?.message || e); }
    }
    return { ok: true, checked: true, dropped };
  };

  // ── O49 AI confidence: the queryable "needs review" set (for O50's CPA surface) ──
  // Derived from the confidence already stored on each entry (no flag column / migration).
  // flagsForReview() → flagged entries (chosen account + confidence + reasoning + alternatives +
  // reason, most-material-first); reviewFlagSummary() → count / high / $ exposed for a badge.
  const flagsForReview = (opts = {}) => flaggedForReview(invoices, opts);
  const reviewFlagSummary = (opts = {}) => reviewSummary(invoices, opts);

  // ── O59 THIRD NET — accuracy control totals (independent cross-foots from GL truth) ──
  // Any control total that doesn't tie is a high-severity ACCURACY flag surfaced to the
  // review queue. Catches a confidently-WRONG booking (Riverside tax-in-revenue class)
  // that O60 (missing docs) and O49 (unsure) can't. Memoized off the live ledger.
  const controlCodes = useMemo(() => ({
    ar: getAccountByRole("accounts_receivable")?.code,
    ap: getAccountByRole("accounts_payable")?.code,
    salesTax: getAccountByRole("sales_tax_payable")?.code,
  }), [getAccountByRole, CHART_OF_ACCOUNTS]);
  const controlTotals = useMemo(
    () => computeControlTotals({ invoices, reconciliations, intakeRows, codes: controlCodes, bankAccounts }),   // C715 — a card reconciles with the card's sign
    [invoices, reconciliations, intakeRows, controlCodes, bankAccounts]
  );
  // The latest period a CPA has attested (drives the owner-facing "reviewed through").
  const reviewedThrough = useMemo(() => latestReviewedThrough(signoffs), [signoffs]);

  // ── Bank-match freshness (O90 fourth signal) — ONE source shared by the owner panel AND the
  // dashboard bank-match reminder, so the two surfaces can never contradict ("books matched to
  // the bank?"). Absent/stale reconciliation counts as NOT matched (the false-green fix).
  // ★★★ C820 — each connected account checked against the bank's balance; it counts as matched only when they agree
  const bankTie = useMemo(() => bankTieOut({ connections: bankConnections, bankAccounts, balanceOf: (code) => glAccountBalance(code, invoices),
    hasOpening: (code) => openingPosted || (openingBalances || []).some((b) => b && b.posted && String(b.account_code) === String(code)),
    feedLines: bankFeedLineRows, heldLines: statementExceptions }), [bankConnections, bankAccounts, invoices, openingPosted, openingBalances, bankFeedLineRows, statementExceptions]);
  const bankTieRef = useRef([]); bankTieRef.current = bankTie;
  // ★★★ C840 — each connected card against its last monthly statement (the card company's balance on its closing date)
  const cardChecks = useMemo(() => cardStatementChecks({ connections: bankConnections, bankAccounts,
    balanceAsOf: (code, date) => glAccountBalance(code, invoices, { asOf: date }),
    hasOpening: (code) => openingPosted || (openingBalances || []).some((b) => b && b.posted && String(b.account_code) === String(code)),
    cutoffDate, feedLines: bankFeedLineRows, heldLines: statementExceptions }), [bankConnections, bankAccounts, invoices, openingPosted, openingBalances, cutoffDate, bankFeedLineRows, statementExceptions]);
  // A card statement that doesn't match → a durable note for the team, the owner's bell, and an alert to the
  // operator (Sentry, C742's channel) — once per card and statement. One that matches settles that card's notes.
  // Waits for the books, the connections and the notes to load, then a few seconds more, so a half-loaded
  // screen never reads as a mismatch.
  useEffect(() => {
    const cid = currentCompany?.id;
    if (!cid || !companyDataLoaded || !bankConnectionsLoaded || !(cardChecks || []).length) return;
    const t = setTimeout(async () => {
      if (!anomaliesLoadedRef.current || !stillOn(cid)) return;
      try {
        let changed = false;
        for (const ck of cardChecks) {
          if (ck.status === "match") {
            const ids = cardStatementNotesSettledBy({ rows: anomalyRowsRef.current, check: ck }).map((r) => r.id).filter(Boolean);
            if (!ids.length) continue;
            const { data, error } = await supabase.from("anomalies").update({ status: "resolved", resolution: "auto", resolved_at: new Date().toISOString() })
              .in("id", ids).eq("company_id", cid).select("id");
            if (error || !data || !data.length) { console.error("[card statement] note not settled:", error?.message || "no rows updated"); continue; }
            logAudit("card_statement_matched", `${ck.name}'s statement of ${ck.date} matches the books — note cleared`, null, { anomaly_ids: ids });
            changed = true;
          } else if (ck.status === "off") {
            const detail = CARD_STATEMENT_COPY.off(ck);
            const note = cardStatementAnomaly({ companyId: cid, check: ck, detail });
            if (!note || (anomalyRowsRef.current || []).some((r) => r && r.fingerprint === note.fingerprint)) continue;
            const { data, error } = await supabase.from("anomalies").upsert(note, { onConflict: "company_id,fingerprint", ignoreDuplicates: true }).select("id");
            if (error) { console.error("[card statement] note not saved:", error.message); }
            if (!error && !(data || []).length) continue;   // already noted (a row we hadn't loaded) — said once, not again
            try { const ev = cardStatementAlertEvent({ companyId: cid, bankAccountId: ck.bankAccountId, date: ck.date }); if (ev) Sentry.captureMessage(ev.message, ev.options); } catch { /* never breaks the check */ }
            logAudit("card_statement_mismatch", detail, null, { bank_account_id: ck.bankAccountId, statement_date: ck.date, statement: ck.statement, books: ck.expected, diff: ck.diff });
            try { createNotification?.({ type: "reconciliation", title: "A card statement doesn't match", description: detail, link_view: "home" }); } catch {}
            changed = true;
          }
        }
        if (changed && stillOn(cid)) await loadAnomalies(cid);
      } catch (e) { console.warn("[card statement] check skipped:", e?.message || e); }
    }, 5000);
    return () => clearTimeout(t);
  }, [cardChecks, companyDataLoaded, bankConnectionsLoaded, currentCompany?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const bankMatch = useMemo(() => bankMatchStatus({ reconciliations, invoices, checked: !loadFailures.reconciliations, bankAccounts, liveAccountIds: matchedConnectedIds(bankConnections, bankTie) }), [reconciliations, invoices, loadFailures.reconciliations, bankAccounts, bankConnections, bankTie]);   // C798 — a connected bank is matched by its sync   // C455 — a failed read is not "never matched"

  // ── O90 OWNER TRUST PROJECTION (CR-27) — the owner-facing view of the SAME trust data ──
  // A plain-language projection of completeness (O60) + confidence (O49) + accuracy (O59)
  // + bank-match + sign-off (O50), run through the SAME evaluateSignOff gate so the owner panel
  // can never disagree with the CPA's ReviewView. Pure + memoized off the live trust sources.
  // C365 — documents held for a question whose card is not on screen (a reload dropped it).
  const heldQuestions = useMemo(() => {
    const liveIntakeIds = (clarificationQueue || []).filter(c => !c.resolved)
      .map(c => (uploadQueue || []).find(q => q.id === c.queueItemId)?.intake_id).filter(Boolean);
    // a document already linked to an entry was answered (pre-C367 rows never moved) — never re-asked
    // ★ C728 — "answered" means linked to an entry THE BOOKS HOLD: a document whose question was never
    // answered carried the card's in-session id as its link, read as answered, and after a reload the
    // question vanished and the bill was never recorded. A deleted entry's document is not answered either.
    const liveEntryIds = new Set((invoices || []).filter(i => i && i.status !== "voided" && !i.deleted_at && i.db_entry_id != null).map(i => String(i.db_entry_id)));
    const bookedDocumentIds = (docLibrary || []).filter(d => d && d.linked_invoice_id && liveEntryIds.has(String(d.linked_invoice_id))).map(d => d.id);
    return heldQuestionRows(intakeRows, { liveIntakeIds, uploadQueue, bookedDocumentIds });
  }, [intakeRows, clarificationQueue, uploadQueue, docLibrary, invoices]);   // C728 — "answered" reads the live books
  // C369 — documents a person has to deal with whose upload tile is gone (a reload).
  const heldUnreadable = useMemo(() => heldUnreadableRows(intakeRows, { uploadQueue }), [intakeRows, uploadQueue]);
  const heldPartial = useMemo(() => heldPartialRows(intakeRows, { uploadQueue }), [intakeRows, uploadQueue]);   // C390
  const ownerTrust = useMemo(() => {
    // "Is there anything to evaluate yet?" — the SAME signals the home setup checklist
    // uses, so the panel and the "0 of 4 done" card can never contradict. hasBooks =
    // at least one live journal entry (first entry booked); setupComplete = onboarding's
    // required steps all done. Empty on both → the panel shows a neutral "let's get set
    // up" state instead of a false green (zero failures out of zero checks).
    const hasBooks = liveEntries(invoices).length > 0;
    const ob = onboardingSteps({ companySettings, bankAccounts, openingBalances, invoices, onboardingUploadDone: onboardingUploadDone || hasLiveBankConnection(bankConnections) });   // C784 — a connected bank IS the first statement
    const setupComplete = ob.obAllDone || !!companySettings.onboardingComplete;
    return ownerTrustState({
      controlTotals,
      openConfidenceFlags: flaggedForReview(invoices),
      intakeRows,
      unknownDocs,
      reviewedThrough,
      bankMatch,
      hasBooks,
      setupComplete,
      openHighAnomalies: openHighAnomalyCount,   // O83 — open HIGH anomaly ⇒ "Nothing wrong" can't be green
      heldUnreadable: heldUnreadable.length,     // C369 — a file we could not read is not "accounted for"
      heldPartial: heldPartial.length,           // C390 — a file only partly recorded is not "accounted for" either
      heldForAccountant: heldPayrollCards(intakeRows).length + deferredToAccountantCards(intakeRows).length + signedPeriodHoldCards(intakeRows).length + pendingStatementStashes(intakeRows).length,   // C372/C373 · C391 — a statement stashed for the accountant is not "accounted for" either
      hasAttester,                               // O131 — don't promise a review nobody can give
      // Was the month we are reporting as reviewed signed by the owner themselves? Read off
      // the ROW rather than inferred from `hasAttester`, because a company that has since
      // hired an accountant still has self-signed months in its history and the panel must
      // keep telling the truth about those.
      selfSigned: !!(signoffs || []).find(so => so && !so.revoked_at && so.period === reviewedThrough)?.self_attested,
      // O121 — questions we have asked the owner and they have not answered. Each holds a
      // document OUT of the books, so the header must not claim they are up to date.
      // C365 — a question that was asked in a previous sitting and never answered is still
      // open: its intake row says so. Counting only the in-session cards read green over a
      // document nobody had booked, one reload later.
      openClarifications: (clarificationQueue || []).length + heldQuestions.length,
      completenessChecked: intakeLoadOk,   // O98 — a check that did not run is not a pass
      signoffsChecked: signoffsLoadOk !== false,   // C410 — same rule for the sign-off read (null = still loading; Home's panel shows its loading state then)
      anomaliesChecked: anomaliesLoadOk,    // C418 — and for the unusual-activity read
    });
  }, [controlTotals, invoices, intakeRows, unknownDocs, reviewedThrough, bankMatch, companySettings, bankAccounts, openingBalances, onboardingUploadDone, bankConnections, openHighAnomalyCount, clarificationQueue, intakeLoadOk, signoffsLoadOk, anomaliesLoadOk, hasAttester, signoffs]);   // C463 — hasAttester and signoffs are read inside and were not deps; the panel stayed right only because the effect that sets them batches with intakeRows

  // ── O83 SIGN-OFF READINESS (single source) — "can THIS period be attested?" ──
  // Preconditions (non-vacuous: a period with nothing to check is NOT ready) + the four
  // nets, for an EXPLICIT period. Both the CPA UI (ReviewView) and the write path below
  // call this so the button, the blocker list, and the write can't disagree. `droppedDocs`
  // lets the UI pass the set it already loaded; the write path passes the freshest set.
  // (setupComplete reuses onboardingSteps — the SAME signal the home checklist / TrustPanel
  // neutral guard use — so the surfaces stay consistent rather than re-deriving "readiness".)
  // ★ C715 — what the sign-off gate used to ignore (sign-off audit): held documents, the month's
  // bank-line exceptions, a quiet month between busy ones, months signed out of order, and a month
  // that hasn't ended yet. Pure inputs computed here from the loaded state.
  const accountsActiveIn = (period) => (bankAccounts || []).filter(b => b && typeof b.id === "string" && b.id.includes("-") && b.gl_code
    && (invoices || []).some(i => isLiveEntry(i) && String(i.date || "").slice(0, 7) === period && (String(i.gl_code) === String(b.gl_code) || String(i.secondary_gl_code) === String(b.gl_code)))).map(b => b.id);
  const signOffContext = (period) => {
    const [py, pm] = String(period).split("-").map(Number);
    const prev = pm === 1 ? `${py - 1}-12` : `${py}-${String(pm - 1).padStart(2, "0")}`;
    const signed = new Set((signoffs || []).filter(s => s && !s.revoked_at).map(s => s.period));
    const startMonth = cutoffDate ? String(cutoffDate).slice(0, 7) : (invoices || []).filter(isLiveEntry).map(i => String(i.date || "").slice(0, 7)).filter(Boolean).sort()[0];
    const nowMonth = todayLocal().slice(0, 7);
    return {
      heldCount: (intakeRows || []).filter(r => r && r.status === INTAKE_STATUS.HELD).length,
      exceptionsInPeriod: (statementExceptions || []).filter(e => e && e.kind === "line" && String(e.date || "").slice(0, 7) === period).length,
      activityAfterPeriod: (invoices || []).some(i => isLiveEntry(i) && String(i.date || "").slice(0, 7) > period),
      previousUnsigned: startMonth && prev >= startMonth && !signed.has(prev) && signed.size > 0 ? new Date(py, pm - 2, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" }) : null,
      periodNotOver: String(period) >= nowMonth,
    };
  };
  const signOffReadinessFor = (period, droppedDocs = []) => {
    const setupComplete = onboardingSteps({ companySettings, bankAccounts, openingBalances, invoices, onboardingUploadDone: onboardingUploadDone || hasLiveBankConnection(bankConnections) }).obAllDone || !!companySettings.onboardingComplete;
    const openingEntered = openingPosted || (invoices || []).some(i => i.source === "opening_balance");
    return signOffReadiness({
      controlTotals,
      openConfidenceFlags: flagsForReview(),
      droppedDocs,
      unknownDocs: unknownDocs || [],
      bankMatch,
      setupComplete,
      openingEntered,
      entriesInPeriodCount: bookedEntriesInPeriod(invoices, period),
      // ★ C715 — every account with activity this month, the whole month (C713 split the accounts)
      hasReconForPeriod: periodReconciledForAccounts(reconciliations, period, accountsActiveIn(period)),
      ...signOffContext(period),
      // O83 — open HIGH anomalies whose entries fall in THIS period block attestation
      // (overridable). Resolve entity_refs → dates against the live ledger here (App has
      // invoices); the pure gate just receives the count. Medium/low never block.
      openHighAnomaliesInPeriod: openHighAnomaliesInPeriod(anomalyRowsRef.current, period, invoices),
    });
  };

  // ── O50/O83 SIGN-OFF — a REVIEWER attests an EXPLICIT period. Blocks unless the gate is
  // clear OR the reviewer explicitly OVERRIDES (acknowledgment + reason RECORDED on the row,
  // with the exact blockers). Re-verified live at write time with the freshest dropped-docs.
  // Returns { ok, row } or { ok:false, blockers?/error? }. Verified write (row read back).
  const signOffPeriod = (period, opts = {}) => moneyMoves.current.run(`signoff:${period}`, () => signOffPeriodOnce(period, opts));
  const signOffPeriodOnce = async (period, { note = null, override = null, acknowledged = false } = {}) => {
    if (!currentCompany?.id || !session?.user?.id || !period) return { ok: false, error: "missing company/user/period" };
    // ★★ O131 — TWO WAYS TO BE ALLOWED, AND THE SECOND IS CONDITIONAL. A reviewer always may.
    // A SOLO owner may, because otherwise their books can never be signed at all — but only
    // while nobody else can do it, and only with the acknowledgement recorded on the row.
    // The moment a real accountant joins, `canSelfAttest` goes false and the separation is
    // back without anybody changing a setting.
    const selfAttesting = !isReviewer && canSelfAttest({ role: userRole, hasAttester });
    if (!isReviewer && !selfAttesting) {
      return { ok: false, error: "only a reviewer (accountant/admin) can sign off — the account owner can't attest their own books" };
    }
    // ★ THE ACKNOWLEDGEMENT IS REQUIRED, NOT ASSUMED. Signing on someone's behalf without
    // their having read what they were signing is the thing this whole path exists to avoid,
    // and migration `085` refuses the write anyway — better to say so here than to hand back
    // a policy error the person cannot act on.
    if (selfAttesting && !acknowledged) {
      return { ok: false, error: "we need you to confirm you're signing off your own books before we can record it" };
    }
    // ★★ O98 — A COMPLETENESS CHECK THAT DID NOT RUN CANNOT CLEAR A PERIOD. This used to
    // take a bare array: a failed query returned `[]`, the gate saw no dropped documents,
    // and THE SIGN-OFF WAS PERMITTED. That is a false green on the attestation surface
    // itself (C194's class) reached through an absence claim (O98's class) — the two
    // worst-behaved families in this product, meeting.
    //
    // It is a BLOCKER, not a hard refusal: the existing override path still applies, so a
    // reviewer can proceed with a recorded acknowledgment and reason. What they can no
    // longer do is proceed without being told.
    const completeness = await reconcileDroppedDocs();
    const dropped = completeness.dropped;
    if (!completeness.ok) {
      return { ok: false, blockers: ["We couldn't check whether every document made it into the books, so we can't confirm this month is complete. Try again in a moment — if it keeps happening, that's worth reporting."] };
    }
    const gate = signOffReadinessFor(period, dropped);   // authoritative re-check
    // Blocked and NOT explicitly overridden → refuse, hand back the plain-language blockers.
    if (!gate.ok && !(override && override.acknowledged)) return { ok: false, blockers: gate.blockers };
    // Overriding requires a reason; record the acknowledgment + the exact blockers overridden.
    const overrideRec = (!gate.ok && override && override.acknowledged)
      ? { acknowledged: true, reason: override.reason || null, blockers: gate.blockers }
      : null;
    const res = await persistSignoff(supabase, { companyId: currentCompany.id, period, signedBy: session.user.id, note, override: overrideRec, selfAttested: selfAttesting });
    if (res.ok) {
      setSignoffs(prev => [res.row, ...prev.filter(s => s.period !== period)]);
      // §9 — the audit sentence reads the path actually taken, not the one intended.
      logAudit(
        "period_signed_off",
        selfAttesting
          ? `Signed off through ${period} by the owner themselves (no accountant on this company)${overrideRec ? ` (override: ${overrideRec.reason || "no reason given"})` : ""}`
          : (overrideRec ? `Reviewed through ${period} (override: ${overrideRec.reason || "no reason given"})` : `Reviewed through ${period}`),
        null,
        { period, override: !!overrideRec, blockers: overrideRec?.blockers || null, self_attested: selfAttesting },
      );
      await expireAnomaliesForSignedPeriod(period);
      showNotification(selfAttesting ? `You signed off ${period} ✓` : overrideRec ? `Signed off ${period} with an override ✓` : `Signed off — reviewed through ${period} ✓`);
    } else {
      showNotification(`Couldn't record the sign-off — ${plainWriteError(res.error, "")}`, "error");
    }
    return res.ok ? { ok: true, row: res.row } : { ok: false, error: res.error };
  };

  // Reopen (un-sign) a period — a REVIEWER action. SOFT revoke (migration 051): the row +
  // history survive; the active-signoffs read excludes it so the "Reviewed through" line
  // reverts immediately. Verified via revokeSignoff.
  const reopenPeriod = async (period) => {
    if (!currentCompany?.id || !period) return { ok: false, error: "missing company/period" };
    if (!isReviewer) return { ok: false, error: "only a reviewer (accountant/admin) can reopen a period" };
    const res = await revokeSignoff(supabase, { companyId: currentCompany.id, period, revokedBy: session?.user?.id || null });
    if (res.ok) {
      setSignoffs(prev => prev.filter(s => s.period !== period));
      logAudit("period_reopened", `Reopened ${period} (sign-off revoked)`, { period }, null);
      await reopenAnomaliesForRevokedPeriod(period);
      showNotification(`Reopened ${period} — sign-off revoked`);
    } else {
      showNotification(`Couldn't reopen the period — ${plainWriteError(res.error, "")}`, "error");
    }
    return res;
  };

  // ── O83 Trap 2 — decision handlers for a booking held because it dates into a signed period ──
  // Re-post the held entry (booking OR multi-line) with the ack flag so the guard lets it through.
  const repostHeldEntry = async (entry, multiLine) => {
    const acked = { ...entry, _signedPeriodAck: true };
    if (multiLine) return await persistMultiLineEntry(acked);
    setInvoices(prev => prev.some(i => i.id === acked.id) ? prev : [acked, ...prev]);
    const jeId = await persistJournalEntry(acked);
    if (jeId) setInvoices(prev => prev.map(i => i.id === acked.id ? { ...i, db_entry_id: jeId } : i));
    else setInvoices(prev => prev.filter(i => i.id !== acked.id));
    return jeId;
  };
  // (a) REVIEWER ONLY: reopen the signed month (revokes the sign-off, audited), then post into it.
  // The owner can't reopen — that would undo their accountant's attestation (separation of duties).
  const reopenSignedPeriodAndBook = () => moneyMoves.current.run("signed-hold", () => reopenSignedPeriodAndBookOnce());
  const reopenSignedPeriodAndBookOnce = async () => {
    const held = pendingSignedPeriodBooking; if (!held) return;
    if (!isReviewer) { showNotification("Only our team can reopen a reviewed month.", "error"); return; }
    const r = await reopenPeriod(held.period);
    if (!r.ok) return;   // reopenPeriod already surfaced the error
    logAudit("signed_period_reopened_for_booking", `Reopened ${held.period} to record ${held.invoice?.vendor || "an entry"} dated ${held.invoice?.date}`, null, { period: held.period, date: held.invoice?.date, vendor: held.invoice?.vendor });
    setPendingSignedPeriodBooking(null);
    const jeId = await repostHeldEntry(held.invoice, held.multiLine);
    if (jeId) { settlePartialHold(held.invoice, jeId); await loadAllData(); showNotification(`Recorded in ${signedMonthLabel(held.period)} — that month is reopened for re-review`); }
  };
  // (b) Rebook into the current OPEN month (date-adjust; the original date is kept in metadata).
  const rebookHeldIntoOpenMonth = () => moneyMoves.current.run("signed-hold", () => rebookHeldIntoOpenMonthOnce());
  const rebookHeldIntoOpenMonthOnce = async () => {
    const held = pendingSignedPeriodBooking; if (!held) return;
    const moved = rebookedIntoOpenMonth(held.invoice, todayLocal(), held.period);
    logAudit("signed_period_rebooked_open", `Rebooked ${held.invoice?.vendor || "an entry"} out of signed ${held.period} into the open month (original date ${held.invoice?.date} kept)`, null, { period: held.period, original_date: held.invoice?.date, new_date: moved.date });
    setPendingSignedPeriodBooking(null);
    const jeId = await repostHeldEntry(moved, held.multiLine);
    if (jeId) { settlePartialHold(held.invoice, jeId); showNotification(`Recorded in the current month — the original date (${held.invoice?.date}) is kept on file.`); }
  };
  // (c) Send to the CPA review queue to decide — leave it UNBOOKED (never silently posted); notify.
  const sendHeldToCPA = () => moneyMoves.current.run("signed-hold", () => sendHeldToCPAOnce());
  const sendHeldToCPAOnce = async () => {
    const held = pendingSignedPeriodBooking; if (!held) return;
    logAudit("signed_period_sent_to_cpa", `Sent ${held.invoice?.vendor || "an entry"} dated ${held.invoice?.date} (signed ${held.period}) to accountant review`, null, { period: held.period, date: held.invoice?.date });
    try { createNotification?.({ type: "needs_review", title: `A ${signedMonthLabel(held.period) || "reviewed-month"} item needs our team`, description: `${held.invoice?.vendor || "An entry"} dated ${held.invoice?.date} falls in a reviewed month — our team will decide how to record it.`, link_view: "review" }); } catch {}
    // C373 — the row says WHY it is held, so the reviewer's screen can list it after a reload.
    const hold = partialHoldsRef.current[String(held.invoice?._queueItemId ?? "")];
    if (hold?.intakeId) markIntake(hold.intakeId, INTAKE_STATUS.HELD, { journalEntryIds: hold.ids, detail: signedPeriodHoldDetail(signedMonthLabel(held.period) || held.period) });
    setPendingSignedPeriodBooking(null);
    showNotification("Sent to our team to decide.");
  };
  const dismissSignedPeriodBooking = () => setPendingSignedPeriodBooking(null);

  // Load intake rows + sign-offs when the company changes (best-effort, pre-migration safe).
  useEffect(() => {
    if (!currentCompany?.id) { setIntakeRows([]); setSignoffs([]); setHasAttester(true); setIntakeLoadOk(true); setSignoffsLoadOk(null); return; }
    let cancelled = false;
    (async () => {
      const [ir, so, mem] = await Promise.all([
        fetchIntakeRows(supabase, currentCompany.id),
        fetchSignoffs(supabase, currentCompany.id),
        // O131 — an owner cannot attest their own books, so a SOLO company has nobody who
        // ever can, and the trust panel promised them an accountant's review forever.
        supabase.from("company_users").select("role, accepted_at").eq("company_id", currentCompany.id),
      ]);
      if (cancelled) return;
      // ★ THE FAILURE DIRECTION IS DELIBERATE AND IS THE WHOLE REASON THIS IS NOT ONE LINE.
      // A query that errored returns no rows, which is indistinguishable from a company with
      // no accountant — and getting that backwards would tell an accountant-led client that
      // nobody is reviewing their books. On any doubt we keep the existing sentence.
      // ★ C739 — EVERY CLIENT HAS A REVIEWER: THE SHADOW TEAM (operator, 2026-11-18: "these people will not be
      // hiring accountants … it's either them or me or a combo of both"). Nothing the owner can't answer
      // dead-ends in "invite your accountant"; it comes to the operator's queue. (companyHasAttester kept for the record.)
      void mem; setHasAttester(true);
      // O98 — record whether the load RAN. `[]` from a failed query and `[]` from a company
      // with no uploads are the same value and must not be the same claim.
      setIntakeLoadOk(!!ir.ok);
      if (ir.ok) setIntakeRows(ir.rows);
      setSignoffsLoadOk(!!so.ok);   // C410 — a failed read must not read as "nothing signed"
      if (so.ok) setSignoffs(so.signoffs);
    })();
    return () => { cancelled = true; };
  }, [currentCompany?.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  // ── O50 CPA-review actions (persist + verify, honest-on-failure — O78 discipline) ──
  // APPROVE: the CPA accepts the AI's coding → mark the entry fully confident (ai_confidence
  // = 100) so it leaves the needs-review queue. Verified by re-reading the written value.
  const reviewApprove = async (txn) => {
    const dbId = txn?.db_entry_id;
    if (!currentCompany?.id || !dbId) return { ok: false, error: "entry isn't saved yet" };
    try {
      const { data, error } = await supabase.from("journal_entries")
        .update({ ai_confidence: 100 }).eq("id", dbId).eq("company_id", currentCompany.id)
        .select("id, ai_confidence").single();
      if (error || !data || Number(data.ai_confidence) !== 100) return { ok: false, error: error?.message || "approve not verified" };
      setInvoices(prev => prev.map(i => String(i.db_entry_id) === String(dbId) ? { ...i, confidence: 100 } : i));
      logAudit("review_approved", `Approved AI coding: ${txn.vendor || "entry"} → ${txn.gl_name || txn.gl_code} (${fmtMoney(Math.abs(txn.amount || 0))})`, null, { db_entry_id: String(dbId), gl_code: txn.gl_code });
      return { ok: true };
    } catch (e) { return { ok: false, error: String(e?.message || e) }; }
  };
  // OVERRIDE: the CPA picks a different account → RE-BOOK the GL line (persistRecode, verified)
  // AND mark confident so it leaves the queue. (A CPA correction is also the strongest possible
  // teaching signal — future learning-layer hook, O67.)
  const reviewOverride = async (txn, glCode, glName) => {
    if (!currentCompany?.id || !txn?.db_entry_id) return { ok: false, error: "entry isn't saved yet" };
    if (!glCode) return { ok: false, error: "no account chosen" };
    const ok = await persistRecode([txn], glCode, glName);   // re-books the line; returns true only on a committed write
    if (!ok) return { ok: false, error: "recode did not commit" };
    // ★ C715 — the "a person decided this" mark is a checked write (§9): unchecked, a refused bump
    // left the screen saying reviewed while the stored row stayed low-confidence and came back
    // into the queue on the next reload. The screen now only says what the database kept.
    const bump = await checkedRowUpdate({ supabase, table: "journal_entries", id: txn.db_entry_id, companyId: currentCompany.id, patch: { ai_confidence: 100 }, label: "reviewOverride" });
    setInvoices(prev => prev.map(i => String(i.db_entry_id) === String(txn.db_entry_id) ? { ...i, gl_code: glCode, gl_name: glName, ...(bump.ok ? { confidence: 100 } : {}) } : i));
    logAudit("review_override", `Recoded ${txn.vendor || "entry"}: ${txn.gl_name || "?"} → ${glName} ($${Math.abs(txn.amount || 0).toFixed(2)})`, { gl_code: txn.gl_code }, { gl_code: glCode });
    if (!bump.ok) return { ok: true, stillFlagged: true, error: "the account was changed, but we couldn't mark it reviewed — it will stay in the list" };
    return { ok: true };
  };
  // RESOLVE a dropped/incomplete document → move its intake row to a terminal state (verified)
  // so it leaves the completeness queue. resolution ∈ rejected | held_for_review.
  const resolveIntakeItem = async (intakeId, resolution = INTAKE_STATUS.REJECTED, detail = "Resolved in CPA review") => {
    if (!currentCompany?.id || !intakeId) return { ok: false, error: "no intake id" };
    const res = await setIntakeStatus(supabase, intakeId, resolution, { detail });
    if (res.ok) logAudit("intake_resolved", `Resolved intake doc → ${resolution}: ${detail}`, null, { intake_id: String(intakeId), resolution });
    return res;
  };

  const handleUniversalUpload = async (files) => {
    if (!files?.length) return;
    // ★ C681 — a view-only teammate cannot record entries (migration 098 refuses it), so every file
    // they drop would end in "couldn't save". Said once, up front, and nothing is queued.
    if (isViewer) { showNotification(VIEW_ONLY_UPLOAD_COPY, "error"); return; }
    // ★ C771 — a trial that has ended (once billing is switched on): everything stays readable, nothing new is added
    if (trialLocked) { showNotification(readOnlyCopy(billingNow, "new documents can't be added"), "error"); return; }
    // ★ C736 — a phone photo (often 3–6 MB, sometimes HEIC) is redrawn as a readable JPEG BEFORE the
    // guard, so it is neither too big for the reader nor turned away at the door (lib/phoneImage.js).
    const incoming = await Promise.all(Array.from(files).map(f => shrinkImageFile(f)));
    // Size + type guard per file (CR-34); reject oversized/wrong-type before queueing.
    const checked = incoming.map(f => ({ f, v: validateUpload(f, "universal") }));
    const validFiles = checked.filter(c => c.v.ok).map(c => c.f);
    const rejected = checked.filter(c => !c.v.ok);
    if (rejected.length) showNotification(/\.(heic|heif)$/i.test(rejected[0].f?.name || "") ? HEIC_UNREADABLE_COPY : rejected[0].v.error, "error");
    if (!validFiles.length) return;

    // Store File objects in ref (survives view changes), add to queue with status "pending"
    const queueItems = validFiles.map(f => {
      const id = Date.now() + Math.random();
      fileStoreRef.current[id] = f;
      const uploadLogId = (typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID() : null;
      if (uploadLogId) logUploadStart(uploadLogId, { file_name: f.name, file_type: f.type || f.name.split(".").pop().toLowerCase(), file_size_bytes: f.size });
      // O60: log ARRIVAL to the independent intake ledger FIRST (before any processing).
      const intakeId = (typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID() : null;
      if (intakeId) logIntake(intakeId, f, "upload");
      return { id, name: f.name, status: "pending", type: null, result: null, error: null, upload_log_id: uploadLogId, intake_id: intakeId };
    });
    setUploadQueue(prev => [...queueItems, ...prev]);
    // useEffect below picks up "pending" items and processes them in background
  };

  // ── BACKGROUND UPLOAD PROCESSOR ──────────────────────────────────────────────
  // Watches uploadQueue for pending items. Runs one at a time. View-change safe.
  useEffect(() => {
    const processPending = async () => {
      if (uploadActiveRef.current) return;
      // Use functional read trick: schedule via setState to get fresh queue
      setUploadQueue(currentQueue => {
        const pending = currentQueue.find(q => q.status === "pending");
        if (!pending) { return currentQueue; }
        // Mark as classifying synchronously so next effect call skips it
        uploadActiveRef.current = true;
        
        // Kick off async processing outside of setState
        const item = pending;
        const file = fileStoreRef.current[item.id];
        processUploadItem(item, file);
        return currentQueue.map(q => q.id===item.id ? {...q, status:"classifying"} : q);
      });
    };
    processPending();
  }, [uploadQueue]); // eslint-disable-line

  // ── THE STATEMENT PIPELINE FOR ONE FILE AND ONE ACCOUNT (C198·2 a1; shared since C587) ──
  // Parse, record, match and reconcile a statement against the account it belongs to, and
  // write what actually happened back onto its upload tile. Called with the only account when
  // there is one, and with the account the owner picked when there are several.
  const fileDroppedStatement = async (item, file, account, { accountConfirmed = false } = {}) => {
    // C198·2b — the tile said "Done" beside the stash sentence while the pipeline
    // was still booking, because this branch stamped 'done' BEFORE awaiting and
    // nothing wrote the result back. Order it honestly: PROCESSING first…
    setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"processing", type:"bank_statement", result:{ routed:true, to:"pipeline", running:true }} : q));
    logUploadUpdate(item.upload_log_id, { status:"processing", doc_type:"bank_statement", result:{ auto_bound: String(account.id) } });
    // Same intake row, carried through — one arrival, one row. handleBankFile
    // advances it to RECORDED (a4) once every line lands in the books.
    try {
      const outcome = await handleBankFile(file, account, { intakeId: item.intake_id, accountConfirmed });
      // C709 — it read like a card statement: ask on Home instead of booking it to the bank
      if (outcome && outcome.cardSuspect) {
        // stored and held FIRST, like every other waiting statement (C588), so a reload or an
        // unanswered question loses nothing — the held row brings the question back
        let stashDocId = null;
        try {
          const base64 = await fileToBase64(file);
          const mediaType = file?.type || (/\.pdf$/i.test(file?.name || "") ? "application/pdf" : "text/csv");
          const stored = await storeDocument(file.name, base64, mediaType, "bank_statement", null, ["bank_statement"], null, file);
          stashDocId = (typeof stored === "string" && /^[0-9a-f-]{16,}$/i.test(stored)) ? stored : null;
        } catch (e) { console.warn("[stash] document store skipped:", e?.message || e); }
        markIntake(item.intake_id, INTAKE_STATUS.HELD, { detail: buildStashDetail({ fileName: file?.name }), documentId: stashDocId });
        statementChoiceFilesRef.current[item.id] = file;
        setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"done", type:"bank_statement", result:{ routed:true, to:"choose", cardHint:true, accounts:[{ id: account.id, label: `It's from ${account.name || "my bank account"}` }] }} : q));
        logUploadUpdate(item.upload_log_id, { status:"done", doc_type:"bank_statement", result:{ held:"card_suspect" } });
        showNotification("That statement looks like it's from a credit card — one question about it is at the top of Home.");
        return;
      }
      // …and only NOW is it done — stamped with what actually happened, so the queue
      // line renders the pipeline's own truth instead of the stash copy it replaced.
      setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"done", type:"bank_statement", result:{ routed:true, to:"pipeline", ...(outcome || { ran:false }) }} : q));
      logUploadUpdate(item.upload_log_id, { status:"done", doc_type:"bank_statement", result: outcome || { ran:false } });
    } catch (e) {
      // Never "done" on a throw. The line says something needs a look, and the
      // intake row stays non-terminal so the completeness net still sees it.
      console.error("[pipeline] auto-run failed:", e);
      setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"error", type:"bank_statement", result:{ routed:true, to:"pipeline", failed:true }} : q));
      logUploadUpdate(item.upload_log_id, { status:"error", doc_type:"bank_statement", result:{ failed:true, error: String(e?.message || e) } });
    }
  };

  // C587 — the owner answered "which account is this statement from?". The file was kept for
  // exactly this (the upload's own copy is released when its turn ends); a durable copy is
  // already in Documents either way, so a page reload loses the question, never the statement.
  const statementChoiceFilesRef = useRef({});   // { [queueItemId]: File }
  const fileStatementTo = async (itemId, accountId) => {
    const file = statementChoiceFilesRef.current[itemId];
    const account = (bankAccounts || []).find((b) => String(b.id) === String(accountId));
    const item = (uploadQueue || []).find((q) => q.id === itemId);
    if (!file || !account || !item) { showNotification("We couldn't find that statement any more — drop it on Home again and pick the account.", "error"); return { ok: false }; }
    delete statementChoiceFilesRef.current[itemId];        // one answer, one run
    setPendingImportFile(prev => (prev && prev.file === file ? null : prev));
    logAudit("statement_account_chosen", `Chose ${account.name || "an account"} for ${file.name}`, null, { bank_account_id: String(account.id), file: file.name });
    await fileDroppedStatement(item, file, account, { accountConfirmed: true });   // C709 — the owner said which account
    return { ok: true };
  };

  // C588 — the same answer, for a statement whose tile is gone (a reload, another device): the
  // file comes back from Documents by the held row's pointer, and runs the same handler under
  // the SAME intake row, so the row moves to "recorded" and the question leaves by itself.
  const heldStatementRuns = useRef(new Set());            // one run per held row at a time
  const fileHeldStatementTo = async (intakeId, accountId) => {
    const row = (intakeRows || []).find((r) => String(r.id) === String(intakeId));
    const account = (bankAccounts || []).find((b) => String(b.id) === String(accountId));
    if (!row || !row.document_id || !account) { showNotification("We couldn't find that statement any more — drop it on Home again.", "error"); return { ok: false }; }
    if (heldStatementRuns.current.has(String(intakeId))) return { ok: false, busy: true };
    heldStatementRuns.current.add(String(intakeId));
    try {
      const got = await fetchStoredFile({ supabase, documentId: row.document_id });
      if (!got.ok || !got.file) { showNotification("We couldn't open the stored copy of that statement — drop it on Home again. Nothing was changed.", "error"); return { ok: false }; }
      logAudit("statement_account_chosen", `Chose ${account.name || "an account"} for ${row.filename || got.file.name || "a statement"}`, null, { bank_account_id: String(account.id), intake_id: String(row.id), from: "held" });
      await handleBankFile(got.file, account, { intakeId: row.id, accountConfirmed: true });   // C709 — the owner chose the account
      return { ok: true };
    } catch (e) {
      console.error("[held statement] filing failed:", e?.message || e);
      showNotification("We couldn't add that statement just now — nothing was changed. Try again in a moment.", "error");
      return { ok: false };
    } finally { heldStatementRuns.current.delete(String(intakeId)); }
  };

  const processUploadItem = async (item, file) => {
    const itemCid = currentCompanyIdRef.current;   // C613 — the company this file was dropped in
    try {
        const ext = item.name.split(".").pop().toLowerCase();
        const isSpreadsheet = ["csv","xlsx","xls"].includes(ext);

        let base64 = null, mediaType = null;
        if (!isSpreadsheet) {
          base64 = await fileToBase64(file);
          mediaType = ext==="pdf" ? "application/pdf" : `image/${ext==="jpg"?"jpeg":ext}`;
        }

        // ── O97 STEP 1 — DURABLE-FIRST INTAKE. STORE THE BYTES BEFORE ANY AI CALL. ──
        // Until now `fileStoreRef` — an in-memory React ref — was the ONLY copy of the
        // file, while `logIntake` durably recorded that it had ARRIVED. So a refresh
        // between arrival and processing lost the work while the intake row went on
        // saying the file was here (the live orphan of 2026-08-06 20:11:42, O97).
        //
        // ★ THE QUEUE THIS NEEDS ALREADY EXISTED. `document_intake` holds the arrival,
        // `documents.storage_path` the bytes, `upload_log` the outcome — together a
        // durable work queue that we only ever wrote to AFTER the work it was meant to
        // schedule. This is an ORDERING, not a feature.
        //
        // The document TYPE is an OUTPUT of classification, not a precondition for
        // KEEPING the file, so it is stored `pending` and stamped the moment we know it.
        //
        // ★ AND IT MAKES DEDUP CHEAPER, NOT WEAKER: C193's content hash is computed here,
        // so identical bytes are recognised BEFORE we spend a single AI call on them.
        let durableDocId = null;
        // C329 — the content hash keys the extraction cache (C263) as well as the library
        // dedupe; computed once here, so a re-upload is recognised before any AI call.
        let contentHash = null;
        try { if (file) contentHash = await fileSha256Hex(file); } catch (e) { console.warn("[extraction] hash skipped:", e?.message || e); }
        let prior = null;
        const reused = { classify: false, extract: false };
        try {
          // ★ THE TYPE IS UNKNOWN HERE AND THE COLUMN HAS NO WAY TO SAY SO. It is
          // `NOT NULL DEFAULT 'other'` under a CHECK that allows seven values, so the
          // literal `"pending"` this used to pass was REJECTED ON EVERY UPLOAD — the
          // storage blob rolled back, nothing stored, and `document_intake.document_id`
          // left null, so the drain's input has been permanently empty. `stampsOver`
          // is what stops the placeholder becoming the answer.
          const storedId = await storeDocument(item.name, base64, mediaType, PLACEHOLDER_DOCUMENT_TYPE, null, [], item.id, file);
          // ★ AND A TRUTHY RETURN IS NOT A DURABLE ONE — `storeDocument` hands back an
          // in-session float when the persist fails. Both bank-statement callers already
          // guarded this; the caller whose whole point is durability did not, and told
          // the person their file was safe to close the tab on.
          durableDocId = isDurableDocId(storedId) ? storedId : null;
          if (durableDocId) {
            markIntake(item.intake_id, INTAKE_STATUS.PROCESSING, { documentId: durableDocId, detail: "file stored — safe to close the tab" });
            // C345 — `upload_log.document_id` has existed since migration 019 and was never
            // written. It is the key that would have made O136's residue a JOIN instead of a
            // reconstruction from filenames and timestamps; from here on every upload row
            // points at its stored file.
            logUploadUpdate(item.upload_log_id, { document_id: durableDocId });
          }
        } catch (e) {
          // Never block processing on the store: the old behaviour (process, then store)
          // is strictly better than not processing at all. But it is LOUD, because a
          // silent failure here returns us to exactly the orphan this closes.
          console.error("[o97] durable-first store failed — falling back to process-then-store:", e?.message || e);
        }

        // Universal "drop anything" routing. A spreadsheet was previously ASSUMED to
        // be a bank statement — which silently booked a payroll CSV as bank entries.
        // Now we sniff it (deterministic) and route payroll/QBO to the right importer;
        // bank or unrecognized spreadsheets fall through to the bank flow as before.
        let docType;
        if (isSpreadsheet) {
          const det = await detectFileType(file);
          const route = planUniversalSpreadsheetRoute(det);
          if (route.to === "payroll" || route.to === "qbo") {
            // C625 — payroll takes THIS intake row (and its stored file) and settles it itself.
            routeFileToType(route.to, file, route.to === "payroll" ? { intakeId: item.intake_id, documentId: durableDocId } : {});
            setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"done", type:route.to, result:{ routed:true, to:route.to }} : q));
            logUploadUpdate(item.upload_log_id, { status:"done", doc_type:route.to, result:{ routed:true } });
            if (route.to !== "payroll") markIntake(item.intake_id, INTAKE_STATUS.HELD, { detail: `routed to ${route.to} importer` });   // terminal: in a visible queue, not lost
            return;
          }
          docType = "bank_statement";   // bank or unrecognized spreadsheet → bank flow
        } else {
          // ★★ C329 — C263's CACHE WAS BUILT AND CALLED BY NOTHING. `priorExtraction` and
          // `storeExtraction` were defined, pinned by tests that read their bodies, and
          // never invoked — so identical bytes re-uploaded re-ran every AI call, and the
          // cache could never hit because nothing had ever written to it. Wired here: the
          // classification is a property of the bytes and is reused; the ACCOUNT never is.
          prior = await priorExtraction(contentHash);
          const cachedType = prior?.extraction?.classify;
          if (cachedType) { docType = cachedType; reused.classify = true; }
          else docType = await classifyFile(base64, mediaType, item.name);
        }

        // O97 — stamp the real type onto the already-stored document. Placed HERE, before
        // any routing branch returns, so a payroll/QBO file that leaves for another
        // importer does not sit in the library as `pending` forever.
        // ★ THROUGH THE MAPPER, NOT RAW. `classifyFile` speaks the CLASSIFIER's vocabulary
        // — `docType === "qbo"` is tested four lines below — and the column accepts seven
        // values, none of them "qbo". This was the SAME defect as the placeholder literal,
        // in the same feature, on the line that repairs it.
        if (durableDocId && docType) {
          checkedRowUpdate({ supabase, table: "documents", id: durableDocId, companyId: currentCompany.id,
            patch: { document_type: documentTypeFor(docType) }, label: "o97_stamp_doc_type" });
          // C329 — a fresh classification of a non-invoice document is worth keeping too:
          // the invoice branch stores classify+extract together, everything else only ever
          // learned its kind. (A reused classification is already stored, by definition.)
          if (docType !== "invoice" && !reused.classify) void storeExtraction(durableDocId, { classify: docType });
        }

        // O55: a PDF/image the AI classifier recognized as a payroll register or a
        // QuickBooks export gets routed to its dedicated importer (was: no branch → it
        // fell through and did nothing). Same routing the spreadsheet path uses.
        if (docType === "payroll" || docType === "qbo") {
          routeFileToType(docType, file, docType === "payroll" ? { intakeId: item.intake_id, documentId: durableDocId } : {});   // C625
          setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"done", type:docType, result:{ routed:true, to:docType }} : q));
          logUploadUpdate(item.upload_log_id, { status:"done", doc_type:docType, result:{ routed:true } });
          if (docType !== "payroll") markIntake(item.intake_id, INTAKE_STATUS.HELD, { detail: `routed to ${docType} importer` });   // terminal: in a visible queue
          return;
        }

        // A bank/card statement's offset account (Cash 1000 for a bank vs Credit Card
        // 2200 for a card) can't be known from the file's content — only the account it
        // BELONGS to tells you (O57/C63). So never book a statement inline in the
        // universal "drop anything" path: that path has no account binding, so it would
        // either crash on the undefined offset (the "offsetCode is not defined" bug this
        // fixes) or silently default the offset to Cash and re-break O57 for cards.
        // Instead ROUTE to the Bank Import screen with the file pre-loaded, where the
        // account-picker (C63) appears and the user selects the account → correct offset.
        // Covers both spreadsheet and PDF statements (classifyFile → bank_statement).
        if (docType === "bank_statement") {
          // DON'T hijack navigation. A bank statement is the highest-stakes import
          // (bulk + probabilistic matching + the future CPA-review, O50), so it gets a
          // dedicated, deliberately-reachable destination (Books → Bank Import) rather
          // than an inline panel. We stash the file (BankView consumes it on arrival via
          // pendingImportFile) and SURFACE the result where the user already is — a
          // queue link + a notification — instead of yanking them to another screen.
          // ── C198·2 (a1) — THE DROP IS THE PIPELINE ────────────────────────────
          // The ambiguity that forced C186's deferral (which account is this statement's
          // offset?) only exists when there is a choice. With EXACTLY ONE bank account
          // there is none: bind it and run the whole thing — parse, persist, book, match,
          // except, and (a2) reconcile — right here. This is the missing half of
          // "handled, not operated": the clean path has existed since C186; until now
          // nothing client-facing could reach it.
          const soleAccount = autoBindAccount(bankAccounts);
          // C708 — a file named like a card statement is never auto-filed into a bank account:
          // the owner is asked (add the card first, or confirm it's the bank's)
          const cardHint = !!soleAccount && soleAccount.type !== "credit_card" && looksLikeCardStatementFile(file?.name);
          if (soleAccount && !cardHint) {
            await fileDroppedStatement(item, file, soleAccount);
            return;
          }
          // 0 or 2+ accounts: a human still has to say which account this belongs to.
          // Stash it — but DURABLY (a3): pendingImportFile is React state, so the live
          // O86 loss was a statement evaporating on the next navigation. The stored
          // document + the intake row are the pointer that survives.
          setPendingImportFile({ type: "bank_statement", file });
          let stashDocId = null;
          try {
            const base64 = await fileToBase64(file);
            const mediaType = file?.type || (/\.pdf$/i.test(file?.name || "") ? "application/pdf" : "text/csv");
            const stored = await storeDocument(file.name, base64, mediaType, "bank_statement", null, ["bank_statement"], null, file);
            stashDocId = (typeof stored === "string" && /^[0-9a-f-]{16,}$/i.test(stored)) ? stored : null;
          } catch (e) { console.warn("[stash] document store skipped:", e?.message || e); }
          setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"done", type:"bank_statement", result:{ routed:true, to:"bank" }} : q));
          logUploadUpdate(item.upload_log_id, { status:"done", doc_type:"bank_statement", result:{ routed:true } });
          markIntake(item.intake_id, INTAKE_STATUS.HELD, { detail: buildStashDetail({ fileName: file?.name }), documentId: stashDocId });   // (a3) the durable pointer
          // C587 — SEVERAL ACCOUNTS, AND AN OWNER WHO CANNOT OPEN BANK IMPORT: ask them here.
          // Everything above still ran (the statement is stored and held, so nothing is lost
          // if they never answer); this replaces only "saved for your accountant" with the
          // one question that was standing in the way.
          const accountChoices = cardHint ? [{ id: soleAccount.id, label: `It's from ${soleAccount.name || "my bank account"}` }] : statementAccountChoices(bankAccounts);
          if (accountChoices.length) {
            statementChoiceFilesRef.current[item.id] = file;
            setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"done", type:"bank_statement", result:{ routed:true, to:"choose", accounts: accountChoices, cardHint }} : q));
            showNotification("One question about your statement — which account is it from? It's at the top of Home.");
            return;
          }
          // C197 — same fact, told to the seat that's listening. The client is not
          // pointed at a tab they don't have, and their notification doesn't deep-link
          // into one (the route guard would only bounce them back).
          // C708 — with no accountant (and no account), "for your accountant" is a promise nobody keeps
          showNotification(hasAttester === false
            ? "Got it — we've saved your statement. Add your bank account in Settings → Your business, then drop it again and it goes straight into your books."
            : "Got it — we've saved your statement for our team to add to your books.");
          try { createNotification?.({ type:"bank_import", title:"Your statement is in", description:"Our team will add these transactions to your books.", link_view:"home" }); } catch {}
          return;
        }

        // Update status: processing + type known
        setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, type:docType, status:"processing"} : q));
        logUploadUpdate(item.upload_log_id, { status:"processing", doc_type:docType });
        markIntake(item.intake_id, INTAKE_STATUS.PROCESSING, { detail: `processing as ${docType}` });

        if (docType === "invoice") {
          // C329 — a usable stored reading of these exact bytes skips the extraction call.
          // What was ON the document is a property of the bytes; the direction, duplicate
          // and coding decisions below still run on it fresh, against today's books.
          const cachedExtract = Array.isArray(prior?.extraction?.extract) && prior.extraction.extract.length ? prior.extraction.extract : null;
          let extractedList = []; let extractError = null;   // C565 — why nothing came back, if something went wrong
          if (cachedExtract) {
            extractedList = cachedExtract;
            reused.extract = true;
            showNotification(cacheHitCopy({ name: item.name }));
          } else {
          // Extract ALL invoices in the document (handles single and multi-invoice PDFs)
          const extractRes = await fetch(AI_PROXY_URL, {
            method:"POST", headers:getAuthHeaders(),
            body: JSON.stringify({
              profile: "extract-invoices-batch",   // model/max_tokens/system server-owned; business identity via untrusted slots
              slots: {
                BUSINESS_NAME: companySettings?.name || "",
                BUSINESS_ALIASES: companySettings?.aliases || "",
              },
              messages:[{role:"user", content:[
                {type:mediaType==="application/pdf"?"document":"image", source:{type:"base64",media_type:mediaType,data:base64}},
                {type:"text", text:"Extract every invoice or receipt in this document. Return one JSON object per invoice."}
              ]}]
            })
          });
          const extractData = await okAIResponse(extractRes);
          // Handle both array and single-object responses gracefully. The old double-try
          // ("parse it; if that throws, parse the SAME string again") could never recover
          // anything the first attempt missed — it was the identical call — so it was two
          // ways of writing `catch { [] }`. `aiJson` does the recovery that was intended.
          try {
            const parsed = aiJson(extractData, []);
            extractedList = Array.isArray(parsed) ? parsed : [parsed];
          } catch (e) { extractedList = []; extractError = e; }
          // C329 — store the RAW reading against the durable document, before any coding
          // touches it. `extractionToStore` cannot carry a coding, so this is safe by
          // construction; `storeExtraction` is best-effort and reports its own failure.
          if (durableDocId && extractedList.length) void storeExtraction(durableDocId, { classify: docType, extract: extractedList });
          }
          // C337 — THE DOCUMENT'S OWN DATE, DERIVED FROM THE READING. Migration 077 added
          // `documents.document_date` and `documentDate` has read it since C263 — and nothing
          // ever wrote it (the O95 shape: a reader with no writer). The earliest invoice
          // date on the document IS the document's date; the card shows it even for a file
          // that never links to an entry. Stamped whether the reading was fresh or reused.
          if (durableDocId) {
            const docDate = documentDateFromExtraction(extractedList);
            if (docDate) void checkedRowUpdate({ supabase, table: "documents", id: durableDocId, companyId: currentCompany.id,
              patch: { document_date: docDate }, label: "document_date_stamp" }).then(r => {
                if (r?.ok) setDocLibrary(prev => prev.map(d => String(d.id) === String(durableDocId) ? { ...d, document_date: docDate } : d));
              });
          }

          if (extractedList.length === 0) {
            // ★ C565 — SAY WHY, FROM THE RECORDED ERROR. A reply that ran out of room is not a
            // bad scan: the file holds more invoices than one reading can return, and the fix is
            // to split it. Telling the owner to rescan sends them after the wrong problem (§9).
            const why = isCutOff(extractError) ? EXTRACT_CUT_OFF_REASON : "Could not extract invoice data — try a clearer scan";
            setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"error", error:why} : q));
            logUploadUpdate(item.upload_log_id, { status:"error", error:why });
            // The hold MUST carry the unreadable prefix: that is what the trust panel and Home's
            // "we couldn't read" card look for. Without it a cut-off file would count as
            // "accounted for" — the false all-clear this whole class of bug produces.
            if (isCutOff(extractError)) markIntake(item.intake_id, INTAKE_STATUS.HELD, { detail: `${UNREADABLE_HOLD_PREFIX}${EXTRACT_CUT_OFF_REASON}` });
            else markIntake(item.intake_id, INTAKE_STATUS.HELD, { detail: EXTRACT_FAILED_DETAIL });   // terminal — and READ BACK by C369's card, so "visible" is true after a reload too
            return;
          }

          // O75 — DETERMINISTIC DIRECTION from the company's own identity (don't trust the
          // AI's guess alone): if the company ISSUED the doc → revenue/AR; if it's the
          // RECIPIENT → expense/AP; if identity is set but neither/both match → ambiguous
          // (ask, never guess). If no identity is configured, leave the AI's type as-is
          // (`unknown` → current behavior). `_direction` drives routing below.
          const identityNames = companyIdentityNames(companySettings);
          const identitySet = identityNames.length > 0;
          extractedList = extractedList.map(ex => {
            const dir = classifyDocDirection({ issuer: ex.issuer || ex.from || "", recipient: ex.recipient || ex.bill_to || ex.to || "", identityNames });
            if (dir.direction === "revenue") return { ...ex, type: "revenue", _direction: "revenue" };
            if (dir.direction === "expense") return { ...ex, type: "expense", _direction: "expense" };
            return { ...ex, _direction: identitySet ? "ambiguous" : "unknown" };
          });

          // Batch GL code all invoices in one call
          const codeRes = await fetch(AI_PROXY_URL, {
            method:"POST", headers:getAuthHeaders(),
            body: JSON.stringify({
              profile: "code-invoices-batch",   // model/max_tokens/system server-owned; chart + invoices via untrusted slots
              slots: {
                CHART: BOOKABLE_ACCOUNTS.filter(a=>a.category==="Revenue"||a.category==="Expenses").map(a=>`${a.code} - ${a.name}`).join("\n"),
                INVOICES: JSON.stringify(extractedList.map((inv,i)=>({index:i, vendor:inv.vendor, description:inv.description, amount:inv.amount, type:inv.type}))),
              },
              messages:[{role:"user", content:`Code the ${extractedList.length} invoices provided in the instructions.`}]
            })
          });
          const codeData = await okAIResponse(codeRes);
          let codings = [];
          try {
            const parsed = aiJson(codeData, []);
            codings = Array.isArray(parsed) ? parsed : [parsed];
          } catch(e) { codings = []; }

          // ★ C613 — THE COMPANY CHANGED WHILE THE AI WAS READING. Everything below either books
          // or puts a question card on screen; a card shown in the NEW company, answered there,
          // booked the old company's document into the new company's books. Stop here: the file
          // is already stored in its own company (durable-first intake, O97) and its intake row
          // is still open, so it waits there to be finished — nothing is lost and nothing crosses.
          if (!stillOn(itemCid)) {
            logAudit("upload_paused_company_switch", `${item.name} was being read when the company changed — left waiting in its own company`, null, { intake_id: String(item.intake_id ?? "") });
            return;
          }
          // Split invoices by confidence — high confidence books immediately, low confidence asks user
          const highConfidence = [];
          const needsClarification = [];
          const attachPlans = [];   // O114 — decided in the loop, WRITTEN after it
          // ★ C622 — ONE PAYMENT, ONE INVOICE. Every invoice in a file was matched against the SAME
          // snapshot, and a claim was only written after the loop — so two same-amount invoices
          // from one vendor both claimed one payment, the second "attached" too, and that bill
          // was never booked. A payment claimed here is marked taken (in the view the next
          // invoice is matched against) before the next invoice is looked at.
          let arrivalLedger = invoicesRef.current || invoices;
          const claimPayment = (entry) => { arrivalLedger = withPaymentClaimed(arrivalLedger, entry.db_entry_id ?? String(entry.id).split("_")[0]); };
          const attached = [];      // …the ones whose stamp actually landed
          let mealsBooked = 0;

          extractedList.forEach((extracted, idx) => {
            const coding = codings[idx] || {};
            const rule = ruleForVendor(rules, extracted.vendor, { aliasIndex });
            // O89 — the DECISION moved to `uploadedInvoice.js` so it can be tested; the I/O
            // stayed here. `id` and `booked_at` are injected because a pure function must not
            // read the clock, and that is also what lets a test assert every field.
            const { invoice, finalCode, finalName, isRevenue } = buildUploadedInvoice({
              extracted, coding, rule, rc, rn,
              contact: findContactForName(contactsRef.current || contacts, extracted.vendor, aliasIndex),   // C473 — the supplier's saved terms
              id: Date.now() + Math.random() + idx,
              bookedAt: new Date().toISOString(),
              today: todayLocal(),
            });
            invoice._queueItemId = item.id;   // C373 — so a later decision (a signed-month hold) can find the document's intake row

            // Meals: auto-apply the 50% deductibility rule (no question needed) and notify.
            // ★ ONLY WHERE THERE IS NOTHING TO OVERRULE. This used to overwrite the account
            // unconditionally on a wordlist containing "bar", "restaurant", "grill" and
            // "catering" — so a LINEN invoice reading "Bar mops" and a supplier named Lone
            // Star RESTAURANT Supply were both booked to Travel & Entertainment at 50%
            // deductible. It overruled the AI, the learned mapping and a vendor rule alike.
            if (invoice.type !== "revenue"
                && GAAP_MEALS_RE.test(`${invoice.description||""} ${invoice.vendor||""} ${invoice.notes||""}`.toLowerCase())
                && mealsOverrideAllowed(invoice, { fromRule: !!rule })) {
              invoice.gl_code = rc("travel_entertainment");
              invoice.gl_name = rn("travel_entertainment");
              invoice.meals_pct = 50;
              invoice.deductible_amount = (Number(invoice.amount)||0) * MEALS_DEDUCTIBLE_RATE;
              invoice.reasoning = `Meals booked to Travel & Entertainment (6400) — 50% deductible under current tax law, deductible portion ${fmtMoney(invoice.deductible_amount)}. ${invoice.reasoning||""}`.trim();
              mealsBooked += 1;
            }
            // GAAP review — capital vs expense, prepaid, leasehold, vehicle. ONLY for
            // expenses: a prepaid/capitalize question presupposes the doc is an expense, so
            // never ask it on revenue (the Meridian wrong-premise bug — a misclassified
            // invoice was shown only prepaid-amortization options). O75.
            const gaapItem = invoice.type === "revenue" ? null : buildGaapClarification(invoice);

            // Duplicate check — runs before any other routing. First an exact
            // invoice-number match, then a smart fuzzy match (same vendor + amount
            // within 1% + within 7 days, or exact amount + same vendor any date).
            // C523 — against ENTRIES, not the expanded rows. A two-line bill's rows are its lines
            // and its offset leg, so a re-drop matched by accident (the A/P row carries the total,
            // the by-number match returned a LINE and the card quoted its share), and the vendor's
            // rhythm could never read as flat (three rows a week at three amounts) — a weekly
            // two-line bill was offered as a duplicate every week.
            const ledgerEntries = perEntry(invoices);
            const dupByNumber = invoice.invoice_number
              ? ledgerEntries.find(ex =>
                  ex.invoice_number &&
                  ex.invoice_number.toLowerCase() === invoice.invoice_number.toLowerCase() &&
                  ex.vendor?.toLowerCase() === invoice.vendor?.toLowerCase()
                )
              : null;
            // ── (A) THE VENDOR'S OWN RHYTHM IS NOT A DUPLICATE ──────────────────────
            // `findDuplicate` reads vendor, amount and a date window — nothing else. The
            // anomaly detector and the invoice matcher both learned to suppress a recurring
            // vendor's ordinary cadence; THIS path, the one a person actually sees during
            // an upload, never consulted history at all. Live: Corner Market's Aug 8
            // ($65.12) and Aug 15 ($65.34) grocery runs offered as a possible duplicate.
            //
            // ── (B) AND ON A BULK DROP THE EVIDENCE HAS NOT FINISHED ARRIVING ────────
            // ★★★ The detector, running over the whole ledger after the batch lands, raised
            // ZERO duplicate anomalies for the three vendors whose cards had asked. So the
            // question was put to a person BEFORE the data that answers it existed, and the
            // machine then answered it correctly and unattended. Deferring costs nothing we
            // do not recover: a missed double-charge is two identical rows in the ledger —
            // visible and removable — and the detector re-raises it in the same session.
            const rawDup = dupByNumber || findDuplicate(invoice, ledgerEntries);
            // Same-vendor rows, grouped the way the rest of the app groups them (O125), so
            // this cannot disagree with the vendor list about who a supplier is.
            const dupVendorKey = normVendorName(invoice.vendor);
            const vendorRows = rawDup && dupVendorKey
              ? ledgerEntries.filter(x => normVendorName(x?.vendor) === dupVendorKey)
              : [];
            // How many files are still in flight — a lone drop is not a batch, and nothing
            // further is coming to change the answer.
            // C597 — only files still waiting or being read; finished tiles on Home are not a batch.
            const batchSize = filesStillArriving(uploadQueueRef.current);
            // …and the SAME invoice number is never a vendor's rhythm and never deferred.
            const dupExisting = !rawDup ? null
              : dupByNumber ? rawDup
              : duplicateIsExpectedRhythm(invoice, rawDup, vendorRows) ? null
              : deferDuplicateAsk({ batchSize, sameVendorSoFar: vendorRows.length, exactNumber: !!dupByNumber }) ? null
              : rawDup;

            // ── O114 — IS THIS INVOICE A SECOND DOCUMENT FOR A PAYMENT ALREADY BOOKED?
            // Asked BEFORE the duplicate check, because "you already paid this" and
            // "you uploaded this twice" are different questions and only one of them has
            // a payment to attach to. An invoice books Dr Expense / Cr AP while a bank
            // line books Dr Expense / Cr Cash, so without this the same charge lands
            // TWICE whenever the statement arrives first — which is the normal order.
            const arrival = planInvoiceArrival(invoice, arrivalLedger, {
              cashCodes: paymentSourceGlCodes, directory: DIRECTORY_SEED,
              // O111 — a merge this company's owner has asserted. Without it Franklin Ave's
              // invoice and its bank payment stay two vendors and the card asks a question
              // whose answer the person already gave us once.
              aliasIndex,
            });

            if (arrival.action === ARRIVAL.ATTACH) {
              // The expense is already recorded, at the right amount on the right date.
              // File the invoice against it and post NOTHING — creating a payable here
              // and clearing it in the same breath is a two-step no-op that
              // double-counts if either step is ever missed.
              //
              // This loop is a SYNCHRONOUS forEach, where `return` means "continue".
              // Rather than convert it (which would silently turn every such `return`
              // into an early exit from the whole handler), the decision is recorded
              // here and the awaited write happens once the loop is done.
              attachPlans.push({ invoice, target: arrival.candidate.entry, arrival });
              claimPayment(arrival.candidate.entry);   // C622
            } else if (arrival.action === ARRIVAL.ASK) {
              needsClarification.push({
                id: Date.now() + Math.random(), invoice, queueItemId: item.id,
                isLifecycle: true, arrival,
                candidateEntry: arrival.candidate ? arrival.candidate.entry : null,
                options: [], suggestedCode: invoice.gl_code, suggestedName: invoice.gl_name,
              });
            } else if (dupExisting) {
              needsClarification.push({
                id: Date.now() + Math.random(),
                invoice,
                queueItemId: item.id,
                isDuplicate: true,
                existingInvoice: dupExisting,
                question: `Invoice #${invoice.invoice_number} from ${invoice.vendor} was already booked on ${dupExisting.date} for ${fmtMoney(dupExisting.amount)} (coded to ${dupExisting.gl_name}). Is this the same charge?`,
                options: [],
                suggestedCode: invoice.gl_code,
                suggestedName: invoice.gl_name,
              });
            // O75 — DIRECTION confirmed by the company's own identity → book straight as
            // revenue/AR (no "is this revenue?" nag; this is the "your own invoices just
            // work" case). The doc is coded to a 4xxx revenue account already.
            } else if (extracted._direction === "revenue" && !missingFact(invoice)) {
              highConfidence.push(invoice);
            } else if (extracted._direction === "revenue") {
              // C598 — our own invoice, but the document didn't give us its amount or date: ask
              // for that (the card's first questions), never book $0 or today.
              invoice.ask_reason = missingFact(invoice);
              needsClarification.push({ id: Date.now() + Math.random(), invoice, queueItemId: item.id, question: draftClientQuestion(invoice).question, suggestedCode: finalCode, suggestedName: finalName });
            // AMBIGUOUS (identity set but neither/both parties matched) OR the AI guessed
            // revenue without identity confirmation → ask direction FIRST, offering both a
            // revenue and an expense category (a type/direction correction, not a sub-detail).
            } else if (extracted._direction === "ambiguous" || (!rule && isRevenue)) {
              // Direction is genuinely unclear — ask the ONE plain-language question a person
              // would ask. Options are plain choices (Cardinal Principle — NO account names /
              // GL codes): "we sent it" books as revenue; "we received it" re-routes to the
              // plain "what was this for?" expense question.
              const primaryRev = CHART_OF_ACCOUNTS.find(a => a.category === "Revenue") || {};
              needsClarification.push({
                id: Date.now() + Math.random(),
                invoice,
                queueItemId: item.id,
                directionFirst: true,
                question: `Quick check — did your business send this out to get paid, or is it a bill you received?`,
                options: [
                  { label: "We sent it — a customer paid us or owes us",
                    code: isRevenue ? finalCode : primaryRev.code, name: isRevenue ? finalName : primaryRev.name,
                    typeOverride: { type: "revenue", secondary_gl_code: rc("accounts_receivable"), secondary_gl_name: rn("accounts_receivable") } },
                  { label: "We received it — it's a bill we need to record", reroute: "expense" },
                ],
                suggestedCode: finalCode,
                suggestedName: finalName,
              });
            } else if (gaapItem) {
              // Needs a GAAP clarifying question before it can be booked correctly.
              needsClarification.push({ id: Date.now() + Math.random(), queueItemId: item.id, ...gaapItem });
            } else {
              // ── CONFIDENCE-GATED booking (autoBookDecision) ─────────────────────────────
              // A real bookkeeper who KNOWS what something is just books it — no question. So
              // we auto-book unless (a) confidence is below the "ask, don't guess" floor
              // (AI_CONFIDENCE_ASK_FLOOR — a near-coin-flip is asked even if immaterial), (b) the
              // O49 signal says a human would pause (unsure AND material), or (c) there's no
              // amount to book. So an 80%-confident small item just books; a 65% one asks.
              //
              // Learned-vendor decay (O64): if this business has booked this vendor the same
              // way before, trust it like a soft rule and book straight through — this is what
              // makes the questions taper off over time.
              const learned = recallVendor(clientProfileRef.current, invoice.vendor);
              if (learned) {
                // A HUMAN correction OVERRIDES the AI's guess even when they disagree (that's the
                // whole point — it stops the corrected mistake from re-applying). An AI-learned
                // mapping only fills a blank or confirms a matching guess (never overrides).
                const isHuman = learned.source === "human_correction";
                // ★ C558 — an owner's ANSWER is not given the override a recode has: it applies when
                // this bill's own reading is blank or agrees with it, and never silently replaces a
                // different reading — a different reading still asks. That is the "asked seven
                // months running with the right answer pre-filled" case, and only that case.
                if (isHuman || !invoice.gl_code || String(invoice.gl_code) === String(learned.gl_code)) {
                  invoice.gl_code = isHuman ? learned.gl_code : (invoice.gl_code || learned.gl_code);
                  invoice.gl_name = isHuman ? learned.gl_name : (invoice.gl_name || learned.gl_name);
                  invoice.confidence = Math.max(Number(invoice.confidence) || 0, AI_CONFIDENCE_AUTO_BOOK);
                  invoice.reasoning = isHuman
                    ? `Coded ${invoice.vendor} to ${learned.gl_name} — you corrected this vendor before, so we apply your categorization.`
                    : learned.source === "owner_answer"
                      ? `${invoice.reasoning || ""} You told us what ${invoice.vendor} was for before, so we booked it the same way.`.trim()
                      : `${invoice.reasoning || ""} Recognized ${invoice.vendor} from past bookings — booked the way you've categorized it before.`.trim();
                }
              }
              // Book unless we're below the "ask, don't guess" floor (AI_CONFIDENCE_ASK_FLOOR)
              // OR O49 says a human would pause on a material amount. A vendor rule (and the
              // learned-vendor boost above, which lifts confidence to the auto-book level) books
              // straight through — that's how the questions decay as this business is learned.
              // C551 — the chart is what lets it notice a booking whose own reasoning names a
              // different category; without it that check is silently absent.
              const decision = autoBookDecision(invoice, { chart: CHART_OF_ACCOUNTS });
              // C598 — a rule decides the CATEGORY; it cannot supply an amount or date the document lacked.
              if ((rule && !MISSING_FACT_REASONS.has(decision.reason)) || decision.autoBook) {
                highConfidence.push(invoice);
              } else {
                // Genuinely unsure (or missing the amount) → ask ONE plain-language question and
                // let the free-text answer map to an account (answerToAccount). No GL buttons.
                // C551 — the reason rides on the invoice because the card's one-tap answer reads
                // it there (`clarificationChips`): a card asked BECAUSE the guess is in doubt must
                // not offer that guess back as a button.
                invoice.ask_reason = decision.reason;
                needsClarification.push({
                  id: Date.now() + Math.random(),
                  invoice,
                  queueItemId: item.id,
                  question: draftClientQuestion(invoice).question,
                  suggestedCode: finalCode,
                  suggestedName: finalName,
                });
              }
            }
          });

          // ── O114 — perform the attaches. Nothing is POSTED here: the only write is a
          // stamp on the payment that already exists, so the expense stays booked once.
          for (const plan of attachPlans) {
            const targetId = plan.target.db_entry_id ?? plan.target.id;
            const stamp = await checkedRowUpdate({
              supabase, table: "journal_entries", id: targetId, companyId: currentCompany.id,
              patch: { import_metadata: { ...(plan.target.import_metadata || {}),
                invoice_attached: true,
                attached_invoice_id: plan.invoice.invoice_number || String(plan.invoice.id),
                attached_invoice_date: plan.invoice.date || null } },
              label: "o114_attach_invoice",
            });
            if (stamp.ok) {
              // C622 — and the session's books say so, so the next FILE in this drop sees it taken.
              const markAttached = (rows) => withPaymentClaimed(rows, targetId, plan.invoice.invoice_number || String(plan.invoice.id));
              invoicesRef.current = markAttached(invoicesRef.current);
              setInvoices(prev => markAttached(prev));
              logAudit("invoice_attached",
                `${plan.invoice.vendor} · ${fmtMoney(plan.invoice.amount)} — filed with the payment already recorded on ${fmtDate(plan.target.date)}; nothing booked twice`,
                null, { attached_to: String(targetId), invoice_number: plan.invoice.invoice_number || null });
              attached.push(plan);
            } else {
              // ★ THE STAMP IS THE ONLY THING STOPPING A SECOND INVOICE FROM CLAIMING
              // THIS SAME PAYMENT (`hasAttachedInvoice` reads exactly this field), so a
              // failed stamp must NEVER be reported as an attach — that is the C189/C191
              // silent-write class, where a zero-row update reads as success. Ask
              // instead: the card books nothing either way, and a human deciding beats a
              // half-attach nobody can see.
              //
              // ★★ AND THE REASON MUST BE THE TRUE ONE. This branch originally reported
              // `MULTIPLE_CANDIDATES`, which renders as "we recorded more than one payment
              // of that amount" — a statement about the LEDGER that was false. On the
              // 2026-08-27 re-drive every attach failed here (the call passed `values:`
              // where the helper takes `patch:`), all three cards blamed a phantom second
              // payment, and the drive was undiagnosable from its own output: it sent both
              // reader and author hunting a candidate-counting bug that did not exist.
              // A card may say we could not record something; it may not invent a cause.
              logAudit("invoice_attach_failed",
                `${plan.invoice.vendor} · ${fmtMoney(plan.invoice.amount)} — matched the payment recorded on ${fmtDate(plan.target.date)}, but we could not record the link. Nothing booked; asked instead.`,
                null, { target_entry: String(targetId), reason: stamp.reason || "unknown" });
              needsClarification.push({
                id: Date.now() + Math.random(), invoice: plan.invoice, queueItemId: item.id,
                isLifecycle: true,
                arrival: { ...plan.arrival, action: ARRIVAL.ASK, reason: ASK_REASON.RECORD_FAILED },
                candidateEntry: plan.target, options: [],
                suggestedCode: plan.invoice.gl_code, suggestedName: plan.invoice.gl_name,
              });
            }
          }

          // Book high-confidence invoices immediately — log each one individually.
          // Keep each invoice's booking promise so we can link the source document to
          // the durable db_entry_id once both the entry AND the document exist.
          let bookPromises = [];
          if (highConfidence.length > 0) {
            setInvoices(prev => [...highConfidence, ...prev]);
            // C393 — the audit row and the contact follow the ledger's answer, not the intent:
            // a refused booking used to leave "invoice_booked" in the audit trail (C240).
            bookPromises = highConfidence.map(inv => bookToDb(inv).then(jeId => {
              if (jeId) {
                logAudit("invoice_booked", `${inv.vendor} · ${fmtMoney(inv.amount||0)} → ${inv.gl_name} (${inv.date})`, null, { vendor: inv.vendor, amount: inv.amount, date: inv.date, gl_code: inv.gl_code, gl_name: inv.gl_name, confidence: inv.confidence });
                createOrUpdateContact(inv._contact);
              }
              return jeId;
            }));
            checkWatchTriggers(highConfidence, unknownDocs);
          }

          // Queue low-confidence invoices for clarification (conversational flow).
          // Attach a document thumbnail (images) + name so the card can show it.
          if (needsClarification.length > 0) {
            const clarThumb = (mediaType || "").startsWith("image/") ? `data:${mediaType};base64,${base64}` : null;
            needsClarification.forEach(c => { if (!c.thumb) c.thumb = clarThumb; if (!c.docName) c.docName = item.name; if (!c.mediaType) c.mediaType = mediaType; });
            setClarificationQueue(prev => [...prev, ...needsClarification]);
          }
          if (mealsBooked > 0) showNotification(`Meals are 50% deductible — we booked ${mealsBooked===1?"it":"them"} at 50% per IRS rules.`);

          const newInvoices = [...highConfidence];
          // Link the source document to the first booked invoice; if NOTHING was
          // booked (everything needs clarification), link it to the first clarification
          // invoice's in-session id instead. When that entry is later booked from the
          // clarification flow, bookToDb() re-links the doc to its durable db_entry_id.
          // ★ C755 — and when NOTHING was booked because the document was filed with a purchase already
          // in the books (a payment, or one the owner told the assistant about), the document belongs
          // to THAT entry. It used to be stored linked to nothing, so the receipt never showed on the
          // purchase it was filed with, and "Receipts to add" would keep asking for it.
          const primaryId = newInvoices[0]?.id ?? needsClarification[0]?.invoice?.id ?? (attached[0] ? (attached[0].target.db_entry_id ?? attached[0].target.id) : null);
          // Store the document linked to the primary booked invoice, then — once the
          // entry's durable db_entry_id has resolved — re-link the document to it so the
          // Source Document section finds it after a refresh (it matches on db_entry_id).
          // ★ THE TYPE IS DERIVED, NOT ASSUMED. This was hardcoded `"invoice"`, so a
          // utility bill, a receipt and a register all filed as "Invoice" — and the
          // library's filter chips implied a taxonomy the data did not have. `docType`
          // came out of the classifier several hundred lines up and was already correct;
          // it simply was not being used here. `documentTypeFor` maps it onto the column's
          // CHECK vocabulary, and anything unrecognised stores as `other` rather than
          // being rejected: a document we cannot label is still one we must keep.
          await storeDocument(item.name, base64, mediaType, documentTypeFor(docType, "invoice"), primaryId, ["uploaded"], item.id, file);
          // ★★★ O134 — RESOLVE THE BOOKING PROMISES ONCE, AND USE THEM FOR BOTH THE
          // DOCUMENT RELINK AND THE INTAKE ROW'S ENTRY LINK. These ids were already being
          // awaited here and thrown away except for `jeIds[0]`, while the RECORDED stamp
          // below built its own list from `highConfidence.map(i => i.db_entry_id)` — a read
          // of the LOCAL invoice objects. `bookToDb` writes `db_entry_id` through
          // `setInvoices(prev => prev.map(...))`, which builds NEW objects in state; the
          // captured `highConfidence` array holds the originals and never gains the field.
          // So the map yielded `undefined`, `.filter(Boolean)` emptied it, and
          // `setIntakeStatus`'s `if (journalEntryIds && journalEntryIds.length)` guard
          // skipped the patch entirely: recorded, unlinked, every invoice, every time.
          //
          // ★★ THE CONSEQUENCE WAS NOT COSMETIC — the `docs_recorded` control total counts
          // recorded rows against recorded-rows-carrying-a-link, so it failed permanently
          // on the invoice path, and a failed control total BLOCKS SIGN-OFF. A guard firing
          // on correct books (the 079/C291 direction), unfixable from the UI.
          //
          // ★ AND IT IS C307's MECHANISM A SECOND TIME: an in-session object read where a
          // durable id was needed. The fix needed no new plumbing — only the value in scope.
          let jeIds = [];
          if (bookPromises.length) {
            try { jeIds = await Promise.all(bookPromises); }
            catch (e) { console.warn("booking ids did not resolve:", e?.message || e); }
          }
          if (primaryId != null && jeIds[0]) {
            // Deliberately jeIds[0], not "the first id that resolved" — the document was
            // linked to invoice[0]'s in-session id, so relinking it to a DIFFERENT invoice's
            // entry would file the source document against the wrong transaction.
            try { await relinkDocsForInvoice(primaryId, jeIds[0]); }
            catch (e) { console.warn("source-doc relink after booking failed:", e?.message || e); }
          }
          const entryLinks = recordedEntryLinks({ bookedCount: highConfidence.length, bookedIds: jeIds, attached });
          // ★ C623 — WHAT LANDED, NOT WHAT WAS SENT. `jeIds[i]` is the result of booking
          // `highConfidence[i]` (null when it was refused — a signed month, the start date, a
          // failed write). The tile counted the attempts and said "✓ 3 invoices booked" over two.
          const landedInvoices = highConfidence.filter((_, i) => jeIds[i]);
          const refusedCount = highConfidence.length - landedInvoices.length;
          const totalAmt = landedInvoices.reduce((s,i)=>s+i.amount, 0);
          logAudit("invoice_uploaded", `Uploaded ${item.name}: ${extractedList.length} invoice(s) extracted`);
          const firstBooked = landedInvoices[0] || null;
          const firstReview = needsClarification[0]?.invoice || null;
          // ★★ O128 — THE OUTCOME LINE COUNTS **EVERY** OUTCOME, NOT JUST THE BOOKED ONE.
          // `invoiceCount: highConfidence.length` is blind to `attached`, so a file whose
          // invoices all matched payments already in the books rendered as
          // "✓ 0 invoices booked · $0.00 total" — the most valuable thing this feature
          // does, announced as though nothing had happened. Filing an invoice against a
          // payment we already hold is the SUCCESS case: it is what stops the expense
          // being counted twice.
          const attachedAmt = attached.reduce((sum, p) => sum + (p.invoice?.amount || 0), 0);
          const invoiceResult = {
            invoiceCount: landedInvoices.length,
            refusedCount,
            refusedVendor: refusedCount ? (highConfidence.find((_, i) => !jeIds[i])?.vendor ?? null) : null,
            attachedCount: attached.length,
            attachedAmount: attachedAmt,
            attachedVendor: attached[0]?.invoice?.vendor ?? null,
            needsClarification: needsClarification.length,
            amount: totalAmt,
            vendor: firstBooked?.vendor ?? null,
            gl_name: firstBooked?.gl_name ?? null,
            // (2) Plain-language trail for the owner — "as a client meal", never an account
            // name. Read off `firstBooked`'s ACCOUNT since O115, not its vendor text.
            bookedAs: firstBooked ? plainCategoryPhrase(firstBooked) : null,
            confidence: landedInvoices.length > 0 ? Math.round(landedInvoices.reduce((s,i)=>s+(i.confidence||0),0)/landedInvoices.length) : null,
            reviewVendor: firstReview?.vendor ?? null,
            reviewAmount: firstReview?.amount ?? null,
          };
          setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"done", result: invoiceResult} : q));
          logUploadUpdate(item.upload_log_id, { status:"done", doc_type:"invoice", result: invoiceResult });
          // O60 terminal: booked → recorded (+ JE links); nothing booked but in the
          // clarification queue → held_for_review (visible, not lost).
          // O114 — an ATTACH is recorded work even though it posts no entry: the document
          // is filed against a payment already in the books, so it must not read as
          // "nothing extracted". A card OUTRANKS it — anything unanswered keeps the row
          // HELD, and HELD is exactly what routes it to the CPA completeness net.
          if (needsClarification.length > 0) {
            markIntake(item.intake_id, INTAKE_STATUS.HELD, { journalEntryIds: entryLinks.ids, detail: CLARIFICATION_HOLD_DETAIL });   // C365 — the constant the reload card reads
            clarificationHoldsRef.current[String(item.id)] = { intakeId: item.intake_id, existingIds: entryLinks.ids || [], outcomes: [] };   // C367
          }
          else if (entryLinks.expected > 0) {
            // ★★★ RECORDED IS A CLAIM THAT EVERY TRANSACTION ON THIS DOCUMENT LANDED, AND IT
            // MAY ONLY BE MADE WHEN WE HOLD AN ENTRY ID FOR EACH ONE. Terminal-and-unlinked is
            // precisely what the completeness net cannot tell from a lie: the row stops being
            // chased, and `docs_recorded` reports the absence forever. If anything is short,
            // the row goes HELD — the same convention an unanswered card uses one line up —
            // carrying the ids that DID land, so nothing is lost and a human sees the gap.
            if (entryLinks.complete) {
              markIntake(item.intake_id, INTAKE_STATUS.RECORDED, { journalEntryIds: entryLinks.ids, detail: `${highConfidence.length} invoice(s) booked${attached.length ? `, ${attached.length} filed with a payment already recorded` : ""}` });
            } else {
              markIntake(item.intake_id, INTAKE_STATUS.HELD, {
                journalEntryIds: entryLinks.ids,
                detail: partialHoldDetail(entryLinks.ids.length, entryLinks.expected),   // C390 — one sentence, shared with the reader
              });
              partialHoldsRef.current[String(item.id)] = { intakeId: item.intake_id, ids: [...(entryLinks.ids || [])], expected: entryLinks.expected };   // C373
              // ★ A FAILED STAMP SAYS SO. The books hold what they hold and are not wrong; what
              // is wrong is that this file claims more than landed, and only a person can decide
              // whether to re-send it. Naming the file is the whole point — "something failed"
              // is not something anybody can act on.
              logAudit("invoice_entry_link_incomplete",
                `${item.name}: ${entryLinks.ids.length} of ${entryLinks.expected} transaction(s) saved. Held for review rather than marked recorded.`,
                null, { intake_id: String(item.intake_id ?? ""), expected: entryLinks.expected, saved: entryLinks.ids.length });
              showNotification(`${item.name}: ${entryLinks.ids.length} of ${entryLinks.expected} transaction(s) saved. We've held it for review rather than calling it done.`, "error");
            }
          }
          else markIntake(item.intake_id, INTAKE_STATUS.HELD, { detail: NOTHING_EXTRACTED_DETAIL });   // C369

        } else if (docType === "bank_statement") {
          // BACKSTOP ONLY — bank/card statements are now ROUTED to the Bank Import
          // screen (with the account-picker) above and return before reaching here, so
          // this branch is unreachable in the normal flow. If a future path ever lands
          // here, bind a DEFINED offset (Cash default) so there is never a ReferenceError
          // (the original "offsetCode is not defined" crash); buildBankLineEntry also
          // defaults to Cash 1000. A real account binding only happens via handleBankFile.
          const account = null;
          const offsetCode = rc("cash");
          const offsetName = rn("cash");
          // C562 — the shared reader (this backstop carried its own copy of both truncations).
          const { rawTxns, categorized } = await readBankStatement(file, { countAsUpload: isSpreadsheet });
          // ONE stable, truthy id per parsed line, used for BOTH matching and booking
          // (bankTxns below reuses it verbatim). NEVER the categorizer's id:0 — that's
          // falsy, so a `t.id || …` fallback would silently regenerate a divergent id
          // and the "skip matched rows" filter would miss the matched line and
          // double-book it. Index-based + run-stamped so it can't collide.
          const runStamp = Date.now();
          // C651 — a transfer / card payoff / owner draw / loan line is held, not booked (after rules: a rule wins)
          const withRules = holdNotProfitAndLoss(categorized.map((t,i) => {
            const rule = ruleForVendor(rules, t.vendor, { aliasIndex });
            const id = `bank_${runStamp}_${i}`;
            return rule
              ? {...t, id, gl_code:rule.gl_code, gl_name:rule.gl_name, confidence:99, needs_review:false, rule_applied:true}
              : {...t, id};
          }));
          // ── RECONCILIATION: match the statement against open payables/receivables ──
          // Normalize each parsed line into a matching-engine transaction (signed
          // amount). Reuse the SAME stable id — never regenerate.
          const bankTxns = withRules.map((t) => ({
            id: t.id,
            date: t.date, description: t.description, vendor: t.vendor,
            amount: (typeof t.money_in === "boolean" ? t.money_in : t.type === "revenue") ? Math.abs(t.amount) : -Math.abs(t.amount),   // C630
            type: t.type, gl_code: t.gl_code, gl_name: t.gl_name, confidence: t.confidence,
          }));

          const { autoCleared, queue } = await runMatchingEngine(bankTxns, invoices);

          // Decide — purely & testably — which matched lines clear an open item vs
          // which are genuinely new bookings, off ONE stable id per line. A matched
          // line's only GL movement is its clearing entry; it is NEVER also booked
          // standalone (the bug this replaces). See src/lib/bankMatch.js.
          const plan = planBankImport({
            parsedTxns: withRules,
            autoCleared, queue,
            openItems: invoicesRef.current || invoices,
            codes: {
              apCode: rc("accounts_payable"), accruedCode: rc("accrued_liabilities"),
              arCode: rc("accounts_receivable"), cashCode: rc("cash"), cashName: rn("cash"),
            },
          });

          // Post each clearing through the canonical poster (AP: Dr A/P / Cr Cash ·
          // AR: Dr Cash / Cr A/R) AND persist the paid/collected flag. This IS the
          // matched line's booking — there is no separate standalone entry for it.
          const clearedInvIds = new Set();
          for (const c of plan.clears) {
            const ok = await markBillPaid(c.invoiceId, { side: c.side, method: "bank_transfer", paidDate: c.date || null, amount: c.entry?.amount ?? null });
            if (ok) clearedInvIds.add(c.invoiceId);
          }

          // Lower-confidence matches AND any that couldn't post a clearing entry →
          // manual review queue (never silently flag-flipped, never double-booked).
          // Carry the import account onto each queued match so a later dismiss books
          // the line against the right offset (Cr 2200 for a card), not Cash (C60 interaction).
          if (plan.review.length > 0) setMatchQueue(prev => [...plan.review.map(m => ({ ...m, importOffsetCode: offsetCode, importOffsetName: offsetName })), ...prev]);
          if (plan.skipped.length > 0) {
            logAudit("bank_match_unclearable", `${plan.skipped.length} auto-match(es) couldn't post a clearing entry (the other side of the entry isn't a bill or a customer invoice) — moved to review`);
            showNotification(`${plan.skipped.length} auto-match(es) couldn't post a clearing entry — moved to review`, "error");
          }

          // Bank lines that matched nothing are genuinely new transactions — book them all
          // (paid via bank transfer, since they already cleared the bank). There is no
          // separate bank feed anymore, so low-confidence GL codes are booked with their
          // best guess rather than parked.
          const unmatchedTxns = plan.standalone;
          const newInvoices = unmatchedTxns.map((t)=>({
            id:Date.now()+Math.random(), booked_at:new Date().toISOString(),
            ...buildBankLineEntry(t, { offsetCode, offsetName }),   // direction by type + offset by account (card → Cr 2200)
          }));
          // ★ C371 — THE COUNT THE TILE SHOWS IS THE COUNT THAT LANDED. `newBooked` read
          // `newInvoices.length` — the intent — while each `bookToDb` was fired and forgotten;
          // a refused line (signed month, cutoff, RPC) rolled itself back and the tile still
          // said "N new booked". §9 by name: describe from the record.
          let bookedNew = 0, refusedNew = 0;
          if (newInvoices.length > 0) {
            setInvoices(prev => [...newInvoices, ...prev]);
            const landed = await Promise.all(newInvoices.map(inv => bookToDb(inv)));
            bookedNew = landed.filter(Boolean).length;
            refusedNew = newInvoices.length - bookedNew;
            if (refusedNew > 0) {
              logAudit("bank_lines_not_booked", `${refusedNew} of ${newInvoices.length} new bank line(s) from ${item.name} could not be booked — they are not in the books`, null, { file: item.name, attempted: newInvoices.length, booked: bookedNew });
              showNotification(`${refusedNew} of ${newInvoices.length} new transaction(s) from ${item.name} couldn't be booked — ${bookedNew} ${bookedNew === 1 ? "is" : "are"} in your books, ${refusedNew} ${refusedNew === 1 ? "is" : "are"} not.`, "error");
            }
          }

          // Reconciliation summary numbers.
          const matchedCount = autoCleared.length + queue.length;
          const txnTotal = withRules.length;
          // C542 — "open items still unmatched" is the MATCHER'S open universe (one item per bill or
          // invoice, by its A/R or A/P leg, no live settlement linked — §9), less what this run
          // cleared. It was every row typed expense/revenue without a paid flag: the opening
          // balance (type "expense", no flag), every till purchase, each line of a multi-line
          // bill — so a first statement's tile said "$10,000.00 in open items still unmatched"
          // over a company with nothing open.
          const stillOpenTotal = matchableOpenItems(invoicesRef.current || invoices, { arCode: rc("accounts_receivable"), apCode: rc("accounts_payable"), accruedCode: rc("accrued_liabilities") })
            .filter(inv => !inv.matched && !clearedInvIds.has(inv.id) && !clearedInvIds.has(inv.db_entry_id))
            .reduce((s,inv)=>s+Math.abs(inv.amount||0), 0);

          // Persist a reconciliation record (table stays — now reached via the upload flow).
          // History is audit-critical, so retry once before giving up and surface a
          // visible error to the user rather than swallowing the failure.
          const txnDates = withRules.map(t=>t.date).filter(Boolean).sort();
          const reconRecord = {
            company_id: currentCompany.id, account_name: (account && account.name) || "Bank statement upload",
            period_start: txnDates[0] || todayLocal(),
            period_end: txnDates[txnDates.length-1] || todayLocal(),
            statement_balance: 0, books_balance: 0, difference: 0,
            // O83: this is an IMPORT-TIME auto-match snapshot, NOT a human reconciliation — it
            // never verified a real bank ending balance (statement_balance: 0). Mark it
            // 'import_snapshot' (migration 054) so it does NOT count as a completed reconciliation:
            // reconciliationCoversPeriod, bankMatchStatus, and the cash-recon control all gate on
            // status='complete', so merely uploading a statement can no longer satisfy them.
            status: "import_snapshot",   // was reconRecordStatus(...) — review count lives in bankResult.needsReview
            matched_transactions: autoCleared.map(m => ({ bank_txn: m.bank_txn, invoice_ids: m.invoice_ids, confidence: m.confidence })),
            unmatched_bank: newInvoices.map(i => ({ vendor: i.vendor, amount: i.amount, date: i.date, gl_name: i.gl_name })),
            completed_at: new Date().toISOString(), completed_by: session?.user?.id || null,  // uuid column, not email
          };
          const saveReconRecord = async () => {
            try {
              const { error } = await supabase.from("reconciliations").insert(reconRecord);
              return error ? (error.message || "insert error") : null;
            } catch(e) { return e?.message || String(e); }
          };
          let recSaveErr = await saveReconRecord();
          if (recSaveErr) {
            console.warn("[reconciliations] save failed, retrying once:", recSaveErr);
            await new Promise(r => setTimeout(r, 800));
            recSaveErr = await saveReconRecord();
          }
          if (recSaveErr) {
            console.error("[reconciliations] save failed after retry:", recSaveErr);
            logAudit("reconciliation_save_failed", `Reconciliation record could not be saved after matching ${matchedCount} of ${txnTotal} transactions: ${recSaveErr}`);
            showNotification("Your transactions matched your bank, but we couldn't save the record of it — please contact support.", "error");
          } else {
            logAudit("bank_reconciled", `Bank statement: matched ${matchedCount} of ${txnTotal} transactions · ${bookedNew} new booked${refusedNew ? ` (${refusedNew} refused)` : ""} · $${stillOpenTotal.toFixed(2)} open items remain`);
          }

          const bankResult = {
            reconciliation: true, txnCount: txnTotal, matchedCount, newBooked: bookedNew, notBooked: refusedNew,
            needsReview: plan.review.length, stillOpenTotal,
          };
          setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"done", result: bankResult} : q));
          logUploadUpdate(item.upload_log_id, { status:"done", doc_type:"bank_statement", result: bankResult });
          markIntake(item.intake_id, INTAKE_STATUS.HELD, { detail: "bank statement in review/booking flow" });   // terminal: visible queue

        } else if (docType === "contract") {
          // Full contract analysis — two calls to avoid token limits
          // Call 1: Extract terms + Day 1 entry
          const res1 = await fetch(AI_PROXY_URL, {
            method:"POST", headers:getAuthHeaders(),
            body: JSON.stringify({
              profile: "extract-contract",   // model/max_tokens/system server-owned; chart via untrusted slot
              slots: { CHART: BOOKABLE_ACCOUNTS.map(a=>`${a.code} - ${a.name} (${a.category})`).join("\n") },
              messages:[{role:"user",content:[
                {type:mediaType==="application/pdf"?"document":"image", source:{type:"base64",media_type:mediaType,data:base64}},
                {type:"text",text:"Extract contract terms and generate Day 1 entry only."}
              ]}]
            })
          });
          const d1 = await okAIResponse(res1);
          const contract = aiJson(d1, {});

          // ★ C624 — THE SAME PLANNER AS THE CONTRACTS SCREEN. This branch carried its own older
          // copy of the lease schedule (it predated `contractEntries.js`, O89): a contract dropped
          // on Home got different monthly entries from the same contract dropped on Contracts —
          // the copy's months could be unbalanced — and its save was never checked.
          const planned = planContractEntries({ contract, rc, rn, today: todayLocal(), defaultIbr: DEFAULT_IBR });
          const monthlyEntries = planned.monthlyEntries;
          if (planned.leaseTermMonths) contract.lease_term_months = planned.leaseTermMonths;

          contract.journal_entries = [...(contract.journal_entries||[]), ...monthlyEntries];
          const saved = { ...contract, id:Date.now()+Math.random(), file_name:item.name, uploaded_at:new Date().toISOString(), posted_entries:[] };
          setContracts(prev => [saved, ...prev]);
          const keptHome = await persistContract(saved);   // C624 — read the answer
          if (!keptHome?.ok) {
            setContracts(prev => prev.filter(c => c.id !== saved.id));
            const why = `We read ${item.name} but couldn't save it — nothing was kept. Please add it again.`;
            setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"error", error: why} : q));
            logUploadUpdate(item.upload_log_id, { status:"error", error: why });
            logAudit("contract_save_failed", `Contract ${item.name} was read but not saved (${keptHome?.error || "unknown"})`);
            return;
          }
          storeDocument(item.name, base64, mediaType, "contract", saved.id, ["contract"], item.id, file);
          logAudit("contract_uploaded", `Contract uploaded: ${item.name}`);
          const contractResult = {
            counterparty:contract.counterparty, type:contract.contract_type, entries:contract.journal_entries?.length||0
          };
          setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"done", result: contractResult} : q));
          logUploadUpdate(item.upload_log_id, { status:"done", doc_type:"contract", result: contractResult });
          markIntake(item.intake_id, INTAKE_STATUS.HELD, { detail: "contract imported — review/post in Contracts" });   // terminal: visible queue

        } else if (docType === "unknown") {
          // Ask Claude to explain AND propose a journal entry (or explicitly say none needed)
          const explainRes = await fetch(AI_PROXY_URL, {
            method:"POST", headers:getAuthHeaders(),
            body: JSON.stringify({
              profile: "explain-unknown-doc",   // model/max_tokens/system server-owned; chart via untrusted slot
              slots: { CHART: BOOKABLE_ACCOUNTS.map(a=>`${a.code} - ${a.name} (${a.category})`).join("\n") },
              messages:[{role:"user", content:[
                {type:mediaType==="application/pdf"?"document":"image", source:{type:"base64",media_type:mediaType,data:base64}},
                {type:"text", text:"Analyze this document and propose accounting treatment."}
              ]}]
            })
          });
          const explainData = await okAIResponse(explainRes);
          let unknownRecord;
          let notDocWhat = null;   // C763 — set when the picture isn't a business document at all
          try {
            const parsed = aiJson(explainData, {});
            if (parsed.is_business_document === false) notDocWhat = String(parsed.what_it_shows || parsed.document_type || "a photo").trim().toLowerCase() || "a photo";
            unknownRecord = {
              id: Date.now()+Math.random(),
              name: item.name,
              uploaded_at: new Date().toISOString(),
              document_type: parsed.document_type || "Unknown Document",
              ai_explanation: parsed.explanation || "Could not analyze this document.",
              entry_needed: parsed.entry_needed || false,
              entry_summary: parsed.entry_summary || null,
              journal_entry: parsed.journal_entry || null,
              no_entry_reason: parsed.no_entry_reason || null,
              watch_for: parsed.watch_for || [],
              watch_matches: [], // populated when triggers fire
              posted: false,
            };
          } catch(e) {
            unknownRecord = {
              id: Date.now()+Math.random(),
              name: item.name,
              uploaded_at: new Date().toISOString(),
              document_type: "Unknown Document",
              ai_explanation: "Could not analyze this document. Please review manually.",
              entry_needed: false,
              watch_for: [],
              watch_matches: [],
              posted: false,
            };
          }
          // ★ C763 — NOT A BUSINESS DOCUMENT (a photo of a coffee cup). It used to land as "We couldn't tell
          // what this is … our team will take a look" and wait in our review queue — so a photo of a coffee
          // looked like a glitch to the owner and was work for us. Now: the photo stays in Documents (it was
          // stored before it was read), nothing is recorded, the intake row is closed as not-a-transaction
          // (REJECTED — never held, never a hole), and the tile says so in words, with a door to record it
          // as a purchase if that's what it was (Home's tile → the assistant, C755's record_purchase).
          if (notDocWhat) {
            const notDocResult = { not_document: true, what: notDocWhat };
            setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"done", type:"unknown", result: notDocResult} : q));
            logUploadUpdate(item.upload_log_id, { status:"done", doc_type:"unknown", result: notDocResult });
            markIntake(item.intake_id, INTAKE_STATUS.REJECTED, { detail: `not a business document (${notDocWhat}) — kept in Documents, nothing recorded` });
            logAudit("upload_not_a_document", `${item.name} isn't a business document (${notDocWhat}) — kept in Documents, nothing recorded`, null, { file: item.name, document_id: durableDocId ? String(durableDocId) : null });
          } else {
          // ★ C364 — the record is WRITTEN, not merely held. `unknown_documents` had the exact
          // shape and no writer; a reload emptied the Review section and lost every watch
          // trigger. Needs the durable document id (NOT NULL, correctly) — a file the durable
          // store could not keep stays an in-session record, and that is said in the row's
          // absence rather than papered over with a fake id.
          const unkRow = unknownDocRow(unknownRecord, { companyId: currentCompany.id, documentId: durableDocId });
          if (unkRow) {
            const ins = await insertVerified(supabase, "unknown_documents", unkRow);
            if (ins.ok) unknownRecord = { ...unknownRecord, id: ins.row.id, db_id: ins.row.id, document_id: durableDocId };
            else logAudit("unknown_doc_persist_failed", `Couldn't save the review record for ${item.name} — it will be gone after a reload: ${ins.error}`, null, { file: item.name, document_id: durableDocId });
          }
          setUnknownDocs(prev => [unknownRecord, ...prev]);
          const unknownResult = { document_type: unknownRecord.document_type, entry_needed: unknownRecord.entry_needed, watching: unknownRecord.watch_for?.length > 0 };
          setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"done", type:"unknown", result: unknownResult} : q));
          logUploadUpdate(item.upload_log_id, { status:"done", doc_type:"unknown", result: unknownResult });
          markIntake(item.intake_id, INTAKE_STATUS.HELD, { detail: "unrecognized document — held for review (catch-all)" });   // terminal: never void
          }
        }

    } catch(e) {
      console.error("Upload error:", item.name, e);
      const errMsg = e?.message || String(e) || "Processing failed";

      // ── O97 STEP 2 — CLASSIFY THE FAILURE, DON'T COUNT IT ────────────────────
      // A 429 is transient however many times it happens; an unreadable file is permanent
      // on the first try. So the kind comes from the ERROR, and it decides which of two
      // very different things we are looking at:
      //   TRANSIENT → `failed`, which is NON-terminal, so the drain picks it back up and
      //               the age box (not a counter) is what eventually stops it.
      //   PERMANENT → `held_for_review`, terminal and VISIBLE, with the reason stated.
      // Before this, every error landed in `failed` — so a file that could never process
      // was retried forever, and the completeness net nagged about it forever with it.
      // Anything unrecognised is PERMANENT: a document held with a reason is visible, a
      // document retried forever is not.
      const kind = classifyFailure(e);
      // ★ WHEN THE FAILURE CAME FROM THE AI CALL, IT ALREADY KNOWS WHICH FAILURE IT WAS.
      // `okAIResponse` attaches the classification, so the owner reads a sentence about
      // what actually happened — "we've hit our own hourly limit, which clears in about
      // 20 minutes" — instead of `AI service error (429 Too Many Requests)`. Four very
      // different situations used to arrive as that one string.
      //
      // ★★ AND IT MAY OVERRIDE THE TRANSIENT/PERMANENT CALL. Out-of-credit and bad
      // credentials look transient by status code and are NOT: no amount of retrying
      // clears them, so retrying forever would hide a thing only a human can fix.
      const ai = e && e.aiFailure ? e.aiFailure : null;
      const transient = ai ? ai.retryable : kind === FAILURE_KIND.TRANSIENT;
      const userMsg = ai
        ? ai.owner
        : (transient ? `${errMsg} — we'll keep trying; nothing is lost` : `${errMsg} — try again`);
      if (ai && ai.operator) console.error("[ai]", ai.kind, "—", ai.operator);
      // Degraded mode is a claim about the FEATURE, so only the two failures that actually
      // stop the feature may raise it — a single unreadable file never should.
      if (ai && isDegradedMode(ai.kind)) setAiDegraded({ kind: ai.kind, at: new Date().toISOString() });
      setUploadQueue(prev => prev.map(q => q.id===item.id ? {...q, status:"error", error:userMsg, transient} : q));
      logUploadUpdate(item.upload_log_id, { status:"error", error:userMsg });
      markIntake(
        item.intake_id,
        transient ? INTAKE_STATUS.FAILED : INTAKE_STATUS.HELD,
        // C369 — a PERMANENT hold carries the owner's sentence behind one prefix the Home card
        // reads; the operator detail is in the console line above. A transient failure keeps
        // the raw message: the drain retries it and nobody is asked to act.
        { detail: transient ? (ai ? `${ai.kind}: ${ai.operator}` : errMsg) : `${UNREADABLE_HOLD_PREFIX}${ai ? ai.owner : errMsg}` },
      );
    } finally {
      // Every processed file has just made AI calls, so this is the freshest the figure ever
      // gets — and it is exactly when someone is watching a queue drain.
      setAiBudget(getBudget());
      // Clean up file ref and release lock so next pending item can run
      delete fileStoreRef.current[item.id];
      uploadActiveRef.current = false;
      // Nudge the effect to check for more pending items
      setUploadQueue(prev => [...prev]);
    }
  };

  // ── BANK FEED ────────────────────────────────────────────────────────────────
  // ── FILE MISROUTE GUARD (O37) ──────────────────────────────────────────────
  // Before an importer processes a file, sniff what it actually IS. On a CONFIDENT
  // mismatch (high confidence, a different known type), warn and offer to route it
  // to the correct importer — never silently mis-process. Match / unknown / low
  // confidence → proceed (the drop target is itself a strong prior; don't nag).
  // Returns true to proceed, false to stop (cancelled or routed elsewhere).
  const guardImport = async (file, expectedType) => {
    let det;
    try { det = await detectFileType(file); } catch { return true; }   // detection failure never blocks
    const mismatch = det && det.confidence === "high" && det.type !== "unknown" && det.type !== expectedType;
    if (!mismatch) return true;
    const choice = await new Promise(resolve => setMisrouteConfirm({ detected: det.type, expected: expectedType, resolve }));
    if (choice === "route") { routeFileToType(det.type, file); return false; }
    return choice === "proceed";
  };

  // Send a file to the importer that matches its detected type. App-scope handlers
  // process directly; view-local importers (payroll, qbo) get the file stashed in
  // pendingImportFile and the view auto-consumes it on navigation.
  //
  // C197 — the importers for statements, payroll and QuickBooks are CPA surfaces. A
  // CLIENT seat must never be walked into one: the file is still accepted and still
  // stashed (nothing is lost, the CPA picks it up on their next visit), but we say so
  // in plain language and stay put instead of navigating into a wall.
  // ═══════════════════════════════════════════════════════════════════════════
  // O116 — PAYROLL IS HANDLED, NOT HANDED OVER.
  //
  // This pipeline lived inside `PayrollView`, which is why a payroll file dropped on Home
  // could only ever be ROUTED to that screen — the home promise is "drop anything here and
  // we handle the rest", and payroll was the one thing that answered "go to this other
  // page". Worse on the client seat: it was stashed unparsed for the accountant, so
  // dropping a register did nothing at all until someone else opened a different screen.
  //
  // ★ MOVED, NOT COPIED. A second implementation is the ·3a failure — two halves of one
  // contract drifting apart while both look tested. `PayrollView` now calls these from
  // context, so the drop zone, the Home queue and the manual Post button all run the same
  // code and cannot disagree about what a register does.
  // ═══════════════════════════════════════════════════════════════════════════
  // ★ C625 — `intakeId`/`documentId`: a file Home already logged and stored. Home opened an intake
  // row (with the stored file) and then this opened a SECOND one, with no file — so a register
  // set aside for review was held on the row that had nothing to re-read ("no stored file",
  // which was false), and the completeness ledger counted one document as two arrivals.
  const handlePayrollFile = async (file, { intakeId: givenIntakeId = null, documentId: givenDocId = null } = {}) => {
    if (!file) return;
    const v = validateUpload(file, "payroll");   // size + type guard (CR-34) — PDF allowed here
    if (!v.ok) { showNotification(v.error, "error"); return; }
    if (!(await guardImport(file, "payroll"))) return;   // misroute guard (O37)
    // O60 Phase 2: log the payroll file's arrival to the intake ledger.
    const pIntakeId = givenIntakeId || ((typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()));
    if (!givenIntakeId) logIntake && logIntake(pIntakeId, file, "payroll");
    setPayrollProcessing(true);
    logAudit("payroll_upload_started", `Uploading payroll file: ${file.name}`);
    try {
      // ★★ A PDF REGISTER GOES AS A DOCUMENT, NOT AS TEXT. `file.text()` on a PDF
      // yields binary noise, which the model would have dutifully tried to parse —
      // so the old path did not merely reject PDFs, it would have produced
      // nonsense from one had it been let through. Same profile either way: the
      // system prompt describing a payroll register is server-owned and does not
      // care which container the register arrived in.
      // The decision and the payload shape are pure (`payrollRequestBody`,
      // `payroll.js`) so a test can assert what a PDF actually SENDS. Inline, the
      // only possible test was a source scan — and a source scan passes on code
      // that sends a PDF as text, which is precisely the bug.
      const isPdf = isPdfFile(file);
      const body = payrollRequestBody({
        isPdf,
        base64: isPdf ? await fileToBase64(file) : null,
        text: isPdf ? "" : await file.text(),
      });
      const res = await fetch(AI_PROXY_URL, {
        method:"POST", headers:getAuthHeaders(), body: JSON.stringify(body)
      });
      const d = await okAIResponse(res);
      // C188 — robust extraction: a valid JSON object with ANY trailing text used to
      // throw and kill the upload silently. Now we pull the first balanced JSON and, if
      // it can't be read (null) or isn't a payroll payload (no total_gross), surface a
      // USER-VISIBLE error instead of dying in the catch.
      const parsed = aiJson(d, null);
      if (!parsed || parsed.total_gross == null) {
        showNotification("Couldn't read that payroll file — try a Gusto/ADP CSV export.", "error");
        markIntake && markIntake(pIntakeId, INTAKE_STATUS.FAILED, { detail: "payroll parse: no readable payroll data in the AI response" });
        setPayrollProcessing(false);
        return;
      }
      // C198·3a — THE GATE. A standard register that proves itself posts itself;
      // anything else (including a hallucinated extraction) falls back to the
      // confirm card below with the failing reasons on it. The decision is
      // audited either way, so "why didn't this auto-post?" always has an answer.
      const register = registerFromParsedPayroll(parsed);
      // C592 — the ledger as it is NOW (the ref), not as it was when this function was created:
      // a register dropped twice in one go must see the first one. `payrollSeenRef` covers the
      // gap before the first lands in the ledger at all.
      const history = payrollHistoryFromLedger(invoicesRef.current || invoices, { salariesCode: payrollCodes().salariesCode });
      const gate = payrollAutoPostGate(register, history, { session: payrollRunsFromImports(payrollSeenRef.current) });
      const importRecord = { id:Date.now()+Math.random(), _intakeId: pIntakeId, _fileName: file?.name || null, _gate: gate, source:parsed.source||"Unknown", period:`${parsed.period_start} – ${parsed.period_end}`, period_start:parsed.period_start??null, period_end:parsed.period_end??null, pay_date:parsed.pay_date, total_gross:parsed.total_gross, total_net:parsed.total_net, total_withholdings:parsed.total_deductions??null, total_employer_taxes:parsed.total_employer_taxes, journal_entries:parsed.journal_entries||[], employees:parsed.employees||[], imported_at:new Date().toISOString(), file_name:file.name, posted:false };
      payrollSeenRef.current = [importRecord, ...payrollSeenRef.current];
      setPayrollImports(prev => [importRecord, ...prev]);
      logAudit("payroll_parsed", `${parsed.source} payroll parsed: ${fmtMoney(parsed.total_gross)} gross, ${(parsed.employees||[]).length} employees`);
      logAudit("payroll_autopost_gate",
        gate.pass
          ? `${importRecord.source} register passed every shape check — posting without a confirm step`
          : `${importRecord.source} register held for a person: ${gate.reasons.map(r => r.text).join(" ")}`,
        null,
        { pass: gate.pass, reasons: gate.reasons, prior_runs: history.length });
      // ★ THE REAL MEDIA TYPE, NOT A HARDCODED ONE. This said "text/csv" always — harmless
      // while only spreadsheets could get here, wrong the moment a PDF can: the library
      // would store a PDF labelled as a CSV, and the preview reads that label.
      // C625 — stored once (Home already stored it), and the stored file is linked to the intake row
      // so a held register can be re-read.
      const payrollDocId = givenDocId || await storeDocument(file.name, null, file.type || (isPdf ? "application/pdf" : "text/csv"), "payroll", importRecord.id, ["payroll"], null, file);
      if (gate.pass) {
        await postPayroll(importRecord, { auto: true });   // marks the intake row RECORDED
        setPayrollProcessing(false);
        return;
      }
      // ★★ THE REASONS GO INTO THE DURABLE ROW, NOT ONLY THE AUDIT LOG (C322). This used to
      // write "payroll imported — review/post in Payroll" and put WHY only in audit — so the
      // one record that survives a reload could not say what was wrong, and the Review card
      // that reads it (heldPayrollCards) would have had nothing to show but a filename.
      markIntake && markIntake(pIntakeId, INTAKE_STATUS.HELD, { detail: payrollHoldDetail(gate.reasons), ...(isDurableDocId(payrollDocId) ? { documentId: payrollDocId } : {}) });   // terminal: accounted for — and now on Review
      // ★ O116 — THE HELD CASE MUST STILL BE AN OUTCOME, NOT A SILENCE. The gate refusing is
      // the CORRECT result for a register that doesn't foot or is outside this company's
      // norms — but without a word here, a client who dropped payroll on Home would see the
      // file accepted and then nothing, forever, which is exactly what "handled" must not
      // mean. The reasons come from the gate, so this cannot describe a hold that isn't the
      // one that happened (§9).
      const why = (gate.reasons || []).map(r => r.text).filter(Boolean).join(" ");
      showNotification(`We've read your payroll and set it aside for our team to post.${why ? " " + why : ""}`, "info");
    } catch(e) {
      markIntake && markIntake(pIntakeId, INTAKE_STATUS.FAILED, { detail: `payroll parse error: ${e?.message||e}` }); console.error(e);
      // ★ C566 — THE FAILURE IS SAID. This catch logged to the console and the intake row and
      // told the person nothing: the upload simply stopped. The sentence reads the recorded error.
      showNotification(payrollFailureCopy(e), "error");
    }
    setPayrollProcessing(false);
  };
  // Consume a file routed here from another importer's misroute warning (O37).
  React.useEffect(() => {
    if (pendingImportFile?.type === "payroll" && pendingImportFile.file) {
      const f = pendingImportFile.file; setPendingImportFile(null); handlePayrollFile(f);
    }
  }, [pendingImportFile]);
  // The SINGLE source for the preview, the manual Post button AND the C198·3a
  // auto-post: the standard payroll entry built deterministically from the parsed
  // totals (Dr Salaries / Dr Payroll Tax Exp / Cr Cash(net) / Cr Payroll Taxes
  // Payable). Accounts resolve by ROLE (works whether payroll_tax is 6010 or a
  // legacy 5101). The preview renders THIS, so what the user reviews is exactly
  // what posts — and auto-post writes the identical entry, not a second one.
  const payrollCodes = () => ({
    salariesCode: getAccountByRole("salaries_wages")?.code || "6000",
    payrollTaxExpCode: getAccountByRole("payroll_tax")?.code || "6010",
    cashCode: getAccountByRole("cash")?.code || "1000",
    payrollTaxesPayableCode: getAccountByRole("payroll_taxes_payable")?.code || "2101",
  });
  const payrollEntryFor = (imp) => payrollEntryForImport(imp, payrollCodes());

  // Was setInvoices-only → never persisted (vanished on refresh); now durable
  // like every other event, posting the SAME entry shown in the preview.
  // `auto` only changes the NARRATION and the audit wording — the entry, the
  // write path and the intake close-out are byte-identical either way (C198·3a).
  // C402 — one post per register: a second "Post" while the first is writing runs nothing.
  const payrollPostsInFlight = useRef(makeKeyedInFlight());
  const postPayroll = (imp, opts = {}) => payrollPostsInFlight.current.run(imp?.id ?? imp?.fileName ?? "payroll", () => postPayrollOnce(imp, opts));
  const postPayrollOnce = async (imp, { auto = false } = {}) => {
    const je = payrollEntryFor(imp);
    if (!je || !je.balanced) { showNotification("Couldn't build the payroll entry — check the totals.", "error"); return; }
    const jeId = await persistMultiLineEntry(je);   // cutoff-guarded; refuses unbalanced
    if (!jeId) return;                              // failure already surfaced (e.g. pre-cutoff)
    // C198·3c (i) — STAMP import_metadata, or the next register's norm check is blind.
    // The canonical RPC drops every p_meta key it doesn't have a column for (see
    // payrollImportMetadata), so this follow-up CHECKED update is the only thing that
    // ever puts `kind:'payroll'` on the row payrollHistoryFromLedger reads. It runs
    // BEFORE loadAllData so the reload carries the stamp into the in-memory ledger.
    // A zero-row update is a FAILURE and says so out loud (checkedWrite.js) — the
    // silent-write class that let ·3a ship inert for a whole release.
    const stampRes = await checkedRowUpdate({
      supabase, table: "journal_entries", id: jeId, companyId: currentCompany?.id,
      patch: { import_metadata: payrollImportMetadata(imp) },
      label: "payroll:stamp-import-metadata",
    });
    if (!stampRes.ok) {
      // The ENTRY is correct and posted — only the norm history is lost. Say which,
      // and don't dress it up: the next register will honestly report that it couldn't
      // find a prior run rather than claiming there wasn't one (the O87 Q2 lesson).
      logAudit("payroll_history_stamp_failed", `Payroll posted, but this run won't count toward this company's payroll norms (${stampRes.reason}) — the next register will still ask for a person.`, null, { journal_entry_id: String(jeId), reason: stampRes.reason });
    }
    // ★ C721 — the net-pay line already booked from the bank before this register came in is
    // replaced by the register's own cash leg (else the run is counted twice). Removed if its month
    // is open; in a signed month it is left and SAID, because only the accountant can change it.
    let replaced = 0, replacedHeld = 0;
    for (const old of netPayLinesReplacedBy(invoicesRef.current || [], { net: imp.total_net, date: je.date })) {
      const oldId = resolveEntryDbId(old) || old.db_entry_id;
      if (!oldId) continue;
      if (signedPeriodForDate(old.date, signoffs)) { replacedHeld++; continue; }
      const r = await checkedRowUpdate({ supabase, table: "journal_entries", id: oldId, companyId: currentCompany?.id,
        patch: { deleted_at: new Date().toISOString(), deleted_by: session?.user?.id || null }, label: "payroll:replace-net-pay-line" });
      if (r.ok) { replaced++; logAudit("payroll_net_line_replaced", `Removed the ${fmtMoney(old.amount)} net-pay bank line from ${old.date} — the payroll register now records it in full`, null, { removed_entry_id: String(oldId), register_entry_id: String(jeId) }); }
      else replacedHeld++;
    }
    payrollSeenRef.current = payrollSeenRef.current.map(p => p.id===imp.id ? {...p, posted:true} : p);
    setPayrollImports(prev => prev.map(p => p.id===imp.id ? {...p, posted:true} : p));
    // C196(5) — the register is now REAL journal entries, so its intake row must say
    // RECORDED (with the entry it became). Live: both May registers kept nagging
    // "received but never recorded" after posting, because nothing closed the loop.
    // Matched by the id we carried from parse time; falls back to filename+recent so a
    // register routed here from another importer's drop zone is also closed out.
    try {
      if (imp._intakeId) {
        markIntake && markIntake(imp._intakeId, INTAKE_STATUS.RECORDED, { detail: `payroll posted — ${fmtMoney(imp.total_gross)} gross`, journalEntryIds: [String(jeId)] });
      } else if (currentCompany?.id && imp._fileName) {
        const since = new Date(Date.now() - 30 * 86400000).toISOString();
        const { data: rows } = await supabase.from("document_intake")
          .select("id").eq("company_id", currentCompany.id).eq("filename", imp._fileName)
          .gte("received_at", since).order("received_at", { ascending: false }).limit(1);
        if (rows && rows[0]) markIntake && markIntake(rows[0].id, INTAKE_STATUS.RECORDED, { detail: `payroll posted — ${fmtMoney(imp.total_gross)} gross`, journalEntryIds: [String(jeId)] });
      }
    } catch (e) { console.warn("[payroll] intake close-out skipped:", e?.message || e); }
    logAudit("payroll_posted", `${imp.source} payroll ${auto ? "auto-posted (register passed every shape check)" : "posted"}: ${fmtMoney(imp.total_gross)} gross → Dr Salaries/Tax · Cr Cash/Payroll Taxes Payable`, null, { auto, journal_entry_id: String(jeId) });
    try { await loadAllData(); } catch {}           // surface the posted entry
    // C198·3c — the outcome the operator reads must include the part that FAILED.
    // The entry is in the books either way, so this is not an error toast; but a
    // silent success line over a lost stamp is the C198·2b "Done"-over-the-stash
    // failure again, and this commit exists to stop telling that kind of story.
    showNotification((auto
      ? payrollAutoPostNarration({ periodLabel: imp.period, net: imp.total_net, headcount: (imp.employees || []).length })
      : `Payroll posted: ${fmtMoney(imp.total_gross)} gross ✓`)
      + (stampRes.ok ? "" : " — we couldn't file it against this company's payroll history, so the next run will still need a person")
      + (replaced ? ` The ${fmtMoney(imp.total_net)} net-pay line already added from your bank statement was replaced by this, so it isn't counted twice.` : "")
      + (replacedHeld ? ` A ${fmtMoney(imp.total_net)} net-pay line from your bank statement is still in the books too — it's in a signed-off month, so our team needs to remove it.` : ""));
    return true;
  };
  const routeFileToType = (type, file, { intakeId = null, documentId = null } = {}) => {
    // ★★ O116 — PAYROLL IS NO LONGER HANDED OVER, ON EITHER SEAT.
    //
    // The home screen says "drop anything here and we'll handle the rest", and payroll was
    // the one thing that answered "go to this other page" — or, on the CLIENT seat, "we've
    // saved that for your accountant", which meant a dropped register **did nothing at all**
    // until somebody else opened a different screen days later.
    //
    // It runs here now, on both seats, because the auto-post gate (·3a) already decides the
    // hard part: a standard register that proves itself POSTS, and anything that doesn't is
    // held for a person with the failing reasons attached. So the client gets an OUTCOME —
    // their payroll is in the books — or an honest hold, and neither requires them to
    // operate a screen they have no business operating.
    //
    // ▶ The other three keep routing DELIBERATELY. A bank statement opens a reconciliation
    // a person drives; a contract needs terms confirmed; QuickBooks is a mapping exercise.
    // Payroll is the one whose clean path is fully decided by a gate we already trust.
    if (type === "payroll") { handlePayrollFile(file, { intakeId, documentId }); return; }

    if (type === "bank_statement" || type === "qbo") {
      setPendingImportFile({ type, file });
      showNotification("Got it — we've saved that for our team to add to your books.");
      return;
    }
    // C794 — Contracts and New entry are Team queue screens: only the platform admin is taken there (an owner was
    // bounced Home with "our team looks after that part"); the file is handled either way.
    if (type === "contract") { if (isPlatformAdmin) setView("contracts"); handleContractFile(file); }
    else if (type === "invoice") { handleUniversalUpload([file]); }
  };

  // C185 — persist the parsed statement + its lines as durable records (pipeline foundation).
  // Additive + best-effort: any failure is swallowed so the existing review flow is unaffected.
  // Stores the statement FILE in the doc library (document_type 'bank_statement') and links it.
  // Returns { statementId, lineIds } (lineIds aligned to `lines` order) so the caller can stamp
  // the in-memory rows and the booking flow can advance their status.
  // ★ C835 — A STATEMENT THAT DOESN'T ADD UP IS SAID OUT LOUD. Its starting balance plus its lines
  // must reach its ending balance; when they don't, the month can never match the bank, and before
  // this nobody was told why. A durable note (Team queue + the owner's "one thing noted"), a bell
  // notification in plain words, an audit row. A statement for the same account and period that
  // DOES add up settles the note. Never throws: the statement still gets read either way.
  const noteStatementTie = async ({ tie, tieCopy, accountCode, accountName, fileName }) => {
    try {
      if (!tie || !tie.checkable || !currentCompany?.id || !accountCode || !tie.periodStart) return;
      if (tie.ok) {
        const ids = statementTieNotesSettledBy({ rows: anomalyRowsRef.current, accountCode, periodStart: tie.periodStart }).map(r => r.id).filter(Boolean);
        if (!ids.length) return;
        const { data, error } = await supabase.from("anomalies")
          .update({ status: "resolved", resolution: "auto", resolved_at: new Date().toISOString() })
          .in("id", ids).eq("company_id", currentCompany.id).select("id");
        if (error || !data || !data.length) { console.error("[statement tie] note not settled:", error?.message || "no rows updated"); return; }
        logAudit("statement_tie_settled", `A statement for ${accountName || accountCode} starting ${tie.periodStart} now adds up — note cleared`, null, { anomaly_ids: ids });
        await loadAnomalies(currentCompany.id);
        return;
      }
      const note = statementTieAnomaly({ companyId: currentCompany.id, accountCode, accountName, periodStart: tie.periodStart, detail: tieCopy });
      if (note) {
        const { error } = await supabase.from("anomalies").upsert(note, { onConflict: "company_id,fingerprint", ignoreDuplicates: true });
        if (error) console.error("[statement tie] note not saved:", error.message);
        else await loadAnomalies(currentCompany.id);
      }
      // ★ C839 — and the operator hears about it (Sentry → their alert rule → email). Independent of
      // the note: a note that failed to save is more reason to tell someone, not less.
      try { const ev = statementTieAlertEvent({ companyId: currentCompany.id, accountCode, periodStart: tie.periodStart }); if (ev) Sentry.captureMessage(ev.message, ev.options); } catch { /* never breaks the read */ }
      logAudit("statement_doesnt_add_up", tieCopy, null, { accountCode, periodStart: tie.periodStart, opening: tie.opening, ending: tie.ending, lines_move: tie.linesMove, gap: tie.gap, line_count: tie.lineCount, file: fileName });
      try { createNotification?.({ type: "reconciliation", title: "A statement doesn't add up", description: tieCopy, link_view: "home" }); } catch {}
    } catch (e) { console.warn("[statement tie] skipped:", e?.message || e); }
  };

  const persistBankStatement = async ({ account, file, rawTxns, lines, statedOpening, statedPeriodStart, statedPeriodEnd }) => {
    if (!currentCompany?.id) return { statementId: null, lineIds: [] };
    try {
      // Doc-library linkage for the bank path (§11 "Document library misses bank statements" (a)).
      let documentId = null;
      try {
        const base64 = await fileToBase64(file);
        const mediaType = file?.type || (/\.pdf$/i.test(file?.name || "") ? "application/pdf" : "text/csv");
        const stored = await storeDocument(file.name, base64, mediaType, "bank_statement", null, ["bank_statement"], null, file);
        documentId = (typeof stored === "string" && /^[0-9a-f-]{16,}$/i.test(stored)) ? stored : null;   // only a real uuid; the in-session fallback id isn't a documents FK
      } catch (e) { console.warn("[bank_statements] doc store skipped:", e?.message || e); }

      // C193 — content hash of the SAME bytes the doc library deduped on. Statements are NOT
      // uniquely constrained: a re-upload still gets its own fresh run record (the pipeline needs
      // one). Instead we collect the PRIOR same-content rows for THIS account so they can be
      // retired after the run (see supersedePriorStatements) — which is what stops their resolved
      // lines showing as zombie exception cards.
      let contentHash = null;
      try { contentHash = await fileSha256Hex(file); } catch (e) { console.warn("[bank_statements] hash skipped:", e?.message || e); }
      let priorSameHashIds = [];
      let priorSameHashRows = [];
      if (contentHash) {
        try {
          // Scoped to this ACCOUNT (§11 item 7): the same file uploaded to a different account
          // is a real problem the client must still see — never silently merged.
          // C198·1 (j) — carry the STATUS (and period/balance) too: a re-upload onto a
          // NON-complete statement must RE-EVALUATE, not silently retire-and-forget.
          let q = supabase.from("bank_statements").select("id, status, bank_account_id, period_start, period_end, stated_ending_balance, source_filename").eq("company_id", currentCompany.id).eq("content_hash", contentHash).neq("status", "superseded");
          q = (account && account.id) ? q.eq("bank_account_id", account.id) : q.is("bank_account_id", null);
          const { data: priors } = await q;
          priorSameHashIds = (priors || []).map((r) => String(r.id));
          priorSameHashRows = priors || [];
        } catch { /* column may not exist pre-059 */ }
      }

      const der = deriveStatementOpening({ transactions: rawTxns, statedOpening, statedPeriodStart, liability: isCardAccount(account) });
      // C198·3c (ii) — the STATED period wins on each side it exists; the transaction span is
      // the fallback, not the default. (der.periodStart already prefers the stated start; it has
      // no opinion about the end, which is precisely the side July got wrong.)
      const { periodStart, periodEnd, periodEndSource } = statementPeriod(rawTxns, { statedStart: statedPeriodStart, statedEnd: statedPeriodEnd });
      if (periodEndSource === "span") console.info("[bank_statements] period_end inferred from the last transaction — the statement didn't state one");
      // C338 — a statement's own date is its period end (stated, or the last transaction's).
      // The same C337 stamp the invoice path makes, so "find the January statement" works
      // from the Documents tab whether or not the run linked it to anything.
      if (documentId && periodEnd && /^\d{4}-\d{2}-\d{2}$/.test(String(periodEnd))) {
        void checkedRowUpdate({ supabase, table: "documents", id: documentId, companyId: currentCompany.id,
          patch: { document_date: periodEnd }, label: "document_date_stamp" }).then(r => {
            if (r?.ok) setDocLibrary(prev => prev.map(d => String(d.id) === String(documentId) ? { ...d, document_date: periodEnd } : d));
          });
      }
      const stmtRow = buildStatementRow({
        companyId: currentCompany.id,
        bankAccountId: (account && account.id) || null,
        documentId,
        // C198·3c (ii) — statementPeriod's start, not der.periodStart. Both prefer the
        // stated start, but deriveStatementOpening takes it VERBATIM (`statedPeriodStart ||
        // first.date`), so a half-read header went straight into a `date` column and the
        // rejected insert took statement + line persistence down with it, behind a warn.
        periodStart,
        periodEnd,
        statedOpening: der.ok ? der.openingBalance : (statedOpening != null ? statedOpening : null),
        statedEnding: der.ok ? der.endingBalance : null,
        sourceFilename: file?.name || null,
        status: "parsed",
        contentHash,
      });
      const { data: stmt, error: sErr } = await supabase.from("bank_statements").insert(stmtRow).select("id").single();
      if (sErr || !stmt) { console.warn("[bank_statements] insert failed (apply migration 058?):", sErr?.message); return { statementId: null, lineIds: [], priorSameHashIds: [] }; }

      const lineRows = buildStatementLineRows(lines, { companyId: currentCompany.id, statementId: stmt.id });
      const { data: insertedLines, error: lErr } = await supabase.from("bank_statement_lines").insert(lineRows).select("id");
      if (lErr) console.warn("[bank_statement_lines] insert failed:", lErr.message);
      return { statementId: stmt.id, lineIds: (insertedLines || []).map(r => r.id), priorSameHashIds, priorSameHashRows };
    } catch (e) { console.warn("[bank_statements] persist skipped:", e?.message || e); return { statementId: null, lineIds: [], priorSameHashIds: [], priorSameHashRows: [] }; }
  };

  // C193 — retire the PRIOR same-content statement rows after the new run completes: status
  // 'superseded' + superseded_by → the new row. Their LINES keep their own history/status (we
  // never rewrite what happened); the read layer (loadStatementExceptions) simply stops
  // surfacing exceptions whose parent is superseded. Checked writes (C192) — never silent.
  const supersedePriorStatements = async (priorIds, newStatementId) => {
    if (!currentCompany?.id || !newStatementId || !(priorIds || []).length) return;
    for (const pid of priorIds) {
      if (String(pid) === String(newStatementId)) continue;
      await checkedRowUpdate({ supabase, table: "bank_statements", id: pid, companyId: currentCompany.id,
        patch: { status: "superseded", superseded_by: newStatementId }, label: "statement:supersede" });
    }
    logAudit("statement_superseded", `${priorIds.length} earlier upload${priorIds.length === 1 ? "" : "s"} of this statement retired (same content)`, null, { superseded: priorIds, superseded_by: newStatementId });
  };

  // ── C198·1 (i)+(j) — THE STATEMENT LIFECYCLE, off the reconcile path ────────
  // Until now a statement could only reach 'complete' via the reconcile-completion
  // sweep. The FIRST-PASS path (pipeline runs → a human books the leftovers in Bank
  // Import) never re-derived it, so a fully-finished statement kept its 'attention'
  // status and its Review card forever (O86 (i)). This re-derives it from the two
  // things that actually decide it: are all the LINES in the ledger, and is the
  // BALANCE settled (a completed reconciliation covers the period, or the stated
  // ending balance ties to the books). Returns { advanced, ready, statement }.
  // NO new status: 'complete' is exactly what ReconView's sweep writes.
  const reevaluateStatement = async (stmtId, { account = null } = {}) => {
    const cid = currentCompany?.id;
    if (!stmtId || !cid) return { advanced: false, ready: false, statement: null };
    try {
      const { data: st } = await supabase.from("bank_statements")
        .select("id, status, bank_account_id, period_start, period_end, stated_ending_balance, source_filename")
        .eq("id", stmtId).eq("company_id", cid).maybeSingle();
      if (!st) return { advanced: false, ready: false, statement: null };
      const { data: ls } = await supabase.from("bank_statement_lines")
        .select("status").eq("company_id", cid).eq("statement_id", stmtId);
      const lineStatuses = (ls || []).map((l) => l.status);

      // Is the BALANCE settled? Either the period is already reconciled, or the
      // statement's own ending balance nets against the books. Never assume it —
      // advancing on lines alone would manufacture a false green (§11 O90 class).
      const covered = (reconciliations || []).some(r => r && String(r.status) === "complete"
        && (!st.bank_account_id || !r.account_id || String(r.account_id) === String(st.bank_account_id))
        && String(r.period_start || "") && String(st.period_start || "") >= String(r.period_start || "")
        && String(st.period_end || "") <= String(r.period_end || ""));
      let balanceSettled = covered;
      if (!balanceSettled && st.stated_ending_balance != null) {
        const acct = account || (bankAccounts || []).find(b => String(b.id) === String(st.bank_account_id));
        const cashCode = (acct && acct.gl_code) || rc("cash");
        const booksBalance = reconBooksBalance(invoicesRef.current, [cashCode], { asOf: st.period_end });
        const diff = reconcileDifference({ statementBalance: st.stated_ending_balance, booksBalance, outstandingSigned: 0, unmatchedBankSigned: 0 });
        balanceSettled = Math.abs(Number(diff) || 0) < 0.005;
      }

      const next = statementAdvanceStatus({ status: st.status, lineStatuses, balanceSettled });
      let advanced = false;
      if (next) {
        const r = await checkedRowUpdate({ supabase, table: "bank_statements", id: stmtId, companyId: cid,
          patch: { status: next }, label: "statement:advance-first-pass" });
        advanced = !!(r && r.ok);
        if (advanced) {
          logAudit(STATEMENT_COMPLETED_AUDIT, `Everything on ${st.source_filename || "the statement"} is recorded — closed it out`, null, { statement_id: String(stmtId), from: st.status, to: next });
          try { await loadStatementExceptions(cid); } catch {}
        }
      }
      const ready = statementReadyToReconcile({ statement: { ...st, status: advanced ? next : st.status }, lineStatuses, reconciliations });
      return { advanced, ready, balanceSettled, statement: st, lineStatuses };
    } catch (e) { console.warn("[statement] re-evaluate skipped:", e?.message || e); return { advanced: false, ready: false, statement: null }; }
  };

  // (j) — the offer. When every line of a statement is in the ledger and nobody has
  // reconciled the period, the system HANDS the CPA a ready session (account, month,
  // lines and the statement's own ending balance) instead of demanding the file again.
  // Consumed by ReconView on arrival; cleared once taken.
  const [reconcileOffer, setReconcileOffer] = useState(null);
  const offerReconciliation = (statement, { account = null } = {}) => {
    if (!statement) return;
    const acct = account || (bankAccounts || []).find(b => String(b.id) === String(statement.bank_account_id));
    setReconcileOffer({
      statementId: String(statement.id),
      accountId: statement.bank_account_id ? String(statement.bank_account_id) : (acct && String(acct.id)) || null,
      accountName: (acct && acct.name) || "your account",
      periodStart: statement.period_start || null,
      periodEnd: statement.period_end || null,
      statedEnding: statement.stated_ending_balance != null ? statement.stated_ending_balance : null,
    });
  };

  // ── C198·2 (a2) — THE MACHINE COMPLETES THE RECONCILIATION ──────────────────
  // Reconciliation is ARITHMETIC (machine-verifiable); sign-off is JUDGMENT (human,
  // always). Lower tiers have little or no CPA-review cadence, so the pipeline has
  // to finish without a click. C194's rule is untouched and absolute: a row may only
  // be created COMPLETE when the balance verifiably ties — this converts a PROVEN tie
  // into a record, it never manufactures one. If the balance does not tie, NO row is
  // written and the human session is offered instead (that's what it's for).
  const completeReconciliationIfSettled = async (rv, { account = null } = {}) => {
    if (!rv || !rv.statement) return false;
    const st = rv.statement;
    if (!shouldAutoCompleteReconciliation({ statement: st, lineStatuses: rv.lineStatuses || [], reconciliations: [...(reconciliations || []), ...freshReconsRef.current], balanceSettled: rv.balanceSettled })) return false;   // C629
    const acct = account || (bankAccounts || []).find(b => String(b.id) === String(st.bank_account_id));
    const cashCode = (acct && acct.gl_code) || rc("cash");
    const booksBalance = reconBooksBalance(invoicesRef.current, [cashCode], { asOf: st.period_end });
    const difference = reconcileDifference({ statementBalance: st.stated_ending_balance, booksBalance, outstandingSigned: 0, unmatchedBankSigned: 0 });
    // Belt and braces: re-assert the SAME gate ReconView's Complete button honours,
    // against the same helper, immediately before the insert.
    if (!canCompleteReconciliation({ statementBalance: String(st.stated_ending_balance == null ? "" : st.stated_ending_balance), difference })) return false;
    await completePipelineReconciliation({
      account: acct || { id: st.bank_account_id, name: "account" },
      periodStart: st.period_start, periodEnd: st.period_end,
      statementBalance: st.stated_ending_balance, booksBalance, difference, outstandingBooks: [],
    });
    // The auto-vs-manual marker lives in the AUDIT LOG (no new column, no migration):
    // completePipelineReconciliation already stamps `auto: true`, and this second row
    // carries the plain-language sentence an owner can read.
    logAudit(AUTO_RECONCILED_AUDIT, autoReconciledAuditDetail({ monthLabel: periodMonthLabel ? periodMonthLabel(st.period_start) : st.period_start, accountName: acct && acct.name }), null, { statement_id: String(st.id), period: `${st.period_start}→${st.period_end}`, auto: true });
    try { await loadAllData(); } catch {}
    return true;
  };

  // The single "what happens after a statement's lines are all settled" decision,
  // shared by every path (pipeline run, first-pass manual booking, re-upload):
  // tie → the machine reconciles; no tie → the CPA session is offered. Also advances
  // the INTAKE row to RECORDED (a4) — the un-narrowed half of O86 (i), where finished
  // work stayed 'held' forever and the completeness net kept calling it parked.
  const settleStatementAftermath = async (statementId, { account = null, intakeId = null } = {}) => {
    const rv = await reevaluateStatement(statementId, { account });
    if (!rv || !rv.statement) return { reconciled: false, offered: false };
    let reconciled = false;
    if (rv.ready) {
      reconciled = await completeReconciliationIfSettled(rv, { account });
      if (!reconciled) offerReconciliation(rv.statement, { account });
    }
    // C198·2b — WHY it wasn't reconciled on this run matters to the owner: "already
    // checked" is a good outcome, "not checked" is a pending one. Read the coverage fact
    // directly rather than inferring it from `ready` (which is false for BOTH reasons).
    const alreadyReconciled = !reconciled && reconciliationCoversStatement(reconciliations, rv.statement);
    if (intakeId && intakeAdvanceFromLines(rv.lineStatuses || [])) {
      try {
        const { data: jeLines } = await supabase.from("bank_statement_lines")
          .select("journal_entry_id").eq("company_id", currentCompany.id).eq("statement_id", statementId);
        const jeIds = [...new Set((jeLines || []).map(l => l.journal_entry_id).filter(Boolean).map(String))];
        markIntake(intakeId, INTAKE_STATUS.RECORDED, { detail: `statement recorded — ${(rv.lineStatuses || []).length} transaction(s) in the books`, journalEntryIds: jeIds });
      } catch (e) { console.warn("[intake] statement advance skipped:", e?.message || e); }
    }
    return { reconciled, alreadyReconciled, offered: rv.ready && !reconciled, rv };
  };

  // C565 — what a cut-off invoice reading tells the owner. One sentence, used by the queue, the
  // upload log and the held document, so the three cannot drift apart.
  const EXTRACT_CUT_OFF_REASON = "This file has more invoices than we can read in one go — split it into smaller files and upload them again. Nothing from it was recorded.";
  // ★★★ C562 — ONE READER FOR A BANK STATEMENT, AND IT READS THE WHOLE THING. Both places that
  // parsed a statement carried their own copy of these calls, and both truncated in silence: a
  // CSV was cut at 8,000 characters before the AI saw it, and only the first 80 lines went to be
  // categorised — everything after that was never recorded, with no message. A busy month's
  // statement booked part of itself. Two parse call-sites is also how the O83 BUG-1 regression
  // happened; this is one. Long CSVs are read in pieces (header repeated, preamble kept with
  // the first); lines are categorised in batches of 80 and merged back IN ORDER, because the
  // callers assign line ids by position. Vendor teach-in (C563) reads statements through it too.
  const readBankStatement = async (file, { onStage = null, countAsUpload = false } = {}) => {
    const ext = "." + String(file?.name || "").split(".").pop().toLowerCase();
    let parsed;
    if (ext === ".pdf") {
      const base64 = await fileToBase64(file);
      onStage?.("categorizing", 40);
      const readPdf = async (data, text) => {
        const res = await fetch(AI_PROXY_URL, {
          method:"POST", headers:getAuthHeaders(),
          body: JSON.stringify({
            profile: "parse-bank-pdf",   // model/max_tokens/system server-owned
            messages:[{role:"user",content:[
              {type:"document",source:{type:"base64",media_type:"application/pdf",data}},
              {type:"text",text}
            ]}]
          })
        });
        return aiJson(await okAIResponse(res), []);
      };
      // C571 — whole first; only a statement too long for one reply is split into pages.
      parsed = mergeParsedPieces(await readPdfStatementPieces({
        readWhole: () => readPdf(base64, "Extract all transactions from this bank statement as JSON."),
        openPages: () => openPdfPages(base64),
        readPiece: readPdf,
      }));
    } else {
      const text = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = e => resolve(e.target.result);
        reader.readAsText(file);
      });
      onStage?.("categorizing", 30);
      const pieces = [];
      // C565 — a piece whose reply runs out of room is split in half and read again, so a dense
      // statement still goes through rather than failing outright (or, before, being half-used).
      const parsePiece = async (piece, first, depth = 0) => {
        const res = await fetch(AI_PROXY_URL, {
          // x-rate-kind:upload — counted once per FILE (a spreadsheet skips classifyFile), never per piece
          method:"POST", headers: { ...getAuthHeaders(), ...(countAsUpload && first ? { "x-rate-kind": "upload" } : {}) },
          body: JSON.stringify({
            profile: "parse-bank-csv",   // model/max_tokens/system server-owned; statement text via untrusted slot
            slots: { STATEMENT: piece },
            messages:[{role:"user",content:"Parse the bank statement text in the instructions and extract all transactions."}]
          })
        });
        try { pieces.push(aiJson(await okAIResponse(res), [])); }
        catch (e) {
          const halves = isCutOff(e) && depth < 3 ? splitCsvForParse(piece, { maxChars: Math.ceil(piece.length / 2) }) : null;
          if (!halves || halves.length < 2) throw e;
          for (const h of halves) await parsePiece(h, false, depth + 1);
        }
      };
      const chunks = splitCsvForParse(text);
      for (let i = 0; i < chunks.length; i++) await parsePiece(chunks[i], i === 0);
      parsed = mergeParsedPieces(pieces);
    }
    const rawTxns = parsed.transactions;
    onStage?.("categorizing", 60);
    if (!rawTxns.length) return { ...parsed, rawTxns, categorized: [] };
    return { ...parsed, rawTxns, categorized: await categorizeBankLines(rawTxns, onStage) };
  };
  // C782 — categorising a statement's lines, on its own, so lines a CONNECTED bank sent (already dated
  // and signed — nothing to read) take the same step as a statement's.
  const categorizeBankLines = async (rawTxns, onStage = null, onLines = null) => {
    if (!(rawTxns || []).length) return [];
    onStage?.("categorizing", 70);
    let read = 0; const total = rawTxns.length;   // C814 — counted per batch that comes back, so a progress bar can move
    // C565 — batches of 80; a batch whose reply runs out of room is halved and read again, in order.
    const categorized = await readInHalves(rawTxns, async (batch) => {
      const res = await fetch(AI_PROXY_URL, {
        method:"POST", headers:getAuthHeaders(),
        // ★ C815 — a call that hangs (a laptop asleep mid-call) fails after 3 minutes instead of holding the sync forever
        ...(typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout(AI_CALL_TIMEOUT_MS) } : {}),
        body: JSON.stringify({
          profile: "categorize-bank",   // model/max_tokens/system server-owned; chart + transactions via untrusted slots
          slots: { CHART: BOOKABLE_ACCOUNTS.map(a=>`${a.code} - ${a.name} (${a.category})`).join("\n"), TRANSACTIONS: JSON.stringify(batch),
            BUSINESS: categorizerBusinessContext({ businessType: companySettings?.businessType, legalForm: companySettings?.legalForm, rules: rules || [], profile: clientProfileRef.current }) },   // C798
          messages:[{role:"user",content:`Categorize the ${batch.length} bank transactions provided in the instructions.`}]
        })
      });
      const got = aiJson(await okAIResponse(res), []);
      read = Math.min(total, read + batch.length); onLines?.(read, total);
      return got;
    });
    // C630 — the statement's lines are the record; the reply contributes only the classification.
    return mergeCategorized(rawTxns, categorized);
  };

  // C782 — `feed`: lines a connected bank sent ({ rawTxns, statedOpening, periodStart, periodEnd }), already
  // dated and signed, so they skip the reading step and take every other step a statement takes.
  const handleBankFile = async (file, account = null, { intakeId: callerIntakeId = null, accountConfirmed = false, feed = null } = {}) => {
    if (!file) return;
    if (trialLocked) { showNotification(readOnlyCopy(billingNow, "new statements can't be added"), "error"); return; }   // C781
    // C459 — the account must be a STORED one. Bank Import's picker defaults to
    // `bankAccounts[0]`, which is the reset placeholder ({ id: "default" }) until the
    // company's accounts arrive or when their read failed; a statement imported against it
    // booked its lines to Cash and then lost the statement row on a non-uuid insert.
    if (account && !isDbId(account.id)) { showNotification("Your bank accounts haven't finished loading, so this statement can't be imported yet — give it a moment and try again. Nothing was changed.", "error"); return; }
    const v = validateUpload(file, "bank");   // size + type guard (CR-34)
    if (!v.ok) { showNotification(v.error, "error"); return; }
    if (!feed && !(await guardImport(file, "bank_statement"))) return;   // misroute guard (a bank connection's lines are a statement by definition)
    // O60 Phase 2: log the ARRIVAL to the intake ledger so a bank statement (a
    // non-universal-upload path) is "accounted for" too. Marked terminal (HELD) once
    // it produces reviewable transactions; if processing throws it stays non-terminal
    // → surfaced by the completeness net (fail-safe).
    // C198·2 (a1) — when the universal drop hands the file over it ALREADY logged an
    // intake row; reuse it so one arrival is one row (a second would look like a second
    // document to the completeness net) and so (a4) advances the row the drop created.
    const bankIntakeId = callerIntakeId || ((typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()));
    if (!callerIntakeId) logIntake(bankIntakeId, file, "bank");
    // The statement belongs to a specific account — its GL is the offset for direct
    // bookings (Cr 1000 for a bank account, Cr 2200 for a credit card), not hardcoded
    // Cash. Falls back to Cash if no account was selected (legacy/no accounts).
    const offsetCode = (account && account.gl_code) || rc("cash");
    const offsetName = (account && account.gl_code && getAccountByCode(offsetCode)?.name) || rn("cash");
    const allowedTypes = ["text/csv","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","application/pdf","text/plain"];
    const allowedExts = [".csv",".xlsx",".xls",".pdf",".txt"];
    const ext = "." + file.name.split(".").pop().toLowerCase();
    if (!allowedExts.includes(ext)) { showNotification("Please upload a CSV, Excel, or PDF bank statement.", "error"); return; }
    setBankFileName(file.name);
    setBankProcessing(true);
    setBankStep("parsing");
    setBankTransactions([]);
    setBankProgress(10);
    let pipelineRan = false, pipelineRemaining = 0;   // C190 — did the auto-pipeline run, and how many lines still need a human?
    let pipelineAutoReconciled = false, pipelineAlreadyReconciled = false, pipelineBooked = 0, pipelineTotal = 0;   // C198·2 — what the owner is told at the end
    let pipelineWriteFailures = 0, pipelineAnswerable = 0;   // C713

    try {
      // C562 — the shared reader: the whole statement, parsed in pieces and categorised in batches.
      const onStage = (step, pct) => { setBankStep(step); setBankProgress(pct); };
      const { rawTxns, statedOpening, statedPeriodStart, statedPeriodEnd, categorized } = feed
        ? { rawTxns: feed.rawTxns || [], statedOpening: feed.statedOpening ?? null, statedPeriodStart: feed.periodStart || null, statedPeriodEnd: feed.periodEnd || null,
            // C789 — the bank's own label rides on each line (the categoriser's merge keeps only the statement's facts, so it is re-attached by position)
            // C798 — and everything else the bank said; its cleaned merchant name is the vendor when it has one
            categorized: (await categorizeBankLines(feed.rawTxns || [], onStage, feed.onLines || null)).map((c, i) => { const r = feed.rawTxns[i] || {}; const { merchant, counterparty, counterparty_type, website, channel, original_description, check_number, bank_hints } = r;
              return { ...c, ...(merchant ? { vendor: merchant } : {}), merchant: merchant || null, counterparty: counterparty || null, counterparty_type: counterparty_type || null, website: website || null, channel: channel || null, original_description: original_description || null, check_number: check_number || null, bank_hints: bank_hints || null,
                bank_category: r.bank_category ?? null, bank_category_confidence: r.bank_category_confidence ?? null }; }) }
        : await readBankStatement(file, { onStage });

      // Now batch-categorize all transactions with GL coding + vendor extraction
      if (rawTxns.length === 0) { markIntake(bankIntakeId, INTAKE_STATUS.HELD, { detail: "no transactions found — held for review" }); showNotification("No transactions found in file.", "error"); setBankProcessing(false); return; }
      // ★ C709 — a statement dropped on Home and auto-filed to a BANK account that reads like a
      // card statement stops here, before anything is saved or booked, and Home asks. Not when the
      // owner already answered (accountConfirmed), and not on Bank Import, where they chose.
      if (callerIntakeId && !accountConfirmed && account && account.type !== "credit_card" && looksLikeCardStatementContent(rawTxns)) {
        markIntake(bankIntakeId, INTAKE_STATUS.HELD, { detail: "looks like a credit card statement — asked which account" });
        setBankProcessing(false); setBankStep("upload");
        return { cardSuspect: true };
      }

      // Apply vendor rules to any matches
      // C651 — a transfer / card payoff / owner draw / loan line is held, not booked (after rules: a rule wins)
      const withRules = holdNotProfitAndLoss(categorized.map(t => {
        const rule = ruleForVendor(rules, t.vendor, { aliasIndex });
        if (rule) return { ...t, gl_code: rule.gl_code, gl_name: rule.gl_name, confidence: 99, needs_review: false, rule_applied: true, ...(rule.business_pct ? { business_pct: rule.business_pct } : {}) };   // C819 — a split rule splits every bill
        return t;
      }), { account });   // C653 — on a card's own statement, its payment arrives as money in
      // ★ C787 — a well-known merchant (McDonald's, Uber, Adobe…) is filed, not asked about; whether it was personal is asked after (C779)
      const withKnown = fileKnownMerchants(withRules, { resolve: (role) => { const a = getAccountByRole?.(role); return a ? { code: a.code, name: a.name } : null; }, bookFloor: AI_CONFIDENCE_AUTO_BOOK });
      // ★ C789 — then the bank's own label, where it says what kind of business spending it is (and the bank is sure)
      const withBank = fileByBankCategory(withKnown, { resolve: (role) => { const a = getAccountByRole?.(role); return a ? { code: a.code, name: a.name } : null; }, bookFloor: AI_CONFIDENCE_AUTO_BOOK });
      // ★ C801 — money coming in from a business the owner pays is a REFUND (not income); interest the bank pays is interest income
      const withMoneyIn0 = fileMoneyIn(withBank, { resolve: (role) => { const a = getAccountByRole?.(role); return a ? { code: a.code, name: a.name } : null; }, past: pastSpending(invoicesRef.current || [], contacts || []) });
      // ★ C803 — tax payments (own income tax / sales tax / payroll tax), card rewards, cash and big equipment: filed as what they are, or asked
      const withMoneyIn1 = fileSpecialLines(withMoneyIn0, specialLinesContext());
      // ★★ C812 — what this account is used for: on a mixed account a charge that could be either is asked; on a mostly
      // personal one a charge is recorded as personal unless it clearly matches the business (a rule always wins)
      const withMoneyIn = applyAccountUse(withMoneyIn1, accountUseContext(account));

      // Stable, AI-round-trip-safe line ids. A 13-digit numeric id (Date.now()+i) comes
      // back from the matching LLM as a string (or reformatted), so the strict-=== bank_txn
      // lookup failed and the matched line was NOT excluded from standalone → double-booked
      // (once as the clearing entry, once as a mis-coded bank_import entry). A short, string,
      // underscore-tagged id echoes back verbatim (never falsy id:0) and is the matching key.
      const idStamp = Date.now();
      // O83 idempotent re-upload: mark lines already booked to THIS account (content dedup)
      // so re-uploading a statement never double-books; already-booked lines default UNCHECKED.
      const dedupOffset = (account && account.gl_code) || rc("cash");
      // C818 — entries a bank line is already linked to (a QuickBooks row or a told purchase) can't be claimed twice
      let claimedEntries = null;
      if ((invoicesRef.current || []).some((i) => i && i.source === "qbo_import")) {
        try { const { data: cl } = await readAllRows(() => supabase.from("bank_statement_lines").select("journal_entry_id").eq("company_id", currentCompany.id).not("journal_entry_id", "is", null).order("id")); claimedEntries = new Set((cl || []).map((r) => String(r.journal_entry_id))); } catch { claimedEntries = null; }
      }
      const deduped = markAlreadyBooked(withMoneyIn, invoicesRef.current, { offsetCode: dedupOffset, claimed: claimedEntries });
      // C606 — each line remembers the account it was read FOR (`_accountId`), because the lines
      // outlive the screen and the screen's account picker does not.
      const withIds = deduped.map((t,i) => ({ ...t, id: `bank_${idStamp}_${i}`, checked: !t.needs_review && !t.already_booked, _accountId: account?.id ?? null }));
      // C195(5) — NO TRANSITIONAL FLASH. When the automatic pipeline is going to run, never render
      // the full parsed list first: it would appear and then vanish as the verdict replaces it
      // (raised 4× across O84). Stay in the processing state and resolve DIRECTLY into the final
      // reduced set. With no bound account (manual flow) the list is the outcome, so show it.
      const willRunPipeline = !!(account && account.id);
      if (!willRunPipeline) setBankTransactions(withIds);
      else setBankStep("handling");
      // O83 — derive the STATED (or running-balance-implied) opening balance and, when this
      // account has none yet, PROPOSE it (never silently book). If an opening already exists
      // and disagrees, raise a DISCREPANCY for the trust layer (never auto-adjust).
      try {
        const cashCode = (account && account.gl_code) || rc("cash");
        const acctName = (account && account.name) || "checking";
        const der = deriveStatementOpening({ transactions: rawTxns, statedOpening, statedPeriodStart, liability: isCardAccount(account) });
        // C835 — does the statement add up? (a connected bank's lines carry no printed balances to check)
        const tie = feed ? { checkable: false, ok: true } : statementTieOut({ transactions: rawTxns, statedOpening, statedPeriodStart, liability: isCardAccount(account) });
        const tieCopy = statementTieOutCopy(tie, { accountName: acctName });
        await noteStatementTie({ tie, tieCopy, accountCode: cashCode, accountName: acctName, fileName: file?.name || null });
        if (der.ok) {
          const obRow = (openingBalances || []).find(b => String(b.account_code) === String(cashCode) && b.posted);
          const recorded = obRow ? Number(obRow.balance) : null;
          const hasOpeningForAccount = recorded != null || openingPosted;
          const live = (invoicesRef.current || []).filter(i => i && i.status !== "voided" && i.status !== "deleted" && !i.deleted_at && i.source !== "opening_balance");
          const earliestBookedDate = live.reduce((min, i) => (min == null || String(i.date) < min ? String(i.date) : min), null);
          if (!hasOpeningForAccount && shouldProposeOpening({ hasOpeningForAccount, earliestBookedDate, periodStart: der.periodStart })) {
            setPendingOpeningProposal({ openingBalance: der.openingBalance, endingBalance: der.endingBalance, periodStart: der.periodStart, accountCode: cashCode, accountId: (account && account.id) || null, accountName: acctName, mismatch: der.mismatch, stated: der.stated, derived: der.derived, tieCopy });
            setOpeningDiscrepancyFlag(null);
          } else if (hasOpeningForAccount) {
            // Compare the statement's stated opening against GL CASH AT PERIOD START (the balance
            // the books CARRY INTO the period = cash as of the day before the first statement date),
            // NOT the recorded opening-balance ROW. The row is only the FIRST month's starting
            // position; from month 2 on, books cash at period start = opening + all prior activity,
            // so comparing to the row false-fires by exactly the prior period's net income (the O83
            // Feb finding: a $3,174.33 phantom = January's net income). Same canonical glAccountBalance
            // source the reconcile fix uses. dayBefore(periodStart) excludes the period's own activity.
            const glCashAtPeriodStart = cashCarriedIntoPeriod(invoicesRef.current, [cashCode], der.periodStart);   // C627 — incl. an opening entry dated that day
            const disc = openingDiscrepancy({ statedOpening: der.openingBalance, recordedOpening: glCashAtPeriodStart });
            if (disc.mismatch) {
              setOpeningDiscrepancyFlag({ ...disc, periodStart: der.periodStart, accountCode: cashCode, accountName: acctName });
              // ★★ AND PERSIST IT. Until now this finding lived in React state alone, so a
              // reload or a navigation lost it — the O97 in-memory class, on a note that says
              // the client's STARTING POSITION may be wrong. It is inserted imperatively
              // because no pure re-run over the ledger can re-detect it: the statement's
              // stated opening is not IN the ledger. `IMPERATIVE_ANOMALY_TYPES` is what stops
              // the next scan resolving it a second later.
              try {
                const note = openingDiscrepancyAnomaly({
                  companyId: currentCompany?.id, accountCode: cashCode, accountName: acctName,
                  periodStart: der.periodStart, stated: disc.statedOpening, recorded: disc.recordedOpening, diff: disc.diff,
                });
                // ★ THE PARTIAL UNIQUE INDEX ON (company_id, fingerprint) WHERE status='open'
                // IS THE DEDUPE. Re-uploading the same statement must not stack notes, and
                // `ignoreDuplicates` means a second upload is a no-op rather than an error.
                if (note) await supabase.from("anomalies").upsert(note, { onConflict: "company_id,fingerprint", ignoreDuplicates: true });
              } catch (e) { console.warn("[opening] note not persisted:", e?.message || e); }
              logAudit("opening_balance_discrepancy", `Statement opening ${fmtSignedMoney(disc.statedOpening)} disagrees with recorded ${fmtSignedMoney(disc.recordedOpening)} for ${acctName} (off by ${fmtSignedMoney(disc.diff)})`, null, { accountCode: cashCode, diff: disc.diff });
              try { createNotification?.({ type: "reconciliation", title: "Opening balance doesn't match your statement", description: `Your books show a different starting balance than this statement for ${acctName}.`, link_view: "review" }); } catch {}
            }
          }
        }
      } catch (e) { console.warn("[opening proposal] skipped:", e?.message || e); }
      // C185 — PERSIST the statement + lines (additive; review flow above is unchanged). Stamp the
      // durable statement/line ids onto the in-memory rows so booking can advance their status.
      try {
        const { statementId, lineIds, priorSameHashIds, priorSameHashRows } = await persistBankStatement({ account, file, rawTxns, lines: withIds, statedOpening, statedPeriodStart, statedPeriodEnd });
        if (statementId) {
          const stampedLines = withIds.map((t, i) => ({ ...t, _stmtId: statementId, _stmtLineId: lineIds[i] || t._stmtLineId }));
          if (!willRunPipeline) setBankTransactions(stampedLines);   // C195(5) — the pipeline path sets the FINAL set only
          // C186 — AUTOMATIC PIPELINE: when the statement is bound to an account, run the clean-path
          // pipeline (book confident lines → match/clear → reconcile; exceptions to the CPA Review
          // queue). The Bank Import review screen is then reduced to only the lines needing a human.
          // With NO bound account the manual flow is unchanged (drop-zone stash → next commit).
          if (account && account.id && lineIds.length) {
            try {
              const remaining = await runStatementPipeline(statementId, account, stampedLines);
              const rem = Array.isArray(remaining) ? remaining : [];
              setBankTransactions(rem);
              pipelineRan = true; pipelineRemaining = rem.length;   // C190 — keep the review screen up if lines remain
              pipelineTotal = stampedLines.length; pipelineBooked = stampedLines.length - rem.length;   // C198·2 — the owner sentence
              pipelineWriteFailures = Number(remaining && remaining.writeFailures) || 0;   // C713
              pipelineAnswerable = Number(remaining && remaining.answerable) || 0;
            } catch (e) { console.warn("[pipeline] run skipped:", e?.message || e); }
          }
          // C193 — AFTER the run, retire prior same-content uploads for this account so their
          // already-resolved lines stop surfacing as zombie exception cards. Runs whether or not
          // the pipeline executed (an unbound-account upload still supersedes its own earlier copy).
          try {
            // C198·1 (j) — a re-upload onto a NON-COMPLETE prior may not silently no-op.
            // For each prior, planStatementReupload decides: 'complete' → supersede
            // exactly as C193 always did (unchanged); anything else → RE-EVALUATE it
            // against the CURRENT ledger first, so work finished since the last upload
            // is recognized instead of the stale 'attention' surviving to lie to Review.
            for (const prior of (priorSameHashRows || [])) {
              try {
                const { data: pls } = await supabase.from("bank_statement_lines")
                  .select("status").eq("company_id", currentCompany.id).eq("statement_id", prior.id);
                const plan = planStatementReupload({ existing: prior, lineStatuses: (pls || []).map(l => l.status) });
                if (plan.reevaluate) await reevaluateStatement(prior.id, { account });
              } catch (e) { console.warn("[bank_statements] prior re-evaluate skipped:", e?.message || e); }
            }
            await supersedePriorStatements(priorSameHashIds, statementId);
            if ((priorSameHashIds || []).length) await loadStatementExceptions(currentCompany.id);
          } catch (e) { console.warn("[bank_statements] supersede skipped:", e?.message || e); }
          // C198·1 (j) — and the row that now OWNS the story gets the same treatment:
          // re-derive its status from the ledger, and when every line is already in the
          // books, OFFER the reconciliation instead of demanding the file a third time.
          try {
            const after = await settleStatementAftermath(statementId, { account, intakeId: bankIntakeId });
            if (after.reconciled) pipelineAutoReconciled = true;
            if (after.alreadyReconciled) pipelineAlreadyReconciled = true;
          } catch (e) { console.warn("[bank_statements] re-evaluate skipped:", e?.message || e); }
        }
      } catch (e) { console.warn("[bank_statements] persist call skipped:", e?.message || e); }
      setBankProgress(100);
      // C198·2 (a4) — only mark HELD when something still needs a human; a fully-settled
      // statement was advanced to RECORDED by settleStatementAftermath above.
      if (!(pipelineRan && pipelineRemaining === 0)) markIntake(bankIntakeId, INTAKE_STATUS.HELD, { detail: `bank statement parsed — ${withIds.length} line(s) in Bank Import review` });
      // C198·2 (a1) — the OWNER hears what happened to their money, not how many rows a
      // review table holds. The reviewer keeps the workbench count they actually use.
      // ★ C713 — ONE notification survives, so the last word must be the TRUE one: an owner hears the
      // outcome AND any saves that failed; a reviewer keeps the pipeline's own sentence (already
      // shown); a bound statement whose save or run failed is never "N imported ✓".
      if (!pipelineRan && account && account.id) {
        showNotification("We read your statement but couldn't finish adding it to your books — it's saved, so nothing is lost. Try dropping it again in a minute.", "error");
      } else if (pipelineRan) {
        showNotification(dropZoneOutcomeCopy({ total: pipelineTotal, booked: pipelineBooked, exceptions: pipelineRemaining, reconciled: pipelineAutoReconciled, alreadyReconciled: pipelineAlreadyReconciled, hasAccountant: false, answerable: pipelineAnswerable }) + writeFailureSentence(pipelineWriteFailures), pipelineWriteFailures ? "info" : undefined);   // C713
      } else {
        // C198·3b — count what actually happened: a re-upload whose every line was
        // already booked imported nothing, and must not claim otherwise.
        showNotification(bankImportToastCopy({
          total: withMoneyIn.length,
          alreadyBooked: withMoneyIn.filter(t => t.already_booked).length,
          needReview: withMoneyIn.filter(t => t.needs_review && !t.already_booked).length,
        }));
      }
      // The review screen derives each line's booking fate SYNCHRONOUSLY (BankView's deterministic
      // bankPreview useMemo) — no async preview call needed; the booking re-derives the same matches.
    } catch(e) {
      markIntake(bankIntakeId, INTAKE_STATUS.FAILED, { detail: `bank parse error: ${e?.message || e}` });   // non-terminal → surfaced
      showNotification(statementReadFailureCopy(e) || "Failed to process bank statement. Please try again.", "error");   // C571
      console.error(e);
    }
    setBankProcessing(false);
    // C190 — do NOT unconditionally tear the review screen down. When the pipeline handed back
    // remaining lines (dead-zone/low-confidence exceptions needing a human), KEEP the review step
    // so the reduced table renders them (same table, suggested GL + Clears-A/P badge). Only reset
    // to the upload state when nothing remains (all handled) or the manual flow (no pipeline).
    setBankStep(pipelineRan && pipelineRemaining > 0 ? "review" : null);
    // C198·2b — hand the OUTCOME back to the caller. The universal drop stamped its queue
    // tile 'done' before this function had done anything (live: "Done" beside the old stash
    // sentence while the pipeline was still booking), because there was nothing to wait for
    // and nothing to write back. Now there is. undefined = the pipeline didn't run (manual
    // flow and every early return are unchanged).
    if (!pipelineRan) return undefined;
    return { ran: true, total: pipelineTotal, booked: pipelineBooked, exceptions: pipelineRemaining, reconciled: pipelineAutoReconciled, alreadyReconciled: pipelineAlreadyReconciled };
  };

  // ═══ ★ C782 — BANK AND CARD CONNECTIONS (Plaid, read-only) ═══════════════════════════════════════
  // The server (supabase/functions/bank-feed) holds the provider's token and pulls new POSTED lines into
  // bank_feed_lines; here they are grouped per company account and handed to handleBankFile exactly as a
  // statement would be (lib/bankFeed.js). Hidden until the function answers (secrets set, deployed).
  const BANK_FEED_URL = AI_PROXY_URL.replace(/\/ai-proxy$/, "/bank-feed");
  const [bankFeedBusy, setBankFeedBusy] = useState(false);   // false, or what is running: "sync" | "connect" | "reconnect" | "disconnect" — each button names only its own work
  const bankFeedSyncingRef = useRef(false);
  // ★ C810 — what a sync is doing, for the progress on Home (syncProgressView). null = nothing running or to say.
  const [bankSyncProgress, setBankSyncProgress] = useState(null);
  const firstPullRef = useRef(null);   // the running first-pull watcher (a token); null stops it
  const bankReceivedRef = useRef(0);   // every transaction any sync has brought in this visit (the watcher reads its growth)
  const callBankFeed = async (action, extra = {}) => {
    if (!currentCompany?.id) return { error: "no_company" };
    try {
      const res = await fetch(BANK_FEED_URL, { method: "POST", headers: getAuthHeaders(), body: JSON.stringify({ action, companyId: currentCompany.id, ...extra }) });
      if (res.status === 404) { setBankFeedConfigured(false); return { error: "not_configured" }; }
      const j = await res.json().catch(() => ({}));
      if (j && j.error === "not_configured") { setBankFeedConfigured(false); return j; }
      if (res.ok || res.status === 403) setBankFeedConfigured(true);
      if (!res.ok) return { error: (j && j.error) || "failed", message: j && j.message };
      return j || {};
    } catch (e) {
      console.warn("[bank-feed] call failed:", action, e?.message || e);
      return { error: "network", message: "Couldn't reach the bank connection service — please try again." };
    }
  };
  // ★★ C841 — THE LINES' STATE IS RE-READ AFTER THEY ARE TAKEN INTO THE BOOKS. The sync read them as "new" (waiting) and
  // then booked them, and the screen kept the "new" copy: every line of the sync counted once in the books and again as
  // still waiting, so a card that matched its bank to the cent read "Your books differ from the bank by $1,419.02" (the
  // 15 lines of that sync) until a reload. Each read is for the company asked about, and a later company switch wins.
  const refreshBankFeedLines = async (cid = currentCompany?.id) => {
    if (!cid) return;
    const { data: fl, error: flErr } = await supabase.from("bank_feed_lines").select("connection_id, feed_account_id, amount, status, date").eq("company_id", cid).in("status", ["handed", "new"]).limit(10000);
    if (!flErr && stillOn(cid)) setBankFeedLineRows(fl || []);
  };
  const loadBankConnections = async (cid = currentCompany?.id) => {
    if (!cid) return [];
    try {
      const { data, error } = await supabase.from("bank_connections").select("id, institution_name, status, accounts, last_synced_at, last_error, created_at").eq("company_id", cid).neq("status", "disconnected").order("created_at");
      if (error) { setBankConnectionsLoaded(true); return bankConnections; }   // table may not exist yet (migration 104) — keep what we have
      setBankConnections(data || []);
      setBankConnectionsLoaded(true);
      await refreshBankFeedLines(cid);   // C784 — what came in, so Settings can say "72 received · 54 waiting for a look"
      return data || [];
    } catch (e) { console.warn("[bank-feed] connections not loaded:", e?.message || e); setBankConnectionsLoaded(true); return bankConnections; }
  };
  useEffect(() => { setBankConnectionsLoaded(false); setBankConnections([]); setBankFeedConfigured(null); setBankFeedLineRows([]); if (currentCompany?.id) loadBankConnections(currentCompany.id); }, [currentCompany?.id]); // eslint-disable-line
  const checkBankFeed = async () => { if (bankFeedConfigured === null) { const r = await callBankFeed("status"); if (r && Number(r.maxDays) > 0) setBankFeedMaxDays(Number(r.maxDays)); } };

  // Each of the connection's bank accounts feeds one of the company's: one already set up with the same
  // last four digits, or a new one. The choice is saved on the connection.
  const linkFeedAccounts = async (conn) => {
    const inst = conn.institution_name || "";
    const created = [];
    const accounts = [];
    for (const a of conn.accounts || []) {
      if (!a.kind || a.bank_account_id) { accounts.push(a); continue; }
      let acct = matchBankAccount(a, [...(bankAccountsRef.current || []), ...created]);
      if (!acct) { acct = await createBankAccountInline({ name: feedAccountName(a, inst), type: a.kind, institution: inst, last4: a.mask || "" }); if (acct) created.push(acct); }
      accounts.push(acct ? { ...a, bank_account_id: String(acct.id) } : a);
    }
    const r = await checkedRowUpdate({ supabase, table: "bank_connections", id: conn.id, companyId: currentCompany.id, patch: { accounts, updated_at: new Date().toISOString() }, label: "bank_connection_accounts" });
    if (!r?.ok) showNotification("Your bank is connected, but we couldn't save which accounts it feeds — open Settings and try Sync now.", "error");
    return { conn: { ...conn, accounts }, created };
  };

  // Hand the waiting lines over: one batch per company account, through the statement path.
  const handBankFeedLines = async (conns, extraAccounts = [], onProgress = null) => {
    const FEED_COLS = "id, connection_id, feed_account_id, feed_txn_id, date, description, merchant, amount, status, category_detailed, category_confidence";
    let { data: lines, error } = await supabase.from("bank_feed_lines").select(`${FEED_COLS}, hints`).eq("company_id", currentCompany.id).eq("status", "new").order("date").limit(2000);   // C798 — what else the bank said
    if (error) ({ data: lines, error } = await supabase.from("bank_feed_lines").select(FEED_COLS).eq("company_id", currentCompany.id).eq("status", "new").order("date").limit(2000));   // before migration 106
    if (error) { console.warn("[bank-feed] lines not read:", error.message); return { handed: 0, failed: true }; }
    if (!(lines || []).length) return { handed: 0 };
    const { groups, skipIds } = feedGroups({ lines, connections: conns, cutoffDate });
    if (skipIds.length) await checkedIdsUpdate({ supabase, table: "bank_feed_lines", ids: skipIds, companyId: currentCompany.id, patch: { status: "skipped" }, label: "bank_feed_skip_pre_cutoff" });
    let handed = 0;
    const openingGiven = [];
    const totalLines = groups.reduce((n, g) => n + g.lines.length, 0);
    for (const g of groups) {
      onProgress?.(handed, totalLines, "read");
      const account = [...(bankAccountsRef.current || []), ...extraAccounts].find((b) => String(b.id) === g.bankAccountId);
      if (!account) continue;
      // the first piece proposes this account's starting balance — only when it has none yet (from ALL its lines)
      const hasOpening = openingPosted || (openingBalances || []).some((b) => String(b.account_code) === String(account.gl_code) && b.posted);
      const groupOpening = hasOpening ? null : feedOpening(g);
      // ★★ C815 — in pieces of ~40, each taken in and marked before the next; a piece that fails stops this account
      // (the rest wait, in order, for the next try) instead of throwing away everything read so far
      let first = true;
      for (const piece of feedPieces(g.lines)) {
        const sub = { ...g, lines: piece };
        const rawTxns = feedRawTxns(piece);
        const file = new File([feedCsv(rawTxns)], feedFileName(sub), { type: "text/csv" });
        const base = handed, size = piece.length;   // C814 — progress while this piece is read, then "adding"
        const onLines = (d) => onProgress?.(base + d, totalLines, d >= size ? "book" : "read");
        const r = await handleBankFile(file, account, { accountConfirmed: true, feed: { rawTxns, statedOpening: first ? groupOpening : null, periodStart: piece[0].date, periodEnd: piece[piece.length - 1].date, onLines } });
        if (!(r && r.ran)) break;   // not taken in (locked, refused, failed) — this and the later pieces stay 'new' for next time
        const w = await checkedIdsUpdate({ supabase, table: "bank_feed_lines", ids: piece.map((l) => l.id), companyId: currentCompany.id, patch: { status: "handed", handed_at: new Date().toISOString() }, label: "bank_feed_handed" });
        if (!w?.ok) break;   // not marked: stop, so the next try doesn't take a later piece in ahead of this one
        handed += piece.length;
        if (first && !g.feedAccount.opening_given) openingGiven.push(`${g.connectionId}|${g.feedAccount.feed_account_id}`);
        first = false;
        onProgress?.(handed, totalLines, "read");
      }
    }
    onProgress?.(handed, totalLines, "book");
    if (handed || skipIds.length) await refreshBankFeedLines(currentCompany.id);   // C841 — what was just booked is no longer "waiting"
    for (const c of conns || []) {
      if (!(c.accounts || []).some((a) => openingGiven.includes(`${c.id}|${a.feed_account_id}`))) continue;
      const accounts = c.accounts.map((a) => (openingGiven.includes(`${c.id}|${a.feed_account_id}`) ? { ...a, opening_given: true } : a));
      await checkedRowUpdate({ supabase, table: "bank_connections", id: c.id, companyId: currentCompany.id, patch: { accounts, updated_at: new Date().toISOString() }, label: "bank_connection_opening_given" });
    }
    return { handed };
  };

  // ★★ C797 — MONEY MOVING BETWEEN THE OWNER'S OWN ACCOUNTS IS RECORDED, NOT ASKED ABOUT (operator: "recognize card
  // payments automatically — as much should be automated as possible"). The waiting bank lines that are a card payoff,
  // a transfer between two accounts, or an owner draw/contribution (their words, the bank's label, or — both accounts
  // connected — the matching line on the other side) are recorded through the same builders and the same link-don't-
  // double rule the team's answer uses (HeldLinePanel, C655/C659): a move that shows on both statements is ONE entry,
  // linked from each. A line whose other account can't be told (two cards, no card set up) or a loan payment (the
  // interest needs a person) stays a question. Read fresh from the database; audited; nothing silent.
  const settlingMovesRef = useRef(false);
  const settleMoneyMoves = async () => {
    if (settlingMovesRef.current || !currentCompany?.id || isViewer || trialLocked) return 0;
    settlingMovesRef.current = true;
    try {
      // C798 — and the lines already BOOKED as spending or income that were really one of these (fixed in place below)
      const LINE_COLS = "id, statement_id, line_date, description, vendor, amount, bank_category, status, journal_entry_id";
      let { data: rows, error } = await supabase.from("bank_statement_lines").select(`${LINE_COLS}, bank_hints`).eq("company_id", currentCompany.id).in("status", ["excepted", "booked"]).limit(4000);   // C798
      if (error) ({ data: rows, error } = await supabase.from("bank_statement_lines").select(LINE_COLS).eq("company_id", currentCompany.id).in("status", ["excepted", "booked"]).limit(4000));   // before migration 106
      if (error || !(rows || []).length) return 0;
      const { data: st } = await supabase.from("bank_statements").select("id, bank_account_id").eq("company_id", currentCompany.id).in("id", [...new Set(rows.map((r) => String(r.statement_id)))]);
      const acctOf = new Map((st || []).map((x) => [String(x.id), x.bank_account_id]));
      const accounts = bankAccountsRef.current || bankAccounts || [];
      const byId = new Map(accounts.map((b) => [String(b.id), b]));
      const lines = rows.map((r) => {
        const account = byId.get(String(acctOf.get(String(r.statement_id)) ?? "")) || null;
        const moneyIn = Number(r.amount) > 0, isCard = isCardAccount(account);
        // a booked line counts only when its entry is a plain two-line spending/income entry (what a bank line books as)
        const entryRow = r.status === "booked" && r.journal_entry_id ? (invoicesRef.current || []).find((i) => i && String(i.db_entry_id) === String(r.journal_entry_id) && !String(i.id).includes("_")) : null;
        const fixable = !!entryRow && (glIsExpense(String(entryRow.gl_code)) || glIsRevenue(String(entryRow.gl_code))) && !isSettlementEntry(entryRow) && !isCancelledOrCancelling(entryRow)
          && entryRow.status !== "voided" && !entryRow.deleted_at && !signedPeriodForDate(entryRow.date, signoffs, { source: entryRow.source });
        if (r.status === "booked" && !fixable) return null;
        return { row: r, account, entryRow, booked: r.status === "booked", lineId: r.id, accountId: account ? account.id : null, isCard, moneyIn, amount: Math.abs(Number(r.amount) || 0), date: r.line_date,
          kind: account ? notProfitAndLossKind({ description: r.description, vendor: r.vendor, money_in: moneyIn, bank_category: r.bank_category, counterparty_type: r.bank_hints && r.bank_hints.counterparty_type }, { cardAccount: isCard }) : null };
      }).filter((l) => l && l.account);
      const moves = planMoneyMoves(lines);
      if (!moves.length) return 0;
      const made = [];      // entries recorded in THIS run — the other side of a move links to them, never books again
      const claimed = [];   // { jeId, accountId } linked in this run
      let recorded = 0, matched = 0;
      const fixedJe = new Map();   // C798 — booked line id → the entry it was fixed into
      for (const m of moves) {
        const l = lines.find((x) => String(x.lineId) === String(m.lineId));
        if (!l) continue;
        const plan = planHeldLine({ kind: m.kind, moneyIn: l.moneyIn, amount: l.amount, date: l.date, description: l.row.description || l.row.vendor, lineAccount: l.account,
          bankAccounts: accounts, chart: CHART_OF_ACCOUNTS, getAccountByRole, legalForm: companySettings?.legalForm || "", otherAccountId: m.otherAccountId });
        const sl = { statementId: l.row.statement_id, lineId: l.row.id, accountId: l.account.id, accountCode: l.account.gl_code, reload: false };
        // ★★ C798 — ALREADY BOOKED AS SPENDING OR INCOME (operator: "yes have it fix those automatically too"). The
        // entry keeps its bank side; its spending/income line moves to where the money really went (the card, the other
        // account, Owner's Draw). If BOTH sides of one move were booked, the second is removed and its line linked to the
        // first — one move, one entry. A signed month, a correction or a split entry is left alone (filtered above).
        if (l.booked) {
          const partnerJe = m.pairWith != null ? fixedJe.get(String(m.pairWith)) : null;
          if (partnerJe) {
            const r = await removeEntry(l.entryRow, true);
            if (!r || !r.ok) continue;
            await settleStatementLine({ ...sl, jeId: partnerJe });
            logAudit("money_move_duplicate_removed", `Removed ${l.entryRow.vendor || "an entry"} ${fmtMoney(l.amount)} — it was the other side of a move between your accounts, already recorded`, null, { entry_id: String(l.row.journal_entry_id), kept: String(partnerJe) });
            matched += 1;
            continue;
          }
          const target = plan.account && plan.account.code ? { code: String(plan.account.code), name: plan.account.name } : plan.other ? { code: String(plan.other.gl_code), name: plan.other.name } : null;
          if (!target || plan.noEntry) continue;
          if (plan.account?.create && (await addCustomAccount({ code: plan.account.code, name: plan.account.name, category: /^3/.test(plan.account.code) ? "Equity" : "Liabilities" })) === false) continue;
          const okRecode = await persistRecode([l.entryRow], target.code, target.name);
          if (!okRecode) continue;
          const jeFixed = String(l.row.journal_entry_id);
          fixedJe.set(String(l.lineId), jeFixed);
          const dr = plan.entry ? plan.entry.lines.find((x) => x.debit > 0) : null, cr = plan.entry ? plan.entry.lines.find((x) => x.credit > 0) : null;
          if (dr && cr) made.push({ jeId: jeFixed, dr: String(dr.code), cr: String(cr.code), amount: plan.entry.totalDebit, date: plan.entry.date });
          claimed.push({ jeId: jeFixed, accountId: l.account.id });
          logAudit("money_move_reclassified", `${l.entryRow.vendor || "An entry"} ${fmtMoney(l.amount)} was booked as ${l.entryRow.gl_name || "spending"} — it's ${m.kind === "card" ? "a credit card payment" : m.kind === "owner" ? "money paid to or from the owner" : "money moved between your accounts"}, now recorded against ${target.name}`, null, { entry_id: jeFixed, from: String(l.entryRow.gl_code), to: target.code, kind: m.kind });
          recorded += 1;
          continue;
        }
        if (plan.noEntry) { await settleStatementLine({ ...sl, noEntry: true }); matched += 1; continue; }
        if (!plan.entry) continue;   // the other account can't be told, or a loan's interest is needed: a question it stays
        if (plan.account?.create && (await addCustomAccount({ code: plan.account.code, name: plan.account.name, category: /^3/.test(plan.account.code) ? "Equity" : "Liabilities" })) === false) continue;
        const kindOf = plan.entry.meta.kind, twoSided = kindOf === "transfer" || kindOf === "card_payment";
        const madeRows = made.map((x) => ({ id: x.jeId, db_entry_id: x.jeId, gl_code: x.dr, secondary_gl_code: x.cr, debit_credit: "debit", amount: x.amount, date: x.date }));
        const candidates = findExistingMoves([...madeRows, ...(invoicesRef.current || invoices || [])], plan.entry);
        let existing = null;
        if (candidates.length) {
          try {
            const { data: linked, error: le } = await supabase.from("bank_statement_lines").select("statement_id, journal_entry_id").eq("company_id", currentCompany.id).in("journal_entry_id", candidates);
            if (le) throw le;
            const sIds = [...new Set((linked || []).map((x) => String(x.statement_id)))];
            const { data: s2 } = sIds.length ? await supabase.from("bank_statements").select("id, bank_account_id").eq("company_id", currentCompany.id).in("id", sIds) : { data: [] };
            const a2 = new Map((s2 || []).map((x) => [String(x.id), x.bank_account_id]));
            const claims = [...(linked || []).map((x) => ({ jeId: String(x.journal_entry_id), accountId: a2.get(String(x.statement_id)) ?? null })), ...claimed];
            existing = pickUnclaimed(candidates, claims, { lineAccountId: l.account.id, twoSided });
          } catch (e) { console.warn("[money moves] couldn't read which entries are linked — leaving the line for a person:", e?.message || e); continue; }
        }
        const jeId = existing || await persistMultiLineEntry(plan.entry, { background: true });
        if (!jeId) continue;
        const dr = plan.entry.lines.find((x) => x.debit > 0), cr = plan.entry.lines.find((x) => x.credit > 0);
        if (!existing) { made.push({ jeId: String(jeId), dr: String(dr.code), cr: String(cr.code), amount: plan.entry.totalDebit, date: plan.entry.date }); recorded += 1; } else matched += 1;
        claimed.push({ jeId: String(jeId), accountId: l.account.id });
        await settleStatementLine({ ...sl, jeId });
        logAudit(existing ? "money_move_matched" : "money_move_recorded",
          existing ? `Matched a bank line (${l.row.description || l.row.vendor} ${fmtMoney(l.amount)}) to the same move already recorded from the other account` : `${heldLineOutcome(plan.entry, kindOf, fmtMoney, plan)} (recognized automatically from the bank line "${l.row.description || l.row.vendor}")`,
          null, { kind: kindOf, entry_id: String(jeId), line_id: String(l.row.id), paired: !!m.otherAccountId });
      }
      if (recorded || matched) {
        if (recorded) await loadAllData();
        await loadStatementExceptions(currentCompany.id);
      }
      return recorded + matched;
    } finally { settlingMovesRef.current = false; }
  };
  // ★★ C801 — DEPOSITS ALREADY BOOKED AS INCOME THAT WERE REFUNDS (or bank interest) — fixed in place, like C798's money
  // moves. A booked money-in bank line whose entry is a plain two-line INCOME entry is read again by the same rule new
  // lines get (`fileMoneyIn`): a refund moves to the spending it came back from; bank interest moves to Interest Income.
  // A refund whose spending can't be told is left as it is (nothing guessed). Signed months, corrections and
  // settlements are left alone. Audited.
  // ★ C803 — what the special-line rules need to know about this company (specialLines.js): its legal form, the sales
  // and payroll taxes its books show as owed, and whether it runs payroll at all.
  const specialLinesContext = () => {
    const all = invoicesRef.current || invoices || [];
    const bal = (role) => { const c = getAccountByRole?.(role)?.code; return c ? glAccountBalance(String(c), all) : 0; };
    const payrollTaxOwed = bal("payroll_taxes_payable");
    const wages = getAccountByRole?.("salaries_wages")?.code;
    const hasPayroll = payrollTaxOwed > 0.5 || (payrollImports || []).length > 0
      || (!!wages && all.some((i) => i && String(i.gl_code) === String(wages) && i.status !== "voided" && !i.deleted_at));
    return { resolve: (role) => { const a = getAccountByRole?.(role); return a ? { code: a.code, name: a.name } : null; },
      legalForm: companySettings?.legalForm || "", salesTaxOwed: bal("sales_tax_payable"), payrollTaxOwed, hasPayroll };
  };
  // ★ C803 — ENTRIES ALREADY BOOKED AS PLAIN SPENDING/INCOME THAT WERE A TAX PAYMENT OR CARD REWARDS, fixed in place (the
  // same rule new lines get; only the ones it can FILE — an IRS payment that needs asking, cash and equipment are left).
  // Signed months, corrections and settlements are left alone. Audited.
  // ★★ C804 — A PLATFORM'S FEES, ADDED BACK (lib/platformPayouts.js; the Taxes screen asks). One entry per platform per
  // year — fees up, income up by the same amount — from the platform's own figure; entering it again REPLACES the
  // earlier one (removed first: if the new one then fails, the books are back to the deposits alone — never doubled).
  const recordPayoutFees = async ({ key, year, gross = null, reportFees = null } = {}) => {
    if (!currentCompany?.id || isViewer || trialLocked) return { ok: false };
    const platform = FEE_PLATFORMS.find((x) => x.key === key);
    const p = platformDeposits(invoicesRef.current || invoices || [], year).find((x) => x.key === key);
    if (!platform || !p) return { ok: false, why: "no_figure" };
    const calc = payoutFees({ deposited: p.total, gross, reportFees });
    if (!calc.ok) return calc;
    const fee = getAccountByRole?.("merchant_processing_fees") || getAccountByRole?.("bank_service_charges");
    const clearing = getAccountByRole?.("other_current_assets");
    const revenue = getAccountByCode?.(p.revenueCode) || (p.revenueCode ? { code: p.revenueCode, name: p.revenueName } : null);
    if (!fee || !clearing || !revenue) return { ok: false, why: "accounts" };
    const entry = buildPayoutFeesEntry({ platform, year, fees: calc.fees, date: payoutFeesDate(year, p.last, todayLocal()), deposited: p.total,
      feeAccount: { code: fee.code, name: fee.name }, revenueAccount: { code: revenue.code, name: revenue.name }, clearingAccount: { code: clearing.code, name: clearing.name } });
    if (!entry) return { ok: false, why: "accounts" };
    if (p.existing && p.existing.row) {
      const r = await removeEntry(p.existing.row, true);
      if (!r || !r.ok) return { ok: false, why: "replace" };
    }
    const jeId = await persistMultiLineEntry(entry);
    if (!jeId) return { ok: false, why: "save" };
    logAudit("payout_fees_added", `${platform.name} ${year}: added ${fmtMoney(calc.fees)} of fees the platform kept (sales ${fmtMoney(calc.gross)}, deposited ${fmtMoney(p.total)})${p.existing ? ` — replacing ${fmtMoney(p.existing.fees)}` : ""}`, null,
      { entry_id: String(jeId), platform: key, year, fees: calc.fees, deposited: p.total, from: reportFees != null ? "report" : "typed" });
    try { await loadAllData(); } catch {}
    showNotification(PAYOUT_COPY.done(platform.name, calc.fees));
    return { ok: true, fees: calc.fees };
  };
  const fixingSpecialRef = useRef(false);
  const fixSpecialLinesBooked = async () => {
    if (fixingSpecialRef.current || !currentCompany?.id || isViewer || trialLocked) return 0;
    fixingSpecialRef.current = true;
    try {
      const { data: rows, error } = await supabase.from("bank_statement_lines").select("id, description, vendor, amount, bank_category, journal_entry_id")
        .eq("company_id", currentCompany.id).eq("status", "booked").not("journal_entry_id", "is", null).limit(4000);
      if (error || !(rows || []).length) return 0;
      const all = invoicesRef.current || invoices || [];
      const ctx = specialLinesContext();
      const candidates = [];
      for (const r of rows) {
        const entryRow = all.find((i) => i && String(i.db_entry_id) === String(r.journal_entry_id) && !String(i.id).includes("_"));
        if (!entryRow || !(glIsExpense(String(entryRow.gl_code)) || glIsRevenue(String(entryRow.gl_code)))) continue;
        if (isSettlementEntry(entryRow) || isCancelledOrCancelling(entryRow) || entryRow.status === "voided" || entryRow.deleted_at || signedPeriodForDate(entryRow.date, signoffs, { source: entryRow.source })) continue;
        candidates.push({ r, entryRow, line: { vendor: entryRow.vendor || r.vendor, description: r.description, amount: Number(r.amount), money_in: Number(r.amount) > 0, bank_category: r.bank_category, gl_code: entryRow.gl_code, gl_name: entryRow.gl_name, confidence: 0 } });
      }
      // oldest first: each payment filed against the tax owed lowers what the next one can be filed against
      candidates.sort((a, b) => String(a.entryRow.date || "").localeCompare(String(b.entryRow.date || "")));
      const results = fileSpecialLines(candidates.map((c) => c.line), ctx);
      let fixed = 0;
      for (let k = 0; k < candidates.length; k++) {
        const { r, entryRow } = candidates[k], res = results[k];
        if (!res || !res.special || res.needs_review || !res.gl_code || String(res.gl_code) === String(entryRow.gl_code)) continue;
        const ok = await persistRecode([entryRow], String(res.gl_code), res.gl_name);
        if (!ok) continue;
        fixed += 1;
        logAudit("special_line_reclassified", `${entryRow.vendor || "An entry"} ${fmtMoney(Math.abs(Number(r.amount)))} was booked as ${entryRow.gl_name || "spending"} — ${res.reasoning} Now recorded against ${res.gl_name}.`,
          null, { entry_id: String(r.journal_entry_id), from: String(entryRow.gl_code), to: String(res.gl_code), kind: res.special });
      }
      if (fixed) await loadAllData();
      return fixed;
    } finally { fixingSpecialRef.current = false; }
  };
  const fixingMoneyInRef = useRef(false);
  const fixMoneyInBookedAsIncome = async () => {
    if (fixingMoneyInRef.current || !currentCompany?.id || isViewer || trialLocked) return 0;
    fixingMoneyInRef.current = true;
    try {
      const { data: rows, error } = await supabase.from("bank_statement_lines").select("id, description, vendor, amount, bank_category, journal_entry_id")
        .eq("company_id", currentCompany.id).eq("status", "booked").gt("amount", 0).not("journal_entry_id", "is", null).limit(4000);
      if (error || !(rows || []).length) return 0;
      const all = invoicesRef.current || invoices || [];
      const past = pastSpending(all, contacts || []);
      const resolve = (role) => { const a = getAccountByRole?.(role); return a ? { code: a.code, name: a.name } : null; };
      const interestCode = getAccountByRole?.("interest_income")?.code || null;
      let fixed = 0;
      for (const r of rows) {
        const entryRow = all.find((i) => i && String(i.db_entry_id) === String(r.journal_entry_id) && !String(i.id).includes("_"));
        if (!entryRow || !glIsRevenue(String(entryRow.gl_code)) || (interestCode && String(entryRow.gl_code) === String(interestCode))) continue;
        if (isSettlementEntry(entryRow) || isCancelledOrCancelling(entryRow) || entryRow.status === "voided" || entryRow.deleted_at || signedPeriodForDate(entryRow.date, signoffs, { source: entryRow.source })) continue;
        const [res] = fileMoneyIn([{ vendor: entryRow.vendor || r.vendor, description: r.description, amount: Number(r.amount), money_in: true, bank_category: r.bank_category, gl_code: entryRow.gl_code, gl_name: entryRow.gl_name, confidence: 0 }], { resolve, past });
        if (!res || !(res.refund || res.interest_income) || res.needs_review || !res.gl_code || String(res.gl_code) === String(entryRow.gl_code)) continue;
        const ok = await persistRecode([entryRow], String(res.gl_code), res.gl_name);
        if (!ok) continue;
        fixed += 1;
        logAudit(res.refund ? "refund_reclassified" : "interest_reclassified",
          `${entryRow.vendor || "A deposit"} ${fmtMoney(Number(r.amount))} was counted as ${entryRow.gl_name || "income"} — ${res.refund ? `it was a refund, now recorded against ${res.gl_name}` : `it was interest from your bank, now recorded as ${res.gl_name}`}`,
          null, { entry_id: String(r.journal_entry_id), from: String(entryRow.gl_code), to: String(res.gl_code) });
      }
      if (fixed) await loadAllData();
      return fixed;
    } finally { fixingMoneyInRef.current = false; }
  };

  // once per company per visit: lines already waiting (from before this was automatic) are settled too
  const movesSettledRef = useRef(null);
  useEffect(() => {
    if (!companyDataLoaded || !currentCompany?.id || isViewer || trialLocked || movesSettledRef.current === currentCompany.id) return;
    movesSettledRef.current = currentCompany.id;
    settleMoneyMoves().then((n) => { if (n) showNotification(MONEY_MOVES_COPY.settled(n)); })
      .then(() => fixMoneyInBookedAsIncome()).then((n) => { if (n) showNotification(MONEY_IN_COPY.fixed(n)); })   // C801
      .then(() => fixSpecialLinesBooked()).then((n) => { if (n) showNotification(SPECIAL_COPY.fixed(n)); }).catch(() => {});   // C803
  }, [companyDataLoaded, currentCompany?.id]); // eslint-disable-line

  // ★ C787 — lines already waiting for an answer whose merchant is well known (McDonald's, Uber…) are
  // filed now, through the owner's own save path (booked, linked, a rule for the vendor). Read fresh from
  // the database so it never acts on a stale list.
  const fileKnownHeldLines = async () => {
    if (!currentCompany?.id || isViewer || trialLocked) return 0;
    const { data: rows, error } = await supabase.from("bank_statement_lines").select("id, statement_id, line_date, description, vendor, amount, exception_reason, ai_gl_code, created_at")
      .eq("company_id", currentCompany.id).eq("status", "excepted").eq("exception_reason", "low_confidence").limit(2000);
    if (error || !(rows || []).length) return 0;
    const { data: st } = await supabase.from("bank_statements").select("id, bank_account_id").eq("company_id", currentCompany.id).in("id", [...new Set(rows.map((r) => String(r.statement_id)))]);
    const acctOf = new Map((st || []).map((x) => [String(x.id), x.bank_account_id]));
    const exc = rows.map((r) => ({ kind: "line", id: `sxl_${r.id}`, statement_id: r.statement_id, bank_account_id: acctOf.get(String(r.statement_id)) ?? null, date: r.line_date, amount: r.amount, vendor: r.vendor, description: r.description, reason: r.exception_reason, ai_gl_code: r.ai_gl_code, created_at: r.created_at }));
    const answers = {}, known = [];
    for (const g of ownerLineGroups(exc, { chart: CHART_OF_ACCOUNTS, cardIds: new Set((bankAccountsRef.current || []).filter((b) => b && b.type === "credit_card").map((b) => String(b.id))) })) {
      if (g.moneyIn || g.special) continue;   // C803 — cash, a tax or big equipment is asked, even at a well-known shop
      const m = knownMerchant(`${g.vendor} ${g.lines[0]?.description || ""}`);
      const acct = m ? (getAccountByRole?.(m.role) || (m.fallback ? getAccountByRole?.(m.fallback) : null)) : null;   // C801 — fuel: the car, else travel
      if (!acct) continue;
      answers[g.key] = String(acct.code);
      known.push({ ...g, why: `A well-known merchant — filed as ${m.label}.` });
    }
    if (!known.length) return 0;
    const r = await answerBankLines(known, answers, { quiet: true });
    return (r && r.booked) || 0;
  };

  const syncBankFeeds = async ({ quiet = false, extraAccounts = [], first = false } = {}) => {
    if (bankFeedSyncingRef.current || !currentCompany?.id || isViewer || trialLocked) return null;
    bankFeedSyncingRef.current = true; setBankFeedBusy("sync");
    // C810 — the stages, on Home. A first pull keeps its own card (the watcher owns it); a plain sync clears its line at the end.
    const stage = (patch) => setBankSyncProgress((p) => (first ? { ...(p || {}), ...patch } : { ...(p && !p.first ? p : {}), first: false, institution: bankConnections.length === 1 ? bankConnections[0].institution_name : null, ...patch }));
    if (!first && firstPullRef.current) { /* a first pull is on screen: leave its card alone */ } else stage({ stage: first ? "waiting" : "ask", done: 0, total: 0 });
    const ownsLine = first || !firstPullRef.current;
    try {
      const r = await callBankFeed("sync");
      if (r.error) {
        if (!quiet && r.error !== "not_configured") showNotification(r.message || "Couldn't reach your bank just now — anything it already sent is still being added.", "error");
        // ★ C815 — the bank call failing doesn't stop the lines it ALREADY sent from being taken in
        if (r.error === "not_configured" || !(bankFeedLineRowsRef.current || []).some((l) => l && l.status === "new")) return { added: 0, handed: 0, failed: true };
      }
      const removedAfter = (r.results || []).reduce((n, x) => n + (Number(x.removedAfterHanded) || 0), 0);
      if (removedAfter) { showNotification(BANK_FEED_COPY.removedAfter(removedAfter), "error"); logAudit("bank_feed_removed_after_booked", `The bank withdrew ${removedAfter} transaction(s) already in the books`, null, { count: removedAfter }); }
      const conns = await loadBankConnections(currentCompany.id);
      const { handed } = await handBankFeedLines(conns, extraAccounts, ownsLine ? (done, total, phase) => { if (total) stage(phase === "read" ? { stage: "read", done, total } : { stage: "bring", done: 0, total: 0 }); } : null);
      if (ownsLine && handed) stage({ stage: "sort" });
      const filedKnown = await fileKnownHeldLines();   // C787
      const moved = await settleMoneyMoves();           // C797
      const refundsFixed = await fixMoneyInBookedAsIncome();   // C801
      const specialFixed = await fixSpecialLinesBooked();      // C803
      await parkUnsortedLines(); await sweepParked();            // C823 — what's still waiting goes in the books under "Not sorted yet"
      const added = (r.results || []).reduce((n, x) => n + (Number(x.added) || 0), 0);
      logAudit("bank_feed_synced", `Synced ${conns.length} bank connection(s): ${added} new from the bank, ${handed} taken into the books`, null, { added, handed });
      if (moved) showNotification(MONEY_MOVES_COPY.settled(moved));
      if (refundsFixed) showNotification(MONEY_IN_COPY.fixed(refundsFixed));
      if (specialFixed) showNotification(SPECIAL_COPY.fixed(specialFixed));
      if (filedKnown) showNotification(`Filed ${filedKnown} more from well-known merchants (meals, travel, software…) — no need to ask you.`);
      else if (!quiet && !handed && !r.error) showNotification("Your banks are up to date — nothing new since the last sync.");
      bankReceivedRef.current += Math.max(added, handed);
      return { added, handed };
    } finally {
      bankFeedSyncingRef.current = false; setBankFeedBusy(false);
      if (!first) setBankSyncProgress((p) => (p && !p.first ? null : p));
    }
  };
  // ★ C810 — RIGHT AFTER CONNECTING: keep asking every 20 seconds, for up to 10 minutes, until the bank sends
  // something (firstPullNext), with the steps on Home. Stops on a company switch, a new connection, or "Got it".
  const watchFirstPull = async ({ institution, extraAccounts = [] }) => {
    const token = {}; firstPullRef.current = token;
    const startedAt = Date.now();
    const base = bankReceivedRef.current;   // whichever sync brings them in (this one, the on-open one, a Sync now) counts
    let received = 0;
    setBankSyncProgress({ first: true, institution, stage: "waiting", done: 0, total: 0, received: 0 });
    await new Promise((res) => setTimeout(res, 1500));
    while (firstPullRef.current === token) {
      await syncBankFeedsRef.current?.({ quiet: true, extraAccounts, first: true });
      if (firstPullRef.current !== token) return;
      received = bankReceivedRef.current - base;
      const next = firstPullNext({ startedAt, now: Date.now(), received });
      if (next !== "again") { setBankSyncProgress((p) => ({ ...(p || {}), first: true, institution, stage: next, received })); firstPullRef.current = null; return; }
      setBankSyncProgress((p) => ({ ...(p || {}), first: true, institution, stage: "waiting", done: 0, total: 0 }));
      await new Promise((res) => setTimeout(res, FIRST_PULL_EVERY_MS));
    }
  };
  const dismissBankSyncProgress = () => { firstPullRef.current = null; setBankSyncProgress(null); };
  useEffect(() => { firstPullRef.current = null; setBankSyncProgress(null); }, [currentCompany?.id]);
  const syncBankFeedsRef = useRef(null); syncBankFeedsRef.current = syncBankFeeds;
  // On its own, at most every few hours, once the company's books have loaded.
  const bankAutoSyncedRef = useRef(null);
  useEffect(() => {
    if (!companyDataLoaded || !currentCompany?.id || bankAutoSyncedRef.current === currentCompany.id) return;
    // C813 — or when lines the bank already sent are still waiting to be taken in (C811's repair releases them; a sync
    // that didn't run would otherwise leave them waiting up to six hours)
    if (!syncDue(bankConnections) && !(bankFeedLineRows || []).some((l) => l && l.status === "new")) return;
    bankAutoSyncedRef.current = currentCompany.id;
    syncBankFeedsRef.current?.({ quiet: true });
  }, [companyDataLoaded, currentCompany?.id, bankConnections, bankFeedLineRows]);
  // ★ C815 — AND AGAIN WHEN THE PAGE COMES BACK. Lines still waiting (a sync cut off by sleep or a dropped connection)
  // are picked up when the tab is looked at again or the internet comes back — at most once a minute, never twice at once.
  const bankResumeAtRef = useRef(0);
  useEffect(() => {
    if (!companyDataLoaded || !currentCompany?.id || isViewer || trialLocked) return;
    const resume = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (bankFeedSyncingRef.current || Date.now() - bankResumeAtRef.current < 60000) return;
      if (!(bankFeedLineRowsRef.current || []).some((l) => l && l.status === "new")) return;
      bankResumeAtRef.current = Date.now();
      syncBankFeedsRef.current?.({ quiet: true });
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => { document.removeEventListener("visibilitychange", resume); window.removeEventListener("online", resume); };
  }, [companyDataLoaded, currentCompany?.id, isViewer, trialLocked]);

  // ★★ C796 — A CONNECTED BANK SETS THE STARTING BALANCES ITSELF. The first sync used to propose the starting
  // balance in memory only (a reload lost it, and the connection was already marked "given"), and a card's was never
  // proposed — so a synced company sat on "Confirm your starting balances" with cash below zero. Now, once every line
  // the bank sent has been taken in and no starting position exists, it is posted from the bank (bankOpeningPlan:
  // today's balance less what came in since the start) — once per company per visit; audited; redone in Settings.
  const bankOpeningTriedRef = useRef(null);
  useEffect(() => {
    if (!companyDataLoaded || !currentCompany?.id || openingPosted || isViewer || trialLocked) return;
    if ((openingBalances || []).some((b) => b && b.posted)) return;
    if (bankOpeningTriedRef.current === currentCompany.id) return;
    const plan = bankOpeningPlan({ connections: bankConnections, lines: bankFeedLineRows, bankAccounts, cutoffDate, today: todayLocal() });
    if (!plan) return;
    bankOpeningTriedRef.current = currentCompany.id;
    (async () => {
      // something already booked before the start would double-count — leave it for a person (the checklist stays)
      if (preCutoffActivity(invoices, plan.asOf).length) return;
      if (!cutoffDate) { const okc = await saveCutoffDate(plan.asOf); if (!okc) return; }
      const ok = await postOpeningBalances(plan.balances, { asOf: plan.asOf });
      if (!ok) return;
      setPendingOpeningProposal(null);
      logAudit("opening_balance_from_bank", `Starting balances set from the connected bank as of ${plan.asOf}: ${plan.accounts.map((a) => `${a.name} ${fmtSignedMoney(a.amount)}${a.owed ? " owed" : ""}`).join(", ")}`, null, { asOf: plan.asOf, balances: plan.balances });
      showNotification(BANK_OPENING_COPY.set(plan.accounts));
    })();
  }, [companyDataLoaded, currentCompany?.id, openingPosted, openingBalances, bankConnections, bankFeedLineRows, bankAccounts, cutoffDate]); // eslint-disable-line

  // ★★ C811 — REPAIR A START DATE THE BANK CHOSE TOO EARLY. Before C811 the starting balances could be set from a
  // brand-new connection before its history arrived, putting the start at TODAY and setting every transaction aside.
  // When the audit trail shows the current start date came from the bank and nothing but the starting entry is in
  // the books, move it back to the earliest set-aside line, re-post the starting balances there, and take the lines
  // in. Once per company per visit; audited; said on screen.
  // ★ C819 — with no rules to look at, ask the table directly whether a rule can hold a business share yet
  useEffect(() => {
    if (splitReady !== null || !currentCompany?.id || !companyDataLoaded) return;
    supabase.from("vendor_rules").select("business_pct").limit(1).then(({ error }) => setSplitReady(!error)).catch(() => {});
  }, [splitReady, currentCompany?.id, companyDataLoaded]); // eslint-disable-line
  const bankOpeningRepairRef = useRef(null);
  useEffect(() => {
    if (!companyDataLoaded || !currentCompany?.id || !openingPosted || !cutoffDate || isViewer || trialLocked) return;
    if (!hasLiveBankConnection(bankConnections) || bankOpeningRepairRef.current === currentCompany.id) return;
    if ((invoices || []).some((e) => e && e.source !== "opening_balance" && e.status !== "voided" && e.status !== "deleted" && !e.deleted_at)) return;
    bankOpeningRepairRef.current = currentCompany.id;
    const cid = currentCompany.id, oldCutoff = cutoffDate;
    (async () => {
      const { data: skipped, error: sErr } = await supabase.from("bank_feed_lines").select("id, connection_id, feed_account_id, date, amount, status").eq("company_id", cid).eq("status", "skipped").lt("date", oldCutoff).limit(5000);
      if (sErr || !(skipped || []).length) return;
      const { data: au } = await supabase.from("audit_log").select("after_state").eq("company_id", cid).eq("action", "opening_balance_from_bank").order("created_at", { ascending: false }).limit(1);
      const { data: chose } = await supabase.from("audit_log").select("after_state").eq("company_id", cid).eq("action", "bank_from_chosen").order("created_at", { ascending: false }).limit(1);   // C817
      const plan = bankOpeningRepairPlan({ connections: bankConnections, skipped, bankAccounts, cutoffDate: oldCutoff, bankSetCutoff: au?.[0]?.after_state?.asOf || null, ownerChoseCutoff: chose?.[0]?.after_state?.cutoff || null, entries: invoices });
      if (!plan) return;
      if (!(await updateCompanyRow(cid, { cutoff_date: plan.asOf }, "cutoff"))) return;
      setCutoffDate(plan.asOf);
      const ok = await postOpeningBalances(plan.balances, { asOf: plan.asOf });
      if (!ok) { if (await updateCompanyRow(cid, { cutoff_date: oldCutoff }, "cutoff")) setCutoffDate(oldCutoff); return; }
      const w = await checkedIdsUpdate({ supabase, table: "bank_feed_lines", ids: plan.lineIds, companyId: cid, patch: { status: "new" }, label: "bank_opening_repair_unskip" });
      logAudit("opening_balance_from_bank_redone", `Start date moved from ${oldCutoff} to ${plan.asOf} so the bank's history counts; starting balances re-set from the bank: ${plan.accounts.map((a) => `${a.name} ${fmtSignedMoney(a.amount)}${a.owed ? " owed" : ""}`).join(", ")}`, { cutoff: oldCutoff }, { cutoff: plan.asOf, balances: plan.balances, lines: plan.lineIds.length, unskipped: !!w?.ok });
      showNotification(BANK_OPENING_COPY.redone(plan.lineIds.length, plan.asOf));
      setTimeout(() => syncBankFeedsRef.current?.({ quiet: true }), 1500);   // fresh closures carry the new start date
    })();
  }, [companyDataLoaded, currentCompany?.id, openingPosted, cutoffDate, bankConnections]); // eslint-disable-line

  // ★★ C822 — card payments booked to the placeholder "Primary Checking" (before C822): taken back off the books, and
  // their bank lines asked about instead ("Where did you pay your card from?"). Once per company per visit; audited.
  const placeholderPayRepairRef = useRef(null);
  useEffect(() => {
    if (!companyDataLoaded || !currentCompany?.id || isViewer || trialLocked || placeholderPayRepairRef.current === currentCompany.id) return;
    const list = placeholderCardPayments({ entries: invoices, bankAccounts, isLocked: (e) => !!signedPeriodForDate(e.date, signoffs, { source: e.source }) });
    if (!list.length) return;
    placeholderPayRepairRef.current = currentCompany.id;
    const cid = currentCompany.id;
    (async () => {
      const ids = list.map((e) => String(e.db_entry_id ?? e.id));
      const { data: linked, error } = await supabase.from("bank_statement_lines").select("id, journal_entry_id, status").eq("company_id", cid).in("journal_entry_id", ids);
      if (error) return;
      const fromBank = list.filter((e) => (linked || []).some((l) => String(l.journal_entry_id) === String(e.db_entry_id ?? e.id)));   // a person's own entry is left alone
      if (!fromBank.length) return;
      const lineIds = (linked || []).map((l) => l.id);
      const w = await checkedIdsUpdate({ supabase, table: "bank_statement_lines", ids: lineIds, companyId: cid, patch: { status: "excepted", journal_entry_id: null, exception_reason: "low_confidence" }, label: "placeholder_card_payment_lines" });
      if (!w?.ok) return;
      await parkUnsortedLines({ reload: false });   // C823 — the lines go back in the books under "Not sorted yet" BEFORE the guessed entries come off
      const removed = await softDeleteInvoices(fromBank, true);
      if (!(Array.isArray(removed) && removed.length)) {
        for (const l of linked || []) await checkedRowUpdate({ supabase, table: "bank_statement_lines", id: l.id, companyId: cid, patch: { status: l.status, journal_entry_id: String(l.journal_entry_id), exception_reason: null }, label: "placeholder_card_payment_lines_restore" });
        return;
      }
      const total = fromBank.reduce((t, e) => t + Math.abs(Number(e.amount) || 0), 0);
      logAudit("placeholder_card_payments_undone", `${fromBank.length} card payment(s) (${fmtMoney(total)}) had been recorded as paid from a placeholder checking account nobody set up — taken back off the books; you'll be asked where they came from`, null, { count: fromBank.length, total, entry_ids: fromBank.map((e) => String(e.db_entry_id ?? e.id)) });
      await loadStatementExceptions(cid);
      showNotification(`${fromBank.length} card payment${fromBank.length === 1 ? " was" : "s were"} recorded as coming from a checking account you never set up — we've taken ${fromBank.length === 1 ? "it" : "them"} back off. Tell us on Home where you paid your card from.`);
    })();
  }, [companyDataLoaded, currentCompany?.id, invoices, bankAccounts]); // eslint-disable-line

  // ★ C807 — while Link is open its token is kept (with this company), so a big bank that sends the person
  // back to our address (OAuth on a phone) can pick up where it left off; cleared once Link settles.
  const keepPendingLink = (linkToken, mode, connectionId = null) => { try { localStorage.setItem(PENDING_LINK_KEY, pendingLinkRecord({ linkToken, mode, connectionId, companyId: currentCompany.id })); } catch { /* storage blocked: the pop-up flow still works */ } };
  const dropPendingLink = () => { try { localStorage.removeItem(PENDING_LINK_KEY); } catch { /* storage blocked */ } };
  const openLinkKept = async (linkToken, mode, connectionId = null) => {
    keepPendingLink(linkToken, mode, connectionId);
    try { return await openPlaidLink(linkToken); } finally { dropPendingLink(); }
  };
  const connectBank = async ({ from = null } = {}) => {
    if (trialLocked) { showNotification(readOnlyCopy(billingNow, "a new bank can't be connected"), "error"); return; }
    setBankFeedBusy("connect");
    // C817 — "Bring in transactions from…": only while the books have no start date; kept across a big bank's own sign-in page
    const fromDate = from || null;   // C818 — any company: before a start date it becomes one; after, it's where this bank begins
    try { if (fromDate) localStorage.setItem(BANK_FROM_KEY, keepFrom(currentCompany.id, fromDate)); else localStorage.removeItem(BANK_FROM_KEY); } catch { /* storage blocked */ }
    try {
      const t = await callBankFeed("link_token", fromDate ? { daysRequested: daysToRequest(fromDate, todayLocal(), bankFeedMaxDays) } : {});
      if (!t.linkToken) { showNotification(t.message || "Couldn't start connecting — please try again.", "error"); return; }
      let link;
      try { link = await openLinkKept(t.linkToken, "connect"); } catch { showNotification("Couldn't open the bank window — check your connection and try again.", "error"); return; }
      await finishConnect(link);
    } finally { setBankFeedBusy(false); }
  };
  const finishConnect = async (link) => {
      if (!link || !link.ok) return;   // closed without connecting
      const inst = link.metadata?.institution || {};
      const ex = await callBankFeed("exchange", { publicToken: link.publicToken, institution: { id: inst.institution_id || null, name: inst.name || null } });
      if (!ex.connection) { showNotification(ex.message || "Couldn't finish connecting — please try again.", "error"); return; }
      // ★ C817 — the start date the owner chose becomes the books' start date (anything earlier is set aside)
      let fromDate = null; try { fromDate = storedFrom(localStorage.getItem(BANK_FROM_KEY), currentCompany.id); localStorage.removeItem(BANK_FROM_KEY); } catch { /* storage blocked */ }
      if (fromDate && !cutoffDate && !openingPosted && (await saveCutoffDate(fromDate))) logAudit("bank_from_chosen", `Bring in transactions from ${fromDate}`, null, { cutoff: fromDate });
      let { conn, created } = await linkFeedAccounts(ex.connection);
      // ★★ C818 — and where THIS connection begins: lines before it are set aside (QuickBooks or the books already have them)
      if (fromDate && (conn.accounts || []).length) {
        const accounts = conn.accounts.map((a) => (a && a.kind ? { ...a, from_date: fromDate } : a));
        const w = await checkedRowUpdate({ supabase, table: "bank_connections", id: conn.id, companyId: currentCompany.id, patch: { accounts, updated_at: new Date().toISOString() }, label: "bank_connection_from_date" });
        if (w.ok) { conn = { ...conn, accounts }; logAudit("bank_from_date", `${conn.institution_name || "This bank"} brings in transactions from ${fromDate}`, null, { connection_id: conn.id, from: fromDate }); }
      }
      const n = (conn.accounts || []).filter((a) => a.kind).length;
      logAudit("bank_connected", `Connected ${conn.institution_name || "a bank"} (${n} account${n === 1 ? "" : "s"}) — read-only`, null, { connection_id: conn.id, accounts: n });
      showNotification(BANK_FEED_COPY.connected(conn.institution_name, n));
      await loadBankConnections(currentCompany.id);
      // the bank may need a few minutes to send its history: keep asking, with the steps on Home (C810)
      watchFirstPull({ institution: conn.institution_name, extraAccounts: created });
  };
  // ★★ C842 — `statements`: opened from "Allow statement checks". If Plaid won't ask for that permission the server
  // opens nothing and says so (the card line then reads "not switched on … Try again"); a window that closes before
  // it finishes says "Nothing changed" — either way the owner is never left thinking it worked.
  const reconnectBank = async (connectionId, { statements = false } = {}) => {
    setBankFeedBusy("reconnect");
    try {
      const t = await callBankFeed("link_token", { connectionId, ...(statements ? { purpose: "statements" } : {}) });
      if (t.statementsUnavailable) {
        logAudit("bank_statements_refused", "Plaid isn't allowing statement checks yet — no window opened", null, { connection_id: connectionId, code: t.code || null });
        showNotification(CARD_STATEMENT_COPY.refusedNow, "error");
        await loadBankConnections(currentCompany.id);
        return;
      }
      if (!t.linkToken) { showNotification(t.message || "Couldn't start — please try again.", "error"); return; }
      let link;
      try { link = await openLinkKept(t.linkToken, statements ? "statements" : "reconnect", connectionId); } catch { showNotification("Couldn't open the bank window — check your connection and try again.", "error"); return; }
      await finishReconnect(link, connectionId, { statements });
    } finally { setBankFeedBusy(false); }
  };
  const finishReconnect = async (link, connectionId, { statements = false } = {}) => {
      if (!connectionId) return;
      if (!link || !link.ok) {   // C842 — closed before it finished: say so
        const inst = (bankConnections || []).find((c) => c && c.id === connectionId)?.institution_name;
        showNotification(statements ? CARD_STATEMENT_COPY.closedEarly : CARD_STATEMENT_COPY.reauthClosed(inst), "error");
        return;
      }
      await callBankFeed("reconnected", { connectionId });
      logAudit("bank_reconnected", "Signed in to a connected bank again", null, { connection_id: connectionId });
      await loadBankConnections(currentCompany.id);
      setTimeout(() => syncBankFeedsRef.current?.({ quiet: true }), 1500);
  };
  // ★ C807 — back from a big bank's own sign-in page (?oauth_state_id=…): open Link again with the kept
  // token and the exact address we landed on, then finish the connection as if it had never left.
  const oauthResumedRef = useRef(false);
  useEffect(() => {
    if (oauthResumedRef.current || !currentCompany?.id || !companyDataLoaded) return;
    const back = oauthReturnOf(BOOT_HREF);
    if (!back) return;
    oauthResumedRef.current = true;
    try { window.history.replaceState(window.history.state, "", withoutOAuthState(window.location.href)); } catch { /* no history API */ }
    let stored = null; try { stored = localStorage.getItem(PENDING_LINK_KEY); } catch { /* storage blocked */ }
    const pending = pendingLinkFor(stored, currentCompany.id);
    dropPendingLink();
    if (!pending) { showNotification(BANK_FEED_COPY.oauthLost, "error"); return; }
    (async () => {
      setBankFeedBusy(pending.mode);
      try {
        let link;
        try { link = await resumePlaidLink(pending.linkToken, back); } catch { showNotification("Couldn't open the bank window — check your connection and try again.", "error"); return; }
        if (pending.mode === "reconnect" || pending.mode === "statements") await finishReconnect(link, pending.connectionId, { statements: pending.mode === "statements" });
        else await finishConnect(link);
      } finally { setBankFeedBusy(false); }
    })();
  }, [currentCompany?.id, companyDataLoaded]); // eslint-disable-line
  const disconnectBank = async (connectionId) => {
    const c = bankConnections.find((x) => x.id === connectionId);
    if (typeof window !== "undefined" && !window.confirm(BANK_FEED_COPY.disconnectConfirm(c?.institution_name))) return;
    setBankFeedBusy("disconnect");
    try {
      const r = await callBankFeed("disconnect", { connectionId });
      if (r.error) { showNotification(r.message || "Couldn't disconnect just now — please try again.", "error"); return; }
      logAudit("bank_disconnected", `Disconnected ${c?.institution_name || "a bank"} — entries already in the books stay`, null, { connection_id: connectionId });
      showNotification(`Disconnected ${c?.institution_name || "your bank"}. Everything already in your books stays.`);
      await loadBankConnections(currentCompany.id);
    } finally { setBankFeedBusy(false); }
  };

  // Book the reviewed bank/card lines (O69 A/C/D). `account` is the source the statement
  // belongs to — its GL is the OFFSET for direct bookings (card → Cr 2200, bank → Cr 1000),
  // and its TYPE decides whether AP-matching even applies. Every direct-booked line is
  // PERSISTED through bookToDb (post_journal_entry) — never local state only — so nothing
  // can "succeed" in the UI without a real journal entry behind it.
  // C185 — after booking, link the statement's lines to the ledger entries they became, and stamp
  // journal_entries.bank_account_id. GL-TRUTH: match each still-pending line to a live cash-offset
  // entry by the SAME fingerprint markAlreadyBooked keys on (date | abs(amount) | direction), so a
  // clearing (settlement → 'matched') and a direct booking ('booked') are handled uniformly and this
  // runs AFTER the existing booking flow WITHOUT touching it (fully additive; best-effort).
  // ★ C641 — an owner's answer to a bank-line question has been booked: the same GL-truth sweep the
  // import uses links the statement line to the new entry (date | amount | direction), and the
  // exceptions reload so the question leaves Home.
  // ★★ C654 — STAMP THE LINE THE ANSWER WAS ABOUT, BY ITS ID, WITH THE ENTRY THAT WAS WRITTEN.
  // C641 called the fingerprint sweep straight after booking, but the sweep reads `invoicesRef`,
  // which only catches up on the next render: the new row was there WITHOUT its database id, so
  // the sweep's fallback (`String(id).split("_")[0]`) produced "sxq" as the entry id, the stamp
  // was refused, the line stayed open — and the question came back on the next load, inviting
  // the owner to book the same charge twice (§9: an action whose effect is invisible will be
  // repeated). The card knows both ids; nothing has to be searched for.
  const settleStatementLine = async ({ statementId, lineId = null, accountId = null, accountCode = null, jeId = null, noEntry = false, reload = true } = {}) => {
    if (!statementId || !currentCompany?.id) return;
    const acct = (bankAccounts || []).find((b) => String(b.id) === String(accountId)) || (accountCode ? { gl_code: accountCode } : null);
    try {
      if (lineId && noEntry) {   // C662 — a move between two accounts kept as one in the books: nothing to link, the line is done
        const r = await checkedRowUpdate({ supabase, table: "bank_statement_lines", id: String(lineId), companyId: currentCompany.id,
          patch: { status: "already_booked", exception_reason: null }, label: "answer:no-entry-line" });
        if (!r.ok) logAudit("statement_line_link_failed", "Recorded your answer, but couldn't mark the bank line as done — it may be asked again", null, { line_id: String(lineId) });
      } else if (lineId && jeId) {
        const r = await checkedRowUpdate({ supabase, table: "bank_statement_lines", id: String(lineId), companyId: currentCompany.id,
          patch: { status: "booked", journal_entry_id: String(jeId), exception_reason: null }, label: "answer:link-line" });
        if (!r.ok) logAudit("statement_line_link_failed", "Recorded your answer, but couldn't mark the bank line as done — it may be asked again", null, { line_id: String(lineId), entry_id: String(jeId) });
        if (acct?.id) await checkedRowUpdate({ supabase, table: "journal_entries", id: String(jeId), companyId: currentCompany.id, patch: { bank_account_id: acct.id }, label: "answer:stamp-bank-account" });
      } else {
        await linkStatementLinesAfterBooking(statementId, acct);
      }
      if (reload) await loadStatementExceptions(currentCompany?.id);   // C785 — a batch reloads once, at its end
    }
    catch (e) { console.warn("[statement line] settle after answer skipped:", e?.message || e); }
  };
  // ★★★ C823 — NOTHING THE BANK SENDS IS LEFT OUT OF THE BOOKS (lib/unsorted.js). PARK: each line still waiting on a
  // question is put in the books against "Not sorted yet" (balance sheet — not income, not a cost), linked to its line,
  // so every account's balance equals the bank's. SWEEP: a holding entry is retired only when no line still WAITING
  // points at it — i.e. after the answer's own entry is in. Never removal without a replacement.
  const parkingRef = useRef(false), sweepingRef = useRef(false);
  const parkUnsortedLines = async ({ reload = true } = {}) => {
    if (parkingRef.current || !currentCompany?.id || isViewer || trialLocked) return 0;
    parkingRef.current = true;
    try {
      const cid = currentCompany.id;
      const { data: rows, error } = await supabase.from("bank_statement_lines").select("id, statement_id, line_date, description, vendor, amount")
        .eq("company_id", cid).eq("status", "excepted").is("journal_entry_id", null).order("line_date").limit(2000);
      if (error || !(rows || []).length) return 0;
      const { data: st } = await supabase.from("bank_statements").select("id, bank_account_id").eq("company_id", cid).in("id", [...new Set(rows.map((r) => String(r.statement_id)))]);
      const acctOf = new Map((st || []).map((x) => [String(x.id), x.bank_account_id]));
      const banks = bankAccountsRef.current || bankAccounts || [];
      const target = unsortedAccount(CHART_OF_ACCOUNTS);
      if (!target) return 0;
      if (target.create && (await addCustomAccount({ code: target.code, name: target.name, category: "Assets" })) === false) return 0;
      let parked = 0, total = 0;
      for (const r of rows) {
        const b = banks.find((x) => String(x.id) === String(acctOf.get(String(r.statement_id)) ?? ""));
        if (!b || !b.gl_code || !Number(r.amount)) continue;
        if (cutoffDate && isBeforeCutoff(r.line_date, cutoffDate)) continue;                       // before the books start: not theirs to hold
        if (signedPeriodForDate(r.line_date, signoffs, { source: "bank_statement" })) continue;      // a signed month is a person's call
        const entry = buildUnsortedEntry({ amount: Number(r.amount), date: r.line_date, description: r.vendor || r.description, bankCode: b.gl_code, unsortedCode: target.code });
        if (!entry || !entry.balanced) continue;
        const jeId = await persistMultiLineEntry(entry, { background: true });
        if (!jeId) continue;
        const w = await checkedRowUpdate({ supabase, table: "bank_statement_lines", id: r.id, companyId: cid, patch: { journal_entry_id: String(jeId) }, label: "park_unsorted_line" });
        if (!w.ok) continue;   // unlinked: the sweep retires it (no waiting line points at it), and the line is parked next time
        await checkedRowUpdate({ supabase, table: "journal_entries", id: String(jeId), companyId: cid, patch: { bank_account_id: b.id }, label: "park_unsorted_stamp" });
        parked += 1; total += Math.abs(Number(r.amount) || 0);
      }
      if (parked) {
        logAudit("unsorted_parked", `${parked} bank transaction(s) still to be sorted (${fmtMoney(total)}) put in the books under "${UNSORTED_NAME}" — the balances now match the bank; answering moves each to where it belongs`, null, { count: parked, total });
        if (reload) { await loadAllData(); await loadStatementExceptions(cid); }
      }
      return parked;
    } finally { parkingRef.current = false; }
  };
  const sweepParked = async ({ reload = true } = {}) => {
    if (sweepingRef.current || !currentCompany?.id || isViewer || trialLocked) return 0;
    const parkedIds = [...new Set((invoicesRef.current || []).filter((e) => isUnsortedEntry(e) && !e.deleted_at && e.status !== "voided").map((e) => String(e.db_entry_id ?? e.id)))];
    if (!parkedIds.length) return 0;
    sweepingRef.current = true;
    try {
      const cid = currentCompany.id;
      const links = [];
      for (let i = 0; i < parkedIds.length; i += 200) {   // in pieces: a truncated read must never make a live holding entry look stale
        const { data, error } = await supabase.from("bank_statement_lines").select("id, status, journal_entry_id").eq("company_id", cid).in("journal_entry_id", parkedIds.slice(i, i + 200));
        if (error) return 0;
        links.push(...(data || []));
      }
      const stale = staleParked({ parkedIds, links });
      if (!stale.length) return 0;
      const dangling = links.filter((l) => l.status !== "excepted" && stale.includes(String(l.journal_entry_id))).map((l) => l.id);   // settled with no entry of its own
      if (dangling.length) await checkedIdsUpdate({ supabase, table: "bank_statement_lines", ids: dangling, companyId: cid, patch: { journal_entry_id: null }, label: "unsorted_unlink_settled" });
      const w = await checkedIdsUpdate({ supabase, table: "journal_entries", ids: stale, companyId: cid, patch: { deleted_at: new Date().toISOString(), deleted_by: session?.user?.id || null }, label: "unsorted_retire" });
      if (!w?.ok) return 0;
      logAudit("unsorted_retired", `${stale.length} "${UNSORTED_NAME}" holding entr${stale.length === 1 ? "y" : "ies"} replaced by the answer's own entry`, null, { ids: stale });
      if (reload) await loadAllData();
      return stale.length;
    } finally { sweepingRef.current = false; }
  };
  const parkSweepRef = useRef(null);
  useEffect(() => {
    if (!companyDataLoaded || !currentCompany?.id || isViewer || trialLocked || parkSweepRef.current === currentCompany.id) return;
    parkSweepRef.current = currentCompany.id;
    (async () => { await parkUnsortedLines(); await sweepParked(); })();
  }, [companyDataLoaded, currentCompany?.id]); // eslint-disable-line

  // ★ C785 — THE OWNER'S ANSWERS TO "WHAT WERE THESE FOR?", SAVED IN ONE GO (lib/bankLineSort.js). Each
  // line is booked under the chosen category against the account it came from (the same invoice shape
  // C641's question card books), its statement line is linked, and each vendor gets a rule so the next
  // one books itself. Lines left unanswered stay for our team.
  const answerBankLines = async (groups, answers, { quiet = false, why = "You told us what this was for.", splits = {} } = {}) => {
    if (!currentCompany?.id || isViewer) return null;
    const draw = getAccountByRole?.("owners_draw") || null;
    // ★ C803 — money IN answered "my own money": the owner's contributions (the account is made when the chart has none)
    let contribution = null;
    if ((groups || []).some((g) => g && g.moneyIn && answers[g.key] === PERSONAL_CHOICE)) {
      const eq = ownerEquityAccount({ legalForm: companySettings?.legalForm || "", chart: CHART_OF_ACCOUNTS, getAccountByRole });
      if (eq && (!eq.create || (await addCustomAccount({ code: eq.code, name: eq.name, category: "Equity" })) !== false)) contribution = { code: eq.code, name: eq.name };
    }
    const plan = ownerLinePlan(groups, answers, { chart: CHART_OF_ACCOUNTS, drawAccount: draw ? { code: draw.code, name: draw.name } : null, contributionAccount: contribution });
    const fixedCode = getAccountByRole?.("fixed_assets")?.code || null;
    let booked = 0;
    for (const b of plan.book) {
      const acct = (bankAccounts || []).find((x) => String(x.id) === String(b.group.accountId)) || null;
      const offset = (acct && acct.gl_code) || rc("cash");
      const offName = (acct && acct.name) || rn("cash");
      const lineId = String(b.line.id).replace(/^sxl_/, "");
      const moneyIn = b.group.moneyIn;
      const inv = {
        id: `sxq_${lineId}`, vendor: b.group.vendor, description: b.line.description || "", amount: Math.abs(Number(b.line.amount) || 0), date: b.line.date,
        type: moneyIn ? "revenue" : "expense", money_in: moneyIn, gl_code: b.gl_code, gl_name: b.gl_name,
        secondary_gl_code: offset, secondary_gl_name: offName, debit_credit: moneyIn ? "credit" : "debit",
        confidence: 100, status: "booked", source: "bank_statement", payment_status: "paid", reasoning: (b.group.why || why), booked_at: new Date().toISOString(),
        ...(!moneyIn && cleanPct(splits[b.group.key]) ? { business_pct: cleanPct(splits[b.group.key]) } : {}),   // C819
      };
      setInvoices((prev) => [inv, ...prev]);
      const jeId = await bookToDb(inv);   // a refusal rolls the row back and says why
      if (!jeId) continue;
      booked += 1;
      await settleStatementLine({ statementId: b.line.statement_id, lineId, accountId: acct ? acct.id : null, accountCode: offset, jeId, reload: false });
      // ★ C803 — "Yes — equipment": recorded as equipment, and its cost spread over its life (the same schedule a capitalised receipt gets)
      if (fixedCode && String(b.gl_code) === String(fixedCode) && !moneyIn) {
        const res = await createFixedAssetWithSchedule({ invoice: inv, sourceJournalEntryId: String(jeId), usefulLifeMonths: suggestUsefulLifeMonths(`${inv.description || ""} ${inv.vendor || ""}`), salvageValue: 0, inServiceDate: inv.date });
        if (!res || !res.ok) logAudit("fixed_asset_schedule_failed", `Recorded ${inv.vendor || "a purchase"} ${fmtMoney(inv.amount)} as equipment, but couldn't set up spreading its cost — our team will finish it`, null, { entry_id: String(jeId) });
      }
    }
    for (const r of plan.rules) {
      const g0 = (groups || []).find((g) => g && String(g.vendor) === String(r.vendor) && cleanPct(splits[g.key]));   // C819 — the split is remembered with the rule
      try { await persistChatRule({ ...r, ...(g0 ? { business_pct: cleanPct(splits[g0.key]) } : {}) }); } catch (e) { console.warn("[bank lines] rule not saved:", r.vendor, e?.message || e); }
    }
    // C786 — "Not sure — ask our team": the ONLY way one of these reaches the team's queue
    let asked = 0;
    if (plan.askTeam.length) {
      const w = await checkedIdsUpdate({ supabase, table: "bank_statement_lines", ids: plan.askTeam.map((l) => String(l.id).replace(/^sxl_/, "")), companyId: currentCompany.id, patch: { exception_reason: ASKED_TEAM_REASON }, label: "bank_lines_ask_team" });
      if (w?.ok) asked = plan.askTeam.length;
    }
    await loadStatementExceptions(currentCompany.id);
    if (booked) await sweepParked();   // C823 — the answers' own entries are in: their "Not sorted yet" holding entries come off
    const still = plan.left + (plan.booked - booked) + (plan.askTeam.length - asked);
    logAudit("bank_lines_answered", `Owner answered ${plan.rules.length} vendor(s): ${booked} bank line(s) booked, ${asked} sent to our team, ${still} still waiting`, null, { booked, asked, still, vendors: plan.rules.map((r) => `${r.vendor} → ${r.gl_name}`) });
    if (!quiet) showNotification(OWNER_LINES_COPY.done(booked, asked, still));
    return { booked, asked, still };
  };
  // ★ C788 — "WHAT WAS THIS FOR?" AS A CONVERSATION (lib/bankLineChat.js). The owner's latest words are
  // read locally first ("personal", "utilities", "a client lunch"); otherwise the AI picks the account, says
  // it was personal, or asks ONE follow-up. → { kind: "account"|"personal"|"team"|"question"|"error", … }
  const interpretBankLineAnswer = async (g, thread = []) => {
    const last = [...(thread || [])].reverse().find((x) => x && x.who === "owner")?.text || "";
    const local = readAnswerLocally(last, g, { getAccountByRole, rules, chart: CHART_OF_ACCOUNTS, split: splitReady === true });
    if (local) return local;
    const extra = specialAccounts(g, { chart: CHART_OF_ACCOUNTS, legalForm: companySettings?.legalForm || "" });   // C803 — a tax or equipment question may file to its own accounts
    const CHART = converseChart(CHART_OF_ACCOUNTS, g.moneyIn, extra);
    try {
      const data = await callAIProxy({ profile: "converse-bank-line", slots: { CONTEXT: converseContext(g, thread), CHART },
        messages: [{ role: "user", content: "Read the transaction and the conversation in the instructions and reply with the JSON object." }] });
      return readConverseReply(aiJson(data, null), g, { chart: CHART_OF_ACCOUNTS, extra });
    } catch (e) {
      // the conversation profile not deployed yet → the one-shot reader (no follow-ups, but still reads the words)
      try {
        const data = await callAIProxy({ profile: "interpret-freetext-gl", slots: { CONTEXT: `A bank line: ${g.moneyIn ? "money in from" : "a payment to"} ${g.vendor || "someone"}, ${g.count || 1} time(s). The owner described it as: "${last}".`, CHART },
          messages: [{ role: "user", content: "Choose the best GL account for the transaction described in the instructions. Return JSON: { gl_code, gl_name, reasoning }." }] });
        return readConverseReply(aiJson(data, null), g, { chart: CHART_OF_ACCOUNTS, extra });
      } catch (e2) { console.warn("[bank chat] could not read the answer:", e2?.message || e2); return { kind: "error" }; }
    }
  };
  // An answer that settles a group: book it (account / personal) or send it to our team.
  const settleBankLineGroup = async (g, result, text = "") => {
    const answer = result.kind === "account" || result.kind === "split" ? result.code : result.kind === "personal" ? PERSONAL_CHOICE : result.kind === "team" ? ASK_TEAM_CHOICE : null;
    if (!answer) return null;
    const splits = result.kind === "split" && cleanPct(result.pct) ? { [g.key]: cleanPct(result.pct) } : {};   // C819
    return answerBankLines([g], { [g.key]: answer }, { quiet: true, splits, why: text ? `From what you told us: "${String(text).slice(0, 160)}".` : "You told us what this was for." });
  };

  const linkStatementLinesAfterBooking = async (stmtId, account) => {
    if (!stmtId || !currentCompany?.id) return;
    try {
      const offsetCode = (account && account.gl_code) || rc("cash");
      const { data: pend } = await supabase.from("bank_statement_lines")
        .select("id, fingerprint, status").eq("company_id", currentCompany.id).eq("statement_id", stmtId).in("status", ["pending", "excepted"]).is("journal_entry_id", null);   // C195(1) — EXCEPTED lines resolved by manual booking were never picked up; C823 — a line parked under "Not sorted yet" is already linked (its question still stands)
      if (!pend || !pend.length) return;
      // ★ C631 — AN ENTRY ALREADY LINKED TO A STATEMENT LINE IS TAKEN. Two same-day, same-amount
      // charges share a fingerprint; this handed a pending line the FIRST matching entry even when
      // another statement's line already owned it, so one entry carried two lines and the real
      // second booking stayed unlinked — read as "not in the books" by everything downstream.
      const { data: claimedRows } = await readAllRows(() => supabase.from("bank_statement_lines")
        .select("journal_entry_id").eq("company_id", currentCompany.id).not("journal_entry_id", "is", null).order("id"));
      const claimed = new Set((claimedRows || []).map(r => String(r.journal_entry_id)));
      // Multiset of live ledger entries touching THIS account's cash/offset, keyed by fingerprint,
      // carrying the DB entry id + whether it's a settlement (→ 'matched') vs a direct book (→ 'booked').
      const seen = new Map();
      for (const inv of (invoicesRef.current || [])) {
        if (!inv || inv.status === "voided" || inv.status === "deleted" || inv.deleted_at) continue;
        if (String(inv.secondary_gl_code) !== String(offsetCode) && String(inv.gl_code) !== String(offsetCode)) continue;
        const k = bankTxnKey({ date: inv.date, amount: inv.amount, direction: bookedLineDirection(inv, offsetCode) });
        const jeId = inv.db_entry_id || String(inv.id).split("_")[0];   // the journal_entries.id (FK target)
        if (claimed.has(String(jeId))) continue;   // C631 — owned by another statement line
        if (!seen.has(k)) seen.set(k, []);
        seen.get(k).push({ jeId, matched: isSettlementEntry(inv) });
      }
      const jeToStamp = new Set();
      for (const line of pend) {
        const bucket = seen.get(line.fingerprint);
        if (!bucket || !bucket.length) continue;   // no ledger entry yet → stays 'pending'
        const hit = bucket.shift();
        jeToStamp.add(String(hit.jeId));
        // C192 — checked writes (this sweep is exactly where a silent zero-row update would leave
        // a booked line looking 'pending' forever).
        await checkedRowUpdate({ supabase, table: "bank_statement_lines", id: line.id, companyId: currentCompany.id,
          patch: { status: hit.matched ? "matched" : "booked", journal_entry_id: String(hit.jeId), exception_reason: null },
          label: "sweep:link-line" });
      }
      if (account?.id && jeToStamp.size) {
        await checkedIdsUpdate({ supabase, table: "journal_entries", ids: [...jeToStamp], companyId: currentCompany.id,
          patch: { bank_account_id: account.id }, label: "sweep:stamp-bank-account" });
      }
    } catch (e) { console.warn("[bank_statements] link-after-booking skipped:", e?.message || e); }
  };

  // ── C186 — the automatic clean-path pipeline (§11 ★ North Star Phase 1-B) ──────────────────
  // Completes + inserts a reconciliation for the auto-run, reusing ReconView's write shape +
  // the supersede cleanup (C184). Statement-derived ending IS a verified balance (§11).
  const freshReconsRef = useRef([]);   // C629 — reconciliations completed this session, before state catches up
  const completePipelineReconciliation = async ({ account, periodStart, periodEnd, statementBalance, booksBalance, difference, outstandingBooks = [] }) => {
    const at = new Date().toISOString(); const uid = session?.user?.id || null;
    const payload = {
      company_id: currentCompany.id,
      account_id: (account && account.id) || null, account_name: (account && account.name) || "account",
      period_start: periodStart, period_end: periodEnd,
      statement_balance: statementBalance, books_balance: booksBalance, difference,
      statement_balance_verified: true, status: "complete",
      // C187 — carry the STILL-outstanding chain forward so an item outstanding across multiple
      // periods stays tracked until it clears.
      matched_transactions: [], unmatched_bank: [], unmatched_books: [], outstanding_books: outstandingBooks || [], added_during_reconciliation: [],
      completed_at: at, completed_by: uid,
    };
    let rid = null;
    try {
      const { data } = await supabase.from("reconciliations").insert(payload).select("id").single(); rid = data?.id;
      // ★ C629 — REMEMBERED AT ONCE. The aftermath step below asks "is this month reconciled?" of
      // `reconciliations` state, which does not have this row until a reload — so on the cleanest
      // run it inserted a SECOND completed reconciliation for the same month.
      if (rid) { freshReconsRef.current = [...freshReconsRef.current, { ...payload, id: rid }]; setReconciliations(prev => [...(prev || []), { ...payload, id: rid }]); }
    } catch (e) { console.warn("[pipeline] recon insert failed:", e?.message || e); return; }
    // Same supersede cleanup ReconView.completeMatch runs — no stranded open row for the period.
    try {
      const { data: openRows } = await supabase.from("reconciliations").select("id, status, account_id, account_name, period_start, period_end").eq("company_id", currentCompany.id).eq("status", "open");
      const stale = supersedableOpenReconciliations(openRows || [], { accountId: (account && account.id) || null, accountName: (account && account.name) || null, periodStart, periodEnd, keepId: rid });
      if (stale.length) await supabase.from("reconciliations").delete().in("id", stale.map(r => r.id)).eq("company_id", currentCompany.id);
    } catch { /* best-effort */ }
    // ★★ A COMPLETED RECONCILIATION IS THE ANSWER TO "does the starting position agree", so it
    // SETTLES any open opening-balance note for this account at or before the period it
    // covered. Without this the note would be permanently open — an imperative anomaly is
    // exempt from the detector's auto-resolve, so it must carry its own way out, or the fix
    // for "it vanishes on reload" becomes "it can never be cleared", which is just as bad.
    //
    // ★ AT OR BEFORE, NOT ANY: a LATER period's opening is a question this reconciliation
    // did not answer, and resolving it would clear a note nobody has looked at.
    try {
      const code = (account && account.gl_code) || null;
      if (code) {
        const settled = openingNotesSettledBy({ rows: anomalyRowsRef.current, accountCode: code, throughDate: periodEnd });
        const ids = settled.map(r => r.id).filter(Boolean);
        if (ids.length) {
          const { data, error } = await supabase.from("anomalies")
            .update({ status: "resolved", resolution: "auto", resolved_at: at })
            .in("id", ids).eq("company_id", currentCompany.id).select("id");
          if (error || !data || !data.length) console.error("[opening] note not settled:", error?.message || "no rows updated");
          else { logAudit("opening_discrepancy_settled", `${data.length} starting-balance ${data.length === 1 ? "note" : "notes"} cleared — ${(account && account.name) || "the account"} reconciled through ${periodEnd}`, null, { anomaly_ids: ids }); await loadAnomalies(currentCompany.id); }
        }
      }
    } catch (e) { console.warn("[opening] settle skipped:", e?.message || e); }
    logAudit("reconciliation_completed", `Auto-reconciled ${(account && account.name) || "account"} ${periodStart}→${periodEnd} via the statement pipeline — balance ${statementBalance}`, null, { account: (account && account.name), period: `${periodStart}→${periodEnd}`, balance: statementBalance, auto: true });
  };

  // ONE plain-language outcome line (Cardinal Principle — scrubbed by containsOwnerJargon). The
  // Feb-re-upload case (all already-booked, month attested) reads as calm confirmation, not activity.
  const pipelineOutcomeCopy = ({ plan, bookedCount, clearedCount = 0, exceptionCount, balanceDiscrepancy, reconciled }) => {
    const monthName = signedMonthLabel(plan.period) || "This";
    // C196(3) — WHOLE-STATEMENT first. The toast used to describe only what changed; the client
    // needs the denominator to see what the machine actually did ("21 · 16 handled · 5 need you").
    const totalLines = (plan.counts && plan.counts.total) || 0;
    const handledLines = Math.max(0, totalLines - (Number(exceptionCount) || 0));
    const wholeStatement = totalLines ? statementSummaryCopy({ total: totalLines, handled: handledLines, needInput: exceptionCount }) : "";
    // C187 — count cleared earlier checks distinctly and plainly (no GL jargon).
    const clearPhrase = clearedCount > 0 ? `, ${clearedCount} earlier ${clearedCount === 1 ? "check" : "checks"} cleared` : "";
    let msg;
    if (plan.reconciliation.conclusion === "already_matched") msg = "Everything on this statement was already in your books ✓";
    else if (exceptionCount === 0 && !balanceDiscrepancy) msg = `${monthName} statement handled — ${bookedCount} recorded${clearPhrase}${reconciled ? ", matched to your bank ✓" : " ✓"}`;
    else if (balanceDiscrepancy) msg = `${monthName} statement handled — ${bookedCount} recorded${clearPhrase}; the ending balance needs a look from our team`;
    else msg = `${monthName} statement handled — ${bookedCount} recorded${clearPhrase}, ${exceptionCount} need${exceptionCount === 1 ? "s" : ""} a look from our team`;
    // Cardinal-Principle safety net: if any GL/debit-credit jargon leaks, fall back to a plain line.
    if (containsOwnerJargon(msg)) msg = `${monthName} statement handled — we recorded what we could and flagged the rest for our team.`;
    // Lead with the whole-statement count (C196(3)) unless nothing happened at all.
    const composed = (wholeStatement && plan.reconciliation.conclusion !== "already_matched") ? `${wholeStatement} — ${msg}` : msg;
    // C198·3b — scan what the owner ACTUALLY reads. The check above ran on `msg` alone,
    // so anything the prepended whole-statement clause contributed went unscanned — a
    // guard applied to a fragment of the final string is a guard with a hole in it.
    return containsOwnerJargon(composed)
      ? `${monthName} statement handled — we recorded what we could and flagged the rest for our team.`
      : composed;
  };

  // The EXECUTOR. Runs after persistBankStatement when an account is bound (Bank Import path).
  // Reuses every existing path — buildBankLineEntry→bookToDb (book), matchableOpenItems→
  // runMatchingEngine→planBankImport→markBillPaid (match/clear), planPayrollBankLines (payroll),
  // reconBooksBalance/reconcileDifference/canCompleteReconciliation (reconcile). Returns the lines
  // still needing a human (exceptions), for the Bank Import review screen.
  const runStatementPipeline = async (statementId, account, parsedLines = []) => {
    if (!statementId || !currentCompany?.id || !account?.id) return parsedLines;
    const cashCode = (account.gl_code) || rc("cash");
    const offsetCode = cashCode, offsetName = getAccountByCode(offsetCode)?.name || rn("cash");
    // C193 — the C192 follow-up: the statement's own status write is checked too.
    const setStmt = async (patch) => await checkedRowUpdate({ supabase, table: "bank_statements", id: statementId, companyId: currentCompany.id, patch, label: "pipeline:statement-status" });
    // C192 — CHECKED write: a zero-row update (the C191 id-seam class) is now a LOUD, counted
    // failure instead of a silent no-op. Non-fatal by design — the run continues past a bad line.
    const setLine = async (lineId, patch, label = "pipeline:set-line") => {
      if (!lineId) return { ok: false, reason: "db_error" };
      return await checkedRowUpdate({ supabase, table: "bank_statement_lines", id: lineId, companyId: currentCompany.id, patch, label });
    };
    const lineDbId = (l) => String(l._stmtLineId || l.id);
    const excOf = (l, reason) => ({ lineId: lineDbId(l), reason, date: l.date || l.line_date, amount: Number(l.amount) || 0, vendor: l.vendor || null, gl_code: l.gl_code || l.ai_gl_code || null });

    resetWriteFailures();   // C192 — count checked-write failures for THIS run
    let stmt = null;
    try { const { data } = await supabase.from("bank_statements").select("*").eq("id", statementId).single(); stmt = data; } catch {}
    // C187 — prior periods' uncleared items that may CLEAR on this statement (never re-book them).
    const outstandingCandidates = priorOutstandingCandidates({ reconciliations, accountId: account.id, accountName: account.name, periodStart: stmt && stmt.period_start });
    const plan = planStatementPipeline({
      lines: parsedLines, invoices: invoicesRef.current, signoffs, reconciliations, outstandingCandidates,
      thresholds: { autoBookFloor: AI_CONFIDENCE_AUTO_BOOK }, statement: stmt || {}, cashCode,
    });
    await setStmt({ status: "processing" });

    const exceptions = [];
    // C191 — resolve a plan exception's lineId back to its LINE (keyed by BOTH identities: the DB
    // uuid and the parse-time local id) so persistence always targets the DB id. The planner now
    // emits the DB uuid, but this makes a future id regression harmless instead of silent: setLine
    // matches bank_statement_lines by uuid, so a local id would update ZERO rows and the exception
    // would vanish (the live bug). Covers ALL parsed lines — exception lines are not in toBook.
    const lineByAnyId = new Map();
    for (const l of parsedLines) {
      if (l._stmtLineId != null) lineByAnyId.set(String(l._stmtLineId), l);
      if (l.id != null) lineByAnyId.set(String(l.id), l);
    }
    const resolveLineDbId = (lineId) => { const l = lineByAnyId.get(String(lineId)); return l ? lineDbId(l) : lineId; };
    // Line-level exceptions from the plan (signed_period / low_confidence) — persist immediately.
    for (const e of plan.exceptions) { exceptions.push(e); await setLine(resolveLineDbId(e.lineId), { status: "excepted", exception_reason: e.reason }, "pipeline:except-line"); }

    // C187 — OUTSTANDING CLEARS: a line that matches a prior recon's outstanding item is that
    // entry CLEARING, not new activity. Stamp the EXISTING entry cleared + the statement line
    // 'matched'; BOOK NOTHING (no duplicate). The still-outstanding chain carries forward below.
    let clearedOutstandingCount = 0;
    for (const { line, candidate } of plan.clearsOutstanding) {
      await setLine(lineDbId(line), { status: "matched", journal_entry_id: candidate.jeId || null }, "pipeline:clear-outstanding-line");
      if (candidate.jeId) {
        // C192 — checked: stamping the EXISTING entry cleared is the whole point of the outstanding
        // clear; a zero-row update here would silently leave it uncleared.
        await checkedRowUpdate({ supabase, table: "journal_entries", id: candidate.jeId, companyId: currentCompany.id,
          patch: { cleared: true, cleared_at: (line.date || line.line_date) || null, bank_account_id: account.id },
          label: "pipeline:clear-outstanding" });
      }
      clearedOutstandingCount++;
    }

    // Book + match plan.toBook through the EXISTING paths (mirrors bookBankTransactions).
    const byLineId = new Map(plan.toBook.map((l) => [lineDbId(l), l]));
    // ★ C713 — and the DIRECTION the money moved (C630): rebuilt without it, a refund filed under an
    // expense booked as money OUT (cash −$84 instead of +$84, profit off by twice it), and the
    // re-upload check, comparing "in" with the booked "out", booked it again
    const toTxn = (l) => ({ id: lineDbId(l), date: l.date || l.line_date, description: l.description, vendor: l.vendor, amount: l.amount, ...(typeof l.money_in === "boolean" ? { money_in: l.money_in } : l.direction === "in" || l.direction === "out" ? { money_in: l.direction === "in" } : {}), type: l.type || (l.direction === "in" ? "revenue" : "expense"), gl_code: l.gl_code || l.ai_gl_code, gl_name: l.gl_name || getAccountByCode(l.gl_code || l.ai_gl_code)?.name, confidence: l.confidence != null ? l.confidence : l.ai_confidence, reasoning: l.reasoning, rule_applied: l.rule_applied });
    const parsedTxns = plan.toBook.map(toTxn);
    let bookedCount = 0;

    const directBook = async (line, txn) => {
      const entry = { id: txn.id, booked_at: new Date().toISOString(), ...buildBankLineEntry(txn, { offsetCode, offsetName }) };
      setInvoices((prev) => [entry, ...prev]);
      const jeId = await bookToDb(entry);
      if (jeId) {
        bookedCount++;
        await setLine(lineDbId(line), { status: "booked", journal_entry_id: String(jeId) }, "pipeline:book-line");
        // C192 — checked: the bank_account_id linkage silently failing is what leaves booked
        // entries unattributable to their account (the §11 missing-linkage class).
        await checkedRowUpdate({ supabase, table: "journal_entries", id: jeId, companyId: currentCompany.id,
          patch: { bank_account_id: account.id }, label: "pipeline:stamp-bank-account" });
      } else {
        exceptions.push(excOf(line, "book_failed"));
        await setLine(lineDbId(line), { status: "excepted", exception_reason: "book_failed" }, "pipeline:book-failed");
      }
    };

    if (!shouldRunApMatching(account)) {
      // Credit card — direct-book every auto-safe line (no AP matching).
      for (const txn of parsedTxns) { const line = byLineId.get(txn.id); if (line) await directBook(line, txn); }
    } else {
      const openItems = matchableOpenItems(invoicesRef.current || invoices, { arCode: rc("accounts_receivable"), apCode: rc("accounts_payable"), accruedCode: rc("accrued_liabilities") });
      const { autoCleared, queue } = await runMatchingEngine(parsedTxns, openItems);
      const plan2 = planBankImport({ parsedTxns, autoCleared, queue, openItems, codes: { apCode: rc("accounts_payable"), accruedCode: rc("accrued_liabilities"), arCode: rc("accounts_receivable"), cashCode: offsetCode, cashName: offsetName } });
      for (const c of plan2.clears) {
        const ok = await markBillPaid(c.invoiceId, { side: c.side, method: "bank_transfer", paidDate: c.date || null, amount: c.entry?.amount ?? null, cashCode: offsetCode, cashName: offsetName });
        if (ok && c.bankId != null) await setLine(c.bankId, { status: "matched" });   // clearing → statement line 'matched'
        // ★ C713 — a clearing that failed leaves its line visibly needing a look, never "pending" and
        // counted as added
        else if (!ok && c.bankId != null) { const line = byLineId.get(String(c.bankId)); if (line) { exceptions.push(excOf(line, "book_failed")); await setLine(lineDbId(line), { status: "excepted", exception_reason: "book_failed" }, "pipeline:clear-failed"); } }
      }
      // ★ C713 — the match the engine suggested goes where a reviewer can confirm it (the Matching
      // queue), not only into an exception that says "unmatched" with the suggested bill lost
      if (plan2.review.length) setMatchQueue(prev => [...prev, ...plan2.review.filter(m => !prev.some(p => p.id === m.id)).map(m => ({ ...m, importOffsetCode: offsetCode, importOffsetName: offsetName }))]);
      for (const m of plan2.review) {
        const bid = m.bank_txn?.id ?? m.bank_txn_id;
        const line = byLineId.get(String(bid));
        if (line) { exceptions.push(excOf(line, "unmatched")); await setLine(lineDbId(line), { status: "excepted", exception_reason: "unmatched" }); }
      }
      // ★★ C798 — A LINE WE WEREN'T SURE OF MAY BE PAYING AN OPEN BILL (or a customer paying an invoice). Those lines were
      // made questions BEFORE matching ever saw them, so a bill payment the categoriser couldn't place became "what was
      // this for?" and the bill stayed open. They are offered to the same matcher now (the bills just cleared above are
      // left out); only a confident match clears — anything weaker stays the owner's question, as before.
      const unsure = plan.exceptions.filter((e) => e.reason === "low_confidence").map((e) => lineByAnyId.get(String(e.lineId))).filter(Boolean);
      if (unsure.length) {
        const clearedIds = new Set(plan2.clears.map((c) => String(c.invoiceId)));
        const open2 = matchableOpenItems(invoicesRef.current || invoices, { arCode: rc("accounts_receivable"), apCode: rc("accounts_payable"), accruedCode: rc("accrued_liabilities") }).filter((o) => !clearedIds.has(String(o.id)));
        if (open2.length) {
          const unsureTxns = unsure.map(toTxn);
          const m2 = await runMatchingEngine(unsureTxns, open2);
          const plan3 = planBankImport({ parsedTxns: unsureTxns, autoCleared: m2.autoCleared, queue: [], openItems: open2, codes: { apCode: rc("accounts_payable"), accruedCode: rc("accrued_liabilities"), arCode: rc("accounts_receivable"), cashCode: offsetCode, cashName: offsetName } });
          for (const c of plan3.clears) {
            const ok = await markBillPaid(c.invoiceId, { side: c.side, method: "bank_transfer", paidDate: c.date || null, amount: c.entry?.amount ?? null, cashCode: offsetCode, cashName: offsetName });
            if (!ok || c.bankId == null) continue;
            const w = await setLine(c.bankId, { status: "matched", exception_reason: null }, "pipeline:unsure-line-matched");
            if (w && w.ok !== false) { const at = exceptions.findIndex((x) => String(x.lineId) === String(c.bankId)); if (at >= 0) exceptions.splice(at, 1); }
          }
        }
      }
      const pr = planPayrollBankLines(plan2.standalone, invoicesRef.current || invoices);
      for (const txn of pr.rest) { const line = byLineId.get(String(txn.id)); if (line) await directBook(line, txn); }
      for (const t of pr.matched) { const line = byLineId.get(String(t.line?.id ?? t.line)); if (line) await setLine(lineDbId(line), { status: "matched" }); }   // register already booked the cash — no double-count
      for (const t of pr.incomplete) { const line = byLineId.get(String(t.id)); if (line) { exceptions.push(excOf(line, "unmatched")); await setLine(lineDbId(line), { status: "excepted", exception_reason: "unmatched" }); } }
    }

    try { await loadAllData(); } catch {}

    // ── Reconciliation (only when the plan says to attempt; NEVER a second recon for an attested month). ──
    let balanceDiscrepancy = null, reconciled = false;
    if (plan.reconciliation.attempt && stmt) {
      const booksBalance = reconBooksBalance(invoicesRef.current, [cashCode], { asOf: stmt.period_end });
      const stmtEnding = stmt.stated_ending_balance;
      // C187 — the STILL-outstanding chain (prior items not yet cleared) nets the difference the
      // same way ReconView does, instead of a hardcoded 0.
      const outstandingSigned = stillOutstandingSigned(plan.stillOutstanding);
      const difference = reconcileDifference({ statementBalance: stmtEnding, booksBalance, outstandingSigned, unmatchedBankSigned: 0, liability: owedAccount(account) });   // C669; C670 — by the ledger code
      if (exceptions.length === 0 && canCompleteReconciliation({ statementBalance: String(stmtEnding == null ? "" : stmtEnding), difference })) {
        await completePipelineReconciliation({ account, periodStart: stmt.period_start, periodEnd: stmt.period_end, statementBalance: stmtEnding, booksBalance, difference, outstandingBooks: candidatesToOutstandingBooks(plan.stillOutstanding) });
        reconciled = true;
      } else if (Math.abs(Number(difference) || 0) >= 0.005) {
        balanceDiscrepancy = { diff: difference };   // statement-level exception; do NOT complete
        await setStmt({ status: "attention" });
      }
    }

    const finalStatus = pipelineStatementStatus({ exceptionCount: exceptions.length, balanceDiscrepancy });
    await setStmt({ status: finalStatus });
    try { await loadStatementExceptions(currentCompany.id); } catch {}
    // C192 — if any checked write failed during this run, SAY SO (plain language) and record the
    // failure detail in the audit log. Silent partial persistence is what this whole commit ends.
    const wf = getWriteFailures();
    if (wf.count > 0) {
      logAudit("pipeline_write_failures", `${wf.count} checked write${wf.count === 1 ? "" : "s"} failed during the statement pipeline`, null, { statement_id: statementId, count: wf.count, records: wf.records });
    }
    showNotification(
      pipelineOutcomeCopy({ plan, bookedCount, clearedCount: clearedOutstandingCount, exceptionCount: exceptions.length, balanceDiscrepancy, reconciled }) + writeFailureSentence(wf.count),
      (finalStatus === "complete" && wf.count === 0) ? "success" : "info"
    );

    // Only still-pending/excepted lines remain for the Bank Import review screen (item 4).
    // C191 — resolve through the SAME id map: this set is compared against lineDbId(l) below, so a
    // non-DB exception id would filter every excepted line out of `remaining` and the review screen
    // would stay empty (the second half of the live bug — invisible in the DB AND in the UI).
    const exceptionIds = new Set(exceptions.map((e) => String(resolveLineDbId(e.lineId))));
    const left = parsedLines.filter((l) => exceptionIds.has(lineDbId(l))).map((l) => ({ ...l, needs_review: true, checked: false }));
    left.writeFailures = wf.count;   // C713 — the caller's sentence must carry it (one notification survives)
    left.answerable = exceptions.filter((e) => OWNER_ANSWERABLE_REASONS.has(e.reason)).length;   // C713 — what an owner can answer on Home
    return left;
  };

  // ★ C606 — THE LINES DECIDE THEIR ACCOUNT, NOT THE PICKER. The statement's lines are kept
  // app-wide; Bank Import's account picker is the screen's own state and resets to the FIRST
  // account when you leave and come back. Booking the leftovers then used whatever the picker
  // showed — a card statement's charges booked against the checking account. Lines read for an
  // account are booked to that account.
  const accountForBankLines = (lines = [], fallback = null) => {
    const boundId = (lines || []).find(t => t && t._accountId != null)?._accountId;
    if (boundId == null) return fallback;
    return (bankAccounts || []).find(a => String(a.id) === String(boundId)) || fallback;
  };
  const bookBankTransactions = async (picked = null) => {
    const account = accountForBankLines(bankTransactions, picked);
    // P0 (bank-import N× duplication): hard re-entrancy guard. Without it, a second
    // invocation while the awaits are in flight (double-click, an effect re-firing, a
    // re-render re-triggering the Book button) re-books the SAME selected set — each line
    // posting once per invocation. The guard holds for the entire async run and the review
    // rows are only cleared on success, so each selected line books exactly once.
    if (bankBookingRef.current) { showNotification("Still booking the previous batch — one moment…", "info"); return; }
    bankBookingRef.current = true;
    setBankProcessing(true);
    try {
    const toBook = bankTransactions.filter(t => t.checked);
    if (toBook.length === 0) { showNotification("Select at least one transaction to book.", "error"); return; }
    // C185 — the persisted statement these lines belong to (captured BEFORE the review rows are
    // cleared on success), so the post-booking sweep can advance its lines' status.
    const stmtId = (bankTransactions.find(t => t._stmtId) || {})._stmtId || null;

    // O69-D / O57: offset by the account this statement belongs to, not hardcoded Cash.
    const offsetCode = (account && account.gl_code) || rc("cash");
    const offsetName = (account && account.gl_code && getAccountByCode(offsetCode)?.name) || rn("cash");
    const runMatching = shouldRunApMatching(account);   // false for credit_card (O69-C)

    // Each checked line → a real, balanced direct-book via the shared builder (direction
    // by type, offset by account): expense → Dr Expense / Cr <offset>; revenue → reverse.
    const buildEntry = (t) => ({
      id: t.id, booked_at: new Date().toISOString(),
      ...buildBankLineEntry(
        // carry `reasoning` (the categorizer's GL-choice rationale) so the booked entry's
        // detail shows real classification reasoning, not the "imported from..." provenance.
        { id: t.id, date: t.date, description: t.description, vendor: t.vendor, amount: t.amount, ...(typeof t.money_in === "boolean" ? { money_in: t.money_in } : {}), type: t.type, gl_code: t.gl_code, gl_name: t.gl_name, confidence: t.confidence, reasoning: t.reasoning, rule_applied: t.rule_applied },
        { offsetCode, offsetName }
      ),
    });
    const persistDirect = async (lines) => {
      let booked = 0, failed = 0;
      for (const t of lines) {
        const entry = buildEntry(t);
        setInvoices(prev => [entry, ...prev]);            // optimistic add
        const jeId = await bookToDb(entry);                // persists, or rolls the add back on fail
        if (jeId) booked++; else failed++;
      }
      return { booked, failed };
    };

    // ── CREDIT CARD (O69-C): a card charge CREATES a liability (Dr Expense / Cr 2200) —
    // it does NOT clear an open payable. Skip AP-matching entirely; direct-book + persist
    // every selected charge. (The rare "paid a vendor bill by card" case is an explicit
    // opt-in deferred under O69 — it would post Dr A/P / Cr 2200, not Cr Cash.) ──────────
    if (!runMatching) {
      const { booked, failed } = await persistDirect(toBook);
      setBankTransactions(prev => prev.filter(t => !t.checked));
      setBankFileName("");
      if (booked > 0) checkWatchTriggers(toBook.map(buildEntry), unknownDocs);
      try { await loadAllData(); } catch {}
      await linkStatementLinesAfterBooking(stmtId, account);   // C185 — advance statement-line status + stamp bank_account_id
      try { await loadStatementExceptions(currentCompany.id); } catch {}   // C195(1) — resolved lines must leave the Review queue immediately
      // C198·1 (i) + C198·2 (a2/a4) — advance the statement, then either reconcile it
      // automatically (verified tie) or offer the session; advance the intake row too.
      try { await settleStatementAftermath(stmtId, { account }); } catch {}
      showNotification(
        bookingToastCopy({ booked, failed }),                              // C195(6) — count what actually happened
        failed === 0 ? "success" : "error"
      );
      return;
    }

    // ── BANK ACCOUNT: a bank debit CAN legitimately clear an open payable, so keep
    // AP-matching. Use the proven planBankImport split so a matched line posts ONLY its
    // clearing (no double-count) and genuinely-new lines are direct-booked + PERSISTED. ──
    const parsedTxns = toBook.map(t => ({ id: t.id, date: t.date, description: t.description, vendor: t.vendor, amount: t.amount, ...(typeof t.money_in === "boolean" ? { money_in: t.money_in } : {}), type: t.type, gl_code: t.gl_code, gl_name: t.gl_name, confidence: t.confidence, reasoning: t.reasoning, rule_applied: t.rule_applied }));
    // Candidate open items from GL TRUTH (a live clearing JE links a settled bill), NOT a stale
    // payment_status flag. Built here, BEFORE persistDirect books anything → pristine pre-import set.
    // The review screen previews the SAME deterministic matches (BankView's bankPreview), so what
    // shows is what books for every confident A/R/A/P clearing.
    const openItems = matchableOpenItems(invoicesRef.current || invoices, {
      arCode: rc("accounts_receivable"), apCode: rc("accounts_payable"), accruedCode: rc("accrued_liabilities"),
    });
    const { autoCleared, queue, deterministicCount = 0, llmCount = 0 } = await runMatchingEngine(parsedTxns, openItems);
    const plan = planBankImport({
      parsedTxns, autoCleared, queue, openItems,
      codes: { apCode: rc("accounts_payable"), accruedCode: rc("accrued_liabilities"), arCode: rc("accounts_receivable"), cashCode: offsetCode, cashName: offsetName },
    });

    // Post clearings — record success only when the JE actually committed (O69-B).
    let clearedOk = 0, clearFailed = 0;
    for (const c of plan.clears) {
      const ok = await markBillPaid(c.invoiceId, { side: c.side, method: "bank_transfer", paidDate: c.date || null, amount: c.entry?.amount ?? null, cashCode: offsetCode, cashName: offsetName });
      if (ok) clearedOk++; else clearFailed++;
    }
    // O72: before direct-booking the "new" lines, pull out payroll NET-pay lines. Ones that
    // MATCH a booked payroll register run are SUPPRESSED (the register already recorded that
    // cash disbursement — booking again would double-count salaries). Ones with NO register are
    // booked at net but FLAGGED incomplete (low confidence + note → O49 review), never silently
    // treated as full salary.
    const pr = planPayrollBankLines(plan.standalone, invoicesRef.current || invoices);
    // Genuinely-new (unmatched) NON-payroll lines → direct-book + PERSIST (O69-A).
    const { booked, failed: bookFailed } = await persistDirect(pr.rest);
    // Payroll-with-no-register → book net + flag incomplete.
    let payrollIncompleteBooked = 0, payrollIncompleteFailed = 0;
    for (const t of pr.incomplete) {
      const entry = buildEntry(flagIncompletePayroll(t));
      setInvoices(prev => [entry, ...prev]);
      const jeId = await bookToDb(entry);
      if (jeId) payrollIncompleteBooked++; else payrollIncompleteFailed++;
    }
    const payrollMatched = pr.matched.length;   // suppressed — reconciled to a register, no double-count
    if (payrollMatched > 0) logAudit("payroll_bank_matched", `${payrollMatched} payroll net-pay bank line(s) matched an uploaded register — not re-booked (no double-count)`);
    // Low-confidence / unclearable → manual review (carry the offset for a later dismiss).
    if (plan.review.length > 0) setMatchQueue(prev => [...plan.review.map(m => ({ ...m, importOffsetCode: offsetCode, importOffsetName: offsetName })), ...prev]);

    setBankTransactions(prev => prev.filter(t => !t.checked));
    setBankFileName("");
    if (booked > 0) checkWatchTriggers(pr.rest.map(buildEntry), unknownDocs);
    try { await loadAllData(); } catch {}
    await linkStatementLinesAfterBooking(stmtId, account);   // C185 — advance statement-line status (booked/matched) + stamp bank_account_id
    try { await loadStatementExceptions(currentCompany.id); } catch {}   // C195(1) — resolved lines must leave the Review queue immediately
    // C198·1 (i) + C198·2 (a2/a4) — same on the A/P-matching branch.
    try { await settleStatementAftermath(stmtId, { account }); } catch {}
    const failN = clearFailed + bookFailed + payrollIncompleteFailed;
    const totalBooked = booked + payrollIncompleteBooked;
    // Surface the matcher breakdown so the deterministic vs LLM contribution is visible WITHOUT
    // the console (deterministic should carry the exact-match cases every time — if this shows
    // "deterministic: 0" on an exact-name+amount import, the pre-matcher isn't seeing the data).
    // C195(6) — TRUTHFUL toast: lead with what was actually recorded in THIS action; the matcher
    // breakdown appears only when matching happened (the live "0 / 0 after booking 5" bug).
    showNotification(
      bookingToastCopy({ cleared: clearedOk, booked: totalBooked, payrollMatched, payrollFlagged: payrollIncompleteBooked,
        needReview: plan.review.length, failed: failN, deterministic: deterministicCount, llm: llmCount }),
      failN ? "error" : "success"
    );
    if (plan.review.length > 0) setView("matching");
    } finally {
      bankBookingRef.current = false;
      setBankProcessing(false);
    }
  };

  // ── CONTRACT HANDLER ─────────────────────────────────────────────────────────
  const CONTRACT_TYPES = {
    loan: { label:"Loan / Debt", color:"var(--sc-error)", icon:"bank" },
    revenue_contract: { label:"Revenue Contract", color:"var(--sc-success)", icon:"trend" },
    lease: { label:"Lease", color:"var(--sc-warning)", icon:"building" },
    subscription_paid: { label:"Subscription (Paid)", color:"var(--sc-gold)", icon:"card" },
    subscription_received: { label:"Subscription (Received)", color:"var(--sc-gold)", icon:"box" },
    equipment_financing: { label:"Equipment Financing", color:"#EC4899", icon:"gear" },
    service_agreement: { label:"Service Agreement / Retainer", color:"#14B8A6", icon:"users" },
  };

  const handleContractFile = async (file) => {
    if (!file) return;
    const v = validateUpload(file, "document");   // size + type guard (CR-34)
    if (!v.ok) { showNotification(v.error, "error"); return; }
    if (!(await guardImport(file, "contract"))) return;   // misroute guard
    const ext = "." + file.name.split(".").pop().toLowerCase();   // used below for mediaType
    // O60 Phase 2: log the contract's ARRIVAL to the intake ledger.
    const contractIntakeId = (typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now());
    logIntake(contractIntakeId, file, "contract");
    setContractProcessing(true);
    const contractCid = currentCompany?.id;   // C613
    try {
      const base64 = await fileToBase64(file);
      const mediaType = ext===".pdf" ? "application/pdf" : `image/${ext.slice(1)}`;

      // ── CALL 1: Extract contract terms + Day 1 entry only ────────────────
      const res1 = await fetch(AI_PROXY_URL, {
        method:"POST", headers:getAuthHeaders(),
        body: JSON.stringify({
          profile: "extract-contract",   // model/max_tokens/system server-owned; chart via untrusted slot
          slots: { CHART: BOOKABLE_ACCOUNTS.map(a=>`${a.code} - ${a.name} (${a.category})`).join("\n") },
          messages:[{role:"user", content:[
            {type: ext===".pdf"?"document":"image", source:{type:"base64", media_type:mediaType, data:base64}},
            {type:"text", text:"Extract all contract terms and generate the Day 1 journal entry only."}
          ]}]
        })
      });

      const data1 = await okAIResponse(res1);
      if (!data1.content) throw new Error(`API error: ${JSON.stringify(data1)}`);
      // ★ C613 — the read took a while; if the company changed meanwhile, this contract belongs
      // to the one it was dropped in, not the one now on screen. Nothing is saved; it is said.
      if (!stillOn(contractCid)) {
        showNotification(`You switched companies while we were reading ${file.name}, so it wasn't saved. Add it again in the company it belongs to.`, "info");
        setContractProcessing(false);
        return;
      }
      const contract = aiJson(data1, {});

      // O89 — the ASC 842 / ASC 606 entry generation moved to `contractEntries.js` so it can
      // be tested; the extraction call and the persistence stayed here. `calcASC842` was
      // already a tested library function — turning its schedule into JOURNAL ENTRIES was not,
      // and that is the half that decides what actually reaches the books.
      const planned = planContractEntries({ contract, rc, rn, today: todayLocal(), defaultIbr: DEFAULT_IBR });
      const monthlyEntries = planned.monthlyEntries;

      // Combine Day 1 + monthly entries
      const allEntries = [...(contract.journal_entries||[]), ...monthlyEntries];
      contract.journal_entries = allEntries;

      const saved = {
        ...contract,
        id: Date.now(),
        file_name: file.name,
        uploaded_at: new Date().toISOString(),
        posted_entries: [],
      };
      setContracts(prev => [saved, ...prev]);
      setSelectedContract(saved);
      setContractView("detail");
      const kept = await persistContract(saved);
      markIntake(contractIntakeId, INTAKE_STATUS.HELD, { detail: "contract imported — review/post in Contracts" });   // terminal: accounted for
      if (!kept?.ok) {
        showNotification(`Contract read — ${contract.journal_entries?.length||0} entries drafted — but we couldn't save it, so it will be gone if you reload. ${kept?.error || ""}`.trim(), "error");
        return;
      }
      showNotification(`Agreement read — ${contract.journal_entries?.length||0} ${(contract.journal_entries?.length||0)===1?"entry":"entries"} prepared ✓`);
    } catch(e) {
      const msg = e?.message || String(e);
      markIntake(contractIntakeId, INTAKE_STATUS.FAILED, { detail: `contract analysis error: ${msg}` });   // non-terminal → surfaced
      showNotification(`Contract analysis failed: ${msg}`, "error");
      console.error("Contract error:", e);
    }
    setContractProcessing(false);
  };

  // Build the canonical ONE-entry-N-lines payload for a contract journal entry.
  // Every line (ROU asset, lease liabilities, deferred revenue, prepaid, revenue,
  // expense) goes into a SINGLE balanced entry — NOT one 2-line JE per line, which
  // double-counted (revenue/expense landing on both a primary and an offset leg).
  const buildContractEntry = (contract, entry) => buildJournalEntry({
    lines: (entry.lines || []).map(l => ({
      code: l.account_code, name: l.account_name,
      debit: Number(l.debit) || 0, credit: Number(l.credit) || 0,
    })),
    date: entry.date,
    description: `${contract.counterparty || ""} – ${entry.description}${entry.memo ? ` (${entry.memo})` : ""}`,
    source: "contract",
    meta: { ai_reasoning: `Posted from contract (GAAP/ASC 842): ${contract.description || ""}`, contract_id: contract.id },
  });

  const postContractEntry = (contract, entryIdx) => moneyMoves.current.run(`contract:${contract?.id}:${entryIdx}`, () => postContractEntryOnce(contract, entryIdx));
  const postContractEntryOnce = async (contract, entryIdx) => {
    const entry = contract.journal_entries?.[entryIdx];
    if (!entry) return;
    const je = buildContractEntry(contract, entry);
    if (!je.balanced) { showNotification("Contract entry doesn't balance — not posted.", "error"); return; }
    const jeId = await persistMultiLineEntry(je);
    if (!jeId) return;   // failure already surfaced by persistMultiLineEntry

    const updatedContract = {...contract, posted_entries: [...(contract.posted_entries||[]), entryIdx]};
    setContracts(prev => prev.map(c => c.id===contract.id ? updatedContract : c));
    setSelectedContract(prev => prev ? ({...prev, posted_entries: [...(prev.posted_entries||[]), entryIdx]}) : prev);
    const marker = await persistContract(updatedContract);
    // Reflect the single posted multi-line entry (no per-line expansion / double count).
    try { await loadAllData(); } catch {}
    if (!marker?.ok) {
      // The entry IS in the books; what failed is the record that it is. Said, because a
      // reload will offer this entry again and the second click would post it twice.
      logAudit("contract_posted_marker_failed", `Posted contract entry ${entryIdx} for ${contract.counterparty || contract.file_name} but couldn't record it as posted: ${marker?.error || "unknown"}`, null, { contract_id: contract.db_id || null, entryIdx, journal_entry_id: jeId });
      showNotification(`Posted to the ledger — but we couldn't record that it's been posted. Don't post this entry again.`, "error");
      return;
    }
    showNotification(`Journal entry posted to ledger ✓`);
  };

  const postAllContractEntries = (contract) => moneyMoves.current.run(`contract:${contract?.id}`, () => postAllContractEntriesOnce(contract));
  const postAllContractEntriesOnce = async (contract) => {
    const unpostedIndexes = (contract.journal_entries || [])
      .map((_, i) => i)
      .filter(i => !(contract.posted_entries || []).includes(i));
    if (unpostedIndexes.length === 0) return;

    const posted = [];
    for (const idx of unpostedIndexes) {
      const entry = contract.journal_entries[idx];
      if (!entry) continue;
      const je = buildContractEntry(contract, entry);
      if (!je.balanced) { showNotification(`Entry ${idx + 1} doesn't balance — skipped.`, "error"); continue; }
      const jeId = await persistMultiLineEntry(je);
      if (jeId) posted.push(idx);
    }
    if (posted.length === 0) return;

    const allPosted = [...(contract.posted_entries || []), ...posted];
    const updatedContract = {...contract, posted_entries: allPosted};
    setContracts(prev => prev.map(c => c.id === contract.id ? updatedContract : c));
    setSelectedContract(prev => prev ? updatedContract : prev);
    const marker = await persistContract(updatedContract);
    try { await loadAllData(); } catch {}
    if (!marker?.ok) {
      logAudit("contract_posted_marker_failed", `Posted ${posted.length} contract entries for ${contract.counterparty || contract.file_name} but couldn't record them as posted: ${marker?.error || "unknown"}`, null, { contract_id: contract.db_id || null, posted });
      showNotification(`Posted ${posted.length} entr${posted.length === 1 ? "y" : "ies"} to the ledger — but we couldn't record that they've been posted. Don't post them again.`, "error");
      return;
    }
    showNotification(`✓ Posted ${posted.length} entr${posted.length === 1 ? "y" : "ies"} to ledger`);
  };

  // ── MATCHING ENGINE ───────────────────────────────────────────────────────────

  // Run matching engine against a set of new bank transactions
  const runMatchingEngine = async (newBankTxns, currentInvoices) => {
    if (!newBankTxns?.length || !currentInvoices?.length) return { autoCleared: [], queue: [], deterministicCount: 0, llmCount: 0 };

    // ── 1) DETERMINISTIC PASS — runs FIRST, before any early return, independent of the LLM.
    // Pure, no AI: exact amount + normalized name, side keyed on the A/R/A/P OFFSET code (not a
    // `type` string). Its matches are AUTHORITATIVE and survive to booking regardless of what
    // the LLM does. (The wiring bug this fixes: the old `if (openPayables==0 && openReceivables
    // ==0) return []` guard sat BEFORE this and was computed from a `type` string — when `type`
    // drifted, both were empty and the ENTIRE engine returned [] before the deterministic matcher
    // ran, so the flaky LLM was the only matcher → nondeterministic 0/1-of-3 on identical input.)
    const arCodeForMatch = rc("accounts_receivable");
    const apCodeForMatch = rc("accounts_payable");
    const accruedForMatch = rc("accrued_liabilities");
    // Candidate universe = ONLY genuinely open items (no settlement linked). Filtering HERE (not
    // just at the call site) makes BOTH callers safe: one passes matchableOpenItems already
    // (idempotent), the other passes the raw ledger. Without it, settled clearing entries (Dr A/P
    // / Cr Cash) carry an A/P leg and get proposed as matches — the O83 Feb cross-month wrong
    // matches (Feb debits ↔ January's already-settled payments).
    const openUniverse = matchableOpenItems(currentInvoices, { arCode: arCodeForMatch, apCode: apCodeForMatch, accruedCode: accruedForMatch });
    const matchTrace = [];
    const deterministic = autoMatchBankLines(newBankTxns, openUniverse, { arCode: arCodeForMatch, apCode: apCodeForMatch, trace: matchTrace });
    try {
      console.info(`[bank-match] DETERMINISTIC matched: ${deterministic.length}/${newBankTxns.length}`, deterministic.map(m => ({ bank: m.bank_txn_id, inv: m.invoice_ids, side: m.match_type })));
      // ★ THE EVIDENCE THE TIGHTEN-THE-BANK-RAIL DECISION ASKED FOR, and it only exists if a
      // real drive prints it. The bank rail accepts a party name when either normalised name
      // CONTAINS the other; the invoice rail demands exact equality. `substring` counts the
      // matches that ONLY the loose rule permitted — if a full drive returns 0, tightening
      // costs nothing observable and the decision is easy; if it returns a number, each one
      // is a case to look at by hand BEFORE tightening. Nobody knows this number today.
      console.info("[bank-match] name-agreement census:", nameMatchCensus(deterministic));
      // ★ C825 — the per-row lists carry vendors and amounts, so they print only in development: in production the
      // console is readable by extensions and anyone at the computer, and Sentry copies console lines into its
      // breadcrumbs. The census above is counts only and stays.
      if (import.meta.env.DEV) {
      console.info("[bank-match] candidates:", currentInvoices.filter(i => (arCodeForMatch && (String(i.secondary_gl_code)===String(arCodeForMatch)||String(i.gl_code)===String(arCodeForMatch))) || (apCodeForMatch && (String(i.secondary_gl_code)===String(apCodeForMatch)||String(i.gl_code)===String(apCodeForMatch)))).map(i => ({ id: i.id, vendor: i.vendor, amount: i.amount, type: i.type, gl: i.gl_code, off: i.secondary_gl_code })));
      console.info("[bank-match] bank lines:", newBankTxns.map(t => ({ id: t.id, vendor: t.vendor, amount: t.amount, type: t.type })));
      for (const r of matchTrace) console.info(`  · ${r.matched ? "✓ MATCHED" : "✗ no match"} — ${r.vendor} $${r.amount}${r.matched ? ` → ${r.invoiceId} (${r.side})` : ` — ${r.reason}`}`);
      }
    } catch {}

    const handledBankIds = new Set(deterministic.map(m => String(m.bank_txn_id)));
    const handledInvIds  = new Set(deterministic.flatMap(m => (m.invoice_ids || []).map(String)));
    const remainingTxns  = newBankTxns.filter(t => !handledBankIds.has(String(t.id)));
    // Side split for the LLM of ONLY what deterministic didn't take — from the OPEN universe
    // (settled clearing entries are already excluded), split by the A/P vs A/R OFFSET leg (not a
    // `type` string): payables carry the A/P (or accrued) leg, receivables the A/R leg.
    const hasLeg = (i, code) => code != null && (String(i.gl_code) === String(code) || String(i.secondary_gl_code) === String(code));
    const remainPayables    = openUniverse.filter(inv => (hasLeg(inv, apCodeForMatch) || hasLeg(inv, accruedForMatch)) && !handledInvIds.has(String(inv.id)));
    const remainReceivables = openUniverse.filter(inv => hasLeg(inv, arCodeForMatch) && !handledInvIds.has(String(inv.id)));

    // 2) Nothing left for the LLM → return the DETERMINISTIC set (never []).
    if (remainingTxns.length === 0 || (remainPayables.length === 0 && remainReceivables.length === 0)) {
      return { autoCleared: deterministic, queue: [], deterministicCount: deterministic.length, llmCount: 0 };
    }

    
    try {
      const res = await fetch(AI_PROXY_URL, {
        method: "POST", headers: getAuthHeaders(),
        body: JSON.stringify({
          profile: "match-transactions",   // model/max_tokens/system server-owned; match data via untrusted slot
          slots: { MATCH_DATA:
`BANK TRANSACTIONS (new):
${JSON.stringify(remainingTxns.map(t => ({ id: t.id, date: t.date, description: t.description, vendor: t.vendor, amount: t.amount, type: t.type })))}

OPEN PAYABLES (unpaid expenses):
${JSON.stringify(remainPayables.map(i => ({ id: i.id, vendor: i.vendor, description: i.description, amount: i.amount, date: i.date, gl_code: i.gl_code, gl_name: i.gl_name, balance_remaining: i.balance_remaining || i.amount })))}

OPEN RECEIVABLES (uncollected revenue):
${JSON.stringify(remainReceivables.map(i => ({ id: i.id, vendor: i.vendor, description: i.description, amount: i.amount, date: i.date, gl_code: i.gl_code, gl_name: i.gl_name, balance_remaining: i.balance_remaining || i.amount })))}` },
          messages: [{ role: "user", content: "Match the bank transactions against the open payables and receivables provided in the instructions." }]
        })
      });

      const data = await okAIResponse(res);
      const result = aiJson(data, {});
      const matches = result.matches || [];

      // O89 — the ACCEPT/REFUSE rules moved to `llmMatchFilter.js` so they can be tested;
      // this reads the model's answer and hands it over. Every rule in there exists because
      // something went wrong once, and none of them could be exercised while they lived in a
      // 126-line component function.
      //
      // ★★ ONE DELIBERATE BEHAVIOUR CHANGE, NOT A REFACTOR: the old loop never added an
      // accepted bank line to `handledBankIds`, so TWO model proposals naming the same bank
      // line (with different open items) were BOTH accepted — and `autoCleared` feeds
      // `planBankImport`, so that clears the same money twice. Splitting one line across
      // several proposals is not how partials are modelled here (`amount_remaining` lives
      // INSIDE a match), so a second proposal for a line already taken is a model error, and
      // it is now refused and counted.
      const planned = planLlmMatches({
        matches, deterministic, openUniverse, bankTxns: newBankTxns,
        id: (n) => Date.now() + Math.random() + n,
        createdAt: new Date().toISOString(),
      });
      const { autoCleared, queue, dropped } = planned;
      // ★ DROPS ARE COUNTED NOW, NOT JUST WARNED ABOUT: a model proposing nothing usable and a
      // model proposing nothing looked identical in the log.
      if (dropped.length) {
        try { console.info("[bank-match] proposals refused:", dropped.reduce((a, d) => ({ ...a, [d.reason]: (a[d.reason] || 0) + 1 }), {})); } catch {}
      }
      try { console.info(`[bank-match] LLM added: ${autoCleared.length - deterministic.length} · total autoCleared: ${autoCleared.length}`); } catch {}
      return { autoCleared, queue, deterministicCount: deterministic.length, llmCount: autoCleared.length - deterministic.length };
    } catch(e) {
      // LLM failed/timed out — NEVER zero out the deterministic matches; they stand alone.
      console.error("Matching engine error (deterministic matches retained):", e);
      return { autoCleared: deterministic, queue: [], deterministicCount: deterministic.length, llmCount: 0 };
    } finally {
      
    }
  };

  // Apply a confirmed match — posts clearing journal entry and marks invoices as matched
  const applyMatch = (matchRecord) => moneyMoves.current.run(`match:${matchRecord?.id}`, () => applyMatchOnce(matchRecord));
  const applyMatchOnce = async (matchRecord) => {
    const { invoice_ids, match_type, amount_remaining, bank_txn } = matchRecord;
    // Precise side check — "ap_clear".includes("ar") is true (the "ar" in "cle-ar"),
    // which would mis-post an AP clear as an AR collection. See isArMatch.
    const isAR = isArMatch(match_type);
    // ★ C710 — a different amount is never cleared as if it were the whole bill, nor dropped as a
    // "partial" that saves nothing: it stays here, and the owner is told the two ways forward
    const amountProblem = matchAmountProblem(matchRecord, invoicesRef.current || []);
    // ★ C718 — LESS THAN IS OWED, ON ONE ITEM: A PART-PAYMENT, RECORDED. The advice used to be
    // "Dismiss" — which booked the deposit as new income while the invoice stayed owed (revenue
    // counted twice). More than is owed is still not matched: the line stays for a decision.
    const partialPay = amountProblem && amountProblem.partial && (invoice_ids || []).length === 1;
    if ((amountProblem && !partialPay) || (!amountProblem && amount_remaining && amount_remaining >= 0.01)) {
      const p = amountProblem || { bank: Math.abs(Number(bank_txn?.amount) || 0), owed: null };
      showNotification(p.owed != null && p.bank > p.owed
        ? `The bank shows ${fmtMoney(p.bank)} but only ${fmtMoney(p.owed)} is owed on this ${isAR ? "invoice" : "bill"}, so it wasn't matched — it stays here for a decision.`
        : `The bank shows ${fmtMoney(p.bank)}, which pays part of more than one ${isAR ? "invoice" : "bill"} — match it to one at a time.`, "error");
      logAudit("match_amount_mismatch", `Kept in review: bank ${fmtMoney(p.bank)} vs ${p.owed != null ? fmtMoney(p.owed) : "partial"}`, null, { match_id: matchRecord?.id || null });
      return;
    }
    const isPaid = true;

    if (isPaid) {
      // Full match → canonical collection/payment posting (AR: Dr Cash / Cr A/R ·
      // AP: Dr A/P / Cr Cash) AND persist the flag. Replaces the old local-only
      // clearing entry (setInvoices, never bookToDb) + local flag flip.
      // O69-B (trust-critical): a match is "cleared" ONLY if EVERY markBillPaid actually
      // committed a JE. markBillPaid returns false (no JE) for a local-only / unpersisted
      // id — we must NOT record success on a write that didn't happen. On failure, leave
      // the match IN the queue (in-review), surface the error, and bail before history.
      const results = [];
      for (const id of (invoice_ids || [])) {
        results.push(await markBillPaid(id, { side: isAR ? "ar" : "ap", method: "bank_transfer", paidDate: bank_txn?.date || null, cashCode: matchRecord.importOffsetCode || null, cashName: matchRecord.importOffsetName || null,
          ...(partialPay ? { amount: amountProblem.bank } : {}) }));   // C718
      }
      try { await loadAllData(); } catch {}
      if (!allClearingsPosted(results)) {
        logAudit("match_apply_failed", `Match for ${bank_txn?.vendor || bank_txn?.description || "transaction"} couldn't post a clearing entry — left in review (nothing cleared)`);
        showNotification("Couldn't post the clearing entry — nothing was cleared; left in review.", "error");
        return;   // do NOT remove from queue, do NOT record to history, do NOT claim success
      }
      // ★ C631 — AND THE STATEMENT LINE LEARNS IT. Confirming a match here cleared the bill and left
      // the stored statement line "excepted / unmatched", so the review exception stayed open and
      // the statement never read settled. The same GL-truth sweep the import uses links it now.
      const stmtId = bank_txn?._stmtId || null;
      if (stmtId) {
        const lineAcct = (bankAccounts || []).find(b => String(b.id) === String(bank_txn?._accountId)) || (matchRecord.importOffsetCode ? { gl_code: matchRecord.importOffsetCode } : null);
        try { await linkStatementLinesAfterBooking(stmtId, lineAcct); await loadStatementExceptions(currentCompany.id); } catch (e) { console.warn("[match] statement line link skipped:", e?.message || e); }
      }
    }   // C710 — the old "partial" branch saved nothing and dropped the match; a partial is refused above

    // Move from queue to history
    const confirmed = { ...matchRecord, status: "confirmed", confirmed_at: new Date().toISOString() };
    setMatchQueue(prev => prev.filter(m => m.id !== matchRecord.id));
    setMatchHistory(prev => [confirmed, ...prev]);
    showNotification(partialPay   // C718 — said from what was recorded: the part, and what is still owed
      ? `Recorded ${fmtMoney(amountProblem.bank)} toward ${bank_txn?.vendor || "it"} — ${fmtMoney(Math.round((amountProblem.owed - amountProblem.bank) * 100) / 100)} still owed ✓`
      : `Match confirmed — payment posted ✓`);
  };

  // "Dismiss" a proposed match means "not THAT match" — NOT "discard the line". The
  // bank line is a real transaction, so book it directly (in the correct direction
  // per buildBankLineEntry) using its AI categorization. Income/expense must never
  // silently vanish on dismiss. Was: just drop from the queue (stranded, unbooked).
  const dismissMatch = (matchId) => moneyMoves.current.run(`match:${matchId}`, () => dismissMatchOnce(matchId));
  const dismissMatchOnce = async (matchId) => {
    const m = (matchQueue || []).find(x => x.id === matchId);
    setMatchQueue(prev => prev.filter(x => x.id !== matchId));
    if (!m || !m.bank_txn) { showNotification("Match dismissed", "error"); return; }
    // Book against the import account's offset (Cr 2200 for a card), carried on the
    // queued match — not hardcoded Cash (O57 × C60).
    const offCode = m.importOffsetCode || rc("cash");
    const offName = m.importOffsetName || rn("cash");
    const entry = { id: Date.now() + Math.random(), booked_at: new Date().toISOString(),
      ...buildBankLineEntry(m.bank_txn, { offsetCode: offCode, offsetName: offName }) };  // reasoning = GL classification (classifyBankReason), not the dismiss provenance
    setInvoices(prev => [entry, ...prev]);
    const jeId = await bookToDb(entry);
    if (!jeId) { showNotification("Couldn't book the dismissed transaction — please try again", "error"); return; }
    logAudit("bank_line_booked_on_dismiss", `Booked ${entry.vendor || "transaction"} ${fmtMoney(entry.amount)} directly after dismissing a proposed match`, null, { je_id: String(jeId), amount: entry.amount, type: entry.type });
    showNotification(`Booked ${entry.vendor || "transaction"} as a new transaction ✓`, "success", async () => {
      // Same shape as the reversal undo above, same reason: an unchecked write in a warn-only
      // catch means a refused or zero-row undo is indistinguishable from a successful one.
      const undoRes = await checkedRowUpdate({
        supabase, table: "journal_entries", id: jeId, companyId: currentCompany.id,
        patch: { deleted_at: new Date().toISOString(), deleted_by: session?.user?.id || null },
        label: "dismiss-book:undo",
      });
      if (!undoRes.ok) {
        logAudit("booked_on_dismiss_undo_failed", `Couldn't undo the booking for ${entry.vendor || "transaction"} (${undoRes.reason})`, null, { journal_entry_id: String(jeId), reason: undoRes.reason });
        showNotification("Couldn't undo that — the transaction is still in your books. Nothing was lost; you can remove it from the transaction itself.", "error");
        return;   // ★ C604 — it fell through to "Removed ✓", which replaced the error a moment later
      }
      try { await loadAllData(); } catch {}
      showNotification("Removed ✓");
    });
  };

  // ── AP MANAGEMENT ENGINE ──────────────────────────────────────────────────────


  // ── WATCH TRIGGER ENGINE ──────────────────────────────────────────────────────
  // Runs after every new invoice/transaction is booked.
  // Checks new transactions against all active watch_for conditions on unknownDocs.
  const checkWatchTriggers = (newInvoices, currentUnknownDocs) => {
    const activeWatches = currentUnknownDocs.filter(d => !d.posted && d.watch_for?.length > 0);
    if (!activeWatches.length || !newInvoices.length) return;

    const matches = [];

    for (const doc of activeWatches) {
      for (const watch of (doc.watch_for || [])) {
        const keywords = (watch.trigger_vendor_keywords || []).map(k => k.toLowerCase());
        const amtMin = watch.trigger_amount_min || 0;
        const amtMax = watch.trigger_amount_max || Infinity;

        for (const inv of newInvoices) {
          const vendorLower = (inv.vendor || "").toLowerCase();
          const descLower = (inv.description || "").toLowerCase();
          const amt = inv.amount || 0;

          const vendorMatch = keywords.length === 0 || keywords.some(k => vendorLower.includes(k) || descLower.includes(k));
          const amountMatch = amtMax === Infinity ? true : (amt >= amtMin * 0.8 && amt <= amtMax * 1.2);

          if (vendorMatch && amountMatch) {
            matches.push({ docId: doc.id, docType: doc.document_type, inv, watch });
          }
        }
      }
    }

    if (matches.length === 0) return;

    // Record matches on the unknownDocs and notify
    setUnknownDocs(prev => prev.map(doc => {
      const docMatches = matches.filter(m => m.docId === doc.id);
      if (!docMatches.length) return doc;
      const newWatchMatches = [
        ...(doc.watch_matches || []),
        ...docMatches.map(m => ({
          matched_at: new Date().toISOString(),
          invoice_id: m.inv.id,
          vendor: m.inv.vendor,
          amount: m.inv.amount,
          date: m.inv.date,
          trigger_description: m.watch.trigger_description,
          suggested_entry_description: m.watch.suggested_entry_description,
          suggested_gl_code: m.watch.suggested_gl_code,
          suggested_gl_name: m.watch.suggested_gl_name,
        }))
      ];
      // C364 — the match is written to the row so a reload keeps it; a lost write is audited,
      // and the in-session copy still renders for this sitting.
      if (isDbUnknownDocId(doc.db_id) && currentCompany?.id) {
        checkedRowUpdate({ supabase, table: "unknown_documents", id: doc.db_id, companyId: currentCompany.id, patch: { watch_matches: newWatchMatches }, label: "unknownDocWatchMatch" })
          .then(r => { if (!r.ok) logAudit("unknown_doc_watch_persist_failed", `Couldn't record a watch match on ${doc.name} — it will be gone after a reload`, null, { doc_id: doc.db_id }); });
      }
      return { ...doc, watch_matches: newWatchMatches };
    }));

    // One notification per unique doc matched
    const uniqueDocs = [...new Set(matches.map(m => m.docType))];
    uniqueDocs.forEach(docType => {
      showNotification(`Watch triggered: ${docType} — a related transaction was just booked. Review in Needs Review.`);
    });
    setView && setHasUnread && setHasUnread(true);
  };

  // Persist AP workflow status onto the source journal_entries row. Returns
  // { ok, matched, error } so callers can VERIFY the write landed: `.select("id")`
  // makes PostgREST return the actually-updated rows, so a 0-row update (RLS
  // UPDATE policy not matching, or wrong id) is detectable — it otherwise returns
  // 204 with no error and looks like success. Resilient: warns, never throws.
  const persistApStatus = async (dbEntryId, fields) => {
    if (!dbEntryId || !currentCompany?.id) return { ok: false, matched: 0, error: "missing db id or company" };
    const { data, error } = await supabase.from("journal_entries")
      .update(fields).eq("id", dbEntryId).eq("company_id", currentCompany.id)
      .select("id");
    if (error) { console.warn("[AP] status persist failed (apply migration 003_ap_workflow.sql?):", error.message); return { ok: false, matched: 0, error: error.message }; }
    const matched = Array.isArray(data) ? data.length : 0;
    return { ok: matched > 0, matched, error: null };
  };

  const methodPretty = (m) => ({ ach:"ACH / Bank Transfer", check:"Check", wire:"Wire Transfer", card:"Credit Card", zelle:"Zelle", venmo:"Venmo", paypal:"PayPal", other:"Other" }[m] || String(m||"").toUpperCase());

  // ── CANONICAL PAYMENT STATE WRITER ──────────────────────────────────────────
  // The ONE function that marks a bill paid (AP) or an invoice collected (AR).
  // Every button and AI action funnels through it. It: (1) optimistically updates
  // in-session state, (2) writes the canonical fields to journal_entries, (3) RE-
  // READS the row to confirm the write persisted, and (4) on failure reverts the
  // optimistic change, toasts an error, and logs to Sentry + audit_log — so the UI
  // can never show a paid state the database doesn't have. side: "ap" | "ar".
  // C402 — one payment in flight per bill. The idempotency probe below reads the ledger
  // BEFORE posting, so two presses inside one round trip could both read "not yet paid"
  // and both post (C401's shape, on money). The second press runs nothing.
  const paymentsInFlight = useRef(makeKeyedInFlight());
  const markBillPaid = (entryId, opts = {}) => paymentsInFlight.current.run(entryId, () => markBillPaidOnce(entryId, opts));
  // ★ C605 — `cashCode`/`cashName`: WHICH ACCOUNT THE MONEY MOVED THROUGH. A payment cleared from
  // a savings or credit-card statement used to be posted against the main Cash account
  // whatever the statement was — the card's balance never fell, Cash fell instead, and neither
  // account's reconciliation could ever tie. Statement callers pass the statement's account;
  // a person marking a bill paid by hand still defaults to Cash.
  const markBillPaidOnce = async (entryId, { paidDate = null, method = "ach", reference = "", notes = "", side = "ap", cashCode = null, cashName = null, amount = null } = {}) => {
    const inv = (invoicesRef.current || []).find(i => String(i.id) === String(entryId) || String(i.db_entry_id) === String(entryId));
    // ★ C717 — said, not just logged: an invoice whose entry was deleted had a Mark paid that did
    // nothing at all, and an action with no visible effect is pressed again.
    if (!inv) { console.warn("[markBillPaid] no invoice for entryId", String(entryId)); showNotification("We couldn't find that entry in your books — it may have been deleted. Nothing was recorded.", "error"); return false; }
    // SIGNED-PERIOD guard (O83 Trap 2): a payment/collection dated into a signed month posts a
    // clearing JE that changes that month — block a BACKDATED mark-paid (reopen first). A normal
    // payment in the open month (incl. bank-import auto-clears dated at the statement line) proceeds.
    const effPayDate = paidDate || todayLocal();
    const payPeriod = signedPeriodForDate(effPayDate, signoffs);
    if (payPeriod) {
      showNotification(`${signedMonthLabel(payPeriod) || "That month"} is signed off — reopen it first to record a payment dated in it.`, "error");
      logAudit("signed_period_mutation_blocked", `Blocked mark-paid dated ${effPayDate} in signed period ${payPeriod}`, null, { period: payPeriod, date: effPayDate, action: "mark_paid" });
      return false;
    }
    // Always target the PARENT journal_entries.id (multi-line rows carry a synthetic
    // `${parentId}_${line}` id; one bill = one entry = one payment_status).
    const dbId = resolveEntryDbId(inv);
    // C468 — a bill canceled by a dated correction has nothing left to pay; a payment
    // against it would take cash out for a purchase the books no longer carry. GL-truth
    // (the live reversal), not the flattened stamp, so it cannot depend on a reload.
    if (dbId && alreadyReversed(invoicesRef.current, dbId)) {
      showNotification(`${inv.vendor || "That entry"} was already corrected — nothing is left to ${side === "ar" ? "collect" : "pay"} on it.`, "error");
      return false;
    }
    // ★ C718 — HOW MUCH IS STILL OWED, AND HOW MUCH THIS RECORDS. A payment of part of it is
    // posted and linked like any other, and the bill or invoice stays open for the rest (no paid
    // flag). Without an amount, "mark paid" records what's LEFT — never the original again.
    const owedTotal = dbId ? entryAmountsByBase(invoicesRef.current || []).get(String(dbId)) : null;
    const paidBefore = dbId ? (paidByBase(invoicesRef.current || []).get(String(dbId)) || 0) : 0;
    const remaining = owedTotal != null ? Math.round((owedTotal - paidBefore) * 100) / 100 : null;
    const payAmount = amount != null ? Math.round(Math.abs(Number(amount) || 0) * 100) / 100 : remaining;
    if (amount != null && remaining != null && payAmount > remaining + 0.005) {
      showNotification(`That's more than the ${fmtMoney(remaining)} still owed on ${inv.vendor || "it"} — nothing was recorded.`, "error");
      return false;
    }
    const isPartial = remaining != null && payAmount != null && payAmount > 0 && payAmount < remaining - 0.005;
    const who = session?.user?.email || "owner";
    const at = paidDate ? new Date(paidDate + "T12:00:00").toISOString() : new Date().toISOString();
    const newStatus = side === "ar" ? "collected" : "paid";
    const ref = (reference || "").trim(), note = (notes || "").trim();
    // Snapshot to revert to if the write doesn't persist.
    const snap = { payment_status: inv.payment_status, paid_at: inv.paid_at, collected_at: inv.collected_at,
      payment_method_used: inv.payment_method_used, matched: inv.matched,
      payment_reference: inv.payment_reference, payment_notes: inv.payment_notes };
    const apply = (patch) => setInvoices(prev => prev.map(i => String(i.id) !== String(inv.id) ? i : { ...i, ...patch }));

    if (!isPartial) apply({ payment_status: newStatus, payment_method_used: method, paid_at: at, matched: true,   // C718 — a part-payment leaves it open
      ...(side === "ar" ? { collected_at: at } : {}),
      payment_reference: ref || undefined, payment_notes: note || undefined });

    let postedPaymentId = null;                       // GL payment JE posted this call (for compensation)
    let alreadyPaid = false;                          // C710 — a live payment already linked: nothing new posted
    const fail = async (reasonForLog) => {
      apply(snap);                                    // revert the optimistic change
      // Compensation: if the GL payment entry was already posted, reverse it so we
      // never leave a GL movement without the paid flag (atomic-by-compensation).
      let compensationFailed = false;
      if (postedPaymentId) {
        // ★★ THE COMPENSATION IS THE WHOLE OF `O17`'s SAFETY, AND IT WAS AN UNCHECKED WRITE
        // INSIDE A `console.warn` CATCH. A payment posts in two steps — the GL movement,
        // then the paid flag — and this reversal is what makes a failure between them
        // recoverable. **If the reversal itself silently did nothing, the books held cash
        // leaving for a bill still shown as unpaid, and the only trace was a console line
        // nobody was reading.** PostgREST reports no error for an update that matched
        // nothing (C192), so "it didn't throw" was never evidence it worked.
        const c = await checkedRowUpdate({
          supabase, table: "journal_entries", id: postedPaymentId, companyId: currentCompany.id,
          patch: { deleted_at: new Date().toISOString(), deleted_by: session?.user?.id || null },
          label: "paymentCompensation",
        });
        compensationFailed = !c.ok;
        if (compensationFailed) {
          // ★ THIS IS NOT A RETRY-ABLE FAILURE AND MUST NOT BE DESCRIBED AS ONE. The
          // generic "please try again" would invite a SECOND payment entry on top of the
          // orphan — the O123 shape, in money rather than in reversals.
          logAudit("payment_compensation_failed",
            `Recorded a payment movement for ${inv.vendor || "an entry"} that couldn't be undone after the rest failed — the books show the money leaving but the bill is still open`,
            null, { entry_id: dbId ? String(dbId) : null, payment_entry_id: String(postedPaymentId), side });
          try { Sentry.captureMessage("payment_compensation_failure", { level: "error",
            tags: { kind: "payment_compensation_failure", side },
            extra: { payment_entry_id: String(postedPaymentId), entry_id: dbId ? String(dbId) : null } }); } catch {}
        }
        postedPaymentId = null;
      }
      showNotification(compensationFailed
        ? `We recorded the money leaving but couldn't finish marking ${inv.vendor || "this bill"} as paid, and couldn't undo it either. Don't try again — let us know and we'll correct it.`
        : "Couldn't save the payment — please try again", "error");
      try { Sentry.captureMessage("payment_persist_failure", { level: "error",
        tags: { kind: "payment_persist_failure", side },
        extra: { entry_id: dbId ? String(dbId) : null, new_status: newStatus, reason: reasonForLog } }); } catch {}
      logAudit("payment_persist_failure", `Couldn't persist ${newStatus} for ${inv.vendor || "entry"} (entry ${dbId || "—"}): ${reasonForLog}`, null,
        { entry_id: dbId ? String(dbId) : null, side, new_status: newStatus });
      return false;
    };

    if (!dbId) return await fail("entry not yet persisted (no db id)");

    // ── GL PAYMENT MOVEMENT (Step 1 integrity) ──────────────────────────────────
    // Post the balanced payment entry (AP: Dr AP/Accrued · Cr Cash · AR: Dr Cash · Cr
    // AR) BEFORE flipping the flag, when the bill was booked to a liability/receivable.
    // A bill booked direct-to-cash was already settled at booking → buildPaymentEntry
    // returns null and it stays flag-only (never double-credit Cash).
    //
    // The post decision is driven by GL TRUTH — whether a LIVE clearing JE already links
    // to this bill — NOT by the payment_status flag. (The vanishing-clearing bug: gating
    // on `payment_status !== newStatus` skipped the post whenever the flag was already
    // "collected"/"paid". After the matchable-open-items fix a matched bank line legitimately
    // carries a STALE collected/paid flag from a reversed prior round, so that gate silently
    // dropped the clearing — the line cleared nothing and its cash movement disappeared,
    // while markBillPaid still returned success. The `already` probe below is the correct,
    // GL-based idempotency guard; the flag is not a posting precondition.)
    {
      // C503 — handed one row of an EXPANDED entry (the list shows one row per entry, and a
      // multi-line bill's expense row carries only part of it), settle from the entry's LEG
      // row — the credit to A/P or debit to A/R that carries the whole balance (C499).
      const wantCode = side === "ar" ? rc("accounts_receivable") : rc("accounts_payable");
      const legRow = String(inv.id ?? "").includes("_")
        ? (invoicesRef.current || []).find(r => String(r.db_entry_id) === String(dbId) && String(r.gl_code) === String(wantCode)
            && r.debit_credit === (side === "ar" ? "debit" : "credit"))
        : null;
      const payEntry = buildPaymentEntry(legRow || inv, side, {
        apCode: rc("accounts_payable"), accruedCode: rc("accrued_liabilities"),
        arCode: rc("accounts_receivable"), cashCode: cashCode || rc("cash"), cashName: cashCode ? (cashName || cashCode) : rn("cash"),
        date: paidDate || at.slice(0, 10), billDbId: dbId,
        ...(payAmount != null && payAmount > 0 ? { amount: payAmount } : {}),   // C718 — part, or what's left
      });
      if (payEntry) {
        // Idempotency: don't double-post if a LIVE payment JE already links to this bill.
        // C528 — the in-session ledger is asked first (the same settled set every open list
        // reads), so a failed DB probe cannot fall through to a second payment on a bill the
        // books on screen already show as settled.
        let already = settledBases(invoicesRef.current || []).has(String(dbId));
        // C718 — payments the books on screen already show toward it mean it's part-paid, not paid:
        // the database probe (any payment = paid) is only for a bill whose payments aren't loaded
        if (!already && !(paidBefore > 0)) try {
          const { data } = await supabase.from("journal_entries").select("id")
            .eq("company_id", currentCompany.id)
            .eq("import_metadata->>payment_for", String(dbId))
            .is("deleted_at", null).eq("status", "posted");
          const payIds = (data || []).map(r => String(r.id));
          // C599 — a payment that a live correction reversed does not count: the bill is owed again.
          let reversed = new Set();
          if (payIds.length) {
            const { data: revs } = await supabase.from("journal_entries").select("import_metadata")
              .eq("company_id", currentCompany.id).in("import_metadata->>reverses", payIds)
              .is("deleted_at", null).eq("status", "posted");
            reversed = new Set((revs || []).map(r => String(r?.import_metadata?.reverses)));
          }
          already = payIds.some(id => !reversed.has(id));
        } catch { /* probe failed — fall through and post; a true dup is rare and reversible */ }
        alreadyPaid = !!already;
        if (!already) {
          postedPaymentId = await persistJournalEntry(payEntry);
          if (!postedPaymentId) return await fail("payment GL entry post failed");
          // ★★ LINK THE PAYMENT TO ITS BILL — AND CHECK THAT THE LINK LANDED.
          // This was a row-targeted `.update()` with NO `.select()` inside a catch that
          // only warned: the C192 anti-pattern §9 forbids by name. PostgREST reports no
          // error for an update that matched nothing, so a failed link was invisible.
          //
          // ★ AND THE FIELD IS LOAD-BEARING FOR DELETE. `softDeleteJournalEntry` finds a
          // paid bill's payment by exactly this key (`import_metadata->>payment_for`) so
          // the two are removed together and restored together. An unwritten link means
          // deleting a paid bill LEAVES ITS PAYMENT BEHIND — a debit against Accounts
          // Payable with no bill to offset it, pushing the amount-owed figure negative,
          // while `markBillPaid` reported success either way.
          const linkRes = await checkedRowUpdate({
            supabase, table: "journal_entries", id: postedPaymentId, companyId: currentCompany.id,
            patch: { import_metadata: { kind: payEntry._paymentKind, payment_for: String(dbId) } },
            label: "markBillPaid:link-payment-to-bill",
          });
          if (!linkRes.ok) {
            logAudit("payment_link_write_failed",
              `Payment recorded, but it wasn't linked to its bill (${linkRes.reason}) — deleting that bill would leave this payment behind`,
              null, { payment_entry_id: String(postedPaymentId), bill_entry_id: String(dbId), reason: linkRes.reason });
          }
        }
      }
    }

    // ★ C718 — a PART-payment ends here: posted and linked, the rest still owed, no paid flag.
    if (isPartial) {
      if (!postedPaymentId) return await fail(alreadyPaid ? "already settled" : "part-payment entry was not posted");
      const left = Math.round((remaining - payAmount) * 100) / 100;
      logAudit(side === "ar" ? "partial_collection" : "partial_payment",
        `${side === "ar" ? "Received" : "Paid"} ${fmtMoney(payAmount)} toward ${inv.vendor || "an entry"} — ${fmtMoney(left)} still owed`,
        null, { entry_id: String(dbId), payment_entry_id: String(postedPaymentId), amount: payAmount, still_owed: left, side });
      return { partial: true, amount: payAmount, left };
    }

    // Write canonical fields. Reference/notes go separately so a missing migration-004
    // column can't block the core payment_status write. The core write reports how
    // many rows it matched — a 0-row update (RLS UPDATE policy not matching, or a bad
    // id) is the authoritative failure signal, not just the re-read.
    const res = await persistApStatus(dbId, { payment_status: newStatus, payment_method: method, paid_at: at });
    if (ref || note) await persistApStatus(dbId, { payment_reference: ref || null, payment_notes: note || null });

    if (!res.ok) {
      // Loud, specific diagnostic so the actual cause (0 rows = RLS/id · error = column)
      // is visible at the failing click.
      console.error("[markBillPaid] UPDATE did not land", {
        entryId: String(entryId), invoiceId: String(inv.id), db_entry_id: inv.db_entry_id ?? null,
        resolvedDbId: String(dbId), matchedRows: res.matched, supabaseError: res.error, companyId: currentCompany?.id,
      });
      return await fail(res.error ? `update error: ${res.error}` : `update matched ${res.matched} rows (RLS update policy or id mismatch)`);
    }

    // Defense-in-depth: re-read and confirm the persisted value too.
    let confirmed = false;
    try {
      const { data, error } = await supabase.from("journal_entries")
        .select("payment_status").eq("id", dbId).eq("company_id", currentCompany.id).single();
      confirmed = !error && data && data.payment_status === newStatus;
    } catch { confirmed = false; }
    if (!confirmed) return await fail("re-read did not confirm the new status");

    const refStr = ref ? ` · ref ${ref}` : "", noteStr = note ? ` · note: ${note}` : "";
    // ★ THE GL NOTATION MOVES OUT OF THE HUMAN SENTENCE AND INTO THE STRUCTURED RECORD.
    // Home renders `audit_log.detail` VERBATIM, so this tail — `· GL Dr AP/Cr Cash posted`
    // — was appearing on the owner's activity feed, which is the one screen that assumes
    // no accounting knowledge at all. The audit trail loses nothing: it lands in
    // `after_state` beside the payment's entry id, which is where a CPA reads it anyway.
    // (The feed ALSO scrubs — see `activityFeed.js`. Fixing only this line would fix this
    // instance and leave the class: any future audit detail with debit/credit wording
    // surfaces on Home exactly the same way.)
    const glPosted = postedPaymentId ? (side === "ar" ? "Dr Cash/Cr AR" : "Dr AP/Cr Cash") : null;
    // ★ C747 — ALREADY PAID MEANS NOTHING HAPPENED, AND THE LOG MUST SAY SO. It wrote "X paid Google ·
    // $99.59" a second time, and Home's feed showed two payments where the books had one (§9: describe
    // from the record). The action name carries no "paid", so the owner's feed leaves it out.
    if (alreadyPaid) {
      logAudit("payment_already_recorded", `${who} marked ${inv.vendor} · ${fmtMoney(inv.amount || 0)} as ${side === "ar" ? "received" : "paid"} — it already was, so nothing new was recorded`,
        { payment_status: snap.payment_status }, { payment_status: newStatus, by: who, already: true });
      return "already";
    }
    logAudit(side === "ar" ? "invoice_collected" : "invoice_paid",
      `${who} ${side === "ar" ? "collected from" : "paid"} ${inv.vendor} · ${fmtMoney(inv.amount || 0)} via ${methodPretty(method)}${refStr}${noteStr}`,
      { payment_status: snap.payment_status }, { payment_status: newStatus, method, reference: ref, notes: note, by: who, payment_entry_id: postedPaymentId ? String(postedPaymentId) : null, gl_posted: glPosted });
    return alreadyPaid ? "already" : true;   // C710 — truthy for every caller; markPaid tells the owner it was already paid
  };

  // Public AP helper — keeps the existing (bulk) signature, but every id now flows
  // through the verified canonical writer above.
  const markPaid = async (invIds, method = "ach", details = {}) => {
    const ids = Array.isArray(invIds) ? invIds : [invIds];
    // ★ C674 — where the money came from (lib/payFrom.js): a bank account, a card, or the owner's
    // own money. The owner-contributions account is made the first time it is used.
    const from = details.payFrom || null;
    if (from && from.create) {
      const made = await addCustomAccount({ code: from.code, name: from.name, category: "Equity" });
      if (made === false) return 0;
    }
    let okCount = 0, alreadyCount = 0;
    for (const id of ids) {
      const ok = await markBillPaid(id, { paidDate: details.date, method, reference: details.reference, notes: details.notes, side: "ap",
        ...(from ? { cashCode: from.code, cashName: from.name } : {}),
        ...(ids.length === 1 && details.amount != null ? { amount: details.amount } : {}) });   // C719 — part of one bill
      if (ok === "already") alreadyCount++;
      else if (ok && ok.partial) { try { await loadAllData(); } catch {} showNotification(`Recorded ${fmtMoney(ok.amount)} paid — ${fmtMoney(ok.left)} still owed on this bill ✓`); return 1; }
      else if (ok) okCount++;
    }
    if (alreadyCount && !okCount) { try { await loadAllData(); } catch {} showNotification(alreadyCount === 1 ? "That bill already had a payment recorded — nothing new was added." : `Those ${alreadyCount} bills already had payments recorded — nothing new was added.`); return 0; }   // C710

    // Reload so the posted GL payment entries (Dr AP / Cr Cash) appear and the AP
    // balance reflects them. One refresh covers the whole batch.
    if (okCount > 0) { try { await loadAllData(); } catch {} showNotification(`Payment recorded — ${from ? paidFromCopy(from) : `paid from ${ownerAccountName(rn("cash") || "Cash")}`} ✓`); }   // C710 — the account it came from, never the method's label // failures already toasted by markBillPaid
    return okCount;
  };

  // ── CHAT HANDLER ────────────────────────────────────────────────────────────
  // ── PERSISTENT CHAT HISTORY + ACTION MEMORY (migration 015) ────────────────
  const persistChatMessage = async (role, content, actionsTaken = [], rich = []) => {
    if (!currentCompany?.id) return;
    try {
      // Backward-compatible storage in the actions_taken jsonb column: keep storing
      // a plain string array when there's no rich output (old format), but switch to
      // an object { actions, rich } when there are charts/summaries/CSVs to persist so
      // they re-render exactly as generated when the history reloads.
      const actionsPayload = (Array.isArray(rich) && rich.length)
        ? { actions: actionsTaken || [], rich }
        : (actionsTaken || []);
      const { error } = await supabase.from("chat_messages").insert({
        company_id: currentCompany.id, role, content, actions_taken: actionsPayload,
      });
      if (error) console.warn("[chat] persist failed:", error.message);
    } catch (e) { console.warn("[chat] persist threw:", e?.message || e); }
  };

  const loadChatHistory = async (companyId) => {
    const cid = companyId || currentCompany?.id;
    if (!cid) return;
    try {
      const { data, error } = await supabase.from("chat_messages")
        .select("*").eq("company_id", cid)
        .order("created_at", { ascending: false }).limit(50);
      if (error) { console.warn("[chat] load:", error.message); return; }
      if (!stillOn(cid)) return;   // C613 — a late history for a company we have left
      const msgs = (data || []).slice().reverse().map(m => {
        // actions_taken is either the legacy string array, or { actions, rich }.
        const at = m.actions_taken;
        const actions = Array.isArray(at) ? at : (Array.isArray(at?.actions) ? at.actions : []);
        const rich = (at && !Array.isArray(at) && Array.isArray(at.rich)) ? at.rich : [];
        return { role: m.role, content: m.content, actions, rich, created_at: m.created_at, id: m.id };
      });
      setChatHistory([{ role: "assistant", content: CHAT_GREETING, id: 0 }, ...msgs]);
    } catch (e) { console.warn("[chat] load threw:", e?.message || e); }
  };

  // Reload the persisted conversation whenever the company changes.
  useEffect(() => { if (currentCompany?.id) loadChatHistory(currentCompany.id); /* eslint-disable-next-line */ }, [currentCompany?.id]);

  // ★ C779 — "Were these personal?": the ticked ones move to Owner's Draw (never spending), and every
  // vendor answered gets a rule, so it books itself next time and is never asked again.
  // ★★ C812 — WHAT EACH ACCOUNT IS USED FOR. The pipeline step's inputs (accountUse.js), the owner's answer saved on the
  // account (bank_accounts.used_for — migration 108; before it is applied the save says so and nothing changes), and
  // the "We left these out of your business" list's answer.
  const accountUseContext = (account) => {
    const fresh = (bankAccountsRef.current || []).find((b) => account && String(b.id) === String(account.id)) || account || {};
    const codes = (roles) => roles.map((r) => getAccountByRole?.(r)?.code).filter(Boolean).map(String);
    const draw = getAccountByRole?.("owners_draw");
    return { use: isUse(fresh.used_for) ? fresh.used_for : null, draw: draw ? { code: String(draw.code), name: draw.name } : null, businessCodes: codes(BUSINESS_ROLES), eitherWayCodes: codes(EITHER_WAY_ROLES) };
  };
  const saveAccountUse = async (bankAccountId, use) => {
    if (!currentCompany?.id || !isUse(use) || isViewer) return false;
    const acct = (bankAccounts || []).find((b) => String(b.id) === String(bankAccountId));
    // read the error itself (checkedRowUpdate keeps only the reason): a missing column means migration 108 isn't applied yet
    let res;
    try { res = await supabase.from("bank_accounts").update({ used_for: use, updated_at: new Date().toISOString() }).eq("id", bankAccountId).eq("company_id", currentCompany.id).select("id"); }
    catch (e) { res = { error: { message: String(e?.message || e) } }; }
    if (res.error || !(res.data || []).length) {
      const missing = res.error && (String(res.error.code) === "42703" || String(res.error.code) === "PGRST204" || /used_for/i.test(String(res.error.message || "")));
      console.error("[bank_account_used_for] not saved:", res.error?.message || "no rows updated");
      showNotification(missing ? ACCOUNT_USE_COPY.notReady : "Couldn't save that — please try again.", "error");
      return false;
    }
    setBankAccounts((prev) => (prev || []).map((b) => (String(b.id) === String(bankAccountId) ? { ...b, used_for: use } : b)));
    logAudit("bank_account_used_for", `${acct?.name || "An account"} is used for: ${ACCOUNT_USE_COPY.short[use]}`, { used_for: acct?.used_for || null }, { used_for: use, bank_account_id: String(bankAccountId) });
    const refiled = await refileAccountUse(bankAccountId, use);
    showNotification(ACCOUNT_USE_COPY.saved(acct?.name, use) + (refiled ? ` ${ACCOUNT_USE_COPY.refiled(refiled)}` : ""));
    return true;
  };
  // What was booked from this account before the answer is re-read by the same rule (accountUse.refileCandidates).
  const refileAccountUse = async (bankAccountId, use) => {
    const ctx = accountUseContext({ id: bankAccountId });
    if (!ctx.draw || (use !== "mixed" && use !== "personal")) return 0;
    const all = invoicesRef.current || invoices || [];
    const mine = all.filter((i) => i && String(i.bank_account_id || "") === String(bankAccountId));
    if (!mine.length) return 0;
    const cats = new Map();
    try {
      const ids = [...new Set(mine.map((i) => String(i.db_entry_id ?? i.id)).filter((x) => x && !x.includes("_")))].slice(0, 2000);
      if (ids.length) { const { data } = await supabase.from("bank_statement_lines").select("journal_entry_id, bank_category").eq("company_id", currentCompany.id).in("journal_entry_id", ids); for (const r of data || []) if (r.journal_entry_id) cats.set(String(r.journal_entry_id), r.bank_category); }
    } catch { /* before migration 105, or offline: the words alone decide */ }
    const list = refileCandidates({ invoices: all, bankAccountId, use, rules, businessCodes: ctx.businessCodes, eitherWayCodes: ctx.eitherWayCodes, drawCode: ctx.draw.code,
      isLocked: (e) => !!signedPeriodForDate(e.date, signoffs, { source: e.source }), categoryOf: (id) => cats.get(String(id)) || null });
    if (!list.length) return 0;
    const ok = await persistRecode(list, ctx.draw.code, ctx.draw.name);
    if (!ok) { logAudit("account_use_refile_failed", `Couldn't move ${list.length} earlier charge(s) out of the business`, null, { count: list.length, bank_account_id: String(bankAccountId) }); return 0; }
    const ids = new Set(list.map((e) => String(e.db_entry_id ?? e.id)));
    setInvoices((prev) => prev.map((i) => (ids.has(String(i.db_entry_id ?? i.id)) ? { ...i, gl_code: ctx.draw.code, gl_name: ctx.draw.name } : i)));
    logAudit("account_use_refiled", `${list.length} earlier charge(s) from this account moved out of the business (${ACCOUNT_USE_COPY.short[use]}) — listed on Home to tick back any that were business`, null, { count: list.length, use, bank_account_id: String(bankAccountId), total: list.reduce((t, e) => t + Math.abs(Number(e.amount) || 0), 0) });
    return list.length;
  };
  const sortLeftOut = async (items = [], businessIds = new Set()) => {
    if (!currentCompany?.id || isViewer) return false;
    const draw = getAccountByRole?.("owners_draw");
    const ticked = (items || []).filter((i) => businessIds.has(i.entryId));
    const guesses = new Map();
    if (ticked.length) {
      const { data } = await supabase.from("bank_statement_lines").select("journal_entry_id, ai_gl_code").eq("company_id", currentCompany.id).in("journal_entry_id", ticked.map((i) => i.entryId));
      for (const r of data || []) if (r.journal_entry_id) guesses.set(String(r.journal_entry_id), r.ai_gl_code);
    }
    const plan = leftOutPlan(items, businessIds, { guessOf: (id) => guesses.get(String(id)), chart: CHART_OF_ACCOUNTS, draw: draw ? { code: String(draw.code), name: draw.name } : null });
    let moved = 0;
    for (const g of plan.moves) {
      const ok = await persistRecode(g.entries, g.code, g.name);
      if (!ok) { showNotification("We couldn't move some of those to the business — nothing else was changed. Try again.", "error"); return false; }
      const ids = new Set(g.entries.map((e) => String(e.db_entry_id ?? e.id)));
      setInvoices((prev) => prev.map((i) => (ids.has(String(i.db_entry_id ?? i.id)) ? { ...i, gl_code: g.code, gl_name: g.name } : i)));
      moved += g.entries.length;
    }
    let ruleFails = 0;
    for (const r of plan.rules) { const res = await persistChatRule(r); if (!res?.ok) ruleFails++; }
    logAudit("left_out_sort", `Of ${items.length} charge(s) left out of the business: ${plan.business} were business (${moved} moved), ${plan.personal} stay personal`, null, { business: plan.business, moved, personal: plan.personal, asked: plan.unknown.length, rules: plan.rules.length });
    showNotification(LEFT_OUT_COPY.done(moved) + (ruleFails ? ` (${ruleFails} couldn't be remembered — you may see them again.)` : ""), ruleFails ? "error" : "success");
    if (plan.unknown.length) { setChatPrefill({ at: Date.now(), text: leftOutAskText(plan.unknown) }); setChatOpen(true); }
    return true;
  };
  const sortPersonalCharges = async (items = [], personalIds = new Set()) => {
    const draw = getAccountByRole?.("owners_draw");
    if ((personalIds?.size || 0) > 0 && !draw) { showNotification("There's no Owner's Draw category on your chart — add one in Settings → Categories first.", "error"); return false; }
    const plan = personalSortPlan(items, personalIds, draw ? { code: String(draw.code), name: draw.name } : null);
    if (plan.move.length) {
      const ok = await persistRecode(plan.move, String(draw.code), draw.name);
      if (!ok) { showNotification("We couldn't move those to personal — nothing was changed. Try again.", "error"); return false; }
      const moved = new Set(plan.move.map((e) => String(e.db_entry_id ?? e.id)));
      setInvoices((prev) => prev.map((i) => (moved.has(String(i.db_entry_id ?? i.id)) ? { ...i, gl_code: String(draw.code), gl_name: draw.name } : i)));
    }
    let ruleFails = 0;
    for (const r of plan.rules) { const res = await persistChatRule(r); if (!res?.ok) ruleFails++; }
    logAudit("personal_sort", `Sorted ${plan.personalCount} charge(s) as personal and ${plan.businessCount} as business`, null, { personal: plan.personalCount, business: plan.businessCount, rules: plan.rules.length });
    showNotification(PERSONAL_SORT_COPY.done(plan.personalCount, plan.businessCount) + (ruleFails ? ` (${ruleFails} couldn't be remembered — you may be asked about them again.)` : ""), ruleFails ? "error" : "success");
    return true;
  };
  // ★ C780 — the year's tax estimate for a given ledger (the Taxes screen's own inputs), so a payment's
  // set-aside is "the estimate with it minus the estimate without it".
  const taxEstimateWith = (list, y) => taxEstimate(list || [], y, paidForYear(y, { thisYear: estPaidRef.current, lastYear: estPaidPrevRef.current }), { chart: CHART_OF_ACCOUNTS, legalForm: legalFormRef.current || "", assets: taxAssetsRef.current, ...profileForYear(y, { current: filedDeadlinesRef.current, prev: filedDeadlinesPrevRef.current }), priorProfile: profileForYear(y - 1, { current: filedDeadlinesRef.current, prev: filedDeadlinesPrevRef.current }), cutoffDate: cutoffDateRef.current || null });
  const setAsideFor = (inv, ledgerBefore) => {
    try {
      const y = Number(String(inv.date || "").slice(0, 4)) || new Date().getFullYear();
      return paymentSetAsideLine({ before: taxEstimateWith(ledgerBefore, y), after: taxEstimateWith([inv, ...(ledgerBefore || [])], y), amount: inv.amount });
    } catch { return null; }
  };
  // C776 — what a record_income needs to resolve: where money can land, the open invoices it could
  // pay, and the default income account (used only when the model gave no category).
  const incomeCtx = () => {
    const arCode = rc("accounts_receivable");
    const incomeAcct = getAccountByRole?.("service_revenue") || (CHART_OF_ACCOUNTS || []).find((a) => a && /^4/.test(String(a.code)) && a.active !== false);
    return {
      receivedIntoOptions: receivedIntoOptions({ bankAccounts: bankAccounts || [], getAccountByRole }),
      openItems: matchableOpenItems(invoicesRef.current || invoices, { arCode, apCode: null, accruedCode: null }),
      arCode, defaultIncomeCode: incomeAcct ? String(incomeAcct.code) : null,
    };
  };
  // ── DESTRUCTIVE-ACTION EXECUTOR (CR-9 / O81 part 2) ──────────────────────────
  // Runs ONE destructive AI action (void / delete / recode / retag / reverse /
  // delete-rule) through the verified-write path. Called ONLY after the human clicks
  // Confirm on the staged proposal (confirmAIActions) — NEVER inline from the chat
  // tool loop, which stages destructive actions instead of executing them. Returns
  // { summary[], failures[] } so the reply reports what actually committed (never a
  // false "✓ done"). This is the code-enforced human gate; the model can't bypass it.
  const executeDestructiveAction = async (action) => {
    const summary = [], failures = [];
    // ★ C633 — the replacing actions, run after a person confirmed them (same writers as before).
    if (action.type === "add_rule") {
      const res = await persistChatRule({ vendor: action.vendor, gl_code: action.gl_code, gl_name: action.gl_name, project: action.project });
      if (res.ok) summary.push(`Rule changed: ${action.vendor} → ${ownerAccountName(action.gl_name)}`); else failures.push(`rule ${action.vendor} → ${action.gl_name}`);
      return { summary, failures };
    }
    if (action.type === "set_contact_rule") {
      const res = await persistChatContact({ name: action.name, gl_code: action.gl_code, gl_name: action.gl_name });
      if (res.ok) summary.push(`Rule changed for ${action.name} → ${ownerAccountName(action.gl_name)}`); else failures.push(`set rule for ${action.name}`);
      return { summary, failures };
    }
    if (action.type === "update_contact") {
      const res = await persistChatContact({ name: action.name }, action.updates || {});
      if (res.ok) summary.push(`Updated contact: ${action.name}`); else failures.push(`update contact ${action.name}`);
      return { summary, failures };
    }
    if (action.type === "pause_recurring") {
      const res = await pauseChatRecurring(action.name);
      if (res.ok) summary.push(`Recurring paused: ${action.name}`); else failures.push(`pause recurring ${action.name}`);
      return { summary, failures };
    }
    if (action.type === "recode" && action.invoiceIds?.length) {
      // ★★★ C546 — THE SAME RESOLVER THE CONFIRM CARD USED. This filtered `invoices` with a RAW
      // `.includes(inv.id)` while the card resolved string-normalised and (C546) by entry id too,
      // so the card could list the charge and the executor find NOTHING: `persistRecode` returned
      // false on an empty target list and the reply blamed the connection. The gate's own comment
      // says it exists "to keep the displayed set === the executed set"; recode never read it.
      const toRecode = resolveActionTargets(action, { invoices, contracts });
      // ★ C712 — the name is the chart's for that code (what the card said); a code not on the chart
      // is refused — persistRecode would otherwise create a nameless category nobody asked for
      const chartAcct = (CHART_OF_ACCOUNTS || []).find(a => String(a.code) === String(action.gl_code));
      if (!chartAcct) {
        failures.push({ label: `recode → ${action.gl_name || action.gl_code}`, reason: `There's no category numbered ${action.gl_code} on your chart — nothing was changed. Add it in Settings → Categories, or tell me an existing one.` });
        return { summary, failures };
      }
      action = { ...action, gl_name: chartAcct.name };
      const recodeIds = new Set(toRecode.map(i => String(i.id)));
      const beforeState = toRecode.map(i => ({ id:i.id, gl_code:i.gl_code, gl_name:i.gl_name }));
      setInvoices(prev => prev.map(inv =>
        recodeIds.has(String(inv.id))
          ? { ...inv, gl_code: action.gl_code, gl_name: action.gl_name, recode_note: `Recoded by AI assistant` }
          : inv));
      // C546 — nothing resolved is a DIFFERENT outcome from a write that failed, and the person
      // can act on the difference. Said as itself rather than folded into "couldn't save".
      if (!toRecode.length) {
        failures.push({ label: `recode → ${action.gl_name}`, reason: "I couldn't find the transaction you meant — tell me the vendor and the date and I'll try again." });
        logAudit("ai_recode_unresolved", `Recode named ${action.invoiceIds.length} id(s) that matched no transaction`, null, { ids: action.invoiceIds, gl_code: action.gl_code });
        return { summary, failures };
      }
      const ok = await persistRecode(toRecode, action.gl_code, action.gl_name);
      if (ok) {
        logAudit("ai_recode", `AI recoded ${toRecode.length} invoice(s) → ${action.gl_name}`, beforeState, { gl_code: action.gl_code, gl_name: action.gl_name });
        summary.push(`Updated the category for ${toRecode.length} transaction(s) → ${ownerAccountName(action.gl_name)}`);
      } else {
        setInvoices(prev => prev.map(inv => {
          const b = beforeState.find(x => x.id === inv.id);
          return b ? { ...inv, gl_code: b.gl_code, gl_name: b.gl_name, recode_note: undefined } : inv;
        }));
        failures.push(`recode → ${action.gl_name}`);
      }
    }
    if (action.type === "retag_project" && action.invoiceIds?.length) {
      // C546 — same resolver, same reason (this one matched raw ids inside persistChatRetagProject).
      const retagIds = resolveActionTargets(action, { invoices, contracts }).map(i => i.id);
      const res = await persistChatRetagProject(retagIds, action.project);
      if (res.ok) summary.push(`Tagged ${retagIds.length} transaction${retagIds.length === 1 ? "" : "s"} → Project: ${action.project}`);   // C712 — what matched, not what was named
      else failures.push(`tag → Project: ${action.project}`);
    }
    if (action.type === "delete_invoice") {
      if (action.invoice_id) {
        const target = resolveActionTargets(action, { invoices, contracts })[0];   // C519 — the entry, whichever of its lines was cited
        if (target) {
          const ids = await softDeleteInvoice(target, true);
          if (ids && ids.length) summary.push(`Deleted the transaction: ${target.vendor} ${fmtMoney(target.amount)}`);
          else failures.push(`delete ${target.vendor}`);
        } else summary.push(`Couldn't find that transaction`);
      } else if (action.vendor) {
        const toDelete = resolveActionTargets(action, { invoices, contracts });   // C519 — one per entry, matched at the entry's total
        if (toDelete.length > 0) {
          const ids = await softDeleteInvoices(toDelete, true);
          if (ids && ids.length) summary.push(`Deleted ${toDelete.length} transaction${toDelete.length===1?"":"s"} for ${action.vendor}`);
          else failures.push(`delete ${action.vendor}`);
        } else summary.push(`Couldn't find any transactions for ${action.vendor}`);
      }
    }
    if (action.type === "void_invoice") {
      if (action.invoice_id) {
        const target = resolveActionTargets(action, { invoices, contracts })[0];   // C519
        if (target) {
          const revId = await voidInvoiceWithUndo(target, action.reason || "Voided via AI", true);
          if (revId && revId.already) summary.push(`${target.vendor} was already undone — nothing changed`);   // C603
          else if (revId) summary.push(`Undid the entry for ${target.vendor}`);
          else failures.push(`void ${target.vendor}`);
        } else summary.push(`Couldn't find that transaction`);
      } else if (action.vendor) {
        // C519 — one reversal per ENTRY. Iterating rows offered a three-line bill's three rows to
        // the reverser one after another; the DB probe refuses the second and third, but the
        // reply then reported "undid 1 · couldn't undo 2" about one bill.
        const toVoid = resolveActionTargets(action, { invoices, contracts });
        let voided = 0;
        for (const t of toVoid) { const revId = await voidInvoiceWithUndo(t, action.reason || "Voided via AI", true); if (revId && !revId.already) voided++; }
        if (voided) summary.push(`Undid ${voided} transaction${voided===1?"":"s"} for ${action.vendor}`);
        if (voided < toVoid.length) failures.push(`void ${toVoid.length - voided} entr${(toVoid.length-voided)===1?"y":"ies"} for ${action.vendor}`);
      }
    }
    // ★ C676 — the assistant records a bill payment the owner says they made (confirmed first,
    // like every action that changes posted figures). The same path as the payment forms: one
    // payment entry per bill, from the account the owner named (lib/payFrom.js, C674).
    if (action.type === "record_payment") {
      const bills = resolveActionTargets(action, { invoices, contracts, apCode: getAccountByRole?.("accounts_payable")?.code });   // C710
      if (!bills.length) summary.push(`Couldn't find an open bill${action.vendor ? ` for ${action.vendor}` : ""} — nothing was recorded`);
      else {
        const opts = payFromOptions({ bankAccounts: bankAccounts || [], getAccountByRole, chart: CHART_OF_ACCOUNTS, legalForm: companySettings?.legalForm || "" });
        const from = resolvePayFrom(action, opts);   // C687 — the account the confirm card named
        if (!from) summary.push(`Couldn't tell which account "${action.paid_from}" is — nothing was recorded`);
        else {
        const n = await markPaid(bills.map(b => b.id), action.method || "ach", { date: action.paid_date || undefined, payFrom: from });
        if (n) summary.push(`Recorded ${n} bill${n === 1 ? "" : "s"} as paid — ${paidFromCopy(from)}`);
        if ((n || 0) < bills.length) failures.push(`record ${bills.length - (n || 0)} payment${bills.length - (n || 0) === 1 ? "" : "s"}`);
        }
      }
    }
    // ★ C755 — "I just bought it, receipt later": the assistant records a purchase the owner made
    // (confirmed first). If the statement already holds it, only the "receipt to come" mark is added
    // — never a second entry. The account is the one the card named (C687's rule).
    if (action.type === "record_purchase") {
      const live = invoicesRef.current || invoices;
      const existing = action.existing_entry_id ? perEntry(live).find((e) => entryBaseOf(e) === String(action.existing_entry_id)) : null;
      if (action.existing_entry_id && !existing) summary.push(`Couldn't find that purchase in your books any more — nothing was recorded`);
      else if (existing) {
        const ok = await stampReceiptMeta(existing, { receipt_to_come: true });
        if (ok) summary.push(`${existing.vendor} · ${fmtMoney(existing.amount)} was already in your books — it's now waiting for its receipt (Home → Receipts to add)`);
        else failures.push(`mark ${existing.vendor} as waiting for its receipt`);
      } else {
        const opts = payFromOptions({ bankAccounts: bankAccounts || [], getAccountByRole, chart: CHART_OF_ACCOUNTS, legalForm: companySettings?.legalForm || "" });
        const from = resolvePayFrom(action, opts);
        const check = checkToldPurchase(action, { chart: CHART_OF_ACCOUNTS, today: todayLocal() });
        if (!check.ok) summary.push(check.reason.replace("nothing would be recorded", "nothing was recorded"));
        else if (!from) summary.push(`Couldn't tell which account "${action.paid_from}" is — nothing was recorded`);
        else if (!assertBookable(check.date)) failures.push(`record ${check.vendor} (that date is before your books start)`);
        else {
          let madeOk = true;
          if (from.create) madeOk = (await addCustomAccount({ code: from.code, name: from.name, category: "Equity" })) !== false;
          const inv = madeOk ? buildToldPurchase(action, { chart: CHART_OF_ACCOUNTS, payFrom: from, today: todayLocal(), id: Date.now() + Math.random(), bookedAt: new Date().toISOString() }) : null;
          if (!inv) failures.push(`record ${check.vendor}`);
          else {
            setInvoices((prev) => [inv, ...prev]);
            invoicesRef.current = [inv, ...(invoicesRef.current || [])];
            const jeId = await bookToDb(inv);
            if (jeId) summary.push(`Recorded ${fmtMoney(inv.amount)} at ${inv.vendor} as ${inv.gl_name} — ${paidFromCopy(from)}. Add the receipt whenever you have it: Home → Receipts to add`);
            else failures.push(`record ${inv.vendor}`);
          }
        }
      }
    }
    // ★ C776 — money the owner says they received (confirmed first). The card fixed what it is at
    // staging: a deposit already in the books (nothing recorded), an open invoice it pays (recorded
    // as collected, never as new income), or new income into the account the owner named.
    if (action.type === "record_income") {
      const ctx = incomeCtx();
      const r = resolveIncome(action, { ...ctx, invoices: invoicesRef.current || invoices, today: todayLocal() });
      // ★ C778 — the owner said yes, they use that account for the business too: add it now, so the
      // money lands in an account the books track (and its statements will reconcile).
      if (!r.existing && r.into && r.into.create) {
        const acct = await createBankAccountInline({ name: r.into.name, type: "checking" });
        r.into = acct ? { key: `acct:${acct.id}`, label: acct.name, name: acct.name, code: String(acct.gl_code), added: true } : null;
        if (!acct) failures.push(`add ${action.track_account || "that account"} to your accounts`);
      }
      if (r.existing) summary.push(`${r.existing.vendor} · ${fmtMoney(r.existing.amount)} was already in your books — nothing was recorded twice`);
      else if (!r.into) { if (!failures.length) summary.push(`Couldn't tell which account "${action.received_into}" is — nothing was recorded`); }
      else if (action.invoice_id != null && !r.openInvoice) summary.push(`That invoice isn't open any more — nothing was recorded`);
      else if (r.openInvoice) {
        const ok = await markBillPaid(r.openInvoice.id, { side: "ar", cashCode: r.into.code, cashName: r.into.name, paidDate: action.date || undefined });
        if (ok) summary.push(`Recorded ${r.openInvoice.vendor}'s invoice as paid — ${receivedIntoCopy(r.into)}`);
        else failures.push(`record ${r.openInvoice.vendor}'s payment`);
      } else {
        const check = checkToldIncome(action, { chart: CHART_OF_ACCOUNTS, today: todayLocal(), defaultIncomeCode: ctx.defaultIncomeCode });
        if (!check.ok) summary.push(check.reason.replace("nothing would be recorded", "nothing was recorded"));
        else if (!assertBookable(check.date)) failures.push(`record ${check.customer} (that date is before your books start)`);
        else {
          const inv = buildToldIncome(action, { chart: CHART_OF_ACCOUNTS, receivedInto: r.into, today: todayLocal(), defaultIncomeCode: ctx.defaultIncomeCode, id: Date.now() + Math.random(), bookedAt: new Date().toISOString() });
          if (!inv) failures.push(`record ${check.customer}`);
          else {
            const ledgerBefore = invoicesRef.current || invoices;
            setInvoices((prev) => [inv, ...prev]);
            invoicesRef.current = [inv, ...(invoicesRef.current || [])];
            const jeId = await bookToDb(inv);
            const keep = jeId ? setAsideFor(inv, ledgerBefore) : null;   // C780
            if (jeId) summary.push(`Recorded ${fmtMoney(inv.amount)} from ${inv.vendor} as ${inv.gl_name} — ${receivedIntoCopy(r.into)}${r.into.added ? ` (added to your accounts — upload its statements on Home so they're checked too)` : ""}`);
            if (jeId && keep) summary.push(keep.text);
            else failures.push(`record ${inv.vendor}`);
          }
        }
      }
    }
    if (action.type === "reverse_entry") {
      const toReverse = resolveActionTargets(action, { invoices, contracts })[0];   // C519
      if (toReverse) {
        const revId = await reverseJournalEntry(toReverse, action.reason || "Reversed via AI", true);
        if (revId && revId.already) summary.push(`${toReverse.vendor} (${fmtMoney(toReverse.amount)}) was already undone — nothing changed`);   // C603
        else if (revId) { await loadAllData().catch(() => {}); summary.push(`Undid the entry for ${toReverse.vendor} (${fmtMoney(toReverse.amount)})`); }
        else failures.push(`reverse ${toReverse.vendor}`);
      }
    }
    if (action.type === "delete_contract") {
      if (action.contract_id || action.counterparty) {
        const toDelete = contracts.filter(c =>
          action.contract_id ? String(c.id) === String(action.contract_id)
          : c.counterparty?.toLowerCase().includes(action.counterparty?.toLowerCase()));
        if (toDelete.length) {
          const res = await softDeleteContracts(toDelete, true);
          if (res?.ok) summary.push(`Contract removed: ${action.counterparty || action.contract_id}`);
          else failures.push(`remove contract ${action.counterparty || action.contract_id}`);
        } else summary.push(`No matching contract found for ${action.counterparty || action.contract_id}`);
      }
    }
    if (action.type === "delete_rule") {
      const res = await deleteChatRule(action.vendor);
      if (res.ok) summary.push(`Rule removed for ${action.vendor}`);
      else failures.push(`remove rule for ${action.vendor}`);
    }
    // AI audit trail — delete/void/contract log via their own helpers; log the rest here.
    if (summary.length && !["delete_invoice","void_invoice","delete_contract"].includes(action.type)) {
      logAI(`ai_${action.type}`, summary.join("; "));
    }
    return { summary, failures };
  };

  // Human clicked CONFIRM on the staged destructive proposal → run them through the
  // verified path, then append an honest result message. This is the ONLY path that
  // executes a destructive AI action.
  const confirmAIActions = async () => {
    const pending = pendingAIActions;
    if (!pending) return;
    setPendingAIActions(null);
    const summary = [], failures = [];
    for (const action of pending.actions) {
      const r = await executeDestructiveAction(action);
      summary.push(...r.summary); failures.push(...r.failures);
    }
    if (failures.length) { try { await loadAllData(); } catch {} }
    const content = composeAssistantReply({
      reply: failures.length ? "Here's what happened:" : "Done.",
      actionFailures: failures, actionSummary: summary,
    });
    const doneMsg = { role: "assistant", content, actions: summary, rich: [], id: Date.now() + 3, created_at: new Date().toISOString(), fresh: true };   // C833 fresh: revealed as typed
    setChatHistory(h => [...h, doneMsg]);
    persistChatMessage("assistant", doneMsg.content, doneMsg.actions, doneMsg.rich);
    logAI("ai_actions_confirmed", `User confirmed ${pending.actions.length} destructive action(s): ${pending.items.map(it => it.type).join(", ")}`);
    if (!chatOpen) setHasUnread(true);
  };

  // Human clicked CANCEL → discard the staged actions with NO write.
  const cancelAIActions = () => {
    const pending = pendingAIActions;
    if (!pending) return;
    setPendingAIActions(null);
    logAI("ai_actions_cancelled", `User canceled ${pending.actions.length} destructive action(s): ${pending.items.map(it => it.type).join(", ")}`);
    const msg = { role: "assistant", content: "Okay — I've left everything as it was. Nothing was changed.", actions: [], rich: [], id: Date.now() + 3, created_at: new Date().toISOString(), fresh: true };
    setChatHistory(h => [...h, msg]);
    persistChatMessage("assistant", msg.content, msg.actions, msg.rich);
  };

  // ★ TAKES THE MESSAGE. It used to read `chatInput` from root state, which is why that state
  // had to live up here — and why every keystroke re-rendered the entire application (O107
  // cause 2). Returns false when it declines, so the composer knows not to clear the box.
  const handleChatSend = async (message) => {
    const msg = String(message || "").trim();
    if (!msg || chatLoading) return false;
    // ★ C781 — the assistant is paused once the trial or plan has ended; said in the chat, nothing sent
    if (trialLocked) {
      setChatHistory(h => [...h, { role: "user", content: msg, id: Date.now(), created_at: new Date().toISOString() }, { role: "assistant", content: readOnlyCopy(billingNow, "the assistant is paused"), id: Date.now() + 1, created_at: new Date().toISOString() }]);
      return true;
    }
    const userMsg = { role: "user", content: msg, id: Date.now(), created_at: new Date().toISOString() };
    setChatHistory(h => [...h, userMsg]);
    setChatLoading(true);
    persistChatMessage("user", msg);  // persist the user turn immediately
    const sentCid = currentCompany?.id;   // C613 — the company this question was asked in

    try {
      const historyForAI = chatHistory.filter(m => m.id !== 0).map(m => ({ role: m.role, content: m.content }));
      // Memory: last 20 persisted turns (with their actions + timestamps) for the system prompt.
      const memory = chatHistory.filter(m => m.id !== 0).slice(-20)
        .map(m => ({ role: m.role, content: m.content, actions: m.actions || [], created_at: m.created_at }));
      const result = await runAIBrain({
        userMessage: msg, invoices, rules, projects: customProjects, chatHistory: historyForAI, memory, contacts,
        chartOfAccounts: CHART_OF_ACCOUNTS, clientProfile: clientProfileRef.current, cashBalance: glCash, anomalies,
        taxAssets,   // C683
        taxProfile: filedDeadlines, taxProfilePrev: filedDeadlinesPrev, cutoffDate, estPaidThisYear: estPaidEffective, estPaidPrevYear: estPaidPrevEffective,   // C690, C693, C698, C704; C803 — or what the bank shows, whichever is higher
        cardsOwed: cardBalanceOwed(invoices, bankAccounts),   // C672 — what's owed on cards, now that it isn't hidden in cash
        payFromLabels: payFromOptions({ bankAccounts: bankAccounts || [], getAccountByRole, chart: CHART_OF_ACCOUNTS, legalForm: companySettings?.legalForm || "" }).map(o => o.label),   // C676
        trackedAccountLabels: (bankAccounts || []).filter(b => b && String(b.name || "").trim()).map(b => b.type === "credit_card" ? `${b.name} (card)` : b.name),   // C778
        bankTie,   // C822 — what the bank says each connected account holds, for "how much do I owe"
        businessType: companySettings.businessType,
        legalForm: companySettings.legalForm || null,   // C559 — the tax tool names this company's deadlines
        // Function-calling: give the AI direct, RLS-scoped database access via tools.
        supabase, companyId: currentCompany?.id, getAccountByRole, recurring, aliasIndex,
        onToolCall: (name, params) => { try { logAI("ai_tool_call", `AI called tool: ${name} with params: ${JSON.stringify(params)}`); } catch {} },
      });
      // ★ C613 — SWITCHED COMPANY WHILE THE ANSWER WAS COMING: DROP IT. Its actions would run with
      // this company's handlers while the screen shows another, and its reply would appear in
      // the other company's chat. Nothing is executed; the question stays in the first company's
      // history and can be asked again there.
      if (!stillOn(sentCid)) { setChatLoading(false); return false; }

      // Execute actions
      let actionSummary = [];
      let actionFailures = [];   // mutating actions whose WRITE did not commit — the reply
                                 // must surface these, never a false "✓ done" (chatbot
                                 // false-success bug). Each handler verifies its own write.
      let richOutputs = [];   // inline chat outputs: charts, CSV buttons, summary cards

      // ── Bulk-delete protection ──
      // Count how many items the requested deletes would remove. If more than 3,
      // refuse all deletions and ask the user to remove them one at a time.
      // C519 — counted through the SAME resolver the confirm card and the executor read, per
      // ENTRY: a four-line bill used to count as four items against a cap of three, refusing
      // "delete the Sysco bill" as a bulk delete. Three copies of one matcher is how the
      // displayed set, the counted set and the executed set came to disagree.
      let pendingDeletes = 0;
      const apCodeAI = getAccountByRole?.("accounts_payable")?.code;   // C712
      for (const a of (result.actions || [])) {
        if (a.type === "delete_invoice") pendingDeletes += a.invoice_id ? 1 : resolveActionTargets(a, { invoices, contracts }).length;
        else if (a.type === "delete_contract") pendingDeletes += a.contract_id ? 1 : resolveActionTargets(a, { invoices, contracts }).length;
        // ★ C712 — the cap the sandbox promises covers voids, reversals and recorded payments too
        else if (["void_invoice", "reverse_entry", "record_payment"].includes(a.type)) pendingDeletes += a.invoice_id ? 1 : resolveActionTargets(a, { invoices, contracts, apCode: apCodeAI }).length;
      }
      const bulkBlocked = pendingDeletes > 3;
      if (bulkBlocked) logAI("bulk_delete_blocked", `Refused a request to delete ${pendingDeletes} items at once`);

      // When the AI renders a chart, the user should stay exactly where they are —
      // the chart's own "View full report →" button is the only way they navigate.
      // So suppress any auto-navigation in the same response.
      const renderedChart = (result.actions || []).some(a => a && a.type === "render_chart");

      // ── Precise-targeting guard (Item 98) ──
      // A recode / delete / void action that resolves to MORE THAN ONE entry without
      // the user explicitly confirming "all/both/etc." is ambiguous — refuse it and
      // ask which one. Never act on an ambiguous reference.
      const userConfirmedMultiple = /\b(all|both|every|each|them all|all of them|everything|yes[, ]+all)\b/i.test(msg || "");
      const shortDate = (d) => { const x = new Date(String(d) + "T12:00:00"); return isNaN(x) ? String(d) : x.toLocaleDateString("en-US", { month: "short", day: "numeric" }); };
      const matchInvoicesFor = (a) => {
        if (a.invoice_id) return invoices.filter(i => String(i.id) === String(a.invoice_id));
        if (a.invoiceIds?.length) return invoices.filter(i => a.invoiceIds.includes(i.id));
        if (a.vendor) return invoices.filter(i =>
          i.vendor?.toLowerCase().includes(a.vendor.toLowerCase()) &&
          (a.amount == null || Math.abs((i.amount || 0) - parseFloat(a.amount)) < 1) &&
          (!a.date || i.date === a.date) &&
          i.status !== "voided");
        return [];
      };
      let ambiguous = null;
      if (!userConfirmedMultiple) {
        for (const a of (result.actions || [])) {
          if (!["recode", "delete_invoice", "void_invoice"].includes(a.type)) continue;
          // ★ C712 — a delete or void is of a whole ENTRY: the same matcher the card and the executor
          // use (one per entry), so a two-line bill isn't "3 matching charges" with an accounting
          // account named in each. A recode is per line, by design.
          const matches = a.type === "recode" ? matchInvoicesFor(a) : resolveActionTargets(a, { invoices, contracts });
          if (matches.length > 1) { ambiguous = { type: a.type, vendor: a.vendor, matches }; break; }
        }
      }
      const clarifyNeeded = !!ambiguous;
      if (clarifyNeeded) {
        logAI("ai_action_clarification_needed", `Refused ambiguous ${ambiguous.type} — ${ambiguous.matches.length} entries matched "${ambiguous.vendor || "the description"}"; asked the user to confirm which one`);
      }

      // ── Role guard (Item 20) ──
      // Members can ask questions and pull reports, but the AI must refuse any
      // data-changing action (delete/void/recode/settings) for them.
      const memberBlocked = isMember && (result.actions || []).some(a => a && a.type !== "none" && isMutatingAIAction(a.type));
      if (memberBlocked) {
        logAI("role_blocked_action", `Refused a data-changing AI action for member-role user (${result.actions.filter(a=>isMutatingAIAction(a.type)).map(a=>a.type).join(", ")})`);
      }

      // ── CONFIRMATION GATE (CR-9 / O81 part 2) ──
      // Split the model's actions: SAFE (read-only / additive-reversible) execute in
      // the loop below; DESTRUCTIVE (void / delete / recode / retag / reverse /
      // delete-rule) are STAGED behind a human Confirm and NEVER executed inline — so
      // a poisoned tool_result or a steered model can't mutate the books without a
      // human clicking Confirm. When the batch is blocked (member / ambiguous / bulk)
      // nothing stages; the reply handles the refusal. Backstop for the part-1.5
      // tool_result residual (server owns instructions; tool outputs still flow in).
      const gateBlocked = memberBlocked || clarifyNeeded || bulkBlocked;
      const { execute: safeActions, stage: destructiveActions } = routeAIActions(result.actions || [], { blocked: gateBlocked, rules, contacts });   // C633

      for (const action of safeActions) {
        // Member tried to change data — don't touch anything; the reply explains.
        if (memberBlocked && isMutatingAIAction(action.type)) continue;
        // Ambiguous modify request — don't touch anything; the reply asks which one.
        if (clarifyNeeded) continue;
        const _sumBefore = actionSummary.length;
        // ── AI SANDBOX (hard whitelist) ──
        // The AI may ONLY execute action types the app implements a handler for.
        // Anything else (a hallucinated or unsafe action) is refused and logged —
        // it never touches data. This is the UI-layer complement to RLS isolation.
        if (action.type && action.type !== "none" && !isAllowedAIAction(action.type)) {
          logAI("ai_action_refused", `Refused out-of-sandbox action: "${action.type}"`);
          continue;
        }
        if (action.type === "navigate" && action.view && renderedChart) {
          // A chart is being rendered — don't auto-navigate; let the user click through.
          continue;
        }
        if (action.type === "navigate" && action.view) {
          // C572 — resolved against the sidebar's own rows (chatNav.js), never a hand-kept list.
          const { target, booksFilter: chatBooksFilter } = resolveChatView(action.view, action.filter);
          // C382 — the model names a screen; the SEAT decides whether it opens. A bare
          // setView here used to say "Opened recon" and then have the route guard bounce
          // an owner Home — the chat claiming a door it had just been refused (C381's bell,
          // one surface over). A screen this seat may not open lands Home and the reply says
          // whose it is; a screen that does not exist says so rather than "opened".
          const seatOpts = { role: userRole, isPlatformAdmin };
          if (!canSeeView(target, seatOpts)) {
            setView("home");
            actionSummary.push(ALL_VIEW_IDS.includes(target) ? GATED_VIEW_REDIRECT_COPY : "I couldn't find a screen by that name — here's your home page.");
          } else {
          if (target === "books") setBooksFilter(chatBooksFilter || "all");
          setView(target);
          if (target === "contracts") setContractView("list");
          actionSummary.push(`Opened ${viewLabel(target) || "that screen"}`);
          }
        }
        // recode / retag_project are DESTRUCTIVE — never executed inline here; they are
        // staged behind the confirm gate and run by executeDestructiveAction on Confirm.
        if (action.type === "add_account") {
          if (action.code && action.name && action.category) {
            const ok = await addCustomAccount({ code: action.code, name: action.name, category: action.category });
            if (ok === false) actionFailures.push(`add account ${action.code} ${action.name}`);
            else actionSummary.push(`Added a new category: ${action.name}`);
          }
        }
        // delete_invoice / void_invoice / reverse_entry / delete_contract are
        // DESTRUCTIVE — staged behind the confirm gate; executeDestructiveAction runs
        // them on Confirm (bulk-cap of 3 + ambiguity guard applied before staging).
        if (action.type === "add_rule") {
          // Persist to vendor_rules (contact→account) + verify; was setState-only (lost on refresh).
          const res = await persistChatRule({ vendor: action.vendor, gl_code: action.gl_code, gl_name: action.gl_name, project: action.project });
          if (res.ok) actionSummary.push(`Rule saved: ${action.vendor} → ${action.gl_name}${action.project ? ` / ${action.project}` : ""}`);
          else actionFailures.push(`rule ${action.vendor} → ${action.gl_name}`);
        }
        // delete_rule is DESTRUCTIVE — staged behind the confirm gate (executeDestructiveAction).
        if (action.type === "add_recurring") {
          // Persist to recurring_transactions + verify; was setState-only (lost on refresh).
          const res = await persistChatRecurring({ name: action.name, vendor: action.vendor, amount: action.amount, gl_code: action.gl_code, gl_name: action.gl_name, frequency: action.frequency, next_date: action.next_date, project: action.project });
          if (res.ok) {
            logAudit("recurring_created", `AI created recurring: ${action.name} $${action.amount} ${action.frequency}`);
            actionSummary.push(`Recurring created: ${action.name} · ${fmtMoney(action.amount)}/${action.frequency}`);   // C480 — printed money, not `$4000`
          } else actionFailures.push(`recurring ${action.name}`);
        }
        if (action.type === "pause_recurring") {
          const res = await pauseChatRecurring(action.name);  // flip active=false + verify
          if (res.ok) actionSummary.push(`Recurring paused: ${action.name}`);
          else actionFailures.push(`pause recurring ${action.name}`);
        }
        // ── Inline display outputs (render in the chat; never mutate data) ──
        if (action.type === "render_chart") {
          const ct = ["bar","pie","line"].includes(action.chart_type) ? action.chart_type : "bar";
          const data = (Array.isArray(action.data) ? action.data : [])
            .filter(d => d && d.label != null && d.value != null)
            .map(d => ({ label: String(d.label), value: Number(d.value) || 0 }));
          if (data.length) {
            richOutputs.push({ kind:"chart", chart_type: ct, title: action.title || "", data, report_view: action.report_view || null });
            logAI("ai_render_chart", `Rendered ${ct} chart in chat: ${action.title || ct}`);
          }
        }
        if (action.type === "export_csv") {
          const headers = Array.isArray(action.headers) ? action.headers : [];
          const rows = Array.isArray(action.rows) ? action.rows : [];
          if (rows.length) {
            richOutputs.push({ kind:"csv", filename: action.filename || "export.csv", headers, rows });
            logAI("ai_export_csv", `Prepared CSV in chat: ${action.filename || "export.csv"} (${rows.length} rows)`);
          }
        }
        if (action.type === "render_summary") {
          const metrics = (Array.isArray(action.metrics) ? action.metrics : []).slice(0, 8);
          if (metrics.length) {
            richOutputs.push({ kind:"summary", title: action.title || "", metrics, notes: action.notes || "" });
            logAI("ai_render_summary", `Rendered summary in chat: ${action.title || "summary"}`);
          }
        }
        if (action.type === "add_contact") {
          // Persist to contacts + verify (and a GL rule if gl_code given); was setState-only.
          const res = await persistChatContact({
            name: action.name, contact_type: action.contact_type, email: action.email, phone: action.phone,
            payment_terms: action.payment_terms, notes: action.notes, tags: action.tags,
            min_expected: action.min_expected, max_expected: action.max_expected,
            gl_code: action.gl_code, gl_name: action.gl_name,
          });
          if (res.ok) {
            logAudit("contact_added", `${action.contact_type==="customer"?"Customer":"Vendor"} added: ${action.name}`, null, { name: action.name });
            actionSummary.push(`${action.contact_type==="customer"?"Customer":"Vendor"} added: ${action.name}`);
          } else actionFailures.push(`add contact ${action.name}`);
        }
        if (action.type === "update_contact") {
          const res = await persistChatContact({ name: action.name }, action.updates || {});
          if (res.ok) actionSummary.push(`Updated contact: ${action.name}`);
          else actionFailures.push(`update contact ${action.name}`);
        }
        if (action.type === "set_contact_rule") {
          // persist the contact (creates if needed) AND the GL rule; the contact write
          // chains the vendor rule internally when gl_code is present.
          const res = await persistChatContact({ name: action.name, gl_code: action.gl_code, gl_name: action.gl_name });
          if (res.ok) actionSummary.push(`Rule set for ${action.name} → ${ownerAccountName(action.gl_name)}`);
          else actionFailures.push(`set rule for ${action.name}`);
        }
        // Comprehensive AI audit trail: every action the AI takes is logged as "AI Chat".
        // delete_invoice / void_invoice / delete_contract already log (with before/after)
        // via their helpers; navigate isn't a data change, so both are skipped here.
        const _added = actionSummary.slice(_sumBefore);
        if (_added.length && !["navigate","delete_invoice","void_invoice","delete_contract"].includes(action.type)) {
          logAI(`ai_${action.type}`, _added.join("; "));
        }
      }
      // (rule mutations now persist + re-sync setRules inside their handlers — no trailing clobber)

      // Build the clarification reply when a modify target was ambiguous (Item 98).
      const clarifyText = () => {
        const verb = ambiguous.type === "recode" ? "recode" : ambiguous.type === "void_invoice" ? "void" : "delete";
        const shown = ambiguous.matches.slice(0, 6);
        const list = shown.map(i => `${shortDate(i.date)} ${fmtMoney(entryTotalOf(i, invoices) || i.amount)}${i.gl_name ? ` (${ownerAccountName(i.gl_name)})` : ""}`).join(", ");   // C712 — the entry's amount, a plain category name
        const more = ambiguous.matches.length > shown.length ? `, and ${ambiguous.matches.length - shown.length} more` : "";
        return `I found ${ambiguous.matches.length} matching ${ambiguous.vendor ? ambiguous.vendor + " " : ""}charges — which one did you want me to ${verb}? ${list}${more}. Tell me which one (or say "all") and I'll take care of it.`;
      };

      // A mutating write failed to commit → resync the UI to DB truth (undo any optimistic
      // state) before we render the (honest) reply.
      if (actionFailures.length) { try { await loadAllData(); } catch {} }

      // ── STAGE destructive actions behind the confirmation card (CR-9) ──
      // Nothing has mutated for these — they run only when the user clicks Confirm
      // (confirmAIActions). Not staged when the batch was blocked (member/ambiguous/bulk).
      const staged = (!gateBlocked && destructiveActions.length)
        ? buildPendingConfirmation(destructiveActions, { invoices, contracts, rules, contactsList: contacts, apCode: getAccountByRole?.("accounts_payable")?.code, chart: CHART_OF_ACCOUNTS,
            payFromOptions: payFromOptions({ bankAccounts: bankAccounts || [], getAccountByRole, chart: CHART_OF_ACCOUNTS, legalForm: companySettings?.legalForm || "" }), today: todayLocal(),   // C687; C755 today
            ...incomeCtx() })   // C776
        : null;
      if (staged) { setPendingAIActions({ ...staged, id: Date.now() + 2 }); logAI("ai_actions_staged", `Staged ${staged.actions.length} destructive action(s) for confirmation: ${staged.items.map(it => it.type).join(", ")}`); }

      // C832 — when the answer promised a card that wasn't made, keep what the model actually wrote
      // (the audit row) so the next one can be diagnosed from the record, not guessed at.
      const guardedReply = guardUnmadeCard(result.reply, { staged: !!staged });
      if (!staged && !memberBlocked && !clarifyNeeded && !bulkBlocked && guardedReply !== result.reply) {   // C833 — only when this reply is the one shown
        try { logAI("ai_reply_unmade_card", `The assistant promised a confirm card but sent no change${result.repaired ? " (after one retry)" : ""}: ${String(result.rawText || result.reply || "").slice(0, 1500)}`); } catch {}
      }
      const assistantMsg = {
        role: "assistant",
        content: memberBlocked
          ? "You're on a member seat, so I can't make changes like deleting, voiding, or recoding — those are reserved for admins and the owner. I can still answer questions, pull reports, and help you find things. Want me to do that instead?"
          : clarifyNeeded
            ? clarifyText()
            : bulkBlocked
              ? "I can delete items one at a time for safety. Which specific entry would you like me to remove first?"
              : staged
                // Destructive change proposed but NOT executed — ask for confirmation.
                ? `${[(result.reply || "").trim(), ...actionSummary].filter(Boolean).join("\n\n")}\n\nBefore I make ${staged.items.length === 1 ? "that change" : "those changes"}, I need you to confirm below.`.trim()
                // NEVER claim success on a write that didn't commit — surface failures.
                : composeAssistantReply({ reply: guardedReply, actionFailures, actionSummary }),   // C831 — no promise of a card that wasn't made
        actions: (memberBlocked || clarifyNeeded || bulkBlocked) ? [] : actionSummary,
        rich: (memberBlocked || clarifyNeeded || bulkBlocked) ? [] : richOutputs,
        id: Date.now() + 1,
        created_at: new Date().toISOString(),
        fresh: true,   // C833 — revealed as typed (only this session; history shows whole)
      };
      setChatHistory(h => [...h, assistantMsg]);
      persistChatMessage("assistant", assistantMsg.content, assistantMsg.actions, assistantMsg.rich);  // remember it (incl. charts)
      if (!chatOpen) setHasUnread(true);
    } catch(e) {
      console.error("Chat error:", e);
      // C414 — the bubble reads the classifier's owner sentence; the raw message and the
      // operator hint go to the console and the audit row's meta, never the screen.
      const fail = chatFailureCopy(e);
      setChatHistory(h => [...h, { role:"assistant", content: fail.owner, id: Date.now()+1 }]);
      try { logAudit("ai_chat_failed", `We couldn't answer a question in chat (${fail.kind.replace(/_/g, " ")})`, null, { kind: fail.kind, operator: fail.operator, message: String(e?.message || e) }); } catch {}
      showNotification("I couldn't answer that — see the chat for what happened.", "error");
      setChatLoading(false);
      return false;   // C404 — a declined send keeps the text in the box, which the sentence promises
    }
    setChatLoading(false);
  };

  // Derived data
  // ── THE VENDORS TAB'S POPULATION (pure — `src/lib/vendorSummary.js`) ──────────
  // Was keyed over EVERY flattened row with no filter, which produced three defects on the
  // screen where the vendor list IS the navigation, all reproduced on real-shaped data:
  //   · the system opening-balance entry appeared as a vendor named "Opening balances as
  //     of 2026-01-01", with an Edit button;
  //   · a revenue deposit appeared as a "Toast POS" vendor — money coming IN;
  //   · ★ and every bill's PAYMENT was counted as a second piece of spend, so an $824.60
  //     purchase read as $1,649.20. That is the half that made the tab WRONG rather than
  //     untidy, and it was found by running the old code on a fixture rather than by
  //     reading it.
  // One rule replaces all three: spend is an EXPENSE-account movement.
  // `aliasIndex` is a dependency: confirming an alias (C281) must regroup the list at once,
  // not on the next booking.
  const vendorSummary = useMemo(() => buildVendorSummary(invoices, aliasIndex), [invoices, aliasIndex]);

  const allVendorNames = useMemo(() => vendorSummary.map(v => v.name), [vendorSummary]);
  // O125 — the filter follows the same grouping the list shows, or picking "Hill Country
  // Milling Co." from the vendor list would hide the rows spelled without the full stop.
  // ★ C347 — THIS WAS EXPOSED ON THE CONTEXT AND READ BY NOTHING. Its one reader was
  // InvoicesView, deleted in C335; C315 had repointed DetailView's "View all transactions
  // for X" at BooksView + this filter, and BooksView never read it — so the door opened
  // onto the UNFILTERED list for four days. BooksView reads it now.
  const filteredInvoices = useMemo(() => scopeInvoicesToVendor(invoices, vendorFilter, aliasIndex), [invoices, vendorFilter, aliasIndex]);
  // Canonical layer (reports.js) — all-time, live (voided/deleted excluded). The single
  // source for these figures everywhere they appear. MEMOIZED on `invoices` (CR-21): each
  // walks the FULL (uncapped since C135) ledger, and App re-renders on every keystroke
  // (chatInput/search/form are App state) — so unmemoized, typing re-walked the whole ledger
  // ~6× per keystroke at volume. With these memos, a re-render that doesn't change `invoices`
  // re-walks nothing.
  const totalExpenses = useMemo(() => computeExpenses(invoices), [invoices]);
  const totalRevenue  = useMemo(() => computeRevenue(invoices), [invoices]);
  // Net income from the rev/exp memos — never re-walk the ledger (computeNetIncome would
  // recompute BOTH again). r2 to match computeNetIncome exactly (locked in reports.test.js).
  const netIncome = useMemo(() => Math.round((totalRevenue - totalExpenses) * 100) / 100, [totalRevenue, totalExpenses]);
  // Canonical CASH ON HAND, derived from the GL (single source of truth). Sums the
  // GL balance of the cash / cash-equivalent accounts (roles cash + savings + any
  // bank-linked GL account). This is what every cash surface reads — NOT the bank
  // statement balance (that's the reconciliation target, kept on bank_accounts).
  // Memoized so its array ref is stable → glCash's memo below actually holds.
  // ★★ C666 — CASH IS WHAT IS IN THE BANK, NOT WHAT IS OWED ON A CARD. Every bank-linked GL code
  // went into this set, so a credit card (2200) or a loan (2500) account was counted as cash —
  // and `glAccountBalance` signs by normal balance, so $1,240 OWED on the card was ADDED to cash
  // on hand (Home, runway, the monthly report, the assistant's snapshot). Cash keeps only the
  // asset accounts (`cashOnHandCodes`). A bill paid by card is still PAID, so the invoice-to-payment
  // matcher and Review's proposals read `paymentSourceGlCodes`, which keeps the cards.
  const paymentSourceGlCodes = useMemo(() => {
    const s = new Set();
    const c = getAccountByRole("cash")?.code; if (c) s.add(c);
    const sv = getAccountByRole("savings")?.code; if (sv) s.add(sv);
    (bankAccounts || []).forEach(b => { if (b.gl_code) s.add(b.gl_code); });
    return [...s];
    // getAccountByRole resolves from CHART_OF_ACCOUNTS (a dep) — safe to omit the fn ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bankAccounts, CHART_OF_ACCOUNTS]);
  const cashGlCodes = useMemo(() => cashOnHandCodes(paymentSourceGlCodes), [paymentSourceGlCodes]);
  const glCash = useMemo(() => glCashOnHand(invoices, cashGlCodes), [invoices, cashGlCodes]);
  // GL breakdown — only income statement accounts, live entries only.
  const inputStyle = { width:"100%", background:"var(--sc-surface-2)", border:"1px solid var(--sc-border-2)", borderRadius:8, padding:"10px 12px", color:"var(--sc-text)", fontSize:13, outline:"none", boxSizing:"border-box", fontFamily:"'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif" };
  const labelStyle = { display:"block", fontSize:11, color:"var(--sc-text-2)", marginBottom:6, letterSpacing:1 };

  // C784 — per connection: received from the bank, and how many still wait for a look (Settings)
  const bankFeedCounts = useMemo(() => feedLineCounts(bankFeedLineRows, statementExceptions, bankConnections), [bankFeedLineRows, statementExceptions, bankConnections]);
  const erpCtx = { parkUnsortedLines, sweepParked, bankTie, cardChecks, splitReady, sortPersonalCharges, saveAccountUse, sortLeftOut, answerBankLines, interpretBankLineAnswer, settleBankLineGroup, bankFeedCounts, bankConnections, bankConnectionsLoaded, bankFeedConfigured, bankFeedBusy, checkBankFeed, connectBank, reconnectBank, disconnectBank, syncBankFeeds, bankFeedMaxDays, bankSyncProgress, dismissBankSyncProgress, subscription, startCheckout, openBillingPortal, billingStateNow: billingNow, trialLocked, attachReceipt, waiveReceipt, disposeAsset, giveBankAccountOwnCategory, taxAssets, filedDeadlinesPrev, estPaidThisYear: estPaidEffective, estPaidTyped: estPaidThisYear, estPaidFound, recordPayoutFees, referral, setEstPaidThisYear, estPaidPrevYear: estPaidPrevEffective, settleStatementLine, paymentSourceGlCodes, CHART_OF_ACCOUNTS, BOOKABLE_ACCOUNTS, CONTRACT_TYPES, aiStep, aiSuggestion, allProjects, allVendorNames, apView, applyGaapAnswer, applyMatch, arAgingLoading, arAgingNarration, arView, auditActionFilter, auditLog, auditTotal, readFullAuditLog, auditSearch, bankAccounts, bankDragOver, bankFileName, bankProcessing, bankProgress, bankStep, bankTransactions, basisMode, bookBankTransactions, bookToDb, chatBottomRef, chatHistory, setChatPrefill, chatLoading, chatOpen, checkWatchTriggers, clarificationQueue, classifyFile, coaAddDraft, coaEditDraft, coaEditingCode, coaShowAdd, companies, setCompanies, setCurrentCompany, companySettings, contacts, contractDragOver, contractProcessing, contractView, contracts, createOrUpdateContact, currentCompany, customCOA, customProjects, getAccountByRole, getAccountByCode, getAccountById, reloadAccounts, rc, rn, addCustomAccount, persistAccountEdit, deleteAccount, accountHasTransactions, customersEditDraft, customersEditingId, deleteConfirm, deleteJournalEntry, dismissMatch, docLibrary, docsFilterType, docsPreview, dragOver, fileStoreRef, fileToBase64, filteredInvoices, form, booksFilter, setBooksFilter, handleBankFile, handleBookInvoice, handleChatSend, pendingAIActions, confirmAIActions, cancelAIActions, handleContractFile, handleFileSelect, handleFormChange, handleUniversalUpload, hasUnread, inputStyle, invoices, isAILoading, labelStyle, loadAllData, loadContractsFromDB, logAudit, mainContentRef, markPaid, matchHistory, matchQueue, netIncome, notification, onNewCompany, onSignOut, onSwitchCompany, onViewChange, openingBalBalances, openingBalances, payrollDragOver, payrollImports, payrollProcessing, handlePayrollFile, postPayroll, payrollCodes, persistContact, persistContract, persistJournalEntry, persistMultiLineEntry, persistRecode, persistedView, postAllContractEntries, postContractEntry, processUploadItem, reconciliations, setReconciliations, recurring, recurringNewRec, createRecurring, recordRecurringRun, removeRule: deleteChatRule, setRecurringActive, removeRecurring, removeBankAccount, persistUnknownDocPatch, recurringSuggestions, acceptRecurringSuggestion, dismissRecurringSuggestion, persistBankAccounts, createBankAccountInline, glCash, glCashOnHand, cashGlCodes, pendingOpeningProposal, confirmOpeningFromStatement, dismissOpeningProposal, openingProposalCopy, openingDiscrepancyFlag, dismissOpeningDiscrepancy, anomalies, dismissAnomaly, anomalyComments, addAnomalyComment, filedDeadlines, setFiledDeadlines, loadFailures, accountsLoadOk, anomaliesLoadOk, intakeLoadOk, attachDepreciationToExistingAsset, aliasIndex, validateAlias, aliasExplainer, notifications, notifOpen, setNotifOpen, unreadNotifs, markNotifRead, markAllNotifsRead, clearAllNotifs, openNotification, onboardingUploadDone, companyDataLoaded, businessModalOpen, setBusinessModalOpen, saveBusinessProfile, saveLegalForm, applyCoaTemplate, readBankStatement, fileStatementTo, fileHeldStatementTo, saveVendorRule: persistChatRule, completeOnboarding, reportDateFrom, reportDateTo, reportRange, reportType, plDrill, setPlDrill, drill, setDrill, drillSel, setDrillSel, rules, runFullAI, runMatchingEngine, selectedContract, selectedInvoice, sendInvoiceDraftState, sendInvoiceShowPreview, sentInvoiceDraft, sentInvoices, session, setAiStep, setAiSuggestion, setApView, setArAgingLoading, setArAgingNarration, setArView, setAuditActionFilter, setAuditLog, setAuditSearch, setBankAccounts, setBankDragOver, setBankFileName, setBankProcessing, setBankProgress, setBankStep, setBankTransactions, setBasisMode, setChatHistory, setChatLoading, setChatOpen, setClarificationQueue, setCoaAddDraft, setCoaEditDraft, setCoaEditingCode, setCoaShowAdd, setCompanySettings, setContacts, setContractDragOver, setContractProcessing, setContractView, setContracts, setCustomProjects, setCustomersEditDraft, setCustomersEditingId, setDeleteConfirm, setDocLibrary, setDocsFilterType, setDocsPreview, setDragOver, setForm, setHasUnread, setInvoices, setIsAILoading, setMatchHistory, setMatchQueue, setNotification, setOpeningBalBalances, setOpeningBalances, cutoffDate, saveCutoffDate, postOpeningBalances, openingPosted, redoOpeningPlan, redoOpeningSetup, preCutoffActivity, assertBookable, setPayrollDragOver, setPayrollImports, setPayrollProcessing, setRecurring, setRecurringNewRec, setReportDateFrom, setReportDateTo, setReportRange, setReportType, setRules, setSelectedContract, setSelectedInvoice, setSendInvoiceDraftState, setSendInvoiceShowPreview, setSentInvoiceDraft, setSentInvoices, setSettingsDraft, setSettingsLogoPreview, setSettingsSaved, setUniversalDragOver, setUnknownDocs, setUploadQueue, setUploadedFile, setVendorFilter, setVendorsEditDraft, setVendorsEditingId, setVendorsSelectedContact, setView, setViewRaw, settingsDraft, settingsLogoPreview, settingsSaved, showNotification, storeDocument, supabase, totalExpenses, totalRevenue, universalDragOver, unknownDocs, uploadActiveRef, uploadQueue, uploadedFile, vendorFilter, vendorSummary, vendorsEditDraft, vendorsEditingId, vendorsSelectedContact, returnTo, setReturnTo, goBackFromDetail, softDeleteInvoice, softDeleteInvoices, voidInvoiceWithUndo, removeEntry, removalPlanFor, softDeleteContract, softDeleteContracts, restoreJournalEntries, dismissNotification, enterSupport, exitSupport, supportMode, view, legalTab, setLegalTab, userRole, isOwner, isAdmin, isMember, isViewer, isReviewer, navSeat, isPlatformAdmin, flagBookingVisibilityFailure, markBillPaid, guardImport, routeFileToType, pendingImportFile, setPendingImportFile, reconcileDroppedDocs, flagsForReview, reviewFlagSummary, reviewApprove, reviewOverride, resolveIntakeItem, controlTotals, reviewedThrough, signoffsLoadOk, ownerTrust, bankMatch, signOffPeriod, reopenPeriod, signOffReadinessFor, signoffs, hasAttester, canSoloAttest: canSelfAttest({ role: userRole, hasAttester }), selfAttestAcknowledgement, pendingSignedPeriodBooking, reopenSignedPeriodAndBook, rebookHeldIntoOpenMonth, sendHeldToCPA, dismissSignedPeriodBooking, statementExceptions, statementExceptionsLoadFailed, loadStatementExceptions, reconcileOffer, setReconcileOffer, offerReconciliation, reevaluateStatement, logIntake, markIntake, intakeRows, reloadHeldIntake, heldQuestions, heldUnreadable, heldPartial, settleClarification, runDrain, drainStatus, mailChannel, heldInbound, refreshMailState, setupMailChannel, allowMailSender, releaseHeldInbound, ignoreHeldInbound, sendChannelMail, aiDegraded, setAiDegraded, aiBudget, budgetCopy, runShadowCalibration, shadowResult };

  const SETTINGS_VIEWS = ["settings","team","coa","opening-balances","onboard","rules","recurring","tax1099","tax","audit"];
  // (`isPlatformAdmin` is derived once at the top of ERP, alongside the seat — C197.)
  return (
    <ERPContext.Provider value={erpCtx}>
    <div style={{ fontFamily:"'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif", minHeight:"100vh", background:"var(--sc-bg)", color:"var(--sc-text)" }}>
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet" />
      <style>{`
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.4}}
        @keyframes fadein{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}
        @keyframes slideup{from{opacity:0;transform:translateY(20px) scale(0.95)}to{opacity:1;transform:translateY(0) scale(1)}}
        @keyframes popbubble{from{transform:scale(0.7)}to{transform:scale(1)}}
        @keyframes shimmer{0%{background-position:-400px 0}100%{background-position:400px 0}}
        *{box-sizing:border-box}
        body, input, button, select, textarea { font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; }
        /* Consistent form focus + interactive defaults across the app */
        button:not(:disabled){ cursor:pointer; }
        input:focus, select:focus, textarea:focus { border-color:var(--sc-gold) !important; box-shadow:0 0 0 3px rgba(236,235,231,0.06); outline:none; }
        /* Sticky table headers — column labels stay visible while the main area scrolls.
           background-color:inherit pulls each header row's own color onto the cells (the
           tr carries the bg inline; sticky th need their own paint to avoid bleed-through).
           Table-wrapping cards use overflow:clip (not hidden) so they don't become scroll
           containers that would trap the sticky headers. */
        #main-content thead th { position: sticky; top: 0; z-index: 10; background-color: inherit; }
        /* Nav tab hover — pure CSS so React fully owns the active state. Imperative
           DOM hover styling left residue (a hovered-then-abandoned tab kept its color
           because React saw no style diff to reset), making inactive tabs look active. */
        .sc-navtab:not(.active):hover{ background:var(--sc-surface-2) !important; color:var(--sc-gold) !important; }
        .sc-subtab:not(.active):hover{ color:var(--sc-gold) !important; }
        /* Sortable table headers — reveal the sort arrow on hover of inactive columns. */
        .sc-th-sort:hover{ color:var(--sc-text-mut) !important; }
        .sc-th-sort:hover .sc-th-arrow{ opacity:1 !important; }
        /* Tabular figures for monospace numbers — fintech-grade alignment */
        [style*="DM Mono"]{ font-variant-numeric: tabular-nums; }
        /* Card elevation (used sparingly) */
        .sc-card{ box-shadow: 0 1px 3px rgba(16,24,40,0.1), 0 1px 2px rgba(16,24,40,0.06); }
        .sc-skeleton{ background:linear-gradient(90deg,var(--sc-surface-2) 0px,#E9ECF2 200px,var(--sc-surface-2) 400px); background-size:800px 100%; animation:shimmer 1.4s linear infinite; border-radius:6px; }
        ::-webkit-scrollbar{width:8px;height:8px} ::-webkit-scrollbar-track{background:transparent} ::-webkit-scrollbar-thumb{background:var(--sc-border-2);border-radius:8px} ::-webkit-scrollbar-thumb:hover{background:var(--sc-text-mut)}
      `}</style>

      {notification && (
        <div style={{ position:"fixed", top:20, right:20, zIndex:9999, background:notification.type==="error"?"var(--sc-error-soft)":"var(--sc-success-soft)", border:`1px solid ${notification.type==="error"?"var(--sc-error)":"var(--sc-success)"}`, color:notification.type==="error"?"var(--sc-error)":"var(--sc-success)", padding:"12px 16px 12px 20px", borderRadius:10, fontSize:14, animation:"fadein 0.2s ease", boxShadow:"0 8px 32px rgba(16,24,40,0.18)", display:"flex", alignItems:"center", gap:16, maxWidth:480 }}>
          <span>{notification.msg}</span>
          {notification.undo && (
            <button onClick={()=>{ const fn=notification.undo; dismissNotification(); fn(); }}
              style={{ flexShrink:0, background:"transparent", border:"1px solid currentColor", color:"inherit", borderRadius:7, padding:"5px 14px", fontSize:13, fontWeight:700, cursor:"pointer", whiteSpace:"nowrap" }}>Undo</button>
          )}
          <button onClick={dismissNotification} aria-label="Dismiss" style={{ flexShrink:0, background:"transparent", border:"none", color:"inherit", opacity:0.6, fontSize:18, lineHeight:1, cursor:"pointer", padding:0 }}>×</button>
        </div>
      )}

      {/* O83 Trap 2 — a signed period is guarded. A booking that dates into a reviewed month is
          HELD here (never silently posted); the owner/reviewer picks how to record it. */}
      {pendingSignedPeriodBooking && (() => {
        const held = pendingSignedPeriodBooking;
        const copy = signedPeriodOwnerCopy(held.period);
        const inv = held.invoice || {};
        const optBtn = (onClick, title, sub, accent) => (
          <button onClick={onClick} style={{ display:"block", width:"100%", textAlign:"left", padding:"13px 15px", marginTop:10, borderRadius:11, border:`1px solid ${accent||"var(--sc-border-2)"}`, background:"var(--sc-surface)", cursor:"pointer" }}>
            <div style={{ fontSize:13.5, fontWeight:600, color:"var(--sc-text)" }}>{title}</div>
            <div style={{ fontSize:12, color:"var(--sc-text-2)", marginTop:2 }}>{sub}</div>
          </button>
        );
        return (
          <div style={{ position:"fixed", inset:0, zIndex:10000, background:"rgba(16,24,40,0.55)", display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
            <div style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:16, padding:"22px 24px", maxWidth:520, width:"100%", boxShadow:"0 24px 64px rgba(16,24,40,0.3)" }}>
              <div style={{ fontSize:11, letterSpacing:1, textTransform:"uppercase", color:"var(--sc-warning)", fontWeight:700, marginBottom:6 }}>Already reviewed</div>
              <div style={{ fontSize:18, fontWeight:600, color:"var(--sc-text)", letterSpacing:-0.3 }}>{copy.title}</div>
              <div style={{ fontSize:13.5, color:"var(--sc-text-2)", marginTop:8, lineHeight:1.5 }}>{copy.body}</div>
              <div style={{ marginTop:12, padding:"10px 12px", borderRadius:10, background:"var(--sc-surface-2)", fontSize:12.5, color:"var(--sc-text)" }}>
                <strong>{inv.vendor || "Entry"}</strong>{inv.amount != null ? ` · ${fmtSignedMoney(inv.amount)}` : ""}{inv.date ? ` · dated ${inv.date}` : ""}
              </div>
              {/* (a) reopen — REVIEWER ONLY (the client can't undo their accountant's sign-off). */}
              {isReviewer && optBtn(reopenSignedPeriodAndBook, copy.reopen, "Reopens the month and records it there, for re-review.", "var(--sc-warning)")}
              {/* (b) rebook to the open month — keeps the original date on file. */}
              {optBtn(rebookHeldIntoOpenMonth, copy.rebook, "Best for a late bill you just want on the books.")}
              {/* (c) hand to the accountant — leaves it unbooked until they decide. */}
              {optBtn(sendHeldToCPA, copy.cpa, "We'll flag it for our team; nothing is recorded yet.")}
              <div style={{ display:"flex", justifyContent:"flex-end", marginTop:14 }}>
                <button onClick={dismissSignedPeriodBooking} style={{ background:"transparent", border:"none", color:"var(--sc-text-2)", fontSize:13, cursor:"pointer", padding:"6px 4px" }}>Not now</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Delete confirmation modal */}
      {deleteConfirm && (
        <div style={{ position:"fixed", inset:0, zIndex:10000, background:"rgba(0,0,0,0.7)", display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-error-soft)", borderRadius:16, padding:28, maxWidth:400, width:"90%", boxShadow:"0 24px 80px rgba(0,0,0,0.8)" }}>
            <div style={{ fontSize:16, fontWeight:600, marginBottom:10 }}>{deleteConfirm.title || "Confirm Delete"}</div>
            <div style={{ fontSize:13, color:"var(--sc-text-2)", marginBottom:20, lineHeight:1.6 }}>{deleteConfirm.label}</div>
            <div style={{ display:"flex", gap:10, justifyContent:"flex-end" }}>
              <button onClick={()=>setDeleteConfirm(null)} style={{ padding:"8px 20px", borderRadius:8, background:"transparent", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", fontSize:13, cursor:"pointer" }}>Cancel</button>
              <button onClick={()=>{ deleteConfirm.onConfirm(); setDeleteConfirm(null); }} style={{ padding:"8px 20px", borderRadius:8, background: deleteConfirm.confirmBg||"var(--sc-error-soft)", border: deleteConfirm.confirmBorder||"1px solid var(--sc-error)", color: deleteConfirm.confirmColor||"var(--sc-error)", fontSize:13, cursor:"pointer", fontWeight:600 }}>{deleteConfirm.confirmLabel || "Delete"}</button>
            </div>
          </div>
        </div>
      )}

      {/* File misroute warning (O37) — detected type disagrees with the importer. */}
      {misrouteConfirm && (() => {
        const close = (choice) => { const r = misrouteConfirm.resolve; setMisrouteConfirm(null); r(choice); };
        const detLabel = TYPE_LABEL[misrouteConfirm.detected] || "different file";
        const expLabel = TYPE_LABEL[misrouteConfirm.expected] || "this importer";
        const dest = { bank_statement:"Bank Import", payroll:"Payroll Import", invoice:"Upload", qbo:"QuickBooks Import", contract:"Contracts" }[misrouteConfirm.detected] || "the right importer";
        return (
          <div style={{ position:"fixed", inset:0, zIndex:10000, background:"rgba(0,0,0,0.7)", display:"flex", alignItems:"center", justifyContent:"center" }}>
            <div style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-warning-soft)", borderRadius:16, padding:28, maxWidth:440, width:"90%", boxShadow:"0 24px 80px rgba(0,0,0,0.8)" }}>
              <div style={{ fontSize:16, fontWeight:600, marginBottom:10 }}>This looks like a {detLabel}</div>
              <div style={{ fontSize:13, color:"var(--sc-text-2)", marginBottom:20, lineHeight:1.6 }}>You dropped it on the {expLabel} importer. Send it to <b>{dest}</b> instead, or process it here anyway?</div>
              <div style={{ display:"flex", gap:10, justifyContent:"flex-end", flexWrap:"wrap" }}>
                <button onClick={()=>close("cancel")} style={{ padding:"8px 16px", borderRadius:8, background:"transparent", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", fontSize:13, cursor:"pointer" }}>Cancel</button>
                <button onClick={()=>close("proceed")} style={{ padding:"8px 16px", borderRadius:8, background:"transparent", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", fontSize:13, cursor:"pointer" }}>Process here anyway</button>
                <button onClick={()=>close("route")} style={{ padding:"8px 16px", borderRadius:8, background:"var(--sc-gold)", border:"none", color:"var(--sc-on-accent)", fontSize:13, fontWeight:600, cursor:"pointer" }}>Send to {dest}</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Persistent upload status — visible from any tab */}
      {uploadQueue.some(q => q.status==="pending"||q.status==="classifying"||q.status==="processing") && (
        <div style={{ position:"fixed", bottom:100, left:"50%", transform:"translateX(-50%)", zIndex:999, background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", borderRadius:12, padding:"12px 20px", display:"flex", alignItems:"center", gap:12, boxShadow:"0 8px 32px rgba(0,0,0,0.6)", minWidth:280 }}>
          <div style={{ display:"flex", gap:3 }}>
            {[0,1,2].map(i=><div key={i} style={{ width:6, height:6, borderRadius:"50%", background:"var(--sc-gold)", animation:`pulse 1.2s ease-in-out ${i*0.2}s infinite` }} />)}
          </div>
          <div>
            <div style={{ fontSize:13, color:"var(--sc-text)", fontWeight:500 }}>
              Processing {uploadQueue.filter(q=>q.status==="pending"||q.status==="classifying"||q.status==="processing").length} file{uploadQueue.filter(q=>q.status==="pending"||q.status==="classifying"||q.status==="processing").length>1?"s":""}...
            </div>
            <div style={{ fontSize:11, color:"var(--sc-text-2)", marginTop:2 }}>
              {uploadQueue.find(q=>q.status==="processing"||q.status==="classifying")?.name || ""}
            </div>
            {/* O97 step 2 — say when we picked work back up ourselves. An action whose
                effect is invisible will be repeated (§9), and re-uploading is exactly the
                repeat this feature exists to make unnecessary. */}
            {uploadQueue.some(q=>q.resumed && (q.status==="pending"||q.status==="classifying"||q.status==="processing")) && (
              <div style={{ fontSize:11, color:"var(--sc-gold)", marginTop:3 }}>
                Picked up where we left off — no need to upload again.
              </div>
            )}
          </div>
          <button onClick={()=>{ setView("home"); setTimeout(()=>document.getElementById("universal-upload-zone")?.scrollIntoView({behavior:"smooth",block:"center"}), 250); }} style={{ marginLeft:"auto", background:"none", border:"1px solid var(--sc-border-2)", borderRadius:6, padding:"4px 10px", color:"var(--sc-gold)", fontSize:11, cursor:"pointer", flexShrink:0 }}>View</button>
        </div>
      )}

      {/* O97 STEP 2 — WAITING WORK, WITH ITS OWN SENTENCE.
          Renders only when the drain HAS something it is holding for later and nothing is
          currently in flight (the processing banner above owns that state). The copy is
          derived from the pass's census, never composed here — including the case where
          nothing is resumable, which says so rather than "all caught up". */}
      {!uploadQueue.some(q => q.status==="pending"||q.status==="classifying"||q.status==="processing")
        && drainStatus?.copy
        && (drainStatus.plan?.counts?.wait > 0 || drainStatus.plan?.counts?.deferred > 0 || drainStatus.plan?.unresumable > 0) && (
        <div style={{ position:"fixed", bottom:100, left:"50%", transform:"translateX(-50%)", zIndex:999, background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", borderRadius:12, padding:"12px 20px", display:"flex", alignItems:"center", gap:12, boxShadow:"0 8px 32px rgba(0,0,0,0.6)", maxWidth:520 }}>
          <Icon name="folder" size={16} />
          <div style={{ fontSize:12, color:"var(--sc-text)", lineHeight:1.45 }}>{drainStatus.copy}</div>
        </div>
      )}

      <div className="sc-root" style={{ display:"flex", flexDirection:"column", height:"100vh", overflow:"hidden" }}>
      {/* ★★ DOCUMENT READING IS PAUSED — SAY SO, ONCE, AT THE TOP.
          The O84 finding: the account ran out of credit mid-drive and every
          extraction-dependent feature failed with NO in-app explanation. Uploads still
          worked, files still arrived, and nothing worked afterwards — which reads as the
          product being broken rather than as a thing we know about.
          Only the two failures that genuinely stop the FEATURE raise this (`isDegradedMode`);
          one unreadable file never does. Dismissable, because the next successful call is
          not something this banner can observe. */}
      {aiDegraded && degradedBannerCopy(aiDegraded.kind) && (
        <div role="status" style={{ flexShrink:0, background:"var(--sc-warning-soft)", borderBottom:"1px solid var(--sc-warning-soft)", color:"var(--sc-warning)", padding:"11px 24px", display:"flex", alignItems:"center", gap:12, fontSize:13, fontWeight:600, zIndex:51 }}>
          <Icon name="pause" size={17} />
          <span style={{ flex:1 }}>{degradedBannerCopy(aiDegraded.kind)}</span>
          <button onClick={()=>setAiDegraded(null)} style={{ background:"none", border:"1px solid currentColor", borderRadius:6, padding:"3px 10px", color:"inherit", fontSize:11, cursor:"pointer" }}>Dismiss</button>
        </div>
      )}

        {/* BOOKING VISIBILITY FAILURE — non-dismissable; a saved entry isn't displaying. */}
        {visibilityAlert && (
          <div role="alert" style={{ flexShrink:0, background:"var(--sc-warning-soft)", borderBottom:"1px solid var(--sc-warning-soft)", color:"var(--sc-warning)", padding:"11px 24px", display:"flex", alignItems:"center", gap:12, fontSize:13, fontWeight:600, zIndex:51 }}>
            <Icon name="alert" size={17} />
            <span>A transaction was saved but isn't displaying correctly. Refresh the page — if it's still missing, contact support.</span>
          </div>
        )}
        {/* SUPPORT MODE banner — persistent while a platform admin is viewing a client */}
        {supportMode && (
          <div style={{ flexShrink:0, background:"linear-gradient(90deg,var(--sc-warning),#F97316)", color:"var(--sc-on-accent)", padding:"10px 24px", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap", boxShadow:"0 2px 8px rgba(234,88,12,0.35)", zIndex:50 }}>
            <Icon name="help" size={17} />
            <div style={{ flex:"1 1 320px", minWidth:0, fontSize:13, fontWeight:600 }}>
              SUPPORT MODE — Viewing <strong>{supportMode.company?.name || currentCompany?.name}</strong> as Platform Admin. Every action is real and logged.
            </div>
            <button onClick={exitSupport} style={{ flexShrink:0, background:"var(--sc-surface)", color:"var(--sc-warning)", border:"none", borderRadius:8, padding:"7px 16px", fontSize:13, fontWeight:700, cursor:"pointer" }}>Exit Support Mode →</button>
          </div>
        )}
        {/* Top Bar */}
        <div style={{ background:"var(--sc-surface)", borderBottom:"1px solid var(--sc-border)", flexShrink:0 }}>
          {/* Brand + Company + User row */}
          <div className="sc-topbar" style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"0 32px", height:64 }}>
            {/* ★ C756 — on a phone, a page that isn't a main tab gets a back button (a home-screen app has no browser back) */}
            {!["home", "dashboard", "money", "tax", "reports"].includes(view) && (
              <button type="button" className="sc-backbtn" aria-label="Back"
                onClick={() => { if (historyDepth.current > 0) window.history.back(); else setView(MONEY_GROUP.includes(view) ? "money" : "home"); }}>‹</button>
            )}
            <div className="sc-logo" onClick={()=>setView("home")} title="Go to Home" style={{ display:"flex", alignItems:"center", gap:12, cursor:"pointer", flexShrink:0 }}>
              {/* Eclipse logomark — an off-white disc partly eclipsed by a midnight disc → a "shadow" crescent (C764: was gold) */}
              <svg width={26} height={26} viewBox="0 0 48 48" fill="none" aria-hidden style={{ flexShrink:0 }}>
                <defs>
                  <linearGradient id="scTopMark" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="var(--sc-gold-bright)" />
                    <stop offset="100%" stopColor="var(--sc-gold-deep)" />
                  </linearGradient>
                </defs>
                <circle cx="24" cy="24" r="14" fill="url(#scTopMark)" />
                <circle cx="30.5" cy="20" r="11.5" fill="var(--sc-surface)" />
              </svg>
              <span className="sc-wordmark sc-display sc-hide-tiny" style={{ fontSize:21, letterSpacing:1, fontWeight:600 }}>Shadow</span>
            </div>
            <div className="sc-topbar-right" style={{ display:"flex", alignItems:"center", gap:14, minWidth:0 }}>
              <CompanySwitcher companies={companies} currentCompany={currentCompany} onSwitch={onSwitchCompany} onNew={onNewCompany} />
              {/* C197 — PREVIEW AS OWNER. Renders the exact client experience without
                  touching the role: one click in, one click back, nothing persisted.
                  Only a reviewer seat can see it, and while it's on the label says
                  plainly that this is a preview so nobody mistakes it for a lockout. */}
              {/* ★ C742 — the operator's alert: a client with something missing, without going to look */}
              {isPlatformAdmin && <OperatorAlertBadge supabase={supabase} onOpen={() => setView("admin")} />}   {/* C746 — shown on a phone too (short form) */}
              {/* Notifications — moved into the header with the sidebar (C312); it lived
                  in the tab row, which no longer exists. */}
              <button className="sc-iconbtn" onClick={()=>setNotifOpen(o=>!o)} title="Notifications" aria-label="Notifications"
                style={{ position:"relative", width:38, height:38, display:"flex", alignItems:"center", justifyContent:"center", background: notifOpen?"var(--sc-gold-soft)":"transparent", border:"none", borderRadius:10, cursor:"pointer", color: notifOpen?"var(--sc-gold)":"var(--sc-text-mut)", transition:"all .15s" }}
                onMouseEnter={e=>{ if(!notifOpen){ e.currentTarget.style.background="var(--sc-surface-2)"; e.currentTarget.style.color="var(--sc-text)"; }}}
                onMouseLeave={e=>{ if(!notifOpen){ e.currentTarget.style.background="transparent"; e.currentTarget.style.color="var(--sc-text-mut)"; }}}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flexShrink:0 }}>
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                {unreadNotifs>0 && (
                  <span style={{ position:"absolute", top:2, right:2, width:16, height:16, borderRadius:"50%", background:"var(--sc-error)", color:"var(--sc-on-accent)", fontSize:10, fontWeight:600, display:"flex", alignItems:"center", justifyContent:"center", lineHeight:1, border:"2px solid var(--sc-surface)" }}>{unreadNotifs>9?"9":unreadNotifs}</span>
                )}
              </button>
              <button className="sc-iconbtn" onClick={()=>setView("settings")} title="Settings" aria-label="Settings"
                style={{ display:"flex", alignItems:"center", gap:7, padding:"7px 12px", borderRadius:9, background: SETTINGS_VIEWS.includes(view)?"var(--sc-gold-soft)":"transparent", border:`1px solid ${SETTINGS_VIEWS.includes(view)?"var(--sc-gold-line)":"var(--sc-border)"}`, color: SETTINGS_VIEWS.includes(view)?"var(--sc-gold)":"var(--sc-text-mut)", cursor:"pointer", transition:"all .15s" }}
                onMouseEnter={e=>{ if(!SETTINGS_VIEWS.includes(view)){ e.currentTarget.style.background="var(--sc-surface-2)"; e.currentTarget.style.color="var(--sc-text)"; }}}
                onMouseLeave={e=>{ if(!SETTINGS_VIEWS.includes(view)){ e.currentTarget.style.background="transparent"; e.currentTarget.style.color="var(--sc-text-mut)"; }}}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flexShrink:0 }}>
                  <circle cx="12" cy="12" r="3"></circle>
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                </svg>
                <span className="sc-hide-narrow" style={{ fontSize:13, fontWeight:500 }}>Settings</span>
              </button>
              <span className="sc-hide-narrow" style={{ fontSize:11, color:"var(--sc-text-ph)", maxWidth:180, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{session?.user?.email}</span>
              {/* C753 — on a phone, Sign out lives at the foot of Settings (the gear), so the top bar fits */}
              <button className="sc-hide-narrow" onClick={onSignOut} style={{ padding:"6px 14px", borderRadius:8, background:"transparent", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", fontSize:12, cursor:"pointer" }}>Sign out</button>
            </div>
          </div>
        </div>

        {/* ══ BODY — SIDEBAR + CONTENT (C312) ══════════════════════════════════
            The nav used to be two horizontal rows: four tabs, and — only once you
            had clicked "Books" — ten sub-tabs in a strip that scrolled sideways.
            That shape is why the Matching Engine could not be found: it had no row
            at all, and there was nowhere left to put one.

            A column has room, so the hierarchy is gone: every destination this seat
            may open is on screen at once, under a heading that says what it is for.
            The rows themselves come from `navSeat.sections` — the same pure module
            the route guard reads, so what is on screen and what may be opened can
            never disagree. */}
        {/* C585 — `sc-shell-body` / `sc-sidenav` / `sc-page`: on a narrow screen (styles.css) the
            side menu becomes a strip you swipe across the top, and the page takes the full width.
            It was a fixed 212px column on every screen, which left a phone ~160px of content. */}
        <div className="sc-shell-body" style={{ display:"flex", flex:1, minHeight:0 }}>
          {(() => {
            // Payables badge = the SAME source the Payables screen lists (openPayables →
            // live bills booked to A/P still unpaid). An older inline filter counted every
            // non-paid expense including direct cash spend that was never a payable, so the
            // badge showed a number the screen could not account for.
            // C532 — the SAME code-aware list the Bills screen renders (openPayablesGL, C513): one
            // per bill, a capitalized purchase on terms included, a card purchase at the till
            // excluded. `openPayables(invoices)` was the code-free per-ROW flag list, so a two-line
            // bill counted twice, the Sabine freezer not at all, and a till purchase as a bill.
            const apUnpaid = openPayablesGL(invoices, rc("accounts_payable")).length;
            const openCards = clarificationQueue.filter(c => !c.resolved).length;
            const badgeFor = (id) => (id === "home" && openCards > 0 ? openCards : (id === "ap" || id === "money") && apUnpaid > 0 ? apUnpaid : null);
            const active = activeNavItem(view);   // C636
            // ★ ONE RULE, WHERE THERE USED TO BE TWO. The old TAB handler reset the vendor
            // filter on every click and forced `booksFilter` back to "all"; the old SUB-NAV
            // handler cleared `booksFilter` only when it happened to be "contracts". So the
            // SAME destination behaved differently depending on which row you took to get
            // there — a row labelled Transactions could land you on a filtered list. The
            // tab's rule wins because it is the predictable one: the row says Transactions,
            // you get transactions.
            const go = (id) => {
              setVendorFilter("all");
              if (id === "books:contracts") { setBooksFilter("contracts"); setView("books"); return; }
              if (id === "books") { setBooksFilter("all"); setView("books"); return; }
              setView(id);
            };
            // ★ C756 — on an owner's phone the main places are a tab bar rendered into <body>
            // (components/OwnerTabBar.jsx), above the page; a tap on a tab closes the assistant.
            const mainItems = (navSeat.sections.find((sec) => sec.id === "main") || { items: [] }).items;
            const tabGo = (id) => { setChatOpen(false); go(id); };   // C799 — no "Ask" tab: the ✦ button opens the assistant
            return (<>
              <OwnerTabBar items={mainItems} activeId={active} onGo={tabGo} badgeFor={badgeFor} chatOpen={chatOpen} />
              <nav aria-label="Main" className="sc-sidenav sc-owner-nav" style={{ width:212, flexShrink:0, background:"var(--sc-surface)", borderRight:"1px solid var(--sc-border)", overflowY:"auto", padding:"14px 0 24px" }}>
                {navSeat.sections.map((section, si) => (
                  <div key={section.id} data-navsec={section.id} style={{ marginTop: si ? 18 : 0 }}>
                    {section.label && (
                      <div style={{ padding:"0 20px 6px", fontSize:10, fontWeight:700, letterSpacing:1.1, textTransform:"uppercase", color:"var(--sc-text-ph)" }}>{section.label}</div>
                    )}
                    {section.items.map(([id, label]) => {
                      const isActive = active === id;
                      const admin = id === "admin";
                      const accent = admin ? "var(--sc-warning)" : "var(--sc-gold)";
                      const badge = badgeFor(id);
                      return (
                        <button key={id} onClick={()=>go(id)}
                          className={isActive ? "sc-navtab active" : "sc-navtab"}
                          onMouseEnter={e=>{ if(!isActive) e.currentTarget.style.background = admin ? "var(--sc-warning-soft)" : "var(--sc-surface-2)"; }}
                          onMouseLeave={e=>{ if(!isActive) e.currentTarget.style.background = "transparent"; }}
                          style={{ display:"flex", alignItems:"center", gap:8, width:"100%", textAlign:"left", padding:"7px 20px", minHeight:32,
                            background: isActive ? (admin ? "var(--sc-warning-soft)" : "var(--sc-gold-soft)") : "transparent",
                            border:"none", borderLeft:`3px solid ${isActive ? accent : "transparent"}`, paddingLeft:17,
                            color: isActive ? (admin ? "var(--sc-warning)" : "var(--sc-gold)") : "var(--sc-text-mut)",
                            fontSize:13, fontWeight: isActive ? 600 : 500, fontFamily:"var(--sc-font-ui)", cursor:"pointer", transition:"all .12s" }}>
                          <NavIcon id={id} />
                          <span className="sc-navlabel" style={{ flex:1, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{label}</span>
                          {badge != null && (
                            <span className="sc-navbadge" style={{ flexShrink:0, background:"var(--sc-warning)", color:"var(--sc-on-accent)", fontSize:10, fontWeight:700, borderRadius:20, padding:"1px 6px", lineHeight:1.4 }}>{badge}</span>
                          )}
                          {admin && adminFailedCount>0 && (
                            <span title={`${adminFailedCount} failed upload${adminFailedCount!==1?"s":""} in 24h`} style={{ width:8, height:8, borderRadius:"50%", background:"var(--sc-error)", flexShrink:0 }} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>
            </>);
          })()}

        {/* Main Content */}
        <div ref={mainContentRef} id="main-content" style={{ flex:1, overflowY:"auto" }}>
          {/* Review banner — visible from any non-dashboard view when items need input */}
          {clarificationQueue.filter(c=>!c.resolved).length > 0 && view !== "home" && view !== "dashboard" && (
            <div style={{ background:"var(--sc-warning-soft)", borderBottom:"1px solid var(--sc-warning-soft)", padding:"10px 32px", display:"flex", justifyContent:"space-between", alignItems:"center", flexShrink:0 }}>
              <div style={{ fontSize:13, color:"var(--sc-warning)", display:"flex", alignItems:"center", gap:6 }}><Icon name="alert" size={15} /> {clarificationQueue.filter(c=>!c.resolved).length} invoice{clarificationQueue.filter(c=>!c.resolved).length!==1?"s":""} need{clarificationQueue.filter(c=>!c.resolved).length===1?"s":""} review before booking</div>
              <button onClick={()=>setView("home")} style={{ background:"var(--sc-warning-soft)", border:"1px solid var(--sc-warning-soft)", color:"var(--sc-warning)", borderRadius:8, padding:"5px 12px", fontSize:12, cursor:"pointer" }}>Review →</button>
            </div>
          )}
          {/* C426 — keyed by the COMPANY as well as the view. A screen's own state (a bulk
              selection, a search, an open edit form) is about the company it was made on;
              keyed by view alone it survived a company switch, so three transactions ticked
              on one company read "3 selected" over the next one's table. The same locality
              rule as the composer's key (C297). */}
          <div key={`${view}:${currentCompany?.id || "none"}`} className="sc-rise sc-page" style={{ maxWidth:1296, margin:"0 auto", padding:"32px 48px" }}>

          {/* Top-level tab redirects (legacy → new consolidated views) */}

          {/* HOME (Dashboard) — renders for both "home" and legacy "dashboard" */}
          {(view==="home" || view==="dashboard") && <DashboardView />}

          {/* C638 — MORE SETTINGS: every setup page an owner rarely needs, one line each */}
          {view==="settings-more" && <MoreSettingsView />}

          {/* C636 — MONEY: the owner's one door to every list */}
          {view==="money" && <MoneyView />}

          {/* BOOKS — consolidated transactions */}
          {/* C748 — the transactions list, reached any way (the assistant, a link, "show me my transactions"),
              is the Money page: the same list, with the two figures and their words. */}
          {view==="books" && <MoneyView />}

          {/* ADD INVOICE */}
          {view==="add" && <AddView />}

          {/* ALL INVOICES */}
          {/* ACCOUNTS PAYABLE */}
          {view==="ap" && <ApView />}

          {/* ACCOUNTS RECEIVABLE */}
          {view==="ar" && <ArView />}

          {/* NEEDS REVIEW */}
          {view==="review" && <ReviewView />}

          {/* BANK FEED */}
          {view==="bank" && <BankView />}


          {/* VENDORS */}
          {view==="vendors" && <VendorsView />}

          {/* CUSTOMERS */}
          {view==="customers" && <CustomersView />}

          {/* RULES */}
          {view==="rules" && <RulesView />}

          {/* REPORTS */}
          {view==="reports" && <ReportsView />}

          {/* MATCHING ENGINE */}
          {view==="matching" && <MatchingView />}

          {/* CONTRACTS */}
          {view==="contracts" && <ContractsView />}

          {/* DETAIL */}
          {view==="detail" && selectedInvoice && <DetailView />}
          {/* ── SETTINGS ─────────────────────────────────────────────────────── */}
          {view==="settings" && <SettingsView />}

          {/* ── LEGAL (Terms & Privacy) ───────────────────────────────────────── */}
          {view==="legal" && <LegalView initialTab={legalTab} onBack={()=>setView("settings")} />}

          {/* ── TEAM (owner-only) ─────────────────────────────────────────────── */}
          {view==="team" && (isOwner ? <TeamView /> : <SettingsView />)}
          {view==="billing" && <BillingView />}

          {/* ── CHART OF ACCOUNTS ─────────────────────────────────────────────── */}
          {view==="coa" && <CoaView />}

          {/* ── OPENING BALANCES ──────────────────────────────────────────────── */}
          {view==="opening-balances" && <OpeningBalancesView />}

          {/* ── SEND INVOICE ──────────────────────────────────────────────────── */}
          {view==="send-invoice" && <SendInvoiceView />}


      {/* ── PAYROLL IMPORT ─────────────────────────────────────────────── */}
          {view==="payroll" && <PayrollView />}

          {/* ── RECURRING TRANSACTIONS ─────────────────────────────────────── */}
          {view==="recurring" && <RecurringView />}

          {/* ── RECONCILIATION ────────────────────────────────────────────────── */}
          {view==="recon" && <ReconView />}

          {/* ── 1099 TRACKER ─────────────────────────────────────────────────── */}
          {view==="tax1099" && <Tax1099View />}
          {view==="tax" && <TaxView />}
          {/* C810 — "Ask →" at the foot of Home, Reports and Taxes (Transactions has its own) */}
          {(view==="home" || view==="dashboard" || view==="reports" || view==="tax") && <AskHint view={view} />}

          {/* ── DOCUMENT LIBRARY ─────────────────────────────────────────────── */}
          {view==="docs" && <DocsView />}

          {/* ── AUDIT TRAIL ──────────────────────────────────────────────────── */}
          {view==="audit" && <AuditView />}

          {/* ── PLATFORM ADMIN PANEL (platform admins only) ──────────────────── */}
          {view==="admin" && isPlatformAdmin && <AdminView />}

          {/* ── QBO ONBOARDING ────────────────────────────────────────────────── */}
          {view==="onboard" && <QBOImportView />}
          </div>
        </div>
        </div>{/* /body row (C312) */}
      </div>

      {/* ── NOTIFICATION CENTER (Item 55) ──────────────────────────────────── */}
      {notifOpen && (() => {
        const META = {
          tax_deadline:        { icon:"calendar", color:"var(--sc-error)" },
          anomaly:             { icon:"alert",  color:"var(--sc-warning)" },
          reconciliation:      { icon:"bank", color:"var(--sc-warning)" },
          needs_review:        { icon:"document", color:"var(--sc-gold-deep)" },
          report_ready:        { icon:"chart", color:"var(--sc-success)" },
          monthly_report:      { icon:"calendar", color:"var(--sc-gold)" },
          ai_action:           { icon:"✦",  color:"var(--sc-gold)" },
          recurring_suggestion:{ icon:"↻",  color:"var(--sc-gold)" },
        };
        const ago = (ts) => { if(!ts) return ""; const s=(Date.now()-new Date(ts))/1000; if(s<60) return "just now"; if(s<3600) return `${Math.floor(s/60)}m ago`; if(s<86400) return `${Math.floor(s/3600)}h ago`; return `${Math.floor(s/86400)}d ago`; };
        return (
          <div onClick={()=>setNotifOpen(false)} style={{ position:"fixed", inset:0, zIndex:1001, background:"rgba(17,24,39,0.25)", display:"flex", justifyContent:"flex-end" }}>
            <style>{`@keyframes notifIn{from{transform:translateX(100%)}to{transform:translateX(0)}}`}</style>
            <div onClick={e=>e.stopPropagation()} style={{ width:400, maxWidth:"94vw", height:"100%", background:"var(--sc-surface)", borderLeft:"1px solid var(--sc-border)", boxShadow:"-20px 0 60px rgba(16,24,40,0.18)", display:"flex", flexDirection:"column", animation:"notifIn .22s cubic-bezier(.22,1,.36,1)" }}>
              <div style={{ padding:"18px 20px", borderBottom:"1px solid var(--sc-surface-2)", display:"flex", alignItems:"center", justifyContent:"space-between", gap:10 }}>
                <div style={{ fontSize:16, fontWeight:700, color:"var(--sc-text)" }}>Notifications</div>
                <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                  {unreadNotifs>0 && <button onClick={markAllNotifsRead} style={{ fontSize:12, color:"var(--sc-gold)", background:"none", border:"none", cursor:"pointer", fontWeight:600 }}>Mark all read</button>}
                  <button onClick={()=>setNotifOpen(false)} style={{ background:"none", border:"none", color:"var(--sc-text-2)", fontSize:22, lineHeight:1, cursor:"pointer" }}>×</button>
                </div>
              </div>
              <div style={{ flex:1, overflowY:"auto" }}>
                {notifications.length===0 ? (
                  <div style={{ padding:"48px 24px", textAlign:"center", color:"var(--sc-text-mut)", fontSize:13, lineHeight:1.6 }}>
                    <div style={{ marginBottom:10 }}><Icon name="bell" size={30} /></div>You're all caught up. New alerts about taxes, unusual activity, and things to check will show up here.
                  </div>
                ) : notifications.map(n => {
                  const m = META[n.type] || { icon:"•", color:"var(--sc-text-2)" };
                  return (
                    <div key={n.id} onClick={()=>openNotification(n)} style={{ display:"flex", gap:12, padding:"14px 18px", borderBottom:"1px solid var(--sc-surface-2)", cursor:"pointer", background:n.read?"var(--sc-surface)":"var(--sc-gold-soft)", transition:"background .12s" }}
                      onMouseEnter={e=>e.currentTarget.style.background="var(--sc-surface-2)"} onMouseLeave={e=>e.currentTarget.style.background=n.read?"var(--sc-surface)":"var(--sc-gold-soft)"}>
                      <div style={{ width:34, height:34, borderRadius:9, flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center", fontSize:15, background:m.color+"18", color:m.color }}><Icon name={m.icon} size={17} /></div>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontSize:13, fontWeight:600, color:"var(--sc-text)", lineHeight:1.4 }}>{n.title}</div>
                        {n.description && <div style={{ fontSize:12, color:"var(--sc-text-2)", marginTop:2, lineHeight:1.45 }}>{n.description}</div>}
                        <div style={{ fontSize:11, color:"var(--sc-text-mut)", marginTop:4 }}>{ago(n.created_at)}</div>
                      </div>
                      {!n.read && <span style={{ width:8, height:8, borderRadius:"50%", background:"var(--sc-gold)", flexShrink:0, marginTop:6 }} />}
                    </div>
                  );
                })}
              </div>
              {notifications.length>0 && (
                <div style={{ padding:"12px 18px", borderTop:"1px solid var(--sc-surface-2)", flexShrink:0 }}>
                  <button onClick={clearAllNotifs} style={{ width:"100%", padding:"9px", borderRadius:9, fontSize:13, fontWeight:600, color:"var(--sc-text-2)", background:"var(--sc-surface-2)", border:"1px solid var(--sc-border)", cursor:"pointer" }}>Clear all</button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ── FLOATING AI CHAT ───────────────────────────────────────────────── */}
      {/* Bubble button */}
      {/* C810 — labelled ("✦ Ask"), not a bare star: what it is should not need guessing */}
      {showAskNudge({ seen: askNudgeSeen, chatOpen, loaded: companyDataLoaded }) && (
        <div data-ask-nudge role="status" className="sc-ask-nudge" style={{
          position:"fixed", bottom:94, right:28, width:260, zIndex:1000, background:"var(--sc-surface)", color:"var(--sc-text)",
          border:"1px solid var(--sc-border-2)", borderRadius:14, padding:"12px 14px", boxShadow:"0 12px 36px rgba(0,0,0,0.25)",
          animation:"slideup 0.25s cubic-bezier(0.34,1.56,0.64,1)"
        }}>
          <div style={{ fontSize:13.5, fontWeight:600, marginBottom:4 }}><span style={{ color:"var(--sc-gold)" }}>✦</span> {ASK_NUDGE.title}</div>
          <div style={{ fontSize:12.5, color:"var(--sc-text-2)", lineHeight:1.5 }}>{ASK_NUDGE.body}</div>
          <button data-ask-nudge-dismiss onClick={dismissAskNudge} style={{ marginTop:8, background:"none", border:"none", padding:0, color:"var(--sc-gold)", fontWeight:600, fontSize:12.5, cursor:"pointer" }}>{ASK_NUDGE.dismiss}</button>
        </div>
      )}
      <button className="sc-chat-fab" aria-label={chatOpen ? "Close the assistant" : "Open the assistant"} onClick={()=>{ setChatOpen(o=>!o); setHasUnread(false); }} style={{
        position:"fixed", bottom:28, right:28, height:52, padding:"0 20px 0 16px", borderRadius:26, gap:8,
        background:"linear-gradient(135deg,var(--sc-gold),var(--sc-gold))", border:"none", cursor:"pointer", color:"var(--sc-on-accent)",
        boxShadow:"0 8px 32px rgba(0,0,0,0.45)", display:"flex", alignItems:"center", justifyContent:"center",
        fontSize:15, fontWeight:600, fontFamily:"inherit", zIndex:1000, animation:"popbubble 0.3s cubic-bezier(0.34,1.56,0.64,1)",
        transition:"transform 0.2s"
      }} onMouseEnter={e=>e.currentTarget.style.transform="scale(1.05)"} onMouseLeave={e=>e.currentTarget.style.transform="scale(1)"}>
        <span aria-hidden="true" style={{ fontSize:chatOpen ? 22 : 19, lineHeight:1 }}>{chatOpen ? "×" : "✦"}</span>
        <span data-chat-fab-label>{chatOpen ? ASK_FAB.close : ASK_FAB.label}</span>
        {hasUnread && !chatOpen && (
          <div style={{ position:"absolute", top:4, right:4, width:12, height:12, background:"var(--sc-error)", borderRadius:"50%", border:"2px solid var(--sc-surface-2)" }} />
        )}
      </button>

      {/* Chat panel */}
      {chatOpen && (
        <div className="sc-chat-panel" style={{
          position:"fixed", bottom:100, right:28, width:440, height:560,
          background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", borderRadius:20,
          boxShadow:"0 24px 80px rgba(0,0,0,0.7)", display:"flex", flexDirection:"column",
          zIndex:999, animation:"slideup 0.25s cubic-bezier(0.34,1.56,0.64,1)", overflow:"hidden"
        }}>
          {/* Header */}
          <div style={{ padding:"18px 20px", borderBottom:"1px solid var(--sc-border)", background:"linear-gradient(135deg,var(--sc-gold-soft),var(--sc-surface))", flexShrink:0 }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:10 }}>
              <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                <ShadowAvatar size={36} radius={10} />
                <div>
                  <div style={{ fontSize:14, fontWeight:600 }}>Shadow</div>
                  <div className="sc-chat-sub" style={{ fontSize:11, color:"var(--sc-success)" }}>● Online · Your bookkeeping assistant</div>
                </div>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:8, flexShrink:0 }}>
                <button onClick={()=>setAiInfoOpen(true)} title="What can the assistant do?"
                  style={{ width:26, height:26, borderRadius:8, background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", cursor:"pointer", fontSize:13, fontWeight:700, display:"flex", alignItems:"center", justifyContent:"center" }}>?</button>
                <button onClick={()=>setChatHistoryView(v=>!v)} title="Action history"
                  style={{ fontSize:11, padding:"5px 11px", borderRadius:8, background:chatHistoryView?"var(--sc-gold)":"var(--sc-surface)", border:`1px solid ${chatHistoryView?"var(--sc-gold)":"var(--sc-border-2)"}`, color:chatHistoryView?"var(--sc-surface)":"var(--sc-text-2)", cursor:"pointer", whiteSpace:"nowrap" }}>
                  {chatHistoryView ? "← Chat" : "History"}
                </button>
                <button className="sc-chat-close" onClick={()=>setChatOpen(false)} aria-label="Close the assistant" title="Close"
                  style={{ width:26, height:26, borderRadius:8, background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", cursor:"pointer", fontSize:16, lineHeight:1, display:"none", alignItems:"center", justifyContent:"center" }}>×</button>
              </div>
            </div>
          </div>

          {/* AI Capability Document — what the assistant can and cannot do (sandbox doc) */}
          {aiInfoOpen && (
            <div onClick={()=>setAiInfoOpen(false)} style={{ position:"absolute", inset:0, zIndex:5, background:"rgba(16,24,40,0.45)", display:"flex", alignItems:"center", justifyContent:"center", padding:18 }}>
              <div onClick={e=>e.stopPropagation()} style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:16, width:"100%", maxHeight:"100%", overflowY:"auto", boxShadow:"0 20px 60px rgba(16,24,40,0.25)" }}>
                <div style={{ padding:"16px 18px", borderBottom:"1px solid var(--sc-surface-2)", display:"flex", justifyContent:"space-between", alignItems:"center", gap:10 }}>
                  <div style={{ fontSize:14, fontWeight:700, color:"var(--sc-text)" }}>What I can do</div>
                  <button onClick={()=>setAiInfoOpen(false)} style={{ background:"none", border:"none", fontSize:20, lineHeight:1, color:"var(--sc-text-2)", cursor:"pointer" }}>×</button>
                </div>
                <div style={{ padding:"14px 18px" }}>
                  <div style={{ fontSize:13, fontWeight:600, color:"var(--sc-text)", marginBottom:12 }}>{AI_CAPABILITIES.canTitle}</div>
                  <ul style={{ margin:0, padding:0, listStyle:"none" }}>
                    {AI_CAPABILITIES.can.map((t,i)=>(
                      <li key={i} style={{ display:"flex", gap:8, fontSize: 13, color:"var(--sc-text-2)", lineHeight:1.5, marginBottom:9 }}>
                        <span style={{ color:"var(--sc-success)", flexShrink:0 }}>✓</span><span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Messages */}
          <div ref={chatScrollRef} style={{ flex:1, overflowY:"auto", padding:"16px 16px 8px" }}>
            {chatHistoryView ? (() => {
              const timeline = chatHistory.filter(m => m.role==="assistant" && (m.actions||[]).length>0).slice().reverse();
              if (timeline.length===0) return <div style={{ padding:"30px 8px", textAlign:"center", color:"var(--sc-text-2)", fontSize:12, lineHeight:1.6 }}>No actions yet. When you ask me to recode transactions, add accounts, or set rules, they'll appear here as a timeline.</div>;
              const bucketOf = (d) => {
                if (!d) return "Earlier";
                const now = new Date(); const dt = new Date(d);
                const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                const days = Math.floor((start - new Date(dt.getFullYear(), dt.getMonth(), dt.getDate())) / 86400000);
                if (days <= 0) return "Today";
                if (days === 1) return "Yesterday";
                if (days <= 7) return "Last Week";
                return "Earlier";
              };
              let lastBucket = null;
              return (
                <div>
                  {timeline.map((m,i)=>{
                    const bucket = bucketOf(m.created_at);
                    const showHeader = bucket !== lastBucket; lastBucket = bucket;
                    return (
                    <React.Fragment key={m.id||i}>
                      {showHeader && <div style={{ fontSize:10, letterSpacing:1, color:"var(--sc-text-2)", fontWeight:700, margin: i===0?"0 0 12px":"18px 0 12px" }}>{bucket.toUpperCase()}</div>}
                      <div style={{ display:"flex", gap:10, marginBottom:14 }}>
                        <div style={{ flexShrink:0, width:8, display:"flex", flexDirection:"column", alignItems:"center" }}>
                          <div style={{ width:8, height:8, borderRadius:"50%", background:"var(--sc-gold)", marginTop:3 }} />
                          {i<timeline.length-1 && <div style={{ flex:1, width:2, background:"var(--sc-border)", marginTop:2 }} />}
                        </div>
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ fontSize:11, color:"var(--sc-text-2)", marginBottom:4 }}>{m.created_at ? new Date(m.created_at).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}) : ""}</div>
                          {(m.actions||[]).map((a,j)=>(
                            <div key={j} style={{ fontSize:12, color:"var(--sc-text)", lineHeight:1.5, display:"flex", gap:6, marginBottom:3 }}>
                              <span style={{ color:"var(--sc-gold)", flexShrink:0 }}><Icon name="check" size={14} /></span><span>{a}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </React.Fragment>
                    );
                  })}
                </div>
              );
            })() : (<>
            {chatHistory.map((msg, idx)=>(
              <div key={msg.id||idx} style={{ marginBottom:14, display:"flex", justifyContent:msg.role==="user"?"flex-end":"flex-start" }}>
                {msg.role==="assistant" && (
                  <div style={{ marginRight:8, marginTop:2, flexShrink:0 }}><ShadowAvatar size={28} /></div>
                )}
                <div style={{ maxWidth:"80%" }}>
                  {(() => {
                    // Normalize the reply: trim, and collapse runs of blank lines so
                    // pre-wrap can't render a big empty gap. Skip the bubble entirely
                    // when there's no text (e.g. a chart-only reply) so no empty bubble
                    // sits above the chart.
                    const text = String(msg.content || "").replace(/\n{3,}/g, "\n\n").trim();
                    if (!text) return null;
                    return (
                      <div style={{
                        padding:"10px 14px", borderRadius:msg.role==="user"?"16px 16px 4px 16px":"16px 16px 16px 4px",
                        background:msg.role==="user"?"linear-gradient(135deg,var(--sc-gold),var(--sc-gold))":"var(--sc-surface-2)",
                        fontSize:13, lineHeight:1.6, color:msg.role==="user"?"var(--sc-surface)":"var(--sc-text)", whiteSpace:"pre-wrap"
                      }}>{msg.role==="assistant" && msg.fresh ? <RevealText id={msg.id} text={text} onGrow={scrollChatToBottom} /> : text}</div>
                    );
                  })()}
                  {msg.actions?.length>0 && (
                    <div style={{ marginTop:10, background:"var(--sc-success-soft)", border:"1px solid var(--sc-success-soft)", borderRadius:12, padding:"12px 14px" }}>
                      <div style={{ fontSize:10, fontWeight:700, color:"var(--sc-success)", letterSpacing:1, marginBottom:8 }}>✓ ACTIONS TAKEN</div>
                      {msg.actions.map((a,i)=>(
                        <div key={i} style={{ display:"flex", alignItems:"flex-start", gap:8, fontSize:12, color:"var(--sc-success)", marginBottom: i < msg.actions.length-1 ? 6 : 0, lineHeight:1.4 }}>
                          <span style={{ color:"var(--sc-success)", flexShrink:0, marginTop:1 }}><Icon name="check" size={14} /></span>
                          <span>{a}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {msg.role==="assistant" && msg.rich?.length>0 && (
                    <ChatRichOutput rich={msg.rich} onNavigate={(rv)=>{
                      setChatOpen(false);
                      if (rv==="vendor") { setView("books"); setBooksFilter && setBooksFilter("expenses"); }
                      else { setView("reports"); }
                    }} />
                  )}
                </div>
              </div>
            ))}
            {chatLoading && (
              <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:14 }}>
                <ShadowAvatar size={28} />
                <div style={{ padding:"10px 14px", background:"var(--sc-border)", borderRadius:"16px 16px 16px 4px" }}>
                  <div style={{ display:"flex", gap:4 }}>
                    {[0,1,2].map(i=><div key={i} style={{ width:6, height:6, borderRadius:"50%", background:"var(--sc-text-2)", animation:`pulse 1.2s ease-in-out ${i*0.2}s infinite` }} />)}
                  </div>
                </div>
              </div>
            )}
            {/* ── DESTRUCTIVE-ACTION CONFIRMATION GATE (CR-9) ── the mutation runs only
                 when the user clicks Confirm; Cancel discards it with no write. ── */}
            {pendingAIActions && (
              <div style={{ margin:"0 0 14px", border:"1px solid var(--sc-warning)", background:"var(--sc-warning-soft)", borderRadius:12, padding:"12px 14px" }}>
                <div style={{ fontSize:12, fontWeight:700, color:"var(--sc-warning)", marginBottom:8, display:"flex", alignItems:"center", gap:6 }}>
                  <Icon name="alert" size={15} /> Confirm before I make {pendingAIActions.items.length===1?"this change":"these changes"}
                </div>
                {pendingAIActions.items.map((it, i) => (
                  <div key={i} style={{ fontSize:13, color:"var(--sc-text)", marginBottom:8 }}>
                    <div style={{ fontWeight:600 }}>{it.description}</div>
                    {it.targets?.length > 0 && (
                      <ul style={{ margin:"3px 0 0", paddingLeft:18 }}>
                        {it.targets.slice(0,10).map((t,j)=>(<li key={j} style={{ fontSize:12, color:"var(--sc-text-2)", lineHeight:1.5 }}>{t.label}</li>))}
                        {it.targets.length>10 && <li style={{ fontSize:12, color:"var(--sc-text-2)" }}>…and {it.targets.length-10} more</li>}
                      </ul>
                    )}
                  </div>
                ))}
                <div style={{ display:"flex", gap:8, marginTop:4 }}>
                  <button onClick={confirmAIActions} style={{ padding:"7px 16px", borderRadius:8, fontSize:13, fontWeight:600, background:"var(--sc-error)", border:"none", color:"var(--sc-on-accent)", cursor:"pointer" }}>Confirm</button>
                  <button onClick={cancelAIActions} style={{ padding:"7px 16px", borderRadius:8, fontSize:13, fontWeight:600, background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", cursor:"pointer" }}>Cancel</button>
                </div>
              </div>
            )}
            <div ref={chatBottomRef} />
            </>)}
          </div>

          {/* ── O107 cause 2 — THE CHAT BOX OWNS ITS OWN TEXT ────────────────────
              `chatInput` was state up here, so every keystroke rebuilt the 407-key context
              object and re-rendered every mounted view. It was read in exactly ONE place
              (`handleChatSend`) while every view destructured it unused. Locality rather than
              memoisation: a 407-key `useMemo` needs a complete dependency list, and a missed
              one means silently stale numbers on an accounting screen. */}
          <ChatComposer
            key={currentCompany?.id || "none"}
            prefill={chatPrefill}
            onSend={handleChatSend}
            loading={chatLoading}
            showSuggestions={!chatHistoryView && chatHistory.length < 3}
          />
        </div>
      )}
    </div>
    </ERPContext.Provider>
  );
}

export default AppWrapper;
