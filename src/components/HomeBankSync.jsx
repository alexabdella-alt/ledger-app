import React from "react";
import { useERP } from "./ERPContext";
import { fmtMoney } from "../lib/format";
import { BANK_FEED_COPY, homeBankGroups, syncProgressView, SYNC_PROGRESS_COPY, fromChoices, FROM_COPY, BANK_DAYS_DEFAULT, qboThroughDate, tieOutLean, possibleDoubles, TIE_OUT_COPY, CARD_STATEMENT_COPY } from "../lib/bankFeed";
import { fmtDate } from "../lib/format";
import { todayLocal } from "../lib/format";
import { agoText, lastSyncedAt, bankFeedStatus, HOME_SYNC_COPY } from "../lib/questionStack";
import VendorAvatar from "./VendorAvatar";
import Icon from "./Icon";

// ═════════════════════════════════════════════════════════════════════════════
// C790 → C795 — THE BANK SYNC, FIRST ON THE OWNER'S HOME (operator, 2026-11-29: "the sync should be prominent"
// → "make this look a bit more professional/syncing is live … put the bank/cc logo in there … professional and
// trusty"). One card: a live status ("● Live · Updated 27 minutes ago"), Sync now, then each bank with its logo
// and its accounts (checking, savings, card — balance as the bank last said it), and a read-only reassurance at
// the foot. Not connected (and the owner or an admin): one button to connect. Shows nothing until the bank-feed
// service answers. Settings → Your business keeps the full list (disconnect, which account feeds which).
// ═════════════════════════════════════════════════════════════════════════════
const CSS = `
@keyframes scLivePulse{0%{box-shadow:0 0 0 0 rgba(18,183,106,.55)}70%{box-shadow:0 0 0 7px rgba(18,183,106,0)}100%{box-shadow:0 0 0 0 rgba(18,183,106,0)}}
@keyframes scSpin{to{transform:rotate(360deg)}}
.sc-live-dot{animation:scLivePulse 2.2s infinite}
.sc-spin{animation:scSpin .9s linear infinite}
@keyframes scIndet{0%{left:-35%}100%{left:100%}}
.sc-indet{position:absolute;top:0;bottom:0;width:35%;border-radius:3px;background:var(--sc-gold);animation:scIndet 1.4s ease-in-out infinite}
@media (prefers-reduced-motion: reduce){ .sc-live-dot,.sc-spin{animation:none} .sc-indet{animation:none;left:0;width:100%;opacity:.45} }`;

// ★ C810 — the bar: a real % while transactions are being added, otherwise a moving stripe (still working, no % to give).
function Bar({ pct }) {
  return (
    <div data-sync-bar data-sync-pct={pct == null ? "" : pct} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct == null ? undefined : pct}
      style={{ position: "relative", height: 5, borderRadius: 3, background: "var(--sc-border)", overflow: "hidden" }}>
      {pct == null ? <div className="sc-indet" /> : <div style={{ width: `${pct}%`, height: "100%", borderRadius: 3, background: "var(--sc-gold)", transition: "width .4s ease" }} />}
    </div>
  );
}

// ★ C810 — what the sync is doing: the steps right after connecting, or one line during a Sync now.
export function SyncProgress({ progress, onDismiss }) {
  const v = syncProgressView(progress);
  if (!v) return null;
  const dot = (state) => state === "done"
    ? <span style={{ width: 18, height: 18, borderRadius: "50%", background: "var(--sc-success)", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>✓</span>
    : state === "active"
      ? <span className="sc-spin" style={{ width: 18, height: 18, display: "inline-flex", alignItems: "center", justifyContent: "center", color: "var(--sc-gold)", flexShrink: 0 }}><Icon name="refresh" size={14} /></span>
      : <span style={{ width: 18, height: 18, borderRadius: "50%", border: `2px solid ${state === "waiting" ? "var(--sc-warning)" : "var(--sc-border-2)"}`, boxSizing: "border-box", flexShrink: 0 }} />;
  return (
    <div data-sync-progress={v.kind} aria-live="polite" style={{ padding: "14px 20px", borderBottom: "1px solid var(--sc-border)", background: "var(--sc-surface-2)" }}>
      {v.kind === "steps" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 9, marginBottom: v.bar || v.final ? 12 : 0 }}>
          {v.steps.map((st) => (
            <div key={st.key} data-sync-step={st.key} data-sync-state={st.state} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              {dot(st.state)}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, color: st.state === "todo" ? "var(--sc-text-mut)" : "var(--sc-text)", fontWeight: st.state === "active" ? 600 : 400 }}>
                  {st.label}{st.detail ? <span style={{ color: "var(--sc-text-2)", fontWeight: 400 }}> · {st.detail}</span> : null}
                </div>
                {st.note && <div style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 2, lineHeight: 1.5 }}>{st.note}</div>}
              </div>
            </div>
          ))}
        </div>
      )}
      {v.kind === "line" && <div data-sync-line style={{ fontSize: 13, color: "var(--sc-text)", marginBottom: v.bar ? 8 : 0 }}>{v.line}</div>}
      {v.bar && <Bar pct={v.bar.pct} />}
      {v.final && (
        <div data-sync-final={v.final.tone} style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 240px", minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: v.final.tone === "ok" ? "var(--sc-success)" : "var(--sc-warning)" }}>{v.final.title}</div>
            {v.final.note && <div style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 2, lineHeight: 1.5 }}>{v.final.note}</div>}
          </div>
          {onDismiss && <button data-sync-dismiss onClick={onDismiss} style={{ background: "none", border: "none", padding: 0, color: "var(--sc-gold)", fontWeight: 600, fontSize: 12.5, cursor: "pointer", whiteSpace: "nowrap" }}>{SYNC_PROGRESS_COPY.dismiss}</button>}
        </div>
      )}
    </div>
  );
}

const TONE = {
  live: { dot: "var(--sc-success)", text: "var(--sc-success)", label: HOME_SYNC_COPY.live, pulse: true },
  stale: { dot: "var(--sc-text-mut)", text: "var(--sc-text-2)", label: HOME_SYNC_COPY.stale, pulse: false },
  attention: { dot: "var(--sc-warning)", text: "var(--sc-warning)", label: HOME_SYNC_COPY.attention, pulse: false },
};

export default function HomeBankSync() {
  const { cardChecks, bankConnections, bankFeedConfigured, bankFeedBusy, checkBankFeed, connectBank, reconnectBank, syncBankFeeds, bankSyncProgress, dismissBankSyncProgress, isViewer, isOwner, isAdmin, trialLocked, cutoffDate, bankFeedMaxDays, invoices, bankTie, bankAccounts } = useERP();
  const [doublesOpen, setDoublesOpen] = React.useState(null);   // C820 — which account's possible doubles are shown
  // C817 — how far back to bring transactions in; C818 — never before the books' start, and from where QuickBooks stops
  const qboThrough = React.useMemo(() => qboThroughDate(invoices || []), [invoices]);
  const choices = React.useMemo(() => fromChoices(todayLocal(), bankFeedMaxDays || BANK_DAYS_DEFAULT, { floor: cutoffDate || null, qboThrough }), [cutoffDate, bankFeedMaxDays, qboThrough]);
  const [fromKey, setFromKey] = React.useState(null);
  const picked = choices.find((c) => c.key === fromKey) || choices[0] || null;
  React.useEffect(() => { if (!isViewer) checkBankFeed?.(); }, []); // eslint-disable-line
  const [, tick] = React.useState(0);
  React.useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60000); return () => clearInterval(t); }, []);   // "27 minutes ago" keeps moving
  const conns = (bankConnections || []).filter((c) => c && c.status !== "disconnected");
  // C802 — a company WITH a connection shows it at once (the service-status check only decides whether to offer
  // "Connect"); waiting on it made the card pop in a second after the rest of Home.
  if (!connectBank || bankFeedConfigured === false || (bankFeedConfigured !== true && !conns.length)) return null;
  const canManage = !!(isOwner || isAdmin) && !isViewer && !trialLocked;
  const box = { background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 16, marginBottom: 18, overflow: "hidden" };
  const busy = !!bankFeedBusy;
  const primary = { padding: "9px 16px", borderRadius: 10, fontSize: 13.5, fontWeight: 600, border: "none", background: busy ? "var(--sc-border)" : "var(--sc-gold)", color: busy ? "var(--sc-text-mut)" : "var(--sc-on-accent)", cursor: busy ? "default" : "pointer", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 7 };
  const secondary = { ...primary, background: "transparent", border: "1px solid var(--sc-border-2)", color: busy ? "var(--sc-text-mut)" : "var(--sc-text)", fontWeight: 500, padding: "8px 14px" };

  if (!conns.length) {
    if (!canManage) return null;
    return (
      <section data-home-bank-connect style={{ ...box, padding: "18px 20px", display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ width: 42, height: 42, borderRadius: 12, background: "var(--sc-gold-soft)", color: "var(--sc-gold)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name="bank" size={21} /></div>
        <div style={{ flex: "1 1 240px", minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--sc-text)" }}>{HOME_SYNC_COPY.connectTitle}</div>
          <div style={{ fontSize: 12.5, color: "var(--sc-text-2)", marginTop: 2, lineHeight: 1.5 }}>{HOME_SYNC_COPY.connectSub}</div>
        </div>
        <button data-home-bank-connect-btn onClick={() => connectBank({ from: picked ? picked.from : null })} disabled={busy} style={primary}>{bankFeedBusy === "connect" ? BANK_FEED_COPY.connecting : BANK_FEED_COPY.connect}</button>
        {choices.length > 0 && (
          <fieldset data-bank-from style={{ flex: "1 1 100%", border: "none", margin: 0, padding: "4px 0 0 56px", minWidth: 0 }}>
            <legend style={{ fontSize: 13, fontWeight: 600, color: "var(--sc-text)", padding: 0, marginBottom: 6 }}>{FROM_COPY.title}</legend>
            {choices.map((c) => (
              <label key={c.key} data-bank-from-choice={c.key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--sc-text)", padding: "4px 0", cursor: "pointer" }}>
                <input type="radio" name="bank-from" checked={picked?.key === c.key} onChange={() => setFromKey(c.key)} style={{ accentColor: "var(--sc-gold)" }} />
                {c.label}
              </label>
            ))}
            <div style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 4, lineHeight: 1.5 }}>{qboThrough ? FROM_COPY.qboNote(qboThrough) : FROM_COPY.sub}</div>
          </fieldset>
        )}
      </section>
    );
  }

  const groups = homeBankGroups(conns);
  const status = bankFeedStatus(conns) || "stale";
  const tone = TONE[status];
  const syncing = bankFeedBusy === "sync";
  const canSync = !isViewer && !trialLocked && conns.some((c) => c.status === "active");
  return (
    <section data-home-bank-sync data-feed-status={status} style={box}>
      <style>{CSS}</style>
      {/* header: the title, the live status, Sync now */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "16px 20px", borderBottom: "1px solid var(--sc-border)" }}>
        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--sc-text)" }}>{HOME_SYNC_COPY.title}</div>
          <div data-home-synced-ago aria-live="polite" style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, marginTop: 4 }}>
            {syncing
              ? <><span className="sc-spin" style={{ display: "inline-flex", color: "var(--sc-text-2)" }}><Icon name="refresh" size={13} /></span><span style={{ color: "var(--sc-text-2)" }}>{BANK_FEED_COPY.syncing}</span></>
              : <><span data-live-dot className={tone.pulse ? "sc-live-dot" : ""} style={{ width: 8, height: 8, borderRadius: "50%", background: tone.dot, flexShrink: 0 }} />
                  <span style={{ color: tone.text, fontWeight: 600 }}>{tone.label}</span>
                  <span style={{ color: "var(--sc-text-mut)" }}>· {HOME_SYNC_COPY.updated(agoText(lastSyncedAt(conns)))}</span></>}
          </div>
        </div>
        {canSync && (
          <button data-home-sync-now onClick={() => syncBankFeeds({ quiet: false })} disabled={busy} style={secondary}>
            <span className={syncing ? "sc-spin" : ""} style={{ display: "inline-flex" }}><Icon name="refresh" size={14} /></span>{syncing ? BANK_FEED_COPY.syncing : BANK_FEED_COPY.syncNow}
          </button>
        )}
      </div>

      {/* C810 — what the sync is doing right now (or what the first pull found) */}
      <SyncProgress progress={bankSyncProgress} onDismiss={dismissBankSyncProgress} />

      {/* each bank, with its logo, and the accounts it brings in */}
      {groups.map((g, gi) => (
        <div key={g.id} data-home-bank-group={g.id} style={{ padding: "14px 20px", borderTop: gi ? "1px solid var(--sc-border)" : "none" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: g.accounts.length ? 8 : 0 }}>
            <VendorAvatar vendor={{ name: g.institution }} size={30} radius={8} fontSize={11} title={g.institution} />
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--sc-text)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.institution}</div>
            {g.status === "needs_reauth" && canManage && <button data-home-bank-reauth onClick={() => reconnectBank(g.id)} disabled={busy} style={{ ...primary, padding: "6px 12px", fontSize: 12.5 }}>{BANK_FEED_COPY.reconnect}</button>}
          </div>
          {g.status === "needs_reauth" && <div style={{ fontSize: 12.5, color: "var(--sc-warning)", margin: "0 0 8px 40px" }}>{BANK_FEED_COPY.needsReauth(g.institution)}</div>}
          {g.accounts.map((a) => (
            <div key={a.key} data-home-bank-row style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0 7px 40px" }}>
              <span style={{ color: "var(--sc-text-mut)", display: "inline-flex", flexShrink: 0 }}><Icon name={a.kind === "credit_card" ? "card" : "bank"} size={15} /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, color: "var(--sc-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}{a.mask ? <span style={{ color: "var(--sc-text-mut)" }}> ••{a.mask}</span> : null}</div>
                <div style={{ fontSize: 11.5, color: "var(--sc-text-mut)" }}>{HOME_SYNC_COPY.kind[a.kind] || "Account"}</div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, fontFamily: "'DM Mono',monospace", color: "var(--sc-text)" }}>{a.amount == null ? "—" : fmtMoney(a.amount)}</div>
                {a.owed && a.amount != null && <div style={{ fontSize: 11.5, color: "var(--sc-text-mut)" }}>{HOME_SYNC_COPY.owed}</div>}
              </div>
            </div>
          )).flatMap((row, i) => {
            // ★★★ C820 — does this account agree with the bank? (books + what's still waiting = the bank's balance)
            const acc = g.accounts[i];
            const t = (bankTie || []).find((x) => acc.bankAccountId && x.bankAccountId === acc.bankAccountId);
            // ★★★ C840 — and a card against its last monthly statement
            const cs = (cardChecks || []).find((x) => acc.bankAccountId && x.bankAccountId === acc.bankAccountId);
            const csLine = cs && (
              <div key={`${acc.key}-stmt`} data-card-statement={cs.status} style={{ margin: "-2px 0 6px 65px", fontSize: 12, lineHeight: 1.5 }}>
                {cs.status === "match" && <span style={{ color: "var(--sc-success)" }}>{CARD_STATEMENT_COPY.match(cs)}</span>}
                {cs.status === "off" && <span style={{ color: "var(--sc-warning)" }}>{CARD_STATEMENT_COPY.off(cs)}</span>}
                {cs.status === "before_books" && <span style={{ color: "var(--sc-text-mut)" }}>{CARD_STATEMENT_COPY.beforeBooks(cs)}</span>}
                {cs.status === "unsupported" && <span style={{ color: "var(--sc-text-mut)" }}>{CARD_STATEMENT_COPY.unsupported}</span>}
                {cs.status === "not_ready" && <span data-card-statement-pending style={{ color: "var(--sc-text-mut)" }}>{CARD_STATEMENT_COPY.notReady}</span>}
                {cs.status === "needs_consent" && (<>
                  <div style={{ color: "var(--sc-text-2)" }}>{CARD_STATEMENT_COPY.needsConsent}</div>
                  {canManage && <button data-card-statement-allow onClick={() => reconnectBank(cs.connectionId, { statements: true })} disabled={busy} style={{ ...primary, marginTop: 8, padding: "7px 14px", fontSize: 12.5 }}>{CARD_STATEMENT_COPY.allow}</button>}
                </>)}
                {cs.status === "not_enabled" && (<>
                  <div style={{ color: "var(--sc-text-mut)" }}>{CARD_STATEMENT_COPY.notEnabled}</div>
                  {canManage && <button data-card-statement-retry onClick={() => reconnectBank(cs.connectionId, { statements: true })} disabled={busy} style={{ ...secondary, marginTop: 8, padding: "6px 12px", fontSize: 12.5 }}>{CARD_STATEMENT_COPY.tryAgain}</button>}
                </>)}
              </div>
            );
            if (!t) return csLine ? [row, csLine] : [row];
            const lean = tieOutLean(t);
            const gl = (bankAccounts || []).find((b) => String(b.id) === t.bankAccountId)?.gl_code;
            const doubles = lean === "more" && doublesOpen === t.bankAccountId ? possibleDoubles(invoices || [], gl) : [];
            return [row, (
              <div key={`${acc.key}-tie`} data-bank-tie={t.status} style={{ margin: "-2px 0 6px 65px", fontSize: 12, lineHeight: 1.5 }}>
                {t.status === "match" && <span style={{ color: "var(--sc-success)" }}>{TIE_OUT_COPY.match(t)}</span>}
                {t.status === "match" && !(cs && cs.status === "match") && TIE_OUT_COPY.checkedSince(t) && <div data-bank-tie-since style={{ color: "var(--sc-text-mut)", marginTop: 1 }}>{TIE_OUT_COPY.checkedSince(t)}</div>}
                {t.status === "not_started" && <span style={{ color: "var(--sc-text-mut)" }}>{TIE_OUT_COPY.notStarted}</span>}
                {t.status === "off" && (<>
                  <div style={{ color: "var(--sc-warning)", fontWeight: 600 }}>{TIE_OUT_COPY.off(fmtMoney(Math.abs(t.diff)))}</div>
                  <div style={{ color: "var(--sc-text-2)" }}>{lean === "more" ? TIE_OUT_COPY.more : TIE_OUT_COPY.less}</div>
                  {lean === "more" && <button data-bank-tie-doubles onClick={() => setDoublesOpen(doublesOpen === t.bankAccountId ? null : t.bankAccountId)} style={{ background: "none", border: "none", padding: 0, marginTop: 2, color: "var(--sc-gold)", fontWeight: 600, fontSize: 12, cursor: "pointer" }}>{TIE_OUT_COPY.doubles} →</button>}
                  {doubles.map((p, j) => (
                    <div key={j} data-bank-tie-double style={{ color: "var(--sc-text)", marginTop: 3 }}>
                      {fmtMoney(p.amount)} · {p.a.vendor || p.a.description} ({fmtDate(p.a.date)}) and {p.b.vendor || p.b.description} ({fmtDate(p.b.date)})
                    </div>
                  ))}
                </>)}
              </div>
            ), ...(csLine ? [csLine] : [])];
          })}
        </div>
      ))}

      {/* the foot: what this connection can and can't do, and adding another */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "11px 20px", background: "var(--sc-surface-2)", borderTop: "1px solid var(--sc-border)" }}>
        <span style={{ color: "var(--sc-success)", display: "inline-flex" }}><Icon name="shield" size={15} /></span>
        <span data-home-bank-readonly style={{ fontSize: 12, color: "var(--sc-text-2)", flex: "1 1 260px", minWidth: 0 }}>{HOME_SYNC_COPY.readOnly}</span>
        {canManage && <button data-home-bank-add onClick={() => connectBank({ from: choices[0] && choices[0].key === "qbo" ? choices[0].from : null })} disabled={busy} style={{ background: "none", border: "none", padding: 0, fontSize: 12.5, color: "var(--sc-gold)", cursor: busy ? "default" : "pointer", fontWeight: 600, whiteSpace: "nowrap" }}>{bankFeedBusy === "connect" ? BANK_FEED_COPY.connecting : HOME_SYNC_COPY.addAnother}</button>}
      </div>
    </section>
  );
}
