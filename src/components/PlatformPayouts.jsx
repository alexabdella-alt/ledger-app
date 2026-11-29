import React from "react";
import { useERP } from "./ERPContext";
import { platformDeposits, readPayoutReport, payoutFees, PAYOUT_COPY } from "../lib/platformPayouts";
import VendorAvatar from "./VendorAvatar";

// ═════════════════════════════════════════════════════════════════════════════
// ★★ C804 — ON TAXES: MONEY FROM STRIPE, PAYPAL AND OTHER PLATFORMS (lib/platformPayouts.js). Each platform that
// paid the business this year (and last year, for the return being filed), what it deposited, and one box: what the
// platform says was made before its fees (its dashboard or 1099-K) — or its payout report, uploaded. Saving adds the
// fees as an expense and brings income up to match (one entry per platform per year; entering it again replaces it).
// Nothing for a view-only teammate or with no platform deposits.
// ═════════════════════════════════════════════════════════════════════════════
function PlatformRow({ p, year, record, readOnly }) {
  const [gross, setGross] = React.useState("");
  const [report, setReport] = React.useState(null);
  const [note, setNote] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [editing, setEditing] = React.useState(!p.existing);
  const save = async (args) => {
    const pre = payoutFees({ deposited: p.total, ...args });   // said before anything is written
    if (!pre.ok) { setNote(PAYOUT_COPY.why[pre.why] || PAYOUT_COPY.why.no_figure); return; }
    setBusy(true); setNote(null);
    let r = null;
    try { r = await record({ key: p.key, year, ...args }); } catch { r = null; }
    setBusy(false);
    if (!r || !r.ok) { setNote((r && PAYOUT_COPY.why[r.why]) || "That didn't save — nothing was changed. Please try again."); return; }
    setEditing(false); setGross(""); setReport(null);
  };
  const onFile = (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    const fr = new FileReader();
    fr.onload = () => { const r = readPayoutReport(String(fr.result || "")); if (!r.ok) { setReport(null); setNote(PAYOUT_COPY.why[r.why]); } else { setReport(r); setNote(null); } };
    fr.onerror = () => setNote(PAYOUT_COPY.why.empty);
    fr.readAsText(f);
  };
  const btn = { padding: "8px 14px", borderRadius: 9, fontSize: 13, fontWeight: 600, border: "none", background: busy ? "var(--sc-border)" : "var(--sc-gold)", color: busy ? "var(--sc-text-mut)" : "var(--sc-on-accent)", cursor: busy ? "default" : "pointer", whiteSpace: "nowrap" };
  return (
    <div data-payout-platform={p.key} style={{ padding: "14px 0", borderTop: "1px solid var(--sc-surface-2)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <VendorAvatar vendor={{ name: p.name }} size={28} radius={8} fontSize={12} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--sc-text)" }}>{p.name}</div>
          <div style={{ fontSize: 12, color: "var(--sc-text-2)" }}>{PAYOUT_COPY.deposited(p, year)}</div>
        </div>
      </div>
      {p.existing && <div data-payout-added style={{ fontSize: 12.5, color: "var(--sc-success)", marginTop: 8 }}>{PAYOUT_COPY.added(p)}{!editing && !readOnly && <button onClick={() => setEditing(true)} style={{ marginLeft: 8, background: "none", border: "none", padding: 0, fontSize: 12.5, fontWeight: 600, color: "var(--sc-gold)", cursor: "pointer" }}>{PAYOUT_COPY.update}</button>}</div>}
      {editing && !readOnly && (
        <div style={{ marginTop: 10 }}>
          <form onSubmit={(e) => { e.preventDefault(); save({ gross: parseFloat(String(gross).replace(/[$,]/g, "")) }); }} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <label style={{ fontSize: 12, color: "var(--sc-text-2)", flex: "1 1 200px" }}>{PAYOUT_COPY.ask(p.name)}
              <input data-payout-gross inputMode="decimal" value={gross} onChange={(e) => setGross(e.target.value)} placeholder={`More than ${Math.round(p.total).toLocaleString()}`}
                style={{ display: "block", width: "100%", marginTop: 4, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "8px 10px", fontSize: 13, color: "var(--sc-text)", outline: "none", boxSizing: "border-box" }} />
            </label>
            <button type="submit" data-payout-save disabled={busy || !gross.trim()} style={{ ...btn, alignSelf: "flex-end", opacity: gross.trim() ? 1 : 0.6 }}>{PAYOUT_COPY.save}</button>
          </form>
          <label style={{ display: "inline-block", marginTop: 8, fontSize: 12.5, color: "var(--sc-gold)", fontWeight: 600, cursor: "pointer" }}>
            {PAYOUT_COPY.upload}
            <input data-payout-file type="file" accept=".csv,text/csv" onChange={onFile} style={{ display: "none" }} />
          </label>
          {report && (
            <div data-payout-report style={{ marginTop: 8, fontSize: 12.5, color: "var(--sc-text)", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ flex: "1 1 240px" }}>{PAYOUT_COPY.fromReport(report, p.name)}</span>
              <button data-payout-save-report disabled={busy} onClick={() => save({ reportFees: report.fees })} style={btn}>{PAYOUT_COPY.save}</button>
            </div>
          )}
        </div>
      )}
      {note && <div data-payout-note style={{ fontSize: 12.5, color: "var(--sc-warning)", marginTop: 8 }}>{note}</div>}
    </div>
  );
}

export default function PlatformPayouts({ years = [new Date().getFullYear()] }) {
  const { invoices, recordPayoutFees, isViewer, trialLocked } = useERP();
  const sets = years.map((y) => ({ y, list: platformDeposits(invoices || [], y) })).filter((s) => s.list.length);
  if (!sets.length) return null;
  const readOnly = isViewer === true || trialLocked === true || typeof recordPayoutFees !== "function";
  return (
    <section data-platform-payouts style={{ background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 14, padding: "18px 20px", marginBottom: 16 }}>
      <div style={{ fontSize: 14, fontWeight: 600, color: "var(--sc-text)" }}>{PAYOUT_COPY.title}</div>
      <div style={{ fontSize: 12.5, color: "var(--sc-text-2)", marginTop: 4, lineHeight: 1.5 }}>{PAYOUT_COPY.sub}</div>
      {sets.map((s) => (
        <div key={s.y} data-payout-year={s.y}>
          {sets.length > 1 && <div style={{ fontSize: 12, fontWeight: 600, color: "var(--sc-text-mut)", marginTop: 14, letterSpacing: 0.3 }}>{s.y}</div>}
          {s.list.map((p) => <PlatformRow key={`${s.y}:${p.key}`} p={p} year={s.y} record={recordPayoutFees} readOnly={readOnly} />)}
        </div>
      ))}
    </section>
  );
}
