// ★★★ C826 — two-step sign-in: enrol an authenticator app (the platform-admin account, required) or type its code.
// Decisions and copy live in lib/mfa.js; this is the Supabase calls and the screen.
import React from "react";
import { supabase } from "../lib/supabase";
import { EclipseMark } from "./AuthScreen";
import { MFA_COPY, cleanCode, verifiedTotp, staleTotp, mfaErrorCopy } from "../lib/mfa.js";

const label = { fontSize: 11, color: "var(--sc-text-2)", marginBottom: 6, letterSpacing: 1, fontWeight: 500 };
const input = { width: "100%", boxSizing: "border-box", background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 11, padding: "12px 14px", color: "var(--sc-text)", fontSize: 22, letterSpacing: 6, textAlign: "center", outline: "none", marginBottom: 14, fontFamily: "'DM Mono', monospace" };
const note = { fontSize: 13, color: "var(--sc-text-2)", lineHeight: 1.55, marginBottom: 14 };

export default function MfaScreen({ onDone, onSignOut }) {
  const [factorId, setFactorId] = React.useState(null);
  const [qr, setQr] = React.useState(null);
  const [secret, setSecret] = React.useState(null);
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [ready, setReady] = React.useState(false);
  const startedRef = React.useRef(false);

  React.useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    (async () => {
      try {
        const { data: list, error: listErr } = await supabase.auth.mfa.listFactors();
        if (listErr) throw listErr;
        // An authenticator already set up → ask for its code; none yet → set one up. (This screen only opens when
        // `mfaStep` says it must: a non-admin without an authenticator never reaches it.)
        const verified = verifiedTotp(list);
        if (verified) {
          setFactorId(verified.id);
        } else {
          for (const f of staleTotp(list)) { try { await supabase.auth.mfa.unenroll({ factorId: f.id }); } catch { /* best effort */ } }
          const { data, error: enErr } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Shadow ${Date.now().toString(36)}`, issuer: "Shadow" });
          if (enErr) throw enErr;
          setFactorId(data.id);
          setQr(data.totp && data.totp.qr_code);
          setSecret(data.totp && data.totp.secret);
        }
        setReady(true);
      } catch (e) {
        console.warn("[mfa] start failed:", e?.message || e);
        setError(mfaErrorCopy(e?.message));
      }
    })();
  }, []);

  const submit = async () => {
    setError(null);
    const c = cleanCode(code);
    if (!c) { setError(MFA_COPY.needSix); return; }
    if (!factorId) { setError(MFA_COPY.startFailed); return; }
    setBusy(true);
    try {
      const { error: vErr } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: c });
      if (vErr) throw vErr;
      onDone();
    } catch (e) {
      console.warn("[mfa] verify failed:", e?.message || e);
      setError(mfaErrorCopy(e?.message));
      setCode("");
    }
    setBusy(false);
  };

  const enrolling = !!qr;
  return (
    <div data-mfa-screen={enrolling ? "enroll" : "challenge"} style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "32px 16px", background: "var(--sc-bg)", fontFamily: "'DM Sans', system-ui, sans-serif", color: "var(--sc-text)" }}>
      <div className="sc-scale" style={{ width: "100%", maxWidth: 400, background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 16, padding: "32px 28px", boxShadow: "0 12px 40px rgba(16,24,40,0.08)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
          <EclipseMark size={36} />
          <div className="sc-wordmark" style={{ fontSize: 16, fontWeight: 700, letterSpacing: 2, fontFamily: "'Space Grotesk','DM Sans',sans-serif" }}>SHADOW CFO</div>
        </div>
        <h2 style={{ fontSize: 22, fontWeight: 700, margin: "0 0 6px", letterSpacing: -0.5, fontFamily: "'Space Grotesk','DM Sans',sans-serif" }}>{enrolling ? MFA_COPY.enrollTitle : MFA_COPY.challengeTitle}</h2>
        <div style={note}>{enrolling ? MFA_COPY.enrollWhy : MFA_COPY.challengeWhy}</div>

        {error && <div style={{ background: "var(--sc-error-soft)", border: "1px solid var(--sc-error-soft)", borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "var(--sc-error)", marginBottom: 14 }}>{error}</div>}

        {enrolling && (
          <>
            <div style={note}>{MFA_COPY.enrollStep1}</div>
            <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
              <img src={qr} alt="QR code to add Shadow to your authenticator app" width={180} height={180} style={{ background: "#fff", borderRadius: 10, padding: 8 }} />
            </div>
            {secret && <div style={{ ...note, fontSize: 12 }}>{MFA_COPY.cantScan}<div data-mfa-secret style={{ fontFamily: "'DM Mono', monospace", fontSize: 13, color: "var(--sc-text)", wordBreak: "break-all", marginTop: 4, userSelect: "all" }}>{secret}</div></div>}
            <div style={{ ...note, fontSize: 12 }}>{MFA_COPY.enrollTwoDevices}</div>
            <div style={note}>{MFA_COPY.enrollStep2}</div>
          </>
        )}

        {ready && (
          <>
            <div style={label}>6-DIGIT CODE</div>
            <input style={input} inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={9} value={code}
              onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} placeholder="••••••" />
            <button className="sc-cta" onClick={submit} disabled={busy}
              style={{ width: "100%", padding: "13px", borderRadius: 11, fontSize: 14, fontWeight: 600, background: "linear-gradient(135deg,var(--sc-gold),var(--sc-gold))", border: "none", color: "var(--sc-on-accent)", cursor: busy ? "wait" : "pointer", letterSpacing: 0.3 }}>
              {busy ? MFA_COPY.verifying : MFA_COPY.verify}
            </button>
          </>
        )}
        {!ready && !error && <div style={note}>One moment…</div>}

        <button onClick={onSignOut} style={{ width: "100%", marginTop: 12, padding: "10px", borderRadius: 11, fontSize: 13, background: "transparent", border: "1px solid var(--sc-border-2)", color: "var(--sc-text-2)", cursor: "pointer" }}>{MFA_COPY.signOut}</button>
      </div>
    </div>
  );
}
