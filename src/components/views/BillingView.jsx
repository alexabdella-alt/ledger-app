import React from "react";
import { useERP } from "../ERPContext";
import Icon from "../Icon";
import { fmtDate } from "../../lib/format";
import { PLANS, PLANS_EXCLUDE, QUOTE_CONTACT_EMAIL, sizeLimitCopy, billingState, billingHeadline, billingSub } from "../../lib/billing";
import { referralLink, REFERRAL_COPY } from "../../lib/referral";

// ★ C805 — "Give a month, get a month": the company's share link (copy / the phone's share sheet) and what it has earned.
export function ReferralCard({ referral }) {
  const [copied, setCopied] = React.useState(false);
  if (!referral) return null;
  const link = referralLink(referral.code);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked: the link is on screen to select */ } };
  const share = async () => { try { await navigator.share({ title: "Shadow", text: REFERRAL_COPY.shareText, url: link }); } catch { /* dismissed */ } };
  const btn = { padding: "9px 14px", borderRadius: 9, fontSize: 13, fontWeight: 600, border: "none", background: "var(--sc-gold)", color: "var(--sc-on-accent)", cursor: "pointer", whiteSpace: "nowrap" };
  return (
    <div data-referral-card style={{ background: "var(--sc-surface)", border: "1px solid var(--sc-gold)", borderRadius: 14, padding: "18px 20px", marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Icon name="gift" size={18} style={{ color: "var(--sc-gold)" }} />
        <div style={{ fontSize: 16, fontWeight: 600, color: "var(--sc-text)" }}>{REFERRAL_COPY.title}</div>
      </div>
      <div style={{ fontSize: 13, color: "var(--sc-text-2)", marginTop: 6, lineHeight: 1.55 }}>{REFERRAL_COPY.sub}</div>
      {link ? (
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <input data-referral-link readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Your share link"
            style={{ flex: "1 1 220px", minWidth: 0, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 9, padding: "9px 12px", fontSize: 13, color: "var(--sc-text)", fontFamily: "'DM Mono', monospace", outline: "none" }} />
          <button data-referral-copy onClick={copy} style={btn}>{copied ? REFERRAL_COPY.copied : REFERRAL_COPY.copy}</button>
          {canShare && <button data-referral-share onClick={share} style={{ ...btn, background: "transparent", border: "1px solid var(--sc-border-2)", color: "var(--sc-text)" }}>{REFERRAL_COPY.share}</button>}
        </div>
      ) : <div style={{ fontSize: 13, color: "var(--sc-text-2)", marginTop: 10 }}>{REFERRAL_COPY.notReady}</div>}
      <div data-referral-stats style={{ fontSize: 13, color: "var(--sc-text)", marginTop: 12 }}>{REFERRAL_COPY.stats(referral)}</div>
      <div style={{ fontSize: 12, color: "var(--sc-text-mut)", marginTop: 6, lineHeight: 1.5 }}>{REFERRAL_COPY.rules}</div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// C771 — SETTINGS → PLAN & BILLING. Where the company stands (trial / plan / payment problem), the
// plans, and two doors to Stripe's own hosted pages: Checkout to subscribe, the Billing Portal to
// change card, switch plan, cancel or download invoices. No card details ever touch this app.
// Only the owner or an admin can change billing; everyone else sees the status.
// ═════════════════════════════════════════════════════════════════════════════
export default function BillingView() {
  const { subscription, startCheckout, openBillingPortal, isOwner, isAdmin, referral } = useERP();
  const [busy, setBusy] = React.useState(null);
  const st = billingState(subscription);
  const canChange = !!(isOwner || isAdmin);
  const paying = st.kind === "active" || st.kind === "past_due";
  const go = async (key, fn) => { if (!fn) return; setBusy(key); try { await fn(); } finally { setBusy(null); } };
  const card = { background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 14, padding: "18px 20px", marginBottom: 16 };
  const primary = { padding: "9px 16px", borderRadius: 9, fontSize: 13, fontWeight: 600, border: "none", background: "var(--sc-gold)", color: "var(--sc-on-accent)", cursor: "pointer" };
  const secondary = { padding: "9px 16px", borderRadius: 9, fontSize: 13, fontWeight: 600, background: "transparent", border: "1px solid var(--sc-border-2)", color: "var(--sc-text)", cursor: "pointer" };

  return (
    <div style={{ maxWidth: 720 }}>
      <div style={{ marginBottom: 22 }}>
        <h1 style={{ fontSize: 28, fontWeight: 600, margin: 0, letterSpacing: -0.5 }}>Plan &amp; billing</h1>
        <div style={{ fontSize: 13, color: "var(--sc-text-2)", marginTop: 6 }}>Your plan, and where to change your card or download invoices. Payments are handled securely by Stripe.</div>
      </div>

      <div data-billing-status={st.kind} style={card}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Icon name={st.kind === "past_due" || st.kind === "expired" ? "alert" : "card"} size={18} style={{ color: st.kind === "past_due" || st.kind === "expired" ? "var(--sc-warning)" : "var(--sc-text-2)" }} />
          <div style={{ fontSize: 16, fontWeight: 600, color: "var(--sc-text)" }}>{billingHeadline(st)}</div>
        </div>
        <div style={{ fontSize: 13, color: "var(--sc-text-2)", marginTop: 6, lineHeight: 1.55 }}>{billingSub(st)}</div>
        {st.kind === "active" && st.renews && <div style={{ fontSize: 12.5, color: "var(--sc-text-2)", marginTop: 6 }}>Renews {fmtDate(st.renews)}.</div>}
        {paying && canChange && (
          <button data-billing-portal onClick={() => go("portal", openBillingPortal)} disabled={busy === "portal"} style={{ ...secondary, marginTop: 14 }}>
            {busy === "portal" ? "Opening…" : "Manage billing →"}
          </button>
        )}
      </div>

      <ReferralCard referral={referral && referral.code !== undefined ? referral : null} />

      {!paying && (
        <div data-billing-plans style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
          {PLANS.map((p) => (
            <div key={p.id} data-billing-plan={p.id} style={{ ...card, marginBottom: 0, display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: "var(--sc-text)" }}>{p.name}</div>
              {p.price != null && <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6, fontFamily: "'DM Mono', monospace" }}>${p.price}<span style={{ fontSize: 13, color: "var(--sc-text-2)", fontWeight: 500 }}> / month</span></div>}
              <div style={{ fontSize: 13, color: "var(--sc-text-2)", marginTop: 8, lineHeight: 1.55 }}>{p.blurb}</div>
              <ul data-billing-includes style={{ listStyle: "none", padding: 0, margin: "12px 0 0", flex: 1 }}>
                {(p.includes || []).map((x) => (
                  <li key={x} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, color: "var(--sc-text)", lineHeight: 1.5, padding: "3px 0" }}>
                    <Icon name="check" size={15} style={{ color: "var(--sc-success)", marginTop: 2 }} /><span>{x}</span>
                  </li>
                ))}
              </ul>
              {canChange
                ? <button data-billing-choose={p.id} onClick={() => go(p.id, () => startCheckout(p.id))} disabled={!!busy} style={{ ...primary, marginTop: 14, alignSelf: "flex-start" }}>{busy === p.id ? "Opening…" : `Choose ${p.name}`}</button>
                : null}
            </div>
          ))}
        </div>
      )}
      {!paying && (
        <div data-billing-terms style={{ fontSize: 12.5, color: "var(--sc-text-2)", marginTop: 14, lineHeight: 1.6 }}>
          <div>{QUOTE_CONTACT_EMAIL ? <>{sizeLimitCopy().replace(" Contact us for a quote.", " ")}<a href={`mailto:${QUOTE_CONTACT_EMAIL}?subject=${encodeURIComponent("Quote for a larger business")}`} style={{ color: "var(--sc-text)", fontWeight: 600 }}>Contact us for a quote.</a></> : sizeLimitCopy()}</div>
          <div style={{ marginTop: 4 }}>{PLANS_EXCLUDE}</div>
        </div>
      )}
      {!canChange && <div data-billing-readonly style={{ fontSize: 12.5, color: "var(--sc-text-2)", marginTop: 14 }}>Only the owner or an admin can change the plan.</div>}
    </div>
  );
}
