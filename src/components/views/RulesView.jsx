import React from "react";
import { SPLIT_COPY } from "../../lib/billSplit";   // C819
import Icon from "../Icon";
import { categoryLabel } from "../../lib/categoryLabel";
import { plainWriteError } from "../../lib/plainWriteError";
import { useERP } from "../ERPContext";
import LoadFailedNotice from "../LoadFailedNotice";
import LoadingList from "../LoadingList";
import VendorTeachIn from "../VendorTeachIn";   // C563
import { glIsRevenue, glIsExpense, glIsBalSheet, glPLType } from "../../lib/gl";
import { initials, vendorColor } from "../../lib/format";
import { getAuthHeaders } from "../../lib/supabase";

export default function RulesView() {
  const [teachOpen, setTeachOpen] = React.useState(false);   // C563
  const { isViewer: teachViewer, navSeat } = useERP();
  const { CHART_OF_ACCOUNTS, CONTRACT_TYPES, aiStep, aiSuggestion, allProjects, allVendorNames, apView, applyMatch, arAgingLoading, arAgingNarration, arView, auditActionFilter, auditLog, auditSearch, bankAccounts, bankDragOver, bankFileName, bankProcessing, bankProgress, bankStep, bankTransactions, basisMode, bookBankTransactions, bookToDb, chatBottomRef, chatHistory, chatLoading, chatOpen, checkWatchTriggers, clarificationQueue, classifyFile, coaAddDraft, coaEditDraft, coaEditingCode, coaShowAdd, companies, companySettings, contacts, contractDragOver, contractProcessing, contractView, contracts, currentCompany, customCOA, customProjects, customersEditDraft, customersEditingId, deleteConfirm, deleteJournalEntry, dismissMatch, docLibrary, docsFilterType, docsPreview, dragOver, fileStoreRef, fileToBase64, filteredInvoices, form, handleBankFile, handleBookInvoice, handleChatSend, handleContractFile, handleFileSelect, handleFormChange, handleUniversalUpload, hasUnread, inputStyle, invoices, isAILoading, labelStyle, loadAllData, loadContractsFromDB, logAudit, mainContentRef, markPaid, matchHistory, matchQueue, netIncome, notification, onNewCompany, onSignOut, onSwitchCompany, onViewChange, openingBalBalances, openingBalances, payrollDragOver, payrollImports, payrollProcessing, persistContact, persistContract, persistJournalEntry, persistRecode, persistedView, postAllContractEntries, postContractEntry, processUploadItem, recurring, recurringNewRec, reportDateFrom, reportDateTo, reportRange, reportType, rules, runFullAI, runMatchingEngine, selectedContract, selectedInvoice, sendInvoiceDraftState, sendInvoiceShowPreview, sentInvoiceDraft, sentInvoices, session, setAiStep, setAiSuggestion, setApView, setArAgingLoading, setArAgingNarration, setArView, setAuditActionFilter, setAuditLog, setAuditSearch, setBankAccounts, setBankDragOver, setBankFileName, setBankProcessing, setBankProgress, setBankStep, setBankTransactions, setBasisMode, setChatHistory, setChatLoading, setChatOpen, setClarificationQueue, setCoaAddDraft, setCoaEditDraft, setCoaEditingCode, setCoaShowAdd, setCompanySettings, setContacts, setContractDragOver, setContractProcessing, setContractView, setContracts, setCustomProjects, setCustomersEditDraft, setCustomersEditingId, setDeleteConfirm, setDocLibrary, setDocsFilterType, setDocsPreview, setDragOver, setForm, setHasUnread, setInvoices, setIsAILoading, setMatchHistory, setMatchQueue, setNotification, setOpeningBalBalances, setOpeningBalances, setPayrollDragOver, setPayrollImports, setPayrollProcessing, setRecurring, setRecurringNewRec, setReportDateFrom, setReportDateTo, setReportRange, setReportType, setRules, setSelectedContract, setSelectedInvoice, setSendInvoiceDraftState, setSendInvoiceShowPreview, setSentInvoiceDraft, setSentInvoices, setSettingsDraft, setSettingsLogoPreview, setSettingsSaved, setUniversalDragOver, setUnknownDocs, setUploadQueue, setUploadedFile, setVendorFilter, setVendorsEditDraft, setVendorsEditingId, setVendorsSelectedContact, setView, setViewRaw, settingsDraft, settingsLogoPreview, settingsSaved, showNotification, storeDocument, supabase, totalExpenses, totalRevenue, universalDragOver, unknownDocs, uploadActiveRef, uploadQueue, uploadedFile, vendorFilter, vendorSummary, vendorsEditDraft, vendorsEditingId, vendorsSelectedContact, view, removeRule, loadFailures, companyDataLoaded } = useERP();
  return (
            <div>
              <div style={{ marginBottom:28 }}>
                <div style={{ fontSize:10, letterSpacing:3, color:"var(--sc-text-2)", marginBottom:8 }}>SETTINGS</div>
                <h1 style={{ fontSize:28, fontWeight:600, margin:0, letterSpacing:-0.5 }}>Vendor rules</h1>
                <div style={{ fontSize:13, color:"var(--sc-text-2)", marginTop:6 }}>Tell us once where a vendor goes, and we'll file them there every time. Rules are made for you when you change a transaction's category — or ask the assistant, e.g. "always put Adobe under Software".</div>
                {/* C563 — vendor teach-in: learn the vendors from old statements, confirm once. */}
                {!teachViewer && (
                  <button onClick={()=>setTeachOpen(true)} style={{ marginTop:12, padding:"8px 14px", borderRadius:9, fontSize:13, fontWeight:600, background:"var(--sc-gold-soft)", border:"1px solid var(--sc-gold-soft)", color:"var(--sc-gold)", cursor:"pointer" }}>
                    Learn my vendors from old bank statements →
                  </button>
                )}
              </div>
              {teachOpen && <VendorTeachIn onClose={()=>setTeachOpen(false)} />}
              {loadFailures?.vendor_rules ? <LoadFailedNotice what="vendor rules" table="vendor_rules" /> : !companyDataLoaded ? <LoadingList what="your rules" /> : rules.length===0 ? (
                <div style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:14, padding:40, textAlign:"center" }}>
                  <div style={{ fontSize:32, marginBottom:12 }}><Icon name="zap" size={32} /></div>
                  <div style={{ fontSize:15, fontWeight:500, marginBottom:8 }}>No rules yet</div>
                  <div style={{ fontSize:13, color:"var(--sc-text-2)", marginBottom:20 }}>Tell the assistant things like "Always put FedEx invoices under Shipping & Fulfillment"</div>
                  <button onClick={()=>setChatOpen(true)} style={{ background:"linear-gradient(135deg,var(--sc-gold),var(--sc-gold))", border:"none", color:"var(--sc-on-accent)", borderRadius:10, padding:"10px 24px", fontSize:13, cursor:"pointer" }}>Open AI Assistant</button>
                </div>
              ) : (
                <div style={{ background:"var(--sc-surface)", border:"1px solid var(--sc-border)", borderRadius:14, overflow:"clip" }}>
                  <table style={{ width:"100%", borderCollapse:"collapse" }}>
                    <thead>
                      <tr style={{ background:"var(--sc-surface-2)" }}>
                        {["Vendor","Category","Project (optional)",""].map(h=>(
                          <th key={h} style={{ padding:"13px 20px", textAlign:"left", fontSize:11, color:"var(--sc-text-2)", letterSpacing:1.5, fontWeight:500 }}>{h.toUpperCase()}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rules.map((rule,i)=>(
                        <tr key={rule.vendor} style={{ borderTop:"1px solid var(--sc-border)", background:i%2===0?"transparent":"var(--sc-bg)" }}>
                          <td style={{ padding:"14px 20px" }}>
                            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                              <div style={{ width:30, height:30, borderRadius:8, background:vendorColor(rule.vendor), display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:700, color:"var(--sc-on-accent)" }}>{initials(rule.vendor)}</div>
                              <span style={{ fontSize:14, fontWeight:500 }}>{rule.vendor}</span>
                            </div>
                          </td>
                          <td style={{ padding:"14px 20px" }}><span style={{ background:"var(--sc-border)", padding:"4px 12px", borderRadius:20, fontSize:12, color:"var(--sc-gold)" }}>{categoryLabel(rule.gl_code, rule.gl_name, { withCode: false })}</span>{rule.business_pct ? <span data-rule-split style={{ marginLeft:8, fontSize:12, color:"var(--sc-text-2)" }}>{SPLIT_COPY.ruleLabel(rule.business_pct)}</span> : null}</td>
                          <td style={{ padding:"14px 20px", fontSize:13, color:"var(--sc-text-2)" }}>{rule.project||"—"}</td>
                          <td style={{ padding:"14px 20px" }}>
                            {!teachViewer && <button onClick={async()=>{ /* C397 — the screen wrote local state only; the rule came back on reload and kept coding the vendor. One writer with the chat (deleteVerified). */ const r = await removeRule(rule.vendor); if (!r?.ok) { showNotification(`Couldn't remove the rule for ${rule.vendor} — nothing was changed. ${plainWriteError(r?.error, "")}`.trim(), "error"); return; } logAudit("rule_deleted", `Vendor rule removed: ${rule.vendor} → ${rule.gl_name || rule.gl_code}`, null, { vendor: rule.vendor, gl_code: rule.gl_code }); showNotification(`Rule for ${rule.vendor} removed ✓`); }} style={{ background:"none", border:"1px solid var(--sc-border-2)", color:"var(--sc-error)", borderRadius:6, padding:"4px 10px", fontSize:12, cursor:"pointer" }}>Remove</button>}   {/* C722 — a view-only member is not offered a change the database refuses */}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
  );
}
