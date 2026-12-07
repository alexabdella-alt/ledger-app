import React from "react";
import { categoryLabel, ownerAccountName } from "../lib/categoryLabel";
import { plainWriteError } from "../lib/plainWriteError";
import { createPortal } from "react-dom";
import { useERP } from "./ERPContext";
import { initials, vendorColor, fmtDate, fmtMoney, todayLocal, readableDates } from "../lib/format";
import { validateUpload } from "../lib/uploadGuard";
import { glIsRevenue, glIsExpense } from "../lib/gl";
import { classifyTxn, settlementKind, entryTotalOf, entryLineCount, displayParty } from "../lib/txnPresent";
import { isCancelledOrCancelling, isReversalEntry, settledBases } from "../lib/gl";
import { badge } from "../lib/ui";
import { isDurableDocId } from "../lib/docLibrary";
import { sourceDocFor, RECEIPT_ADD_COPY, fileKindWord, receiptHeading, canHaveReceipt } from "../lib/sourceDoc";
import { shrinkImageFile, HEIC_UNREADABLE_COPY } from "../lib/phoneImage";
import { planRecodeSweep } from "../lib/recodeSweep";
import { signedPeriodForDate } from "../lib/signedPeriod";
import { classifyBankReason } from "../lib/bankMatch";
import { clearedOriginal, clearingSettlement } from "../lib/settlementLink";
import { reversalIndex, reversalFor } from "../lib/ledger";
import DocumentPreviewModal, { docIcon, isImageDoc } from "./DocumentPreviewModal";
import Icon from "./Icon";
import VendorAvatar from "./VendorAvatar";
import PayFromSelect, { usePayFromOptions } from "./PayFromSelect";
import ReceivedIntoSelect, { useReceivedIntoOptions } from "./ReceivedIntoSelect";
import { payFromByKey } from "../lib/payFrom";
import { isDepreciableEntry, repairOfferCopy, validateRepair, DEFAULT_LIFE_YEARS } from "../lib/depreciationRepair";

// Older bank/QBO entries stored the PROVENANCE ("Imported from bank statement") in the
// reasoning field instead of the GL-choice rationale. classifyBankReason now treats a
// provenance placeholder as absent and derives a real classification sentence from the
// entry's own vendor/account — so existing entries show a proper reason with no re-upload.
// We still gate on sel.reasoning so an entry with NO stored reasoning shows no block.
const displayReasoning = (sel) => (sel && sel.reasoning ? classifyBankReason(sel) : null);

// Shared transaction detail slide-in. Used by Books and every Reports drill-down so
// the panel lives in exactly one place. Pass the invoice id + an onClose handler.

const METHOD_OPTS = [["ach", "ACH / Bank Transfer"], ["check", "Check"], ["wire", "Wire Transfer"], ["card", "Credit Card"], ["zelle", "Zelle"], ["venmo", "Venmo"], ["paypal", "PayPal"], ["other", "Other"]];
const methodLabel = m => (METHOD_OPTS.find(([v]) => v === m)?.[1]) || (m ? String(m).toUpperCase() : "—");
const needsReview = i => i.approval_status === "pending_approval" || i.approval_status === "flagged" || i.approval_status === "info_requested" || (i.confidence != null && i.confidence < 70);
const fmtM = fmtMoney;
// GL-truth (CLAUDE.md §9): the account decides. `type` is a fallback ONLY for legacy rows
// with no gl_code — it LIES on settlements (a collection flattens to gl_code=Cash+type="expense").
// Money direction / open-ness come from classifyTxn (settlement-aware), never these predicates.
const isRevenue = i => (i.gl_code ? glIsRevenue(i.gl_code) : i.type === "revenue");
const isExpense = i => (i.gl_code ? glIsExpense(i.gl_code) : i.type === "expense");

// Shared status badge — also used by the Reports drill-down tables. Canonical badge()
// tones (lib/ui) so the tint + border are token-driven, not hand-mixed hex+alpha.
export function txnStatusBadge(i) {
  if (i.status === "voided") return <span style={badge("neutral")}>Voided</span>;
  if (isReversalEntry(i)) return <span style={badge("info")}>Correction</span>;   // C470 — not "Booked"
  if (i.reversed_by) return <span style={badge("neutral")}>Removed</span>;       // C470 — not "Paid · ACH" beside a Removed marker
  // C646 — "Paid · —" when no method was recorded; the dash said nothing.
  if (i.payment_status === "paid") return <span style={badge("info")}>{i.payment_method_used ? `Paid · ${methodLabel(i.payment_method_used).split(" ")[0]}` : "Paid"}</span>;
  if (i.payment_status === "collected") return <span style={badge("success")}>Collected</span>;
  if (needsReview(i)) return <span style={badge("warning")}>Needs Review</span>;
  return <span style={badge("success")}>Booked</span>;
}

// Inline source-document preview. Resolves a viewable URL — a data: URL for files
// uploaded in the current session (base64), or a short-lived signed Storage URL for
// documents loaded from Supabase (storage_path) — and renders the PDF/image inline.
function SourceDocPreview({ doc, onExpand }) {
  const { supabase } = useERP();
  const [url, setUrl] = React.useState(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!doc) { setUrl(null); return; }
    if (doc.base64) { setUrl(`data:${doc.mediaType};base64,${doc.base64}`); return; } // current session
    if (!doc.storage_path) { setUrl(null); return; }                                    // legacy: metadata only
    let active = true; setLoading(true); setUrl(null);
    supabase.storage.from("documents").createSignedUrl(doc.storage_path, 3600).then(({ data }) => {
      if (!active) return; setLoading(false); setUrl(data?.signedUrl || null);
    }).catch(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [doc, supabase]);

  const isPdf = doc.mediaType === "application/pdf";
  const isImg = isImageDoc(doc.mediaType);
  const canPreview = url && (isPdf || isImg);

  return (
    <div style={{ border: "1px solid var(--sc-border)", borderRadius: 10, overflow: "hidden", background: "var(--sc-surface)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderBottom: "1px solid var(--sc-surface-2)" }}>
        <span style={{ flexShrink: 0, color: "var(--sc-text-2)", display: "inline-flex" }}><Icon name={isPdf ? "document" : isImg ? "image" : docIcon(doc.type)} size={18} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{doc.name}</div>
          <div style={{ fontSize: 11, color: "var(--sc-text-2)", marginTop: 1 }}>{doc.uploaded_at ? fmtDate(doc.uploaded_at) : ""}{doc.mediaType ? ` · ${fileKindWord(doc.mediaType)}` : ""}</div>
        </div>
        <button onClick={onExpand} style={{ flexShrink: 0, padding: "6px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: "var(--sc-gold-soft)", border: "1px solid var(--sc-gold-soft)", color: "var(--sc-gold)", cursor: "pointer", whiteSpace: "nowrap" }}>View full ↗</button>
      </div>
      <div style={{ position: "relative", height: 360, background: "var(--sc-bg)" }}>
        {loading && (
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--sc-text-2)", fontSize: 13 }}>Loading document…</div>
        )}
        {!loading && canPreview && isPdf && (
          <iframe src={url} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: "none", background: "var(--sc-surface)" }} title={doc.name} />
        )}
        {!loading && canPreview && isImg && (
          <div style={{ position: "absolute", inset: 0, overflow: "auto", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
            <img src={url} alt={doc.name} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", borderRadius: 6 }} />
          </div>
        )}
        {!loading && !canPreview && (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, padding: 16, textAlign: "center" }}>
            <div style={{ opacity: 0.4 }}><Icon name={docIcon(doc.type, doc.mediaType)} size={40} strokeWidth={1.4} /></div>
            <div style={{ fontSize: 12, color: "var(--sc-text-2)", maxWidth: 320, lineHeight: 1.5 }}>
              {url ? "Inline preview isn't available for this file type." : "This document was uploaded before file storage was enabled. Re-upload to enable preview."}
            </div>
            {url && <a href={url} target="_blank" rel="noreferrer" style={{ fontSize: 12, fontWeight: 600, color: "var(--sc-gold)", textDecoration: "none" }}>Open file ↗</a>}
          </div>
        )}
      </div>
    </div>
  );
}

export default function TransactionDetailPanel({ invoiceId, onClose, returnContext, onNavigate }) {
  const {
    invoices, contacts, signoffs, CHART_OF_ACCOUNTS, BOOKABLE_ACCOUNTS, markPaid, persistRecode, logAudit, getAccountByRole,
    navSeat, setInvoices, setSelectedInvoice, setView, setReturnTo, removeEntry, removalPlanFor, setDeleteConfirm, docLibrary, storeDocument, fileToBase64, showNotification, isViewer, attachDepreciationToExistingAsset, isOwner, isAdmin,
    disposeAsset,
  } = useERP();
  // ★ C724 — "I sold it / got rid of it" on an equipment purchase
  const [dispOpen, setDispOpen] = React.useState(false);
  const [dispDate, setDispDate] = React.useState(todayLocal());
  const [dispAmt, setDispAmt] = React.useState("");
  const [dispInto, setDispInto] = React.useState(null);
  const recvOpts = useReceivedIntoOptions();
  // C575/C794 — category lists read as names (no account numbers)

  const [recodeOpen, setRecodeOpen] = React.useState(false);
  const [sweepOffer, setSweepOffer] = React.useState(null);   // O105 — the "also change the others?" offer
  const [sweepBusy, setSweepBusy] = React.useState(false);
  const runSweep = async () => {
    if (!sweepOffer || !sweepOffer.eligible.length || sweepBusy) return;
    setSweepBusy(true);
    const { eligible, acct } = sweepOffer;
    const ok = persistRecode ? await persistRecode(eligible.map(i => ({ ...i, gl_code: acct.code })), acct.code, acct.name) : false;
    if (ok) {
      const ids = new Set(eligible.map(i => String(i.id)));
      setInvoices(prev => prev.map(i => ids.has(String(i.id)) ? { ...i, gl_code: acct.code, gl_name: acct.name } : i));
      logAudit && logAudit("recode_sweep", `Recoded ${eligible.length} more ${eligible[0]?.vendor || ""} entries → ${acct.name}`, null, { count: eligible.length, gl_code: acct.code });
      showNotification && showNotification(`Changed ${eligible.length} more ✓`);
      setSweepOffer(null);
    } else {
      showNotification && showNotification("Couldn't change the others — nothing else was touched.", "error");
    }
    setSweepBusy(false);
  };
  // ── O129 — SETTING UP DEPRECIATION FROM THE ENTRY ITSELF ─────────────────────
  // The repair tool existed and had no button. The control it used to sit behind was
  // removed for good reason — it asked for a raw journal-entry id on the page where you
  // read your statements — so the fix is not to restore that box but to put the action on
  // the thing that needs it, where the id is already known and nobody types anything.
  const [depOpen, setDepOpen] = React.useState(false);
  const [depYears, setDepYears] = React.useState(String(DEFAULT_LIFE_YEARS));
  const [depSalvage, setDepSalvage] = React.useState("0");
  const [depBusy, setDepBusy] = React.useState(false);
  const [srcDocPreview, setSrcDocPreview] = React.useState(null);
  const [srcUploading, setSrcUploading] = React.useState(false);
  const [payOpen, setPayOpen] = React.useState(false);
  const [payMethod, setPayMethod] = React.useState("ach");
  const [payDate, setPayDate] = React.useState(todayLocal());
  const [payFromKey, setPayFromKey] = React.useState(null);   // C674
  const payFromOpts = usePayFromOptions();
  const srcFileRef = React.useRef(null);
  const srcCameraRef = React.useRef(null);   // C750 — the phone camera

  React.useEffect(() => { setRecodeOpen(false); setPayOpen(false); setSweepOffer(null); }, [invoiceId]);

  const sel = invoices.find(i => i.id === invoiceId) || null;
  if (!sel) return null;
  // Settlement-aware GL truth for money direction + open-ness (same source as the Books list):
  // a bank-matched collection is money IN and has no "Mark Paid" action, no matter what the
  // stale `type` flag says.
  const apCode = getAccountByRole?.("accounts_payable")?.code;
  const arCode = getAccountByRole?.("accounts_receivable")?.code;
  const cls = classifyTxn(sel, { apCode, arCode, settled: settledBases(invoices) });   // C528
  const party = readableDates(displayParty(sel, invoices));   // C752 — dates as dates (the list already did, C707); C539 — a settlement's own `vendor` is the word "Payment"
  const settle = settlementKind(sel);

  const close = () => { setRecodeOpen(false); setPayOpen(false); onClose(); };

  const findSourceDoc = (inv) => sourceDocFor(inv, docLibrary);   // C750 — the same rule the list's paperclip uses
  const handleSourceUpload = async (file, inv) => {
    if (!file || !inv) return;
    // ★ C750 — the same treatment as a photo dropped on Home (C736): a big phone photo or an iPhone
    // HEIC is redrawn as a readable JPEG BEFORE the guard, so it is neither too big nor turned away.
    file = await shrinkImageFile(file);
    const v = validateUpload(file, "document");   // size + type guard (CR-34)
    if (!v.ok) { showNotification(/\.(heic|heif)$/i.test(file?.name || "") ? HEIC_UNREADABLE_COPY : v.error, "error"); return; }
    setSrcUploading(true);
    try {
      const base64 = await fileToBase64(file);
      const storedId = await storeDocument(file.name, base64, file.type, (glIsRevenue(inv.gl_code) ? "invoice" : "receipt"), inv.db_entry_id || inv.id, ["source"], null, file);   // C534 — a document type, not the row's P&L side
      // ★ GATED ON THE RECORD, NOT THE CLICK (C194's family). `storeDocument` hands back an
      // in-session float when the persist fails — or, since O136, when the file was already
      // in the library and the link to THIS transaction did not land. Both already raised
      // their own error toast; a "✓" on top of it would be the contradiction.
      if (isDurableDocId(storedId)) showNotification(RECEIPT_ADD_COPY.saved);
    } catch (e) { console.error(e); showNotification("Couldn't attach document.", "error"); }
    setSrcUploading(false);
  };
  const doRecode = async (inv, code) => {
    const acct = (CHART_OF_ACCOUNTS || []).find(a => a.code === code);
    if (!acct) return;
    const before = { gl_code: inv.gl_code, gl_name: inv.gl_name };
    setInvoices(prev => prev.map(i => i.id === inv.id ? { ...i, gl_code: acct.code, gl_name: acct.name } : i));
    setRecodeOpen(false);
    // Verify the DB write committed before treating it as done — on failure, revert the
    // optimistic change and tell the user (no silent false success).
    const ok = persistRecode ? await persistRecode([{ ...inv, gl_code: acct.code }], acct.code, acct.name) : false;
    if (ok) {
      logAudit && logAudit("recode", `Recoded ${inv.vendor} → ${acct.name}`, { gl_code: inv.gl_code }, { gl_code: acct.code, gl_name: acct.name });
      showNotification && showNotification(`Changed to ${acct.name} ✓`);
      // O105 (C339) — offer the same change to this supplier's other entries on the account
      // just left, in months nobody has signed. Signed months are counted, never moved.
      const plan = planRecodeSweep({ rows: invoices, subject: inv, fromCode: before.gl_code, toCode: acct.code, toName: acct.name,
        isSigned: (r) => !!signedPeriodForDate(r.date, signoffs, { source: r.source }) });
      setSweepOffer(plan.sentence ? { ...plan, acct } : null);
    } else {
      setInvoices(prev => prev.map(i => i.id === inv.id ? { ...i, ...before } : i));
      showNotification && showNotification("Couldn't save that change — please try again.", "error");
    }
  };
  // ── O123/O124 — IS THIS ENTRY ALREADY REVERSED? ──────────────────────────────
  // A correction is a SEPARATE offsetting entry carrying `import_metadata.reverses`; the
  // original correctly stays live (§12 #14). What was missing is that nothing SAID so, so
  // it looked identical to a live entry and the control stayed enabled — three corrections
  // against one invoice, because the only feedback was that nothing changed.
  const reversedInfo = reversalFor(reversalIndex(invoices), sel);

  // ── O130 — ONE CONTROL. The system picks the mechanism; the user picks the intent. ──
  // Was Void AND Delete side by side, asking the owner to know that one erases a draft and
  // the other posts a dated correction. `removalPlanFor` decides from the only input that
  // matters (is the month signed off) and hands back the sentence that matches the
  // decision, so the confirmation can never promise one outcome and perform the other.
  const doRemove = (inv) => {
    const plan = removalPlanFor ? removalPlanFor(inv) : null;
    setDeleteConfirm({
      label: plan?.confirm || `Remove the entry for ${inv.vendor || "this transaction"}?`,
      onConfirm: () => { removeEntry && removeEntry(inv); onClose(); },
    });
  };

  return createPortal((
    <>
      <div onClick={close} style={{ position: "fixed", inset: 0, zIndex: 10001, background: "rgba(17,24,39,0.35)", display: "flex", justifyContent: "flex-end" }}>
        <style>{`@keyframes txnPanelIn{from{transform:translateX(100%)}to{transform:translateX(0)}}`}</style>
        <div onClick={e => e.stopPropagation()} style={{ width: 880, maxWidth: "94vw", height: "100%", background: "var(--sc-surface)", borderLeft: "1px solid var(--sc-border)", boxShadow: "-20px 0 60px rgba(16,24,40,0.18)", display: "flex", flexDirection: "column", animation: "txnPanelIn .25s cubic-bezier(.22,1,.36,1)" }}>
          <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--sc-surface-2)", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
              <VendorAvatar vendor={(contacts || []).find((c) => c && String(c.name || "").trim().toLowerCase() === String(party || "").trim().toLowerCase()) || { name: party }} size={42} radius={11} fontSize={15} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{party || "—"}</div>
                <div style={{ fontSize: 12, color: "var(--sc-text-2)" }}>{fmtDate(sel.date)}</div>
                {/* ★★ THE READER THE "KEPT ON FILE" PROMISE NEVER HAD. When an entry is dated
                    into a month the accountant has signed off, one of the three choices is
                    "record it in the current month instead", and the confirmation says the
                    original date is kept on file. It was written to a field the write path
                    dropped, and NOTHING displayed it even in principle — so the promise had
                    no reader as well as no writer (§9). This is the reader; the stamp in
                    `persistJournalEntry` is the writer. */}
                {sel.import_metadata?.original_date && (
                  <div style={{ fontSize: 11, color: "var(--sc-text-mut)", marginTop: 2 }}>
                    Originally dated {fmtDate(sel.import_metadata.original_date)}
                    {sel.import_metadata.rebooked_from_signed_period
                      ? " — moved here because that month was already signed off"
                      : ""}
                  </div>
                )}
              </div>
            </div>
            <button onClick={close} style={{ background: "none", border: "none", color: "var(--sc-text-2)", fontSize: 24, cursor: "pointer", lineHeight: 1 }}>×</button>
          </div>
          <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px" }}>
            <div style={{ fontSize: 30, fontWeight: 700, fontFamily: "'DM Mono',monospace", color: cls.inflow ? "var(--sc-success)" : "var(--sc-error)", marginBottom: 6 }}>{cls.inflow ? "+" : "-"}{fmtM(entryTotalOf(sel, invoices))}</div>{/* C503 — the entry's total, not one line's share */}
            <div style={{ marginBottom: 18, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              {txnStatusBadge(sel)}
              {/* O124 — name the pixel. The effect of a void must be visible on the thing
                  that was voided, or the action reads as having done nothing. */}
              {reversedInfo && <span style={badge("neutral")}>Removed{reversedInfo.date ? ` · ${fmtDate(reversedInfo.date)}` : ""}</span>}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 28, alignItems: "start" }}>
              <div>
                {[
                  ["Description", readableDates(sel.description) || "—"],   // C752
                  ["Category", `${ownerAccountName(sel.gl_name) || sel.gl_code || "—"}${entryLineCount(sel, invoices) > 1 ? ` · ${entryLineCount(sel, invoices)} lines (see Full entry)` : ""}`],
                  ["Paid from / into", sel.secondary_gl_code ? (ownerAccountName(sel.secondary_gl_name) || sel.secondary_gl_code) : "—"],   // C580; C646 plain names
                  ["Type", sel.source === "opening_balance" ? "Starting balance" : settle === "ar_collection" ? "Collection (money in)" : settle === "ap_payment" ? "Payment (money out)" : isRevenue(sel) ? "Income" : "Spending"],   // C647 — the Money page's own words
                  // C752 — only where we actually guessed: a starting balance was typed in, not read.
                  sel.source === "opening_balance" ? null : ["How sure we were", sel.confidence != null ? `${sel.confidence}%` : "—"],
                  // C646 — no "— · Feb 2": only the parts that were recorded.
                  sel.payment_status === "paid" ? ["Payment", [sel.payment_method_used ? methodLabel(sel.payment_method_used) : null, sel.paid_at ? fmtDate(sel.paid_at) : null, sel.payment_reference || null].filter(Boolean).join(" · ") || "Paid"] : null,
                  (sel.payment_status === "paid" || sel.payment_status === "collected") ? ["How paid", (sel.auto_matched || sel.payment_method_used === "bank_transfer") ? `Auto-matched from bank statement${sel.matched_bank_date ? ` (${fmtDate(sel.matched_bank_date)})` : ""}` : "Manually marked paid"] : null,
                ].filter(Boolean).map(([k, v]) => (
                  <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 14, padding: "11px 0", borderBottom: "1px solid var(--sc-surface-2)", fontSize: 13 }}>
                    <span style={{ color: "var(--sc-text-2)", flexShrink: 0 }}>{k}</span>
                    <span style={{ color: "var(--sc-text)", textAlign: "right", wordBreak: "break-word" }}>{v}</span>
                  </div>
                ))}
                {displayReasoning(sel) && (
                  <div style={{ marginTop: 16, background: "var(--sc-gold-soft)", borderLeft: "3px solid var(--sc-gold)", borderRadius: "0 10px 10px 0", padding: "14px 16px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--sc-gold)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" /></svg>
                      <div style={{ fontSize: 11, letterSpacing: 1.5, color: "var(--sc-gold)", fontWeight: 600 }}>WHY IT WAS BOOKED THIS WAY</div>
                    </div>
                    <div style={{ fontSize: 13, color: "var(--sc-text-2)", lineHeight: 1.6 }}>{displayReasoning(sel)}</div>
                  </div>
                )}
                {/* Matched settlement ↔ original linkage (both directions, clickable). */}
                {(() => {
                  const orig = clearedOriginal(sel, invoices);
                  const settledBy = clearingSettlement(sel, invoices);
                  const link = orig || settledBy;
                  if (!link) return null;
                  const text = orig
                    ? `Cleared the ${orig.vendor} ${orig.docNoun} (${fmtM(orig.amount)})`
                    : `Settled by ${settledBy.actionNoun}${settledBy.date ? ` on ${fmtDate(settledBy.date)}` : ""} (${fmtM(settledBy.amount)})`;
                  return (
                    <div style={{ marginTop: 12, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border)", borderRadius: 10, padding: "12px 14px" }}>
                      <div style={{ fontSize: 10, letterSpacing: 1, color: "var(--sc-text-2)", fontWeight: 600, marginBottom: 7, display: "flex", alignItems: "center", gap: 6 }}><span style={{ color: "var(--sc-gold)" }}>↔</span> LINKED PAYMENT</div>
                      <div style={{ fontSize: 13, color: "var(--sc-text)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                        <span style={{ wordBreak: "break-word" }}>{text}</span>
                        {onNavigate && <button onClick={() => onNavigate(link.id)} style={{ flexShrink: 0, padding: "5px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: "var(--sc-gold)", border: "none", color: "var(--sc-on-accent)", cursor: "pointer" }}>View →</button>}
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div>
                {(() => {
                  const srcDoc = findSourceDoc(sel);
                  // C750 — a starting balance or a payment has no receipt of its own: no empty box asking for one.
                  if (!srcDoc && !canHaveReceipt(sel, { settle })) return null;
                  return (
                    <div data-src-section style={{ marginTop: 16 }}>
                      <div style={{ fontSize: 10, letterSpacing: 1, color: "var(--sc-gold)", marginBottom: 8, fontWeight: 600 }}>{receiptHeading(glIsRevenue(sel.gl_code))}</div>
                      {srcDoc ? (
                        <SourceDocPreview doc={srcDoc} onExpand={() => setSrcDocPreview(srcDoc)} />
                      ) : (
                        <div data-src-missing style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, background: "var(--sc-bg)", border: "1px dashed var(--sc-border-2)", borderRadius: 10, padding: "12px 14px" }}>
                          <div style={{ fontSize: 12, color: "var(--sc-text-mut)" }}>{RECEIPT_ADD_COPY.none}</div>
                          {isViewer ? null : (
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                              {/* ★ C750 — on a phone, the camera opens straight away (the Home button's behaviour, C736) */}
                              <button data-src-camera className="sc-phone-only" onClick={() => srcCameraRef.current?.click()} disabled={srcUploading} style={{ flexShrink: 0, padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: srcUploading ? "var(--sc-border)" : "var(--sc-gold)", border: "none", color: srcUploading ? "var(--sc-text-mut)" : "var(--sc-on-accent)", cursor: srcUploading ? "default" : "pointer", whiteSpace: "nowrap" }}>{srcUploading ? RECEIPT_ADD_COPY.busy : <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Icon name="camera" size={14} />{RECEIPT_ADD_COPY.camera}</span>}</button>
                              <button data-src-file onClick={() => srcFileRef.current?.click()} disabled={srcUploading} style={{ flexShrink: 0, padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: srcUploading ? "var(--sc-border)" : "var(--sc-gold)", border: "none", color: srcUploading ? "var(--sc-text-mut)" : "var(--sc-on-accent)", cursor: srcUploading ? "default" : "pointer", whiteSpace: "nowrap" }}>{srcUploading ? RECEIPT_ADD_COPY.busy : RECEIPT_ADD_COPY.file}</button>
                            </div>
                          )}
                          <input ref={srcFileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; handleSourceUpload(f, sel); }} />
                          <input ref={srcCameraRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; handleSourceUpload(f, sel); }} />
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Recode is a data change — hidden for member-role users (Item 20). */}
            {!isViewer && (
            <div style={{ marginTop: 18 }}>
              {sweepOffer && (
                <div data-recode-sweep style={{ marginBottom: 12, padding: "12px 14px", borderRadius: 10, background: "var(--sc-gold-soft)", border: "1px solid var(--sc-gold-soft)" }}>
                  <div style={{ fontSize: 12.5, color: "var(--sc-text)", marginBottom: sweepOffer.eligible.length ? 10 : 0 }}>{sweepOffer.sentence}</div>
                  {sweepOffer.eligible.length > 0 && (
                    <div style={{ display: "flex", gap: 8 }}>
                      <button onClick={runSweep} disabled={sweepBusy} style={{ padding: "7px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, border: "none", background: sweepBusy ? "var(--sc-border)" : "var(--sc-accent)", color: sweepBusy ? "var(--sc-text-mut)" : "var(--sc-on-accent)", cursor: sweepBusy ? "default" : "pointer" }}>
                        {sweepBusy ? "Changing…" : `Yes, change ${sweepOffer.eligible.length === 1 ? "it" : "them"}`}
                      </button>
                      <button onClick={() => setSweepOffer(null)} disabled={sweepBusy} style={{ padding: "7px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: "none", border: "1px solid var(--sc-border-2)", color: "var(--sc-text-2)", cursor: "pointer" }}>No, just this one</button>
                    </div>
                  )}
                </div>
              )}
              {/* C465 — a payment, a collection or an opening balance has no "category" to change:
                  its lines are A/P-or-A/R and cash (or equity), and moving one would break the
                  link to the bill it settles and teach the supplier the wrong account. The
                  control is not offered on those rows (O124: not refused on click — absent). */}
              {(settle || sel.source === "opening_balance" || isCancelledOrCancelling(sel)) ? (
                <div data-no-recode style={{ fontSize: 12, color: "var(--sc-text-mut)" }}>{settle ? "A payment has no category of its own — change the category on the bill or invoice it settles." : sel.source === "opening_balance" ? <>{"This is where your books start. It's changed on the "}<button data-open-starting-balances onClick={() => setView("opening-balances")} style={{ background: "none", border: "none", padding: 0, color: "var(--sc-gold)", fontSize: 12, fontWeight: 600, cursor: "pointer", textDecoration: "underline" }}>Starting balances</button>{" screen, not here."}</> : "This entry was corrected, so its category stays as it was. If the purchase should still be in your books, record it again with the right category."}</div>
              ) : recodeOpen ? (
                <div>
                {/* ── O129 — EQUIPMENT WITH NO SCHEDULE ────────────────────────────
                    Offered only on a DEBIT to a fixed-asset account: a credit is a disposal
                    or a correction, and scheduling depreciation against one would be
                    depreciating a removal. Anywhere else this would be a control that exists
                    to be declined, which is how a screen teaches you to ignore it. */}
                {(isOwner || isAdmin) && isDepreciableEntry(sel, [getAccountByRole?.("fixed_assets")?.code].filter(Boolean)) && (
                  <div style={{ marginTop: 14, padding: "12px 14px", borderRadius: 10, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border)" }}>
                    <div style={{ fontSize: 12.5, color: "var(--sc-text-2)", marginBottom: depOpen ? 10 : 8 }}>{repairOfferCopy(sel)}</div>
                    {!depOpen ? (
                      <button onClick={() => setDepOpen(true)} style={{ padding: "7px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", color: "var(--sc-text)", cursor: "pointer" }}>
                        Spread the cost over time
                      </button>
                    ) : (
                      <div>
                        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
                          <div>
                            <div style={{ fontSize: 11, color: "var(--sc-text-mut)", marginBottom: 4 }}>Years you'll use it</div>
                            <input value={depYears} onChange={(e) => setDepYears(e.target.value)} inputMode="decimal"
                              style={{ width: 90, background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 9px", fontSize: 12, color: "var(--sc-text)", outline: "none" }} />
                          </div>
                          <div>
                            <div style={{ fontSize: 11, color: "var(--sc-text-mut)", marginBottom: 4 }}>Worth at the end</div>
                            <input value={depSalvage} onChange={(e) => setDepSalvage(e.target.value)} inputMode="decimal"
                              style={{ width: 110, background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 9px", fontSize: 12, color: "var(--sc-text)", outline: "none" }} />
                          </div>
                        </div>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 10 }}>
                          <button onClick={() => setDepOpen(false)} style={{ padding: "7px 12px", borderRadius: 8, fontSize: 12, background: "transparent", border: "1px solid var(--sc-border-2)", color: "var(--sc-text-2)", cursor: "pointer" }}>Cancel</button>
                          <button disabled={depBusy} onClick={async () => {
                            const v = validateRepair({ lifeYears: depYears, salvage: depSalvage, cost: sel.amount, inServiceDate: sel.date });
                            if (!v.ok) { showNotification(v.message, "error"); return; }
                            setDepBusy(true);
                            const r = await (attachDepreciationToExistingAsset
                              ? attachDepreciationToExistingAsset({ journalEntryId: sel.db_entry_id, usefulLifeMonths: v.usefulLifeMonths, salvageValue: v.salvageValue, inServiceDate: sel.date })
                              : { ok: false, error: "unavailable" });
                            setDepBusy(false);
                            // The tool reports its own outcome, including "already linked" —
                            // so this cannot claim a schedule it did not create (§9).
                            if (r && r.ok) { setDepOpen(false); showNotification("Done — the cost will be written down a little each month from here."); }
                            else if (r && !r.skipped) showNotification(`Couldn't set that up — nothing was changed. ${plainWriteError(r?.error, "Please try again.")}`, "error");
                          }} style={{ padding: "7px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600, border: "none", background: depBusy ? "var(--sc-border)" : "var(--sc-accent)", color: depBusy ? "var(--sc-text-mut)" : "var(--sc-on-accent)", cursor: depBusy ? "not-allowed" : "pointer" }}>
                            {depBusy ? "Setting up…" : "Set it up"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                  <div style={{ fontSize: 11, color: "var(--sc-text-2)", marginBottom: 6, letterSpacing: 0.5 }}>CHANGE CATEGORY</div>
                  <select defaultValue={sel.gl_code} onChange={e => doRecode(sel, e.target.value)} style={{ width: "100%", background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 9, padding: "10px 12px", fontSize: 13, color: "var(--sc-text)", outline: "none" }}>
                    {(BOOKABLE_ACCOUNTS || []).filter(a => a.code >= "4000").map(a => <option key={a.code} value={a.code}>{categoryLabel(a.code, a.name, { withCode: false, sep: " — " })}</option>)}
                  </select>
                  <button onClick={() => setRecodeOpen(false)} style={{ marginTop: 8, background: "none", border: "none", color: "var(--sc-text-2)", fontSize: 12, cursor: "pointer", padding: 0 }}>Cancel</button>
                </div>
              ) : (
                <button onClick={() => setRecodeOpen(true)} style={{ fontSize: 12, color: "var(--sc-gold)", background: "var(--sc-gold-soft)", border: "1px solid var(--sc-gold-soft)", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontWeight: 600 }}>Change category</button>
              )}
            </div>
            )}
          </div>

          {/* Actions footer */}
          <div style={{ padding: "16px 24px", borderTop: "1px solid var(--sc-surface-2)", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            {dispOpen ? (
              <>
                <span style={{ fontSize: 12, color: "var(--sc-text-2)" }}>Sold or got rid of {sel.vendor || "this"} on</span>
                <input data-dispose-date type="date" value={dispDate} onChange={e => setDispDate(e.target.value)} style={{ background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "8px 10px", fontSize: 12, color: "var(--sc-text)" }} />
                <input data-dispose-amount inputMode="decimal" aria-label="Amount received" placeholder="Received $0 if scrapped" value={dispAmt} onChange={e => setDispAmt(e.target.value)} style={{ width: 150, background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "8px 10px", fontSize: 12, color: "var(--sc-text)" }} />
                {Number(String(dispAmt).replace(/[$,\s]/g, "")) > 0 && <ReceivedIntoSelect value={dispInto} onChange={setDispInto} style={{ background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "8px 10px", fontSize: 12, color: "var(--sc-text)" }} />}
                <button onClick={async () => {
                  const amt = Number(String(dispAmt).replace(/[$,\s]/g, "") || 0);
                  if (!(amt >= 0) || Number.isNaN(amt)) { showNotification("Enter what you received for it, or leave it blank if it was scrapped.", "error"); return; }
                  const into = payFromByKey(recvOpts, dispInto);
                  const r = await disposeAsset(sel, { date: dispDate, proceeds: amt, ...(into ? { intoCode: into.code, intoName: into.name } : {}) });
                  if (r?.ok) { setDispOpen(false); setDispAmt(""); }
                }} style={{ padding: "9px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600, background: "var(--sc-success)", border: "none", color: "var(--sc-on-accent)", cursor: "pointer" }}>Record it</button>
                <button onClick={() => setDispOpen(false)} style={{ padding: "9px 12px", borderRadius: 8, fontSize: 13, background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", color: "var(--sc-text-2)", cursor: "pointer" }}>Cancel</button>
              </>
            ) : payOpen ? (
              <>
                <span style={{ fontSize: 12, color: "var(--sc-text-2)" }}>Pay {sel.vendor} · {fmtM(sel.amount)}:</span>
                <input type="date" value={payDate} onChange={e => setPayDate(e.target.value)} style={{ background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "8px 10px", fontSize: 12, color: "var(--sc-text)", outline: "none" }} />
                <select value={payMethod} onChange={e => setPayMethod(e.target.value)} style={{ background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "8px 10px", fontSize: 12, color: "var(--sc-text)", outline: "none" }}>
                  {METHOD_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <PayFromSelect value={payFromKey} onChange={setPayFromKey} style={{ background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "8px 10px", color: "var(--sc-text)", fontSize: 13 }} />
                <button onClick={() => { markPaid(sel.id, payMethod, { date: payDate, payFrom: payFromByKey(payFromOpts, payFromKey) }); setPayOpen(false); }} style={{ padding: "9px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600, background: "var(--sc-success)", border: "none", color: "var(--sc-on-accent)", cursor: "pointer" }}>Confirm</button>
                <button onClick={() => setPayOpen(false)} style={{ padding: "9px 12px", borderRadius: 8, fontSize: 13, background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", color: "var(--sc-text-2)", cursor: "pointer" }}>Cancel</button>
              </>
            ) : (
              <>
                {!isViewer && disposeAsset && !reversedInfo && sel.source !== "opening_balance" && String(sel.gl_code) === String(getAccountByRole?.("fixed_assets")?.code) && (
                  <button data-dispose-open onClick={() => setDispOpen(true)} style={{ padding: "11px 16px", borderRadius: 10, fontSize: 13, background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", color: "var(--sc-text)", cursor: "pointer" }}>Sold or got rid of it</button>
                )}
                {!isViewer && cls.settleAction === "pay" && (   // C710 — a view-only teammate isn't offered what the database refuses
                  <button onClick={() => setPayOpen(true)} style={{ flex: 1, padding: "11px", borderRadius: 10, fontSize: 13, fontWeight: 600, background: "var(--sc-success)", border: "none", color: "var(--sc-on-accent)", cursor: "pointer" }}>Mark as Paid</button>
                )}
                <button onClick={() => { setReturnTo && setReturnTo(returnContext || null); setSelectedInvoice(sel); setView("detail"); }} style={{ flex: 1, padding: "11px", borderRadius: 10, fontSize: 13, fontWeight: 600, background: "var(--sc-gold)", border: "none", color: "var(--sc-on-accent)", cursor: "pointer" }}>Full entry →</button>
                {!isViewer && (
                  // ★ DISABLED, NOT REFUSED-ON-CLICK, once a correction already exists.
                  // Refusing on click is strictly worse than not offering: it teaches that
                  // clicking is how you find out (O124/O126).
                  sel.source === "opening_balance"
                    // C467 — not offered, not refused on click (O124): the starting-balances screen owns this entry. C837 — a button to it, not a sentence naming a screen nobody could find.
                    ? <button data-no-remove onClick={() => setView("opening-balances")} style={{ padding: "11px 16px", borderRadius: 10, fontSize: 13, background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", color: "var(--sc-text)", cursor: "pointer" }}>Change starting balances →</button>
                    : reversedInfo
                    ? <button disabled title={`Already removed${reversedInfo.date ? ` on ${fmtDate(reversedInfo.date)}` : ""}`} style={{ padding: "11px 16px", borderRadius: 10, fontSize: 13, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border)", color: "var(--sc-text-2)", cursor: "not-allowed" }}>Already removed</button>
                    : <button onClick={() => doRemove(sel)} style={{ padding: "11px 16px", borderRadius: 10, fontSize: 13, background: "var(--sc-surface)", border: "1px solid var(--sc-error-soft)", color: "var(--sc-error)", cursor: "pointer" }}>Delete</button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      {srcDocPreview && <DocumentPreviewModal doc={srcDocPreview} onClose={() => setSrcDocPreview(null)} />}
    </>
  ), document.body);
}
