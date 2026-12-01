import React from "react";
import { ACCOUNT_USE_COPY, USES } from "../../lib/accountUse";   // C812
import Icon from "../Icon";
import { toCSV, journalLinesForExport } from "../../lib/insights";
import { categoryLabel } from "../../lib/categoryLabel";
import { useERP } from "../ERPContext";
import LoadFailedNotice from "../LoadFailedNotice";
import MailChannelSettings from "../MailChannelSettings";
import BankConnections from "../BankConnections";
import { glIsRevenue, glIsExpense, glIsBalSheet, glPLType } from "../../lib/gl";
import { initials, vendorColor, todayLocal, fmtMoney } from "../../lib/format";
import { connectedBalances, withBankBalances } from "../../lib/bankFeed";
import { getAuthHeaders } from "../../lib/supabase";
import { buildCompanyUpdate } from "../../lib/writeShapes";
import { glCodeForAccountType, statementBalanceTotals, bankCategoryOptions, dedicatedGlFor } from "../../lib/bankAccounts";

export default function SettingsView() {
  const { bankConnections } = useERP();   // C795
  const liveBalances = connectedBalances(bankConnections || []);
  const { BOOKABLE_ACCOUNTS, CHART_OF_ACCOUNTS, CONTRACT_TYPES, aiStep, aiSuggestion, allProjects, allVendorNames, apView, applyMatch, arAgingLoading, arAgingNarration, arView, auditActionFilter, auditLog, auditSearch, bankAccounts, bankDragOver, bankFileName, bankProcessing, bankProgress, bankStep, bankTransactions, basisMode, bookBankTransactions, bookToDb, chatBottomRef, chatHistory, chatLoading, chatOpen, checkWatchTriggers, clarificationQueue, classifyFile, coaAddDraft, coaEditDraft, coaEditingCode, coaShowAdd, companies, setCompanies, setCurrentCompany, companySettings, contacts, contractDragOver, contractProcessing, contractView, contracts, currentCompany, customCOA, customProjects, customersEditDraft, customersEditingId, deleteConfirm, deleteJournalEntry, dismissMatch, docLibrary, docsFilterType, docsPreview, dragOver, fileStoreRef, fileToBase64, filteredInvoices, form, getAccountByRole, handleBankFile, handleBookInvoice, handleChatSend, handleContractFile, handleFileSelect, handleFormChange, handleUniversalUpload, hasUnread, inputStyle, invoices, isAILoading, labelStyle, loadAllData, loadContractsFromDB, logAudit, mainContentRef, markPaid, matchHistory, matchQueue, netIncome, notification, onNewCompany, onSignOut, onSwitchCompany, onViewChange, openingBalBalances, openingBalances, payrollDragOver, payrollImports, payrollProcessing, persistContact, persistContract, persistJournalEntry, persistRecode, persistedView, postAllContractEntries, postContractEntry, processUploadItem, recurring, recurringNewRec, reportDateFrom, reportDateTo, reportRange, reportType, rules, runFullAI, runMatchingEngine, selectedContract, selectedInvoice, sendInvoiceDraftState, sendInvoiceShowPreview, sentInvoiceDraft, sentInvoices, session, setAiStep, setAiSuggestion, setApView, setArAgingLoading, setArAgingNarration, setArView, setAuditActionFilter, setAuditLog, setAuditSearch, setBankAccounts, persistBankAccounts, setBankDragOver, setBankFileName, setBankProcessing, setBankProgress, setBankStep, setBankTransactions, setBasisMode, setChatHistory, setChatLoading, setChatOpen, setClarificationQueue, setCoaAddDraft, setCoaEditDraft, setCoaEditingCode, setCoaShowAdd, setCompanySettings, setContacts, setContractDragOver, setContractProcessing, setContractView, setContracts, setCustomProjects, setCustomersEditDraft, setCustomersEditingId, setDeleteConfirm, setDocLibrary, setDocsFilterType, setDocsPreview, setDragOver, setForm, setHasUnread, setInvoices, setIsAILoading, setMatchHistory, setMatchQueue, setNotification, setOpeningBalBalances, setOpeningBalances, setPayrollDragOver, setPayrollImports, setPayrollProcessing, setRecurring, setRecurringNewRec, setReportDateFrom, setReportDateTo, setReportRange, setReportType, setRules, setSelectedContract, setSelectedInvoice, setSendInvoiceDraftState, setSendInvoiceShowPreview, setSentInvoiceDraft, setSentInvoices, setSettingsDraft, setSettingsLogoPreview, setSettingsSaved, setUniversalDragOver, setUnknownDocs, setUploadQueue, setUploadedFile, setVendorFilter, setVendorsEditDraft, setVendorsEditingId, setVendorsSelectedContact, setView, setLegalTab, setViewRaw, settingsDraft, settingsLogoPreview, settingsSaved, showNotification, storeDocument, supabase, totalExpenses, totalRevenue, universalDragOver, unknownDocs, uploadActiveRef, uploadQueue, uploadedFile, vendorFilter, vendorSummary, vendorsEditDraft, vendorsEditingId, vendorsSelectedContact, view, removeBankAccount, loadFailures, navSeat, giveBankAccountOwnCategory, companyDataLoaded, isViewer, userRole } = useERP();
  const { saveAccountUse } = useERP();   // C812
            const draft = settingsDraft || companySettings; const setDraft = setSettingsDraft;
            const saved = settingsSaved; const setSaved = setSettingsSaved;
            const logoPreview = settingsLogoPreview ?? companySettings.logoBase64; const setLogoPreview = setSettingsLogoPreview;
            const save = async () => {
              if (loadFailures?.companies) { showNotification("We couldn't load your company details, so nothing can be saved here until the page reloads — nothing was changed.", "error"); return; }   // C456
              // ★ C722 — the screen takes the new settings only once the database has them (it painted
              // them first, so a failed save kept the unsaved year end and tax rate in use until reload),
              // and the bank accounts' save is awaited and its outcome said with the rest.
              // Persist ALL company identity/accounting fields to the companies table —
              // not just sales_tax_rate (they were lost on refresh before). All columns
              // exist (no migration); the logo is intentionally excluded (see writeShapes).
              if (currentCompany?.id) {
                const companyPatch = buildCompanyUpdate(draft);
                try {
                  // ★★ `.select("id")` IS THE POINT, NOT DECORATION. PostgREST reports NO error
                  // for an update that matched zero rows, so `if (error)` alone passes a write
                  // that changed nothing — and the two `set…` calls below then paint the new
                  // values on screen, so the save LOOKS done and the next reload throws it away.
                  // That is the O76 "screen doesn't refresh" complaint from the writing end:
                  // the screen was right and the database never agreed.
                  //
                  // ▶ NOT `checkedRowUpdate`: that helper scopes every write by `company_id`,
                  // and `companies` is keyed by `id` — it has no `company_id` column. Using it
                  // here would match nothing and fail every save.
                  const { data, error } = await supabase.from("companies").update(companyPatch).eq("id", currentCompany.id).select("id");
                  if (error || !data || !data.length) {
                    console.error("[settings] save failed:", error?.message || "no rows updated");
                    showNotification("Couldn't save your company details — they weren't changed. Please try again.", "error");
                    return;
                  }
                } catch (e) { console.warn("[settings] save:", e?.message || e); showNotification("Couldn't save settings — please try again", "error"); return; }
                // O75 self-identity aliases — separate guarded write so a pre-migration
                // (no `aliases` column) degrades silently without failing the whole save.
                // ▶ DELIBERATELY NON-BLOCKING, and now deliberately OBSERVABLE. The point of
                // the separate write is that a database without the `aliases` column (pre-`046`)
                // should not fail the whole save — but "we tolerate a missing column" had become
                // "we cannot tell whether this ever saved", which is a different thing. It now
                // reports, and does not block.
                try {
                  const { data, error } = await supabase.from("companies")
                    .update({ aliases: draft.aliases || null }).eq("id", currentCompany.id).select("id");
                  if (error || !data || !data.length) console.warn("[settings] aliases not persisted (apply migration 046):", error?.message || "no rows updated");
                } catch (e) { console.warn("[settings] aliases not persisted (apply migration 046):", e?.message || e); }
                // O76 display-sync: update the in-memory company so the top-nav header/wordmark
                // (and anything reading currentCompany) reflects the new name/identity LIVE —
                // not only after a refresh. The DB write above is the source of truth; this keeps
                // the read-model in sync, the consistent "re-sync on mutation" discipline.
                setCurrentCompany && setCurrentCompany(prev => prev && prev.id === currentCompany.id ? { ...prev, ...companyPatch } : prev);
                setCompanies && setCompanies(prev => (prev || []).map(c => c.id === currentCompany.id ? { ...c, ...companyPatch } : c));
              }
              setCompanySettings(draft);
              const banks = persistBankAccounts ? await persistBankAccounts() : { ok: true };
              if (banks && banks.ok === false) showNotification(`Your company details were saved, but ${banks.failed?.length ? `${banks.failed.length} bank account${banks.failed.length === 1 ? "" : "s"}` : "the bank accounts"} couldn't be — try saving again.`, "error");
              logAudit("settings_saved", `Company settings updated: ${draft.name}`);
              setSaved(true); setTimeout(()=>setSaved(false), 2000);
            };
            const handleLogo = (file) => {
              if (!file) return;
              // O62: the logo persists as a base64 data URL in companies.logo_path. Cap the
              // file size so the row stays sane (base64 inflates ~33%); for anything larger a
              // Storage bucket is the right home (future). ~750KB source → ~1MB stored.
              if (file.size > 768 * 1024) { showNotification("Logo is too large — please use an image under 750 KB.", "error"); return; }
              if (!/^image\//.test(file.type || "")) { showNotification("Please choose an image file for the logo.", "error"); return; }
              const r = new FileReader();
              r.onload = e => { const b64 = e.target.result; setLogoPreview(b64); setDraft(d=>({...d, logoBase64:b64})); };
              r.readAsDataURL(file);
            };
            // ── Export all data (CSV safety net) ──
            const downloadCSV = (filename, rows) => {
              const csv = toCSV(rows[0] || [], rows.slice(1));   // C632 — the shared, formula-safe writer
              const blob = new Blob([csv], { type:"text/csv;charset=utf-8;" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
              URL.revokeObjectURL(url);
            };
            const exportAllData = () => {
              // ★ C722 — not over a load that failed: an export of what DIDN'T load is an empty file
              // that says "Exported ✓", which someone may keep as their backup.
              const failedLoads = Object.keys(loadFailures || {});
              if (!companyDataLoaded || failedLoads.length) { showNotification("Some of your data didn't load, so an export now would be incomplete — reload the page and export again.", "error"); return; }
              const stamp = todayLocal();
              const co = (currentCompany?.name || "company").replace(/[^a-z0-9]+/gi, "_");
              const journal = journalLinesForExport(invoices || []);   // C722 — every line, both sides
              downloadCSV(`${co}_journal_${stamp}.csv`, journal);
              const coaRows = [["Code","Name","Type","Active"]];
              (CHART_OF_ACCOUNTS||[]).forEach(a => coaRows.push([a.code, a.name, a.category, a.active === false ? "no" : "yes"]));
              downloadCSV(`${co}_chart_of_accounts_${stamp}.csv`, coaRows);
              const contactRows = [["Name","Type","Email","Phone","Website","Payment Terms","Tax ID","Tags","Notes"]];
              (contacts||[]).forEach(c => contactRows.push([c.name, c.type, c.email, c.phone, c.website, c.payment_terms, c.tax_id||c.ein||c.ein_ssn, (c.tags||[]).join("; "), c.notes]));
              downloadCSV(`${co}_contacts_${stamp}.csv`, contactRows);
              const contractRows = [["Counterparty","Type","Description","Monthly Payment","Frequency","Term (months)","Start","End","Total Value","Treatment"]];
              (contracts||[]).forEach(c => contractRows.push([c.counterparty, c.contract_type, c.description, c.payment_amount, c.payment_frequency, c.lease_term_months, c.start_date, c.end_date, c.total_value, c.accounting_treatment]));
              downloadCSV(`${co}_contracts_${stamp}.csv`, contractRows);
              logAudit("data_export", `Exported all data: ${journal.length - 1} journal lines, ${(CHART_OF_ACCOUNTS||[]).length} categories, ${(contacts||[]).length} contacts, ${(contracts||[]).length} contracts`);
              showNotification(`Exported ${journal.length - 1} journal lines, your categories, contacts & contracts ✓`);
            };
            const inp = (k,l,p,type="text") => (
              <div>
                <div style={{fontSize:11,color:"var(--sc-text-2)",marginBottom:4}}>{l}</div>
                <input type={type} value={draft[k]||""} onChange={e=>setDraft(d=>({...d,[k]:e.target.value}))} placeholder={p}
                  style={{width:"100%",boxSizing:"border-box",background:"var(--sc-surface-2)",border:"1px solid var(--sc-border-2)",borderRadius:8,padding:"9px 12px",color:"var(--sc-text)",fontSize:13,outline:"none"}}/>
              </div>
            );
            return (
              <div style={{maxWidth:720}}>
                <div style={{marginBottom:28}}>
                  <div style={{fontSize:10,letterSpacing:3,color:"var(--sc-text-2)",marginBottom:8}}>SETTINGS</div>
                  <h1 style={{fontSize:28,fontWeight:600,margin:0,letterSpacing:-0.5}}>Company</h1>
                  <div style={{fontSize:13,color:"var(--sc-text-2)",marginTop:6}}>Your business details and bank accounts — used on the invoices you send and on your tax forms.</div>
                  {/* ★ C753 — Sign out, where a phone can reach it: the top bar hides it on a narrow screen so it fits */}
                  {onSignOut && (
                    <div data-settings-account style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap",marginTop:14,padding:"10px 14px",background:"var(--sc-surface)",border:"1px solid var(--sc-border)",borderRadius:10}}>
                      <span style={{fontSize:13,color:"var(--sc-text-2)",minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>Signed in as <b style={{color:"var(--sc-text)",fontWeight:600}}>{session?.user?.email || "you"}</b></span>
                      <button onClick={onSignOut} style={{padding:"6px 14px",borderRadius:8,background:"transparent",border:"1px solid var(--sc-border-2)",color:"var(--sc-text-2)",fontSize:13,cursor:"pointer",flexShrink:0}}>Sign out</button>
                    </div>
                  )}
                </div>
                {loadFailures?.companies && <div style={{marginBottom:20}}><LoadFailedNotice what="company details" table="companies" /></div>}   {/* C456 — the form below would show the reset defaults */}

                {/* Company identity */}
                <div style={{background:"var(--sc-surface)",border:"1px solid var(--sc-border)",borderRadius:14,padding:24,marginBottom:16}}>
                  <div style={{fontSize:12,fontWeight:600,color:"var(--sc-gold)",letterSpacing:0.5,marginBottom:16}}>COMPANY</div>
                  <div style={{display:"flex",gap:16,marginBottom:16,alignItems:"flex-start"}}>
                    {/* Logo */}
                    <div style={{flexShrink:0}}>
                      <div style={{fontSize:11,color:"var(--sc-text-2)",marginBottom:6}}>LOGO</div>
                      <div onClick={()=>{const i=document.createElement("input");i.type="file";i.accept="image/*";i.onchange=e=>handleLogo(e.target.files[0]);i.click();}}
                        style={{width:80,height:80,borderRadius:12,border:"2px dashed var(--sc-border-2)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",overflow:"hidden",background:"var(--sc-surface-2)"}}>
                        {logoPreview ? <img src={logoPreview} style={{width:"100%",height:"100%",objectFit:"contain"}} alt="logo"/> : <span style={{fontSize:24}}><Icon name="building" size={24} /></span>}
                      </div>
                    </div>
                    <div style={{flex:1,display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                      {inp("name","Company Name","Acme Corp")}
                      {inp("taxId","EIN / Tax ID","XX-XXXXXXX")}
                    </div>
                  </div>
                  {/* O75 — self-identity: used to tell YOUR outgoing invoices (revenue) from
                      vendor bills you received (expense). Same PDF, opposite meaning. */}
                  <div style={{marginBottom:16}}>
                    {inp("aliases","Also known as / DBA","Northwind, Northwind Studio LLC")}
                    <div style={{fontSize:11,color:"var(--sc-text-mut)",marginTop:5}}>Any other names you invoice under (comma-separated). Used to recognize <strong>your own</strong> invoices as revenue and bills addressed to you as expenses.</div>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"2fr 1fr 1fr 1fr",gap:12}}>
                    {inp("address","Street Address","123 Main St")}
                    {inp("city","City","Austin")}
                    {inp("state","State","TX")}
                    {inp("zip","ZIP","78701")}
                  </div>
                </div>

                {/* Accounting settings */}
                <div style={{background:"var(--sc-surface)",border:"1px solid var(--sc-border)",borderRadius:14,padding:24,marginBottom:16}}>
                  <div style={{fontSize:12,fontWeight:600,color:"var(--sc-gold)",letterSpacing:0.5,marginBottom:16}}>YOUR BUSINESS YEAR</div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12}}>
                    <div>
                      <div style={{fontSize:11,color:"var(--sc-text-2)",marginBottom:4}}>FISCAL YEAR END</div>
                      <select value={draft.fiscalYearEnd} onChange={e=>setDraft(d=>({...d,fiscalYearEnd:e.target.value}))}
                        style={{width:"100%",background:"var(--sc-surface-2)",border:"1px solid var(--sc-border-2)",borderRadius:8,padding:"9px 12px",color:"var(--sc-text)",fontSize:13,outline:"none"}}>
                        {[["12-31","December 31"],["03-31","March 31"],["06-30","June 30"],["09-30","September 30"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}
                      </select>
                      <div style={{fontSize:11,color:"var(--sc-text-mut)",marginTop:4,lineHeight:1.4}}>The month your business's year ends for taxes. Most small businesses: December 31. Not sure? Leave it — it can be changed later.</div>
                    </div>
                    {/* C476 — the "Default cash account" and "Currency" pickers are gone: both were saved to
                        the company row and read by nothing. Cash comes from the bank account a statement is
                        matched to (by role, §4), and every figure in the product is US dollars — a EUR option
                        that changed no symbol anywhere was a promise the product does not keep. */}
                    <div>
                      <div style={{fontSize:11,color:"var(--sc-text-2)",marginBottom:4}}>DEFAULT SALES TAX RATE</div>
                      <div style={{display:"flex",alignItems:"center",gap:6}}>
                        <input type="number" min="0" step="0.01" value={draft.salesTaxRate ?? 0} onChange={e=>setDraft(d=>({...d,salesTaxRate:e.target.value}))}
                          style={{width:"100%",boxSizing:"border-box",background:"var(--sc-surface-2)",border:"1px solid var(--sc-border-2)",borderRadius:8,padding:"9px 12px",color:"var(--sc-text)",fontSize:13,outline:"none"}}/>
                        <span style={{fontSize:13,color:"var(--sc-text-2)"}}>%</span>
                      </div>
                      <div style={{fontSize:11,color:"var(--sc-text-mut)",marginTop:4}}>Pre-fills new invoices · overridable per invoice</div>
                    </div>
                  </div>
                </div>

                {/* C782 — connected banks and cards (hidden until the bank-feed service is switched on) */}
                <BankConnections />

                {/* Bank accounts */}
                <div id="bank-accounts-section" style={{background:"var(--sc-surface)",border:"1px solid var(--sc-border)",borderRadius:14,padding:24,marginBottom:16,scrollMarginTop:16}}>
                  <div style={{fontSize:12,fontWeight:600,color:"var(--sc-gold)",letterSpacing:0.5,marginBottom:16}}>BANK ACCOUNTS</div>
                  {/* C585 — on a phone the six columns stack, so this heading row (which would read as a list of
                      words above unlabelled boxes) is hidden and each box names itself. */}
                  <div className="sc-hide-narrow" style={{display:"grid",gridTemplateColumns:"minmax(0,1.8fr) minmax(0,0.9fr) minmax(0,1.2fr) minmax(0,1fr) minmax(0,1.1fr) 32px",gap:10,marginBottom:6,fontSize:10,fontWeight:600,letterSpacing:0.4,color:"var(--sc-text-mut)"}}>
                    <div>ACCOUNT NAME</div><div>TYPE</div><div>CATEGORY</div><div>BANK</div><div style={{textAlign:"right"}}>CURRENT BALANCE</div><div/>
                  </div>
                  <div style={{display:"flex",flexDirection:"column",gap:10,marginBottom:12}}>
                    {bankAccounts.map(ba=>(<React.Fragment key={ba.id}>
                      <div className="sc-stack-row" style={{display:"grid",gridTemplateColumns:"minmax(0,1.8fr) minmax(0,0.9fr) minmax(0,1.2fr) minmax(0,1fr) minmax(0,1.1fr) 32px",gap:10,alignItems:"center"}}>
                        <input aria-label="Account name" value={ba.name} onChange={e=>setBankAccounts(prev=>prev.map(b=>b.id===ba.id?{...b,name:e.target.value}:b))}
                          placeholder="Account name" style={{width:"100%",minWidth:0,boxSizing:"border-box",background:"var(--sc-surface-2)",border:"1px solid var(--sc-border-2)",borderRadius:8,padding:"8px 10px",color:"var(--sc-text)",fontSize:12,outline:"none"}}/>
                        <select aria-label="Account type" value={ba.type} onChange={e=>{
                            const type = e.target.value;
                            // Default the GL to the type's natural account so a card offsets to
                            // Credit Card Liability (2200), not Cash. (Still overridable at right.)
                            const glForType = glCodeForAccountType(type, role=>getAccountByRole(role)?.code);
                            setBankAccounts(prev=>prev.map(b=>b.id===ba.id?{...b,type,gl_code:glForType}:b));
                          }}
                          style={{width:"100%",minWidth:0,boxSizing:"border-box",background:"var(--sc-surface-2)",border:"1px solid var(--sc-border-2)",borderRadius:8,padding:"8px 10px",color:"var(--sc-text)",fontSize:12,outline:"none"}}>
                          {["checking","savings","credit_card","loan","other"].map(t=><option key={t} value={t}>{t.replace("_"," ")}</option>)}
                        </select>
                        <select aria-label="Category" value={ba.gl_code} onChange={e=>setBankAccounts(prev=>prev.map(b=>b.id===ba.id?{...b,gl_code:e.target.value}:b))}
                          style={{width:"100%",minWidth:0,boxSizing:"border-box",textOverflow:"ellipsis",background:"var(--sc-surface-2)",border:"1px solid var(--sc-border-2)",borderRadius:8,padding:"8px 10px",color:"var(--sc-text)",fontSize:12,outline:"none"}}>
                          {bankCategoryOptions(BOOKABLE_ACCOUNTS||[], ba.type, ba.gl_code).map(a=><option key={a.code} value={a.code}>{categoryLabel(a.code, a.name, { withCode: false })}</option>)}   {/* C706 — only categories a bank account can be */}
                        </select>
                        <input aria-label="Bank name" value={ba.institution||""} onChange={e=>setBankAccounts(prev=>prev.map(b=>b.id===ba.id?{...b,institution:e.target.value}:b))}
                          placeholder="Bank name" style={{width:"100%",minWidth:0,boxSizing:"border-box",background:"var(--sc-surface-2)",border:"1px solid var(--sc-border-2)",borderRadius:8,padding:"8px 10px",color:"var(--sc-text)",fontSize:12,outline:"none"}}/>
                        {liveBalances.has(String(ba.id)) ? (
                          /* ★ C795 — a connected account's balance is the bank's, refreshed on every sync — not typed */
                          <div data-live-balance title={`Updated by ${liveBalances.get(String(ba.id)).institution} on every sync`} style={{minWidth:0,textAlign:"right",padding:"5px 2px",lineHeight:1.25}}>
                            <div style={{fontFamily:"'DM Mono',monospace",fontSize:12.5,color:"var(--sc-text)",whiteSpace:"nowrap"}}>{fmtMoney(liveBalances.get(String(ba.id)).amount)}{liveBalances.get(String(ba.id)).owed ? " owed" : ""}</div>
                            <div style={{fontSize:10.5,color:"var(--sc-success)",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>● Live from {liveBalances.get(String(ba.id)).institution}</div>
                          </div>
                        ) : (
                        <div style={{position:"relative",minWidth:0}}>
                          <span style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",color:"var(--sc-text-mut)",fontSize:12,pointerEvents:"none"}}>$</span>
                          <input aria-label="Current balance on your statement" type="number" inputMode="decimal" step="0.01" value={ba.current_balance ?? ""}
                            onChange={e=>setBankAccounts(prev=>prev.map(b=>b.id===ba.id?{...b,current_balance:e.target.value}:b))}
                            onBlur={()=>persistBankAccounts && persistBankAccounts()}
                            placeholder="Balance" style={{width:"100%",minWidth:0,boxSizing:"border-box",background:"var(--sc-surface-2)",border:"1px solid var(--sc-border-2)",borderRadius:8,padding:"8px 10px 8px 18px",color:"var(--sc-text)",fontSize:12,outline:"none",fontFamily:"'DM Mono',monospace",textAlign:"right"}}/>
                        </div>
                        )}
                        <button aria-label={`Remove ${ba.name || "this account"}`} title="Remove this account" onClick={async()=>{ const r = await removeBankAccount(ba); if (!r?.ok && r?.error !== "balance") showNotification(`Couldn't remove ${ba.name||"that account"} — nothing was changed.`, "error"); }} style={{background:"transparent",border:"1px solid var(--sc-border-2)",borderRadius:7,padding:"7px 10px",color:"var(--sc-error)",cursor:"pointer",fontSize:13}}>×</button>
                      </div>
                      {/* ★ C713 — an account sharing its category with another can't be checked against its own
                          statement, and its same-day charges can be mistaken for the other's */}
                      {typeof ba.id === "string" && ba.id.includes("-") && String(ba.name||"").trim() && dedicatedGlFor(ba, bankAccounts, BOOKABLE_ACCOUNTS||[]) && (
                        <div data-shared-category style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap",fontSize:12,color:"var(--sc-warning)",margin:"-4px 0 2px"}}>
                          <span>{ba.name} shares its category with {(bankAccounts||[]).filter(b=>b.id!==ba.id && String(b.gl_code)===String(ba.gl_code) && String(b.name||"").trim()).map(b=>b.name).join(", ")} — its statement can't be checked on its own. Entries already recorded stay where they are.</span>
                          <button onClick={async()=>{ const own = await giveBankAccountOwnCategory?.(ba); if (own && own.code && own.code !== ba.gl_code) { const next = bankAccounts.map(b=>b.id===ba.id?{...b,gl_code:own.code,_glId:own.id||undefined}:b); setBankAccounts(next); await persistBankAccounts?.(next); showNotification?.(`${ba.name} now has its own category.`); } }}
                            style={{fontSize:12,fontWeight:600,background:"transparent",border:"1px solid var(--sc-border-2)",borderRadius:7,padding:"4px 10px",color:"var(--sc-text)",cursor:"pointer"}}>Give it its own category</button>
                        </div>
                      )}
                      {/* ★ C812 — what this account is used for (decides which of its charges count for the business) */}
                      {ba.used_for_ready && typeof ba.id === "string" && ba.id.includes("-") && saveAccountUse && (
                        <label data-account-use-setting={ba.id} style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",fontSize:12,color:"var(--sc-text-2)",margin:"-4px 0 2px"}}>
                          <span>{ACCOUNT_USE_COPY.settingLabel}:</span>
                          <select aria-label={`What ${ba.name || "this account"} is used for`} value={ba.used_for || ""} onChange={e=>{ if (e.target.value) saveAccountUse(ba.id, e.target.value); }}
                            style={{background:"var(--sc-surface-2)",border:"1px solid var(--sc-border-2)",borderRadius:7,padding:"4px 8px",color:"var(--sc-text)",fontSize:12,outline:"none"}}>
                            {!ba.used_for && <option value="">{ACCOUNT_USE_COPY.unset}</option>}
                            {USES.map(u=><option key={u} value={u}>{ACCOUNT_USE_COPY.options[u].label}</option>)}
                          </select>
                          {ba.used_for && <span style={{color:"var(--sc-text-mut)"}}>{ACCOUNT_USE_COPY.options[ba.used_for].hint}</span>}
                        </label>
                      )}
                      </React.Fragment>
                    ))}
                  </div>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12,paddingTop:10,borderTop:"1px solid var(--sc-surface-2)"}}>
                    <div style={{fontSize:12,color:"var(--sc-text-2)"}}>{liveBalances.size ? "In your bank accounts, from your bank and the balances you entered" : "In your bank accounts, from the balances you entered"}{statementBalanceTotals(withBankBalances(bankAccounts, bankConnections)).owed > 0 && <span> · owed on cards and loans: <span data-owed style={{fontFamily:"'DM Mono',monospace"}}>${statementBalanceTotals(withBankBalances(bankAccounts, bankConnections)).owed.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}</span></span>}<div style={{fontSize:11,color:"var(--sc-text-mut)",marginTop:2}}>We use these to check your books against what your bank says. The cash figure on Home comes from your books.</div></div>   {/* C462 — §12: a bank's stated balance is the reconciliation target, never the displayed cash on hand */}
                    <div style={{fontSize:14,fontWeight:700,fontFamily:"'DM Mono',monospace",color:"var(--sc-success)"}}>${statementBalanceTotals(withBankBalances(bankAccounts, bankConnections)).inBank.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}</div>
                  </div>
                  <button onClick={()=>setBankAccounts(prev=>[...prev,{id:Date.now()+Math.random(),name:"",type:"checking",gl_code:getAccountByRole("cash")?.code,institution:"",current_balance:0}])}
                    style={{fontSize:12,background:"transparent",border:"1px dashed var(--sc-border-2)",borderRadius:8,padding:"7px 16px",color:"var(--sc-text-2)",cursor:"pointer"}}>+ Add Bank Account</button>
                </div>

                {/* O82 — the documents address (C351) */}
                <MailChannelSettings />

                {/* EXPORT YOUR DATA — safety net */}
                <div style={{background:"var(--sc-surface)",border:"1px solid var(--sc-border)",borderRadius:14,padding:20,marginBottom:24}}>
                  <div style={{fontSize:12,fontWeight:600,color:"var(--sc-gold)",letterSpacing:0.5,marginBottom:6}}>YOUR DATA</div>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16,flexWrap:"wrap"}}>
                    <div style={{fontSize:13,color:"var(--sc-text-2)",maxWidth:440,lineHeight:1.5}}>
                      Download a CSV of every transaction, contact, and contract. Your data is always yours — keep a copy anytime.
                    </div>
                    <button onClick={exportAllData}
                      style={{flexShrink:0,height:40,padding:"0 18px",borderRadius:8,fontSize:14,fontWeight:600,background:"var(--sc-surface)",border:"1px solid var(--sc-border-2)",color:"var(--sc-text-2)",cursor:"pointer",display:"inline-flex",alignItems:"center",gap:8}}
                      onMouseEnter={e=>{e.currentTarget.style.borderColor="var(--sc-gold)";e.currentTarget.style.color="var(--sc-gold)";}}
                      onMouseLeave={e=>{e.currentTarget.style.borderColor="var(--sc-border-2)";e.currentTarget.style.color="var(--sc-text-2)";}}>
                      ↓ Export All Data (CSV)
                    </button>
                  </div>
                </div>

                {/* ★ C722 — the company row is the owner's and an admin's to change (the database refuses anyone else); a
                    view-only member or an accountant is told so here, instead of pressing Save to find out */}
                {!["owner", "admin"].includes(userRole) && <div data-settings-readonly style={{ fontSize:12.5, color:"var(--sc-text-2)", marginBottom:8 }}>Only the owner or an admin can change the company details — you can see them here.</div>}
                <button onClick={save} disabled={!!loadFailures?.companies || !["owner", "admin"].includes(userRole)} style={{padding:"11px 32px",borderRadius:10,fontSize:14,fontWeight:600,background:saved?"linear-gradient(135deg,var(--sc-success-soft),var(--sc-success))":"linear-gradient(135deg,var(--sc-gold),var(--sc-gold))",border:"none",color:saved?"var(--sc-success)":"var(--sc-on-accent)",cursor:"pointer",transition:"all 0.3s"}}>
                  {saved ? "✓ Saved" : "Save Settings"}
                </button>

                {/* Legal footer (Item 18) */}
                <div style={{marginTop:32,paddingTop:18,borderTop:"1px solid var(--sc-border)",display:"flex",gap:16,alignItems:"center",flexWrap:"wrap"}}>
                  <span style={{fontSize:12,color:"var(--sc-text-mut)"}}>Shadow</span>
                  <span style={{fontSize:12,color:"var(--sc-gold)",cursor:"pointer",fontWeight:500}} onClick={()=>{ setLegalTab("terms"); setView("legal"); }}>Terms of Service</span>
                  <span style={{color:"var(--sc-border-2)"}}>·</span>
                  <span style={{fontSize:12,color:"var(--sc-gold)",cursor:"pointer",fontWeight:500}} onClick={()=>{ setLegalTab("privacy"); setView("legal"); }}>Privacy Policy</span>
                </div>
              </div>
            );
}
