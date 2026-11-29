import React from "react";
import Icon from "../Icon";
import { auditActionLabel } from "../../lib/plainLabels";
import { useERP } from "../ERPContext";
import LoadFailedNotice from "../LoadFailedNotice";
import LoadingList from "../LoadingList";
import { glIsRevenue, glIsExpense, glIsBalSheet, glPLType } from "../../lib/gl";
import { initials, vendorColor, plural } from "../../lib/format";
import { getAuthHeaders } from "../../lib/supabase";
import { scrubOwnerActivity } from "../../lib/activityFeed";
import { auditCoverage, auditCsv, auditRowsForDownload } from "../../lib/auditTrail";

export default function AuditView() {
  const { isPlatformAdmin, CHART_OF_ACCOUNTS, CONTRACT_TYPES, aiStep, aiSuggestion, allProjects, allVendorNames, apView, applyMatch, arAgingLoading, arAgingNarration, arView, auditActionFilter, auditLog, auditTotal, readFullAuditLog, auditSearch, bankAccounts, bankDragOver, bankFileName, bankProcessing, bankProgress, bankStep, bankTransactions, basisMode, bookBankTransactions, bookToDb, chatBottomRef, chatHistory, chatLoading, chatOpen, checkWatchTriggers, clarificationQueue, classifyFile, coaAddDraft, coaEditDraft, coaEditingCode, coaShowAdd, companies, companySettings, contacts, contractDragOver, contractProcessing, contractView, contracts, currentCompany, customCOA, customProjects, customersEditDraft, customersEditingId, deleteConfirm, deleteJournalEntry, dismissMatch, docLibrary, docsFilterType, docsPreview, dragOver, fileStoreRef, fileToBase64, filteredInvoices, form, handleBankFile, handleBookInvoice, handleChatSend, handleContractFile, handleFileSelect, handleFormChange, handleUniversalUpload, hasUnread, inputStyle, invoices, isAILoading, labelStyle, loadAllData, loadContractsFromDB, logAudit, mainContentRef, markPaid, matchHistory, matchQueue, netIncome, notification, onNewCompany, onSignOut, onSwitchCompany, onViewChange, openingBalBalances, openingBalances, payrollDragOver, payrollImports, payrollProcessing, persistContact, persistContract, persistJournalEntry, persistRecode, persistedView, postAllContractEntries, postContractEntry, processUploadItem, recurring, recurringNewRec, reportDateFrom, reportDateTo, reportRange, reportType, rules, runFullAI, runMatchingEngine, selectedContract, selectedInvoice, sendInvoiceDraftState, sendInvoiceShowPreview, sentInvoiceDraft, sentInvoices, session, setAiStep, setAiSuggestion, setApView, setArAgingLoading, setArAgingNarration, setArView, setAuditActionFilter, setAuditLog, setAuditSearch, setBankAccounts, setBankDragOver, setBankFileName, setBankProcessing, setBankProgress, setBankStep, setBankTransactions, setBasisMode, setChatHistory, setChatLoading, setChatOpen, setClarificationQueue, setCoaAddDraft, setCoaEditDraft, setCoaEditingCode, setCoaShowAdd, setCompanySettings, setContacts, setContractDragOver, setContractProcessing, setContractView, setContracts, setCustomProjects, setCustomersEditDraft, setCustomersEditingId, setDeleteConfirm, setDocLibrary, setDocsFilterType, setDocsPreview, setDragOver, setForm, setHasUnread, setInvoices, setIsAILoading, setMatchHistory, setMatchQueue, setNotification, setOpeningBalBalances, setOpeningBalances, setPayrollDragOver, setPayrollImports, setPayrollProcessing, setRecurring, setRecurringNewRec, setReportDateFrom, setReportDateTo, setReportRange, setReportType, setRules, setSelectedContract, setSelectedInvoice, setSendInvoiceDraftState, setSendInvoiceShowPreview, setSentInvoiceDraft, setSentInvoices, setSettingsDraft, setSettingsLogoPreview, setSettingsSaved, setUniversalDragOver, setUnknownDocs, setUploadQueue, setUploadedFile, setVendorFilter, setVendorsEditDraft, setVendorsEditingId, setVendorsSelectedContact, setView, setViewRaw, settingsDraft, settingsLogoPreview, settingsSaved, showNotification, storeDocument, supabase, totalExpenses, totalRevenue, universalDragOver, unknownDocs, uploadActiveRef, uploadQueue, uploadedFile, vendorFilter, vendorSummary, vendorsEditDraft, vendorsEditingId, vendorsSelectedContact, view, navSeat, loadFailures, companyDataLoaded } = useERP();
  // C408 — the Audit trail is a client Settings screen. An owner reads the same rows the
  // CPA does, with the trailing bookkeeping notation older rows carry ("· GL Dr AP/Cr Cash
  // posted") stripped; the reviewer's seat and the CSV keep the raw detail.
  const detailFor = (entry) => isPlatformAdmin ? entry.detail : scrubOwnerActivity(entry.detail);   // C794 — the Shadow team reads the raw line (errors); everyone else the plain one
            const colorMap = {
              invoice_booked:"var(--sc-success)", invoice_uploaded:"var(--sc-success)", invoice_rejected:"var(--sc-warning)",
              invoice_deleted:"var(--sc-error)", contract_deleted:"var(--sc-error)",
              ai_recode:"var(--sc-gold)", ai_retag:"var(--sc-gold)",
              contact_added:"var(--sc-gold)", contact_updated:"var(--sc-gold)",
              payroll_posted:"var(--sc-warning)", recurring_posted:"var(--sc-warning)", recurring_created:"var(--sc-warning)",
              recon_complete:"var(--sc-success)", opening_balances_posted:"var(--sc-success)",
              "1099_flagged":"var(--sc-warning)", "1099_exported":"var(--sc-text-2)",
              contract_uploaded:"var(--sc-gold)", settings_saved:"var(--sc-text-2)",
            };

            // Unique action types for the filter dropdown
            const actionTypes = ["all", ...new Set(auditLog.map(e => e.action))].sort();

            // Apply search + action filter
            const filteredLog = auditLog.filter(e => {
              const matchesAction = auditActionFilter === "all" || e.action === auditActionFilter;
              const q = auditSearch.toLowerCase();
              const matchesSearch = !q || (e.detail||"").toLowerCase().includes(q) || auditActionLabel(e.action).toLowerCase().includes(q) || (e.action||"").replace(/_/g," ").includes(q);
              return matchesAction && matchesSearch;
            });

            // C568 — how much of the trail is on screen, from the database's exact count.
            const coverage = auditCoverage(auditLog.length, auditTotal);
            const allCount = coverage.total ?? auditLog.length;

            // CSV download — reads EVERY event at click time. It used to export the newest
            // 1,000 the screen holds, under a comment saying it was the full log.
            const downloadCSV = async () => {
              const { rows, error } = await auditRowsForDownload({ loaded: auditLog, total: auditTotal, readFull: readFullAuditLog });
              if (error || !rows) { showNotification("We couldn't read the whole audit trail just now, so nothing was downloaded. Try again in a moment.", "error"); return; }
              const csv = auditCsv(rows);
              const blob = new Blob([csv], {type:"text/csv"});
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a"); a.href=url; a.download="audit_trail.csv"; a.click();
              URL.revokeObjectURL(url);
            };

            return (
              <div>
                <div style={{marginBottom:24,display:"flex",justifyContent:"space-between",alignItems:"flex-end",flexWrap:"wrap",gap:16}}>
                  <div>
                    <div style={{fontSize:10,letterSpacing:3,color:"var(--sc-text-2)",marginBottom:8}}>COMPLIANCE</div>
                    <h1 style={{fontSize:28,fontWeight:600,margin:"0 0 6px",letterSpacing:-0.5}}>Audit trail</h1>
                    <div style={{fontSize:13,color:"var(--sc-text-2)"}}>A permanent history of every change — who did what, and when. Nothing here can be edited or deleted.</div>
                  </div>
                  <button onClick={downloadCSV} style={{background:"var(--sc-border)",border:"1px solid var(--sc-border-2)",color:"var(--sc-gold)",borderRadius:10,padding:"9px 18px",fontSize:13,cursor:"pointer",fontWeight:500,display:"flex",alignItems:"center",gap:8,flexShrink:0}}>
                    {`↓ Download CSV (${allCount.toLocaleString("en-US")} ${allCount === 1 ? "event" : "events"})`}
                  </button>
                </div>

                {coverage.line && (
                  <div data-audit-coverage style={{fontSize:12.5,color:"var(--sc-text-2)",marginBottom:12}}>{coverage.line}</div>
                )}

                {/* Stats row */}
                <div style={{display:"flex",gap:14,marginBottom:20,flexWrap:"wrap"}}>
                  {[
                    {label:"Total Events",  value: allCount,                                                                            color:"var(--sc-gold)"},
                    {label:"Bookings",      value: auditLog.filter(e=>e.action==="invoice_booked").length,                                     color:"var(--sc-success)"},
                    {label:"Deletions",     value: auditLog.filter(e=>e.action==="invoice_deleted"||e.action==="contract_deleted").length,      color:"var(--sc-error)"},
                    {label:"Recodes",       value: auditLog.filter(e=>e.action==="ai_recode").length,                                          color:"var(--sc-gold)"},
                    {label:"Rejections",    value: auditLog.filter(e=>e.action==="invoice_rejected").length,                                   color:"var(--sc-warning)"},
                  ].map(s=>(
                    <div key={s.label} style={{background:"var(--sc-surface)",border:"1px solid var(--sc-border)",borderRadius:12,padding:"12px 18px",minWidth:120,cursor:"pointer"}}
                      onClick={()=>setAuditActionFilter(s.label==="Total Events"?"all":auditLog.find(e=>colorMap[e.action]===s.color)?.action||"all")}>
                      <div style={{fontSize:10,color:"var(--sc-text-2)",marginBottom:4,letterSpacing:1}}>{s.label.toUpperCase()}</div>
                      <div style={{fontSize:22,fontWeight:700,color:s.color,fontFamily:"'DM Mono',monospace"}}>{s.value}</div>
                    </div>
                  ))}
                </div>

                {/* Search + Filter bar */}
                <div style={{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap"}}>
                  <input
                    value={auditSearch} onChange={e=>setAuditSearch(e.target.value)}
                    placeholder="Search by action or detail..."
                    style={{flex:1,minWidth:200,background:"var(--sc-surface)",border:"1px solid var(--sc-border-2)",borderRadius:8,padding:"8px 14px",color:"var(--sc-text)",fontSize:13,outline:"none"}}
                  />
                  <select value={auditActionFilter} onChange={e=>setAuditActionFilter(e.target.value)}
                    style={{background:"var(--sc-surface)",border:"1px solid var(--sc-border-2)",borderRadius:8,padding:"8px 14px",color:"var(--sc-text)",fontSize:13,outline:"none",cursor:"pointer"}}>
                    {actionTypes.map(a=>(
                      <option key={a} value={a}>{a==="all"?"All actions":auditActionLabel(a)}</option>
                    ))}
                  </select>
                  {(auditSearch||auditActionFilter!=="all") && (
                    <button onClick={()=>{setAuditSearch("");setAuditActionFilter("all");}} style={{background:"transparent",border:"1px solid var(--sc-border-2)",color:"var(--sc-text-2)",borderRadius:8,padding:"8px 14px",fontSize:13,cursor:"pointer"}}>
                      Clear ×
                    </button>
                  )}
                </div>

                {loadFailures?.audit_log ? <LoadFailedNotice what="activity history" table="audit_log" /> : !companyDataLoaded ? <LoadingList what="your activity" /> : auditLog.length===0 ? (
                  <div style={{background:"var(--sc-surface)",border:"1px solid var(--sc-border)",borderRadius:14,padding:"60px 40px",textAlign:"center"}}>
                    <div style={{fontSize:36,marginBottom:14}}><Icon name="search" size={36} /></div>
                    <div style={{fontSize:16,fontWeight:600,marginBottom:8}}>No activity recorded yet</div>
                    <div style={{fontSize:13,color:"var(--sc-text-2)",maxWidth:380,margin:"0 auto",lineHeight:1.6}}>
                      Every invoice booking, recode, deletion, contact change, and reconciliation will appear here permanently.
                    </div>
                  </div>
                ) : (
                  <div style={{background:"var(--sc-surface)",border:"1px solid var(--sc-border)",borderRadius:14}}>
                    <div style={{padding:"12px 20px",borderBottom:"1px solid var(--sc-border)",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                      <div style={{fontSize:13,fontWeight:600}}>
                        {filteredLog.length < auditLog.length
                          ? `Showing ${filteredLog.length} of ${plural(auditLog.length, "event")}`
                          : `${auditLog.length} event${auditLog.length!==1?"s":""}`}
                      </div>
                      <div style={{fontSize:11,color:"var(--sc-text-2)"}}>{coverage.partial ? "Newest first · older events are in the download" : "Newest first · scroll to see all"}</div>
                    </div>
                    {filteredLog.length===0 ? (
                      <div style={{padding:40,textAlign:"center",color:"var(--sc-text-2)",fontSize:13}}>No events match your search.</div>
                    ) : (
                      <table style={{width:"100%",borderCollapse:"collapse"}}>
                        <thead>
                          <tr style={{background:"var(--sc-surface-2)"}}>
                            {["Timestamp","Action","Detail"].map(h=>(
                              <th key={h} style={{padding:"10px 16px",textAlign:"left",fontSize:10,color:"var(--sc-text-2)",letterSpacing:1.2,fontWeight:500}}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {filteredLog.map((entry,i)=>{
                            const c = colorMap[entry.action] || "var(--sc-text-2)";
                            return (
                              <tr key={entry.id} style={{borderTop:"1px solid var(--sc-surface-2)",background:i%2===0?"transparent":"var(--sc-bg)"}}>
                                <td style={{padding:"11px 16px",fontSize:11,color:"var(--sc-text-2)",fontFamily:"'DM Mono',monospace",whiteSpace:"nowrap",verticalAlign:"top"}}>
                                  {entry.ts ? new Date(entry.ts).toLocaleString("en-US",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}) : ""}
                                </td>
                                <td style={{padding:"11px 16px",verticalAlign:"top",whiteSpace:"nowrap"}}>
                                  <span style={{fontSize:11,background:c+"22",color:c,borderRadius:20,padding:"3px 10px",fontWeight:600}}>
                                    {auditActionLabel(entry.action)}
                                  </span>
                                </td>
                                <td style={{padding:"11px 16px",fontSize:13,color:"var(--sc-text-2)",lineHeight:1.5}}>
                                  {detailFor(entry)}
                                  {entry.user && <span style={{marginLeft:8,fontSize:10,fontWeight:600,color:entry.user==="AI Chat"?"var(--sc-gold)":"var(--sc-text-mut)",background:entry.user==="AI Chat"?"var(--sc-gold-soft)":"var(--sc-surface-2)",border:`1px solid ${entry.user==="AI Chat"?"var(--sc-gold)":"var(--sc-border)"}`,borderRadius:20,padding:"1px 8px",whiteSpace:"nowrap"}}>{entry.user==="AI Chat"?"✦ AI Chat":entry.user}</span>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            );
}
