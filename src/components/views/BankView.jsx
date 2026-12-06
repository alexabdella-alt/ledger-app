import React from "react";
import Icon from "../Icon";
import { owedAccount, openingGapExplainedCount } from "../../lib/reconcile";
import { pendingStatementStashes, STASH_WAITING_COPY, STASH_PICKUP_LABEL } from "../../lib/statementLifecycle";
import { fetchStashRows } from "../../lib/documentIntake";
import { useERP } from "../ERPContext";
import { glIsRevenue, glIsExpense, glIsBalSheet, glPLType } from "../../lib/gl";
import { initials, vendorColor, fmtDate, fmtSignedMoney } from "../../lib/format";
import { getAuthHeaders } from "../../lib/supabase";
import { autoMatchBankLines, matchableOpenItems, planBankImport, bankLineFates, shouldRunApMatching, bankReviewBuckets } from "../../lib/bankMatch";
import { openingMismatchCopy, statementSummaryCopy } from "../../lib/workbench";
import { priorOutstandingCandidates } from "../../lib/outstandingItems";

// C630 — which way the money moved, from the statement (`money_in`), not the category type: a
// refund filed under an expense is money IN and must not show as "−" in red.
const isInflow = (t) => (typeof t.money_in === "boolean" ? t.money_in : t.type === "revenue");

export default function BankView() {
  const { BOOKABLE_ACCOUNTS, CHART_OF_ACCOUNTS, CONTRACT_TYPES, aiStep, aiSuggestion, allProjects, allVendorNames, apView, applyMatch, arAgingLoading, arAgingNarration, arView, auditActionFilter, auditLog, auditSearch, bankAccounts, bankDragOver, bankFileName, bankProcessing, bankProgress, bankStep, bankTransactions, rc, rn, basisMode, bookBankTransactions, bookToDb, chatBottomRef, chatHistory, chatLoading, chatOpen, checkWatchTriggers, clarificationQueue, classifyFile, coaAddDraft, coaEditDraft, coaEditingCode, coaShowAdd, companies, companySettings, contacts, contractDragOver, contractProcessing, contractView, contracts, currentCompany, customCOA, customProjects, customersEditDraft, customersEditingId, deleteConfirm, deleteJournalEntry, dismissMatch, docLibrary, docsFilterType, docsPreview, dragOver, fileStoreRef, fileToBase64, filteredInvoices, form, handleBankFile, createBankAccountInline, pendingImportFile, setPendingImportFile, handleBookInvoice, handleChatSend, handleContractFile, handleFileSelect, handleFormChange, handleUniversalUpload, hasUnread, inputStyle, invoices, isAILoading, labelStyle, loadAllData, loadContractsFromDB, logAudit, mainContentRef, markPaid, matchHistory, matchQueue, netIncome, notification, onNewCompany, onSignOut, onSwitchCompany, onViewChange, openingBalBalances, openingBalances, payrollDragOver, payrollImports, payrollProcessing, persistContact, persistContract, persistJournalEntry, persistRecode, persistedView, postAllContractEntries, postContractEntry, processUploadItem, recurring, recurringNewRec, reportDateFrom, reportDateTo, reportRange, reportType, rules, runFullAI, runMatchingEngine, selectedContract, selectedInvoice, sendInvoiceDraftState, sendInvoiceShowPreview, sentInvoiceDraft, sentInvoices, session, setAiStep, setAiSuggestion, setApView, setArAgingLoading, setArAgingNarration, setArView, setAuditActionFilter, setAuditLog, setAuditSearch, setBankAccounts, setBankDragOver, setBankFileName, setBankProcessing, setBankProgress, setBankStep, setBankTransactions, setBasisMode, setChatHistory, setChatLoading, setChatOpen, setClarificationQueue, setCoaAddDraft, setCoaEditDraft, setCoaEditingCode, setCoaShowAdd, setCompanySettings, setContacts, setContractDragOver, setContractProcessing, setContractView, setContracts, setCustomProjects, setCustomersEditDraft, setCustomersEditingId, setDeleteConfirm, setDocLibrary, setDocsFilterType, setDocsPreview, setDragOver, setForm, setHasUnread, setInvoices, setIsAILoading, setMatchHistory, setMatchQueue, setNotification, setOpeningBalBalances, setOpeningBalances, setPayrollDragOver, setPayrollImports, setPayrollProcessing, setRecurring, setRecurringNewRec, setReportDateFrom, setReportDateTo, setReportRange, setReportType, setRules, setSelectedContract, setSelectedInvoice, setSendInvoiceDraftState, setSendInvoiceShowPreview, setSentInvoiceDraft, setSentInvoices, setSettingsDraft, setSettingsLogoPreview, setSettingsSaved, setUniversalDragOver, setUnknownDocs, setUploadQueue, setUploadedFile, setVendorFilter, setVendorsEditDraft, setVendorsEditingId, setVendorsSelectedContact, setView, setViewRaw, settingsDraft, settingsLogoPreview, settingsSaved, showNotification, storeDocument, supabase, totalExpenses, totalRevenue, universalDragOver, unknownDocs, uploadActiveRef, uploadQueue, uploadedFile, vendorFilter, vendorSummary, vendorsEditDraft, vendorsEditingId, vendorsSelectedContact, view,
    pendingOpeningProposal, confirmOpeningFromStatement, dismissOpeningProposal, openingProposalCopy, openingDiscrepancyFlag, dismissOpeningDiscrepancy, reconciliations } = useERP();
  // O83 opening-balance proposal — confirm/adjust the statement-derived starting balance.
  // C198·2 (a3) — statements dropped on Home while the account was ambiguous. Read from
  // the INTAKE ledger (047), which already carries the stored document id, so the pointer
  // survives navigation and sessions. A stash disappears by itself once it's recorded.
  const [waitingStashes, setWaitingStashes] = React.useState([]);
  const [stashLoadFailed, setStashLoadFailed] = React.useState(false);   // O98 — 'couldn't look' ≠ 'none waiting'
  const [stashBusy, setStashBusy] = React.useState(false);
  React.useEffect(() => {
    if (!currentCompany?.id) { setWaitingStashes([]); setStashLoadFailed(false); return; }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchStashRows(supabase, currentCompany.id);
        if (!cancelled) { setWaitingStashes(pendingStatementStashes((res && res.rows) || [])); setStashLoadFailed(!(res && res.ok)); }
      } catch (e) {
        // O98 — an empty list here means "none waiting"; a THROWN load means "we couldn't
        // look". Kept distinct so the screen never presents the second as the first.
        console.error("[bank] waiting-statements load FAILED — this is NOT 'none waiting':", e?.message || e);
        if (!cancelled) { setWaitingStashes([]); setStashLoadFailed(true); }
      }
    })();
    return () => { cancelled = true; };
  }, [currentCompany?.id, bankStep, bankProcessing]);
  // Fetch the stored bytes back out and hand them to the SAME pipeline a fresh drop uses —
  // carrying the original intake row, so one arrival stays one row.
  const pickUpStash = async (stash) => {
    if (!stash || !stash.document_id) return;
    setStashBusy(true);
    try {
      const { data: doc } = await supabase.from("documents").select("name, mime_type, storage_path").eq("id", stash.document_id).eq("company_id", currentCompany.id).maybeSingle();
      if (!doc || !doc.storage_path) { showNotification("We couldn't find that file — please add it again.", "error"); return; }
      const { data: blob, error } = await supabase.storage.from("documents").download(doc.storage_path);
      if (error || !blob) { showNotification("We couldn't open that file — please add it again.", "error"); return; }
      const file = new File([blob], doc.name || stash.filename || "statement", { type: doc.mime_type || blob.type });
      await handleBankFile(file, importAccount, { intakeId: stash.id });
    } catch (e) { console.warn("[stash] pickup failed:", e?.message || e); showNotification("We couldn't open that file — please add it again.", "error"); }
    finally { setStashBusy(false); }
  };
  const [obAdjust, setObAdjust] = React.useState(null);   // null = use proposed amount; else the adjusted value
  const [obBusy, setObBusy] = React.useState(false);
  // Which account this statement belongs to — its GL is the offset for direct
  // bookings (Cr 1000 bank / Cr 2200 credit card). Defaults to the first account.
  const [importAccountId, setImportAccountId] = React.useState(null);
  const importAccount = (bankAccounts||[]).find(a => a.id === importAccountId) || (bankAccounts||[])[0] || null;
  // A bank/card statement dropped on the universal "drop anything" zone is routed
  // here pre-loaded (not booked inline) so the account-picker below can set the offset
  // (Cash 1000 vs Credit Card 2200 — O57/C63). We stash it and wait for the user to
  // confirm the account, rather than auto-processing with a guessed offset.
  const [pendingBankFile, setPendingBankFile] = React.useState(null);
  React.useEffect(() => {
    if (pendingImportFile?.type === "bank_statement" && pendingImportFile.file) {
      const f = pendingImportFile.file; setPendingImportFile(null); setPendingBankFile(f);
    }
  }, [pendingImportFile]);
  // PREVIEW = EXECUTOR, computed SYNCHRONOUSLY from the deterministic matcher (pure, no AI,
  // no async) so the review screen always reflects the real match plan with no loading race.
  // Runs over ALL lines (incl. AI-flagged "needs review" ones — a deterministic exact A/R/A/P
  // match is CONFIDENT regardless of the categorizer's confidence). The booking re-derives the
  // same deterministic matches, so a previewed clearing is exactly what books.
  const bankPreview = React.useMemo(() => {
    const lines = bankTransactions || [];
    if (!lines.length) return { fates: {}, clears: 0 };
    if (!shouldRunApMatching(importAccount)) return { fates: {}, clears: 0, cardMode: true };
    const arCode = rc("accounts_receivable"), apCode = rc("accounts_payable"), accruedCode = rc("accrued_liabilities");
    const cashCode = (importAccount && importAccount.gl_code) || rc("cash");
    const parsedTxns = lines.map(t => ({ id: t.id, date: t.date, description: t.description, vendor: t.vendor, amount: t.amount, type: t.type, gl_code: t.gl_code, gl_name: t.gl_name, confidence: t.confidence }));
    const openItems = matchableOpenItems(invoices, { arCode, apCode, accruedCode });
    const autoCleared = autoMatchBankLines(parsedTxns, openItems, { arCode, apCode });
    const plan = planBankImport({ parsedTxns, autoCleared, queue: [], openItems, codes: { apCode, accruedCode, arCode, cashCode, cashName: rn("cash") } });
    const fates = bankLineFates(parsedTxns, plan, openItems);
    const clears = Object.values(fates).filter(f => f.fate === "clear_ar" || f.fate === "clear_ap").length;
    return { fates, clears };
  }, [bankTransactions, importAccount, invoices, rc, rn]);

  // O83 — booking-state partition (already-booked / needs-review / new) — the single source
  // for the tiles, the sections, and Select All's scope. Already-booked lines are read-only.
  // C196(3) — whole-statement counters. After a pipeline run `bankTransactions` holds only the
  // RESIDUE (lines needing a human), so the on-screen list can't be the denominator. Prefer the
  // persisted statement's own line counts; fall back to the in-memory list for the manual flow.
  const [stmtCounts, setStmtCounts] = React.useState(null);
  React.useEffect(() => {
    const stmtId = (bankTransactions || []).find(t => t._stmtId)?._stmtId;
    if (!stmtId || !currentCompany?.id) { setStmtCounts(null); return; }
    let cancelled = false;
    (async () => {
      try {
        const { data } = await supabase.from("bank_statement_lines").select("status")
          .eq("company_id", currentCompany.id).eq("statement_id", stmtId);
        if (cancelled || !Array.isArray(data)) return;
        const total = data.length;
        const needInput = data.filter(r => r.status === "pending" || r.status === "excepted").length;
        setStmtCounts({ total, handled: total - needInput, needInput });
      } catch { /* pre-058 or offline → fall back below */ }
    })();
    return () => { cancelled = true; };
  }, [bankTransactions, currentCompany?.id, supabase]);

  const reviewBuckets = React.useMemo(() => bankReviewBuckets(bankTransactions), [bankTransactions]);
  // Persisted counts win (whole statement); otherwise derive from what is on screen (manual flow).
  const statementTotals = stmtCounts || {
    total: reviewBuckets.total,
    handled: reviewBuckets.alreadyBookedCount,
    needInput: Math.max(0, reviewBuckets.total - reviewBuckets.alreadyBookedCount),
  };

  // A deterministic match is confident — pull those lines OUT of "needs review" and check them
  // so they show the clearing chip in the main table and book by default. Guarded so it settles
  // (only mutates when something actually changes → no render loop).
  React.useEffect(() => {
    const fates = bankPreview.fates || {};
    const matched = new Set(Object.keys(fates).filter(id => fates[id].fate === "clear_ar" || fates[id].fate === "clear_ap"));
    if (!matched.size) return;
    setBankTransactions(prev => {
      let changed = false;
      const next = prev.map(t => {
        if (t.already_booked) return t;   // O83: an already-booked line is never auto-checked/re-booked
        if (matched.has(String(t.id)) && (t.needs_review || !t.checked)) { changed = true; return { ...t, needs_review: false, checked: true }; }
        return t;
      });
      return changed ? next : prev;
    });
  }, [bankPreview, setBankTransactions]);
  // Inline "+ Add account" (O63) — create a money source at the point of need so a
  // user with a card statement but no card source set up doesn't dead-end at Settings.
  // The offset GL follows the type (credit_card → 2200, bank → 1000, loan → 2500).
  const [showAddAccount, setShowAddAccount] = React.useState(false);
  const [addBusy, setAddBusy] = React.useState(false);
  const [newAcct, setNewAcct] = React.useState({ name:"", type:"credit_card", institution:"" });
  const fieldStyle = { background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", borderRadius:8, padding:"8px 12px", fontSize:13, color:"var(--sc-text)", outline:"none" };
  const submitNewAccount = async () => {
    if (!createBankAccountInline || addBusy) return;
    setAddBusy(true);
    const acct = await createBankAccountInline(newAcct);
    setAddBusy(false);
    if (acct) {
      setImportAccountId(acct.id);               // auto-select so the user imports immediately
      setShowAddAccount(false);
      setNewAcct({ name:"", type:"credit_card", institution:"" });
    }
  };
  const hasAccounts = (bankAccounts||[]).length > 0;
  const accountPicker = (hasAccounts || pendingBankFile || showAddAccount) && (
    <div style={{ marginBottom:14 }}>
      <div style={{ display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
        <span style={{ fontSize:13, fontWeight:600, color:"var(--sc-text-2)" }}>Account</span>
        {hasAccounts && (
          <select value={importAccount?.id || ""} onChange={e=>setImportAccountId(e.target.value)}
            style={{ ...fieldStyle, minWidth:240 }}>
            {(bankAccounts||[]).map(a => <option key={a.id} value={a.id}>{a.name||"Account"} · {(a.type||"checking").replace("_"," ")}</option>)}
          </select>
        )}
        {!showAddAccount && (
          <button onClick={()=>setShowAddAccount(true)}
            style={{ background:"transparent", border:"1px dashed var(--sc-border-2)", borderRadius:8, padding:"8px 14px", fontSize:12, color:"var(--sc-gold)", cursor:"pointer", fontWeight:600 }}>
            + Add account…
          </button>
        )}
        {hasAccounts && !showAddAccount && (
          <span style={{ fontSize:12, color:"var(--sc-text-mut)" }}>Charges offset to this account {importAccount?.type==="credit_card" ? "(credit card → liability 2200)" : "(bank → cash 1000)"}</span>
        )}
      </div>
      {showAddAccount && (
        <div style={{ marginTop:12, padding:16, border:"1px solid var(--sc-border)", borderRadius:12, background:"var(--sc-bg)", display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
          <input autoFocus value={newAcct.name} onChange={e=>setNewAcct(p=>({...p,name:e.target.value}))}
            placeholder="Account name (e.g. Amex Business)" style={{ ...fieldStyle, minWidth:220 }} />
          <select value={newAcct.type} onChange={e=>setNewAcct(p=>({...p,type:e.target.value}))} style={fieldStyle}>
            {["credit_card","checking","savings","loan","other"].map(t=><option key={t} value={t}>{t.replace("_"," ")}</option>)}
          </select>
          <input value={newAcct.institution} onChange={e=>setNewAcct(p=>({...p,institution:e.target.value}))}
            placeholder="Issuer / bank (optional)" style={{ ...fieldStyle, minWidth:180 }} />
          <span style={{ fontSize:12, color:"var(--sc-text-mut)" }}>Offsets to {newAcct.type==="credit_card" ? "Credit Card Liability (2200)" : newAcct.type==="loan" ? "Long-Term Debt (2500)" : "Cash (1000)"}</span>
          <button onClick={submitNewAccount} disabled={addBusy || !newAcct.name.trim()}
            style={{ background: (addBusy||!newAcct.name.trim())?"var(--sc-gold)":"var(--sc-gold)", color:"var(--sc-on-accent)", border:"none", borderRadius:8, padding:"8px 18px", fontSize:13, fontWeight:600, cursor:(addBusy||!newAcct.name.trim())?"default":"pointer" }}>
            {addBusy ? "Creating…" : "Create & select"}
          </button>
          <button onClick={()=>{ setShowAddAccount(false); setNewAcct({ name:"", type:"credit_card", institution:"" }); }}
            style={{ background:"var(--sc-surface)", color:"var(--sc-text-2)", border:"1px solid var(--sc-border-2)", borderRadius:8, padding:"8px 16px", fontSize:13, fontWeight:500, cursor:"pointer" }}>
            Cancel
          </button>
        </div>
      )}
    </div>
  );
  return (
            <div>
              <div style={{ marginBottom:28 }}>
                <div style={{ fontSize:10, letterSpacing:3, color:"var(--sc-text-2)", marginBottom:8 }}>BANK FEED</div>
                <h1 style={{ fontSize:28, fontWeight:600, margin:0, letterSpacing:-0.5 }}>Import Bank Transactions</h1>
                <div style={{ fontSize:13, color:"var(--sc-text-2)", marginTop:6 }}>Upload a CSV, Excel, or PDF bank statement — AI reads every transaction, auto-categorizes, and flags anything it's unsure about.</div>
              </div>

              {/* O83 — STARTING-BALANCE PROPOSAL (derived from the statement; never silently booked).
                   Plain language, confirm/adjust — the client never types a number the statement prints. */}
              {pendingOpeningProposal && (() => {
                const p = pendingOpeningProposal;
                const amt = obAdjust != null ? obAdjust : p.openingBalance;
                const copy = openingProposalCopy ? openingProposalCopy({ openingBalance: p.openingBalance, periodStart: p.periodStart, accountName: p.accountName }) : "";
                return (
                  <div style={{ border:"1px solid var(--sc-gold)", background:"var(--sc-gold-soft)", borderRadius:16, padding:"20px 22px", marginBottom:24 }}>
                    <div style={{ display:"flex", alignItems:"flex-start", gap:12 }}>
                      <span style={{ fontSize:22, flexShrink:0 }}><Icon name="bank" size={22} /></span>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontSize:15, fontWeight:700, color:"var(--sc-text)", marginBottom:4 }}>Starting balance from your statement</div>
                        <div style={{ fontSize:13.5, color:"var(--sc-text)", lineHeight:1.5 }}>{copy}</div>
                        {p.tieCopy && (
                          <div data-offer-tie-warning style={{ fontSize:13, color:"var(--sc-warning)", marginTop:8, lineHeight:1.5 }}>{p.tieCopy}</div>
                        )}
                        {!p.tieCopy && p.mismatch && (
                          <div style={{ fontSize:12, color:"var(--sc-warning)", marginTop:8 }}>
                            Heads up: the printed figure ({fmtSignedMoney(p.stated)}) and the running total ({fmtSignedMoney(p.derived)}) don't match — we used the printed one. Adjust if needed.
                          </div>
                        )}
                        <div style={{ display:"flex", alignItems:"center", gap:10, marginTop:14, flexWrap:"wrap" }}>
                          <button disabled={obBusy} onClick={async()=>{ setObBusy(true); await confirmOpeningFromStatement(obAdjust != null ? { openingBalance: Number(obAdjust) } : {}); setObBusy(false); setObAdjust(null); }}
                            style={{ background:"var(--sc-gold)", color:"var(--sc-on-accent)", border:"none", borderRadius:9, padding:"10px 20px", fontSize:14, fontWeight:600, cursor:obBusy?"wait":"pointer", opacity:obBusy?0.6:1 }}>
                            {obBusy ? "Recording…" : `Yes, record ${fmtSignedMoney(amt)}`}
                          </button>
                          <label style={{ fontSize:12.5, color:"var(--sc-text-2)", display:"flex", alignItems:"center", gap:6 }}>
                            Adjust
                            <input type="number" step="0.01" defaultValue={p.openingBalance}
                              onChange={e=>setObAdjust(e.target.value === "" ? null : e.target.value)}
                              style={{ width:130, padding:"7px 10px", borderRadius:8, border:"1px solid var(--sc-border-2)", fontSize:13, fontFamily:"'DM Mono',monospace", background:"var(--sc-surface)", color:"var(--sc-text)" }} />
                          </label>
                          <button disabled={obBusy} onClick={()=>{ dismissOpeningProposal && dismissOpeningProposal(); setObAdjust(null); }}
                            style={{ background:"transparent", color:"var(--sc-text-2)", border:"1px solid var(--sc-border-2)", borderRadius:9, padding:"10px 16px", fontSize:13, cursor:"pointer" }}>
                            Not now
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* O83 — DISCREPANCY: an opening balance already exists and disagrees with this
                   statement. We never auto-adjust; this is a "something's wrong" signal. */}
              {/* C196(2) — a surface may only WARN about what the system cannot explain. Reconcile
                  got this gate in C195 item 8; Bank Import (the surface the client lands on first)
                  did not, so a fully chain-explained gap still read as an alarm. Consult the known
                  uncashed items: explained → calm ✓, no warning sign, no Dismiss (there is nothing to dismiss).
                  Only a genuinely unexplained gap keeps the warning. */}
              {openingDiscrepancyFlag && (() => {
                const cands = priorOutstandingCandidates({
                  reconciliations, accountId: importAccount?.id, accountName: openingDiscrepancyFlag.accountName,
                  periodStart: openingDiscrepancyFlag.periodStart,
                });
                const explained = openingGapExplainedCount(cands, openingDiscrepancyFlag.diff, { liability: owedAccount(importAccount) });   // C670
                if (explained > 0) return (
                  <div style={{ border:"1px solid var(--sc-success-soft)", background:"var(--sc-success-soft)", borderRadius:16, padding:"14px 20px", marginBottom:24 }}>
                    <div style={{ fontSize:13, color:"var(--sc-success)", lineHeight:1.5 }}>
                      {openingMismatchCopy({ diff: openingDiscrepancyFlag.diff, explainedCount: explained, accountName: openingDiscrepancyFlag.accountName, liability: owedAccount(importAccount) })}
                    </div>
                  </div>
                );
                return (
                <div style={{ border:"1px solid var(--sc-warning)", background:"var(--sc-warning-soft)", borderRadius:16, padding:"18px 22px", marginBottom:24 }}>
                  <div style={{ display:"flex", alignItems:"flex-start", gap:12 }}>
                    <span style={{ fontSize:20, flexShrink:0 }}><Icon name="alert" size={20} /></span>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize:14.5, fontWeight:700, color:"var(--sc-text)", marginBottom:4 }}>This statement's starting balance doesn't match your books</div>
                      <div style={{ fontSize:13, color:"var(--sc-text)", lineHeight:1.5 }}>
                        {openingMismatchCopy({ diff: openingDiscrepancyFlag.diff, explainedCount: 0, accountName: openingDiscrepancyFlag.accountName })}
                      </div>
                      <button onClick={()=>dismissOpeningDiscrepancy && dismissOpeningDiscrepancy()}
                        style={{ marginTop:12, background:"transparent", color:"var(--sc-text-2)", border:"1px solid var(--sc-border-2)", borderRadius:9, padding:"8px 14px", fontSize:12.5, cursor:"pointer" }}>
                        Dismiss
                      </button>
                    </div>
                  </div>
                </div>
                );
              })()}

              {/* Upload zone */}
              {!bankProcessing && bankTransactions.length === 0 && (
                <>
                {accountPicker}
                {pendingBankFile && (
                  <div style={{ border:"2px solid var(--sc-gold)", borderRadius:16, padding:"28px 32px", background:"var(--sc-gold-soft)", marginBottom:24 }}>
                    <div style={{ fontSize:32, marginBottom:10 }}><Icon name="bank" size={32} /></div>
                    <div style={{ fontSize:16, fontWeight:600, marginBottom:6 }}>Ready to import: {pendingBankFile.name}</div>
                    <div style={{ fontSize:13, color:"var(--sc-text-2)", marginBottom:18 }}>
                      Confirm the account above — charges offset to {importAccount?.type==="credit_card" ? "your credit card (liability 2200)" : "cash (1000)"} — then import.
                    </div>
                    <div style={{ display:"flex", gap:10 }}>
                      <button onClick={()=>{ const f=pendingBankFile; setPendingBankFile(null); handleBankFile(f, importAccount); }}
                        style={{ background:"var(--sc-gold)", color:"var(--sc-on-accent)", border:"none", borderRadius:8, padding:"10px 20px", fontSize:14, fontWeight:600, cursor:"pointer" }}>
                        Import to {importAccount?.name || "account"}
                      </button>
                      <button onClick={()=>setPendingBankFile(null)}
                        style={{ background:"var(--sc-surface)", color:"var(--sc-text-2)", border:"1px solid var(--sc-border-2)", borderRadius:8, padding:"10px 20px", fontSize:14, fontWeight:500, cursor:"pointer" }}>
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
                {/* C198·2 (a3) — THE STASH THAT SURVIVED. A statement dropped on Home when
                    the account was ambiguous used to live in React state and evaporate on the
                    next navigation (live loss, O86). Its intake row + stored document are a
                    durable pointer, so it can be picked up later — even in another session. */}
                {/* O98 — say when we couldn't look, rather than showing the same empty
                    screen a genuinely clear account shows. */}
                {!pendingBankFile && stashLoadFailed && (
                  <div style={{ background:"var(--sc-warning-soft)", border:"1px solid var(--sc-warning-soft)", borderRadius:14, padding:"12px 16px", marginBottom:16, fontSize:12.5, color:"var(--sc-warning)" }}>
                    We couldn't check for statements waiting to be added. If you dropped one recently, it's still saved — try refreshing in a moment.
                  </div>
                )}
                {!pendingBankFile && waitingStashes.length > 0 && (
                  <div style={{ background:"var(--sc-gold-soft)", border:"1px solid var(--sc-gold)", borderRadius:14, padding:"14px 18px", marginBottom:16, display:"flex", justifyContent:"space-between", alignItems:"center", gap:12, flexWrap:"wrap" }}>
                    <div>
                      <div style={{ fontSize:13.5, fontWeight:600, color:"var(--sc-text)" }}>{STASH_WAITING_COPY}</div>
                      <div style={{ fontSize:12, color:"var(--sc-text-2)", marginTop:2 }}>{waitingStashes[0].filename || "Bank statement"}</div>
                    </div>
                    <button disabled={stashBusy} onClick={()=>pickUpStash(waitingStashes[0])}
                      style={{ padding:"8px 14px", borderRadius:9, background: stashBusy?"var(--sc-border)":"var(--sc-gold)", border:"none", color: stashBusy?"var(--sc-text-mut)":"var(--sc-on-accent)", fontSize:13, fontWeight:600, cursor: stashBusy?"wait":"pointer", flexShrink:0 }}>
                      {stashBusy ? "Opening…" : STASH_PICKUP_LABEL}
                    </button>
                  </div>
                )}
                {!pendingBankFile &&
                <div onDragOver={e=>{e.preventDefault();setBankDragOver(true);}} onDragLeave={()=>setBankDragOver(false)}
                  onDrop={e=>{e.preventDefault();setBankDragOver(false);handleBankFile(e.dataTransfer.files[0], importAccount);}}
                  onClick={()=>document.getElementById("bank-upload").click()}
                  style={{ border:`2px dashed ${bankDragOver?"var(--sc-gold)":"var(--sc-border-2)"}`, borderRadius:16, padding:"52px 32px", textAlign:"center", cursor:"pointer", background:bankDragOver?"var(--sc-gold-soft)":"var(--sc-surface)", transition:"all 0.2s", marginBottom:24 }}>
                  <div style={{ fontSize:40, marginBottom:14 }}><Icon name="bank" size={40} /></div>
                  <div style={{ fontSize:16, fontWeight:500, marginBottom:8 }}>Drop your bank statement here</div>
                  <div style={{ fontSize:13, color:"var(--sc-text-2)", marginBottom:16 }}>CSV · Excel (.xlsx) · PDF — from any bank</div>
                  <div style={{ display:"flex", justifyContent:"center", gap:10 }}>
                    {["CSV","XLSX","PDF"].map(f=><span key={f} style={{ background:"var(--sc-border)", border:"1px solid var(--sc-border-2)", borderRadius:6, padding:"4px 12px", fontSize:11, color:"var(--sc-text-2)" }}>{f}</span>)}
                  </div>
                  <input id="bank-upload" type="file" accept=".csv,.xlsx,.xls,.pdf,.txt" style={{ display:"none" }} onChange={e=>handleBankFile(e.target.files[0], importAccount)} />
                </div>
                }
                </>
              )}

              {/* Processing state */}
              {bankProcessing && (
                <div style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:16, padding:36, textAlign:"center", marginBottom:24 }}>
                  <div style={{ fontSize:13, color:"var(--sc-gold)", marginBottom:20 }}>
                    {/* C195(5) — one continuous processing state that resolves DIRECTLY into the
                        outcome; nothing appears and then vanishes. Plain language, no jargon. */}
                    {bankStep==="parsing" ? "⟳ Reading your statement…"
                      : bankStep==="handling" ? "⟳ Handling it — recording what we can and setting aside anything unclear…"
                      : "⟳ Working out what each transaction was for…"}
                  </div>
                  <div style={{ height:6, background:"var(--sc-border)", borderRadius:3, overflow:"hidden", maxWidth:400, margin:"0 auto 12px" }}>
                    <div style={{ height:"100%", background:"linear-gradient(90deg,var(--sc-gold),var(--sc-gold))", borderRadius:3, width:`${bankProgress}%`, transition:"width 0.8s ease", animation:"pulse 2s ease-in-out infinite" }} />
                  </div>
                  <div style={{ fontSize:12, color:"var(--sc-text-2)" }}>{bankFileName}</div>
                </div>
              )}

              {/* Transaction review table */}
              {bankTransactions.length > 0 && (
                <div>
                  {/* Summary bar — O83: state BOOKING state (already in your books vs new), not
                      just categorization, so a re-upload reads "20 · 20 already booked · 0 new". */}
                  {/* C196(3) — WHOLE-STATEMENT narration. Live: after a 21-line statement ran, the
                      tiles read "Total transactions 5" — the RESIDUE, not what happened. This line is
                      the one moment the client sees the machine's entire contribution, so it leads. */}
                  <div style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:12, padding:"14px 20px", marginBottom:14, fontSize:14, fontWeight:600, color:"var(--sc-text)" }}>
                    {statementSummaryCopy({
                      total: statementTotals.total,
                      handled: statementTotals.handled,
                      needInput: statementTotals.needInput,
                    })}
                  </div>
                  <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:14, marginBottom:20 }}>
                    {[
                      { label:"On this statement", value:statementTotals.total, color:"var(--sc-text)" },
                      { label:"Handled automatically", value:statementTotals.handled, color:"var(--sc-success)" },
                      { label:"Need your input", value:statementTotals.needInput, color:"var(--sc-gold)" },
                    ].map(s=>(
                      <div key={s.label} style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:12, padding:"16px 20px" }}>
                        <div style={{ fontSize:11, color:"var(--sc-text-2)", marginBottom:6, letterSpacing:1 }}>{s.label.toUpperCase()}</div>
                        <div style={{ fontSize:24, fontWeight:600, color:s.color, fontFamily:"'DM Mono', monospace" }}>{s.value}</div>
                      </div>
                    ))}
                  </div>

                  {/* O83 — ALREADY IN YOUR BOOKS: lines the dedup guard matched to entries booked
                      earlier (re-upload). Read-only, plain-language badge — NO checkbox, NO GL
                      dropdown, NOT "needs review". There is no legitimate reason to re-book these. */}
                  {reviewBuckets.alreadyBookedCount > 0 && (
                    <div style={{ background:"var(--sc-success-soft)", border:"1px solid var(--sc-success-soft)", borderRadius:14, padding:20, marginBottom:20 }}>
                      <div style={{ fontSize:12.5, color:"var(--sc-success)", marginBottom:14, display:"flex", alignItems:"center", gap:8 }}>
                        <span>✓</span> <span><strong>{reviewBuckets.alreadyBookedCount}</strong> already in your books — from a previous import of this statement. Nothing to do; we won't add them again.</span>
                      </div>
                      {reviewBuckets.alreadyBooked.map(t=>(
                        <div key={t.id} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:12, padding:"10px 14px", background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", borderRadius:10, marginBottom:8, opacity:0.9 }}>
                          <div style={{ display:"flex", alignItems:"center", gap:8, minWidth:0 }}>
                            <div style={{ width:24, height:24, borderRadius:6, background:vendorColor(t.vendor), display:"flex", alignItems:"center", justifyContent:"center", fontSize:9, fontWeight:700, color:"var(--sc-on-accent)", flexShrink:0 }}>{initials(t.vendor)}</div>
                            <div style={{ minWidth:0 }}>
                              <div style={{ fontSize:13, fontWeight:500 }}>{t.vendor}</div>
                              <div style={{ fontSize:11, color:"var(--sc-text-2)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{fmtDate(t.date)} · {t.description}</div>
                            </div>
                          </div>
                          <div style={{ display:"flex", alignItems:"center", gap:12, flexShrink:0 }}>
                            <span style={{ fontSize:13, fontFamily:"'DM Mono', monospace", color:isInflow(t)?"var(--sc-success)":"var(--sc-error)" }}>{isInflow(t)?"+":"-"}${Math.abs(t.amount).toLocaleString("en-US",{minimumFractionDigits:2})}</span>
                            <span style={{ fontSize:11, fontWeight:600, color:"var(--sc-success)", background:"var(--sc-success-soft)", border:"1px solid var(--sc-success)", borderRadius:20, padding:"3px 10px", whiteSpace:"nowrap" }}>✓ Already in your books</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Needs review section — O83: exclude already-booked lines (a stale low-confidence
                      flag from the ORIGINAL booking belongs to that entry in Review, not re-raised here). */}
                  {reviewBuckets.needsReview.length > 0 && (
                    <div style={{ background:"var(--sc-warning-soft)", border:"1px solid var(--sc-warning-soft)", borderRadius:14, padding:20, marginBottom:20 }}>
                      <div style={{ fontSize:12, color:"var(--sc-warning)", marginBottom:16, display:"flex", alignItems:"center", gap:8 }}>
                        <span><Icon name="alert" size={18} /></span> <span>These transactions need your input — AI wasn't confident enough to auto-categorize</span>
                      </div>
                      {reviewBuckets.needsReview.map(t=>(
                        <div key={t.id} style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border-2)", borderRadius:10, padding:"14px 16px", marginBottom:10 }}>
                          <div style={{ display:"grid", gridTemplateColumns:"1fr 120px 160px 40px", gap:12, alignItems:"center" }}>
                            <div>
                              <div style={{ fontSize:13, fontWeight:500 }}>{t.description}</div>
                              <div style={{ fontSize:11, color:"var(--sc-text-2)", marginTop:2 }}>{fmtDate(t.date)} · Detected vendor: <span style={{ color:"var(--sc-gold)" }}>{t.vendor||"Unknown"}</span></div>
                            </div>
                            <div style={{ fontSize:14, fontFamily:"'DM Mono', monospace", color:isInflow(t)?"var(--sc-success)":"var(--sc-error)", textAlign:"right" }}>
                              {isInflow(t)?"+":"-"}${Math.abs(t.amount).toLocaleString("en-US",{minimumFractionDigits:2})}
                            </div>
                            <select value={t.gl_code} onChange={e=>{
                              const acct = CHART_OF_ACCOUNTS.find(a=>a.code===e.target.value);
                              setBankTransactions(prev=>prev.map(tx=>tx.id===t.id?{...tx,gl_code:acct.code,gl_name:acct.name,needs_review:false,checked:true}:tx));
                            }} style={{ background:"var(--sc-surface-2)", border:"1px solid var(--sc-border-2)", borderRadius:8, padding:"6px 10px", color:"var(--sc-text)", fontSize:12, outline:"none", cursor:"pointer" }}>
                              <option value="">— Select GL Account —</option>
                              {(BOOKABLE_ACCOUNTS||[]).map(a=><option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
                            </select>
                            <input type="checkbox" checked={t.checked||false} onChange={e=>setBankTransactions(prev=>prev.map(tx=>tx.id===t.id?{...tx,checked:e.target.checked}:tx))}
                              style={{ width:18, height:18, cursor:"pointer", accentColor:"var(--sc-success)" }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Auto-categorized table — only genuinely NEW lines (already-booked excluded above) */}
                  {reviewBuckets.newToBook.length > 0 && (
                    <div style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:14, overflow:"clip", marginBottom:20 }}>
                      <div style={{ padding:"14px 20px", borderBottom:"1px solid var(--sc-border)", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                        {(() => {
                          // Preview summary — what WILL book, from the SAME deterministic match the booking uses.
                          const clears = bankPreview?.clears || 0;
                          if (clears > 0) return <div style={{ fontSize:12, color:"var(--sc-success)" }}>✓ {clears} will <strong>clear an open A/R / A/P</strong> · the rest book as new — this is exactly what books</div>;
                          return <div style={{ fontSize:12, color:"var(--sc-success)" }}>✓ Auto-categorized — review & uncheck any you want to skip</div>;
                        })()}
                        <div style={{ display:"flex", gap:8 }}>
                          <button onClick={()=>setBankTransactions(prev=>prev.map(t=>(t.needs_review||t.already_booked)?t:{...t,checked:true}))} style={{ background:"none", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", borderRadius:6, padding:"4px 10px", fontSize:11, cursor:"pointer" }}>Select all</button>
                          <button onClick={()=>setBankTransactions(prev=>prev.map(t=>(t.needs_review||t.already_booked)?t:{...t,checked:false}))} style={{ background:"none", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", borderRadius:6, padding:"4px 10px", fontSize:11, cursor:"pointer" }}>Deselect all</button>
                        </div>
                      </div>
                      <table style={{ width:"100%", borderCollapse:"collapse" }}>
                        <thead>
                          <tr style={{ background:"var(--sc-surface-2)" }}>
                            {["","Vendor","Date","Description","GL Account","Amount"].map((h,i)=>(
                              <th key={i} style={{ padding:"11px 14px", textAlign:"left", fontSize:11, color:"var(--sc-text-2)", letterSpacing:1.2, fontWeight:500 }}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {reviewBuckets.newToBook.map((t,i)=>(
                            <tr key={t.id} style={{ borderTop:"1px solid var(--sc-border)", background:i%2===0?"transparent":"var(--sc-bg)", opacity:t.checked?1:0.45 }}>
                              <td style={{ padding:"11px 14px" }}>
                                <input type="checkbox" checked={t.checked||false} onChange={e=>setBankTransactions(prev=>prev.map(tx=>tx.id===t.id?{...tx,checked:e.target.checked}:tx))}
                                  style={{ width:16, height:16, cursor:"pointer", accentColor:"var(--sc-success)" }} />
                              </td>
                              <td style={{ padding:"11px 14px" }}>
                                <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                                  <div style={{ width:26, height:26, borderRadius:6, background:vendorColor(t.vendor), display:"flex", alignItems:"center", justifyContent:"center", fontSize:9, fontWeight:700, color:"var(--sc-on-accent)", flexShrink:0 }}>{initials(t.vendor)}</div>
                                  <span style={{ fontSize:13, fontWeight:500 }}>{t.vendor}</span>
                                  {t.rule_applied && <span style={{ fontSize:10, color:"var(--sc-gold)", background:"var(--sc-border)", borderRadius:10, padding:"1px 6px" }}><Icon name="zap" size={14} style={{ marginRight: 4 }} />rule</span>}
                                </div>
                              </td>
                              <td style={{ padding:"11px 14px", fontSize:12, color:"var(--sc-text-2)" }}>{fmtDate(t.date)}</td>
                              <td style={{ padding:"11px 14px", fontSize:12, color:"var(--sc-text-2)", maxWidth:180, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{t.description}</td>
                              <td style={{ padding:"11px 14px" }}>
                                {(() => {
                                  // PREVIEW = EXECUTOR: a matched line shows its actual booking fate (clears
                                  // A/R / A/P, with the open item it'll clear) — NOT the raw categorization,
                                  // which would mislead the user into thinking it books as fresh revenue/expense.
                                  const fate = bankPreview?.fates?.[t.id];
                                  if (fate && (fate.fate === "clear_ar" || fate.fate === "clear_ap")) {
                                    const isAr = fate.fate === "clear_ar";
                                    return (
                                      <span style={{ display:"inline-flex", alignItems:"center", gap:6, fontSize: 12, fontWeight:600, color: isAr ? "var(--sc-success)" : "var(--sc-warning)", background: isAr ? "var(--sc-success-soft)" : "var(--sc-warning-soft)", border:`1px solid ${isAr ? "var(--sc-success-soft)" : "var(--sc-warning-soft)"}`, borderRadius:8, padding:"4px 9px" }} title={`This deposit/payment clears an open ${isAr ? "receivable" : "payable"} — it posts ${isAr ? "Dr Cash / Cr A/R" : "Dr A/P / Cr Cash"}, not a fresh ${t.type}.`}>
                                        ↔ Clears {isAr ? "A/R" : "A/P"} · {fate.clearsVendor || (isAr ? "receivable" : "payable")}
                                      </span>
                                    );
                                  }
                                  if (fate && fate.fate === "review") {
                                    return <span style={{ fontSize: 12, fontWeight:600, color:"var(--sc-gold)" }} title="Uncertain match — you'll confirm it in Matching.">⌛ Needs review</span>;
                                  }
                                  return (
                                    <select value={t.gl_code} onChange={e=>{
                                      const acct=CHART_OF_ACCOUNTS.find(a=>a.code===e.target.value);
                                      if(acct) setBankTransactions(prev=>prev.map(tx=>tx.id===t.id?{...tx,gl_code:acct.code,gl_name:acct.name}:tx));
                                    }} style={{ background:"var(--sc-surface-2)", border:"1px solid var(--sc-border-2)", borderRadius:6, padding:"4px 8px", color:"var(--sc-gold)", fontSize:11, outline:"none", cursor:"pointer" }}>
                                      {(BOOKABLE_ACCOUNTS||[]).map(a=><option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
                                    </select>
                                  );
                                })()}
                              </td>
                              <td style={{ padding:"11px 14px", fontSize:13, fontFamily:"'DM Mono', monospace", color:isInflow(t)?"var(--sc-success)":"var(--sc-error)" }}>
                                {isInflow(t)?"+":"-"}${Math.abs(t.amount).toLocaleString("en-US",{minimumFractionDigits:2})}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Action bar */}
                  <div style={{ display:"flex", gap:12, alignItems:"center" }}>
                    {(() => { const nChecked = bankTransactions.filter(t=>t.checked).length; const disabled = bankProcessing || nChecked===0;
                      return (
                    <button data-bank-book onClick={()=>bookBankTransactions(importAccount)} disabled={disabled} title={(() => { const id = bankTransactions.find(t => t && t._accountId != null)?._accountId; const a = id != null ? (bankAccounts||[]).find(x => String(x.id)===String(id)) : importAccount; return a ? `Books to ${a.name}` : ""; })()} style={{
                      flex:1, padding:"14px", borderRadius:12, fontSize:14, fontWeight:600,
                      background:"linear-gradient(135deg,var(--sc-success-soft),var(--sc-success))", border:"none", color:"var(--sc-success)", cursor:disabled?(bankProcessing?"wait":"not-allowed"):"pointer", opacity:disabled?0.6:1
                    }}>
                      {bankProcessing ? "Booking…" : nChecked===0 ? "Nothing new to book" : `✓ Book ${nChecked} Selected Transaction${nChecked!==1?"s":""} to Ledger`}
                    </button>
                    ); })()}
                    <button onClick={()=>{setBankTransactions([]);setBankFileName("");}} style={{ padding:"14px 20px", borderRadius:12, fontSize:13, background:"transparent", border:"1px solid var(--sc-border-2)", color:"var(--sc-text-2)", cursor:"pointer" }}>
                      Clear
                    </button>
                  </div>
                </div>
              )}

              {/* Upload new while reviewing */}
              {bankTransactions.length > 0 && !bankProcessing && (
                <div style={{ marginTop:16, textAlign:"center" }}>
                  <button onClick={()=>document.getElementById("bank-upload-2").click()} style={{ background:"none", border:"none", color:"var(--sc-gold)", fontSize:13, cursor:"pointer" }}>
                    + Upload another statement
                  </button>
                  <input id="bank-upload-2" type="file" accept=".csv,.xlsx,.xls,.pdf,.txt" style={{ display:"none" }} onChange={e=>handleBankFile(e.target.files[0], importAccount)} />
                </div>
              )}
            </div>
  );
}
