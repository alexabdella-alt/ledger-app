import React from "react";
import { useERP } from "./ERPContext";
import { fmtMoney } from "../lib/format";
import { BANK_FEED_COPY, bankSaysLines } from "../lib/bankFeed";
import { syncedAgo, lastSyncedAt, HOME_SYNC_COPY } from "../lib/questionStack";
import Icon from "./Icon";

// ═════════════════════════════════════════════════════════════════════════════
// C790 — THE BANK SYNC, FIRST ON THE OWNER'S HOME (operator, 2026-11-29: "the sync should be prominent and
// on the main screen"). Connected: each account's balance as the bank last said it, when it last synced,
// and "Sync now". Not connected (and the owner or an admin): one button to connect. Shows nothing until the
// bank-feed service answers, and nothing to a view-only teammate with no connection to show. Settings →
// Your business keeps the full list (disconnect, which account feeds which).
// ═════════════════════════════════════════════════════════════════════════════
export default function HomeBankSync() {
  const { bankConnections, bankFeedConfigured, bankFeedBusy, checkBankFeed, connectBank, reconnectBank, syncBankFeeds, isViewer, isOwner, isAdmin, bankAccounts, trialLocked } = useERP();
  React.useEffect(() => { if (!isViewer) checkBankFeed?.(); }, []); // eslint-disable-line
  const [, tick] = React.useState(0);
  React.useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60000); return () => clearInterval(t); }, []);   // "12 minutes ago" keeps moving
  if (bankFeedConfigured !== true || !connectBank) return null;
  const canManage = !!(isOwner || isAdmin) && !isViewer && !trialLocked;
  const conns = (bankConnections || []).filter((c) => c && c.status !== "disconnected");
  const box = { background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 14, padding: "16px 18px", marginBottom: 16 };
  const primary = (busy) => ({ padding: "9px 16px", borderRadius: 10, fontSize: 13.5, fontWeight: 600, border: "none", background: busy ? "var(--sc-border)" : "var(--sc-gold)", color: busy ? "var(--sc-text-mut)" : "var(--sc-on-accent)", cursor: busy ? "default" : "pointer", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 7 });

  if (!conns.length) {
    if (!canManage) return null;
    return (
      <section data-home-bank-connect style={{ ...box, display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ width: 40, height: 40, borderRadius: 12, background: "var(--sc-gold-soft)", color: "var(--sc-gold)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name="bank" size={20} /></div>
        <div style={{ flex: "1 1 240px", minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--sc-text)" }}>{HOME_SYNC_COPY.connectTitle}</div>
          <div style={{ fontSize: 12.5, color: "var(--sc-text-2)", marginTop: 2, lineHeight: 1.5 }}>{HOME_SYNC_COPY.connectSub}</div>
        </div>
        <button data-home-bank-connect-btn onClick={() => connectBank()} disabled={!!bankFeedBusy} style={primary(!!bankFeedBusy)}>{bankFeedBusy === "connect" ? BANK_FEED_COPY.connecting : BANK_FEED_COPY.connect}</button>
      </section>
    );
  }

  const says = bankSaysLines(conns, bankAccounts);
  const reauth = conns.filter((c) => c.status === "needs_reauth");
  const canSync = !isViewer && !trialLocked && conns.some((c) => c.status === "active");
  const syncing = bankFeedBusy === "sync";
  return (
    <section data-home-bank-sync style={box}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 200px", minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--sc-text)", display: "flex", alignItems: "center", gap: 8 }}><Icon name="bank" size={18} style={{ color: "var(--sc-gold)" }} />{HOME_SYNC_COPY.title}</div>
          <div data-home-synced-ago style={{ fontSize: 12, color: "var(--sc-text-mut)", marginTop: 2 }}>{syncing ? BANK_FEED_COPY.syncing : syncedAgo(lastSyncedAt(conns))}</div>
        </div>
        {canSync && (
          <button data-home-sync-now onClick={() => syncBankFeeds({ quiet: false })} disabled={!!bankFeedBusy} style={primary(!!bankFeedBusy)}>
            <span className={syncing ? "sc-spin" : ""} style={{ display: "inline-flex" }}><Icon name="refresh" size={15} /></span>{syncing ? BANK_FEED_COPY.syncing : BANK_FEED_COPY.syncNow}
          </button>
        )}
      </div>
      <style>{`@keyframes scSpin{to{transform:rotate(360deg)}} .sc-spin{animation:scSpin .9s linear infinite} @media (prefers-reduced-motion: reduce){ .sc-spin{animation:none} }`}</style>
      {says.length > 0 && (
        <div style={{ marginTop: 12 }}>
          {says.map((b) => (
            <div key={b.key} data-home-bank-row style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13.5, color: "var(--sc-text)", padding: "7px 0", borderTop: "1px solid var(--sc-surface-2)" }}>
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.name}</span>
              <span style={{ fontFamily: "'DM Mono',monospace", flexShrink: 0 }}>{`${fmtMoney(b.amount)}${b.owed ? ` ${HOME_SYNC_COPY.owed}` : ""}`}</span>
            </div>
          ))}
        </div>
      )}
      {reauth.map((c) => (
        <div key={c.id} data-home-bank-reauth style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginTop: 10, fontSize: 12.5, color: "var(--sc-warning)" }}>
          <span style={{ flex: "1 1 220px" }}>{BANK_FEED_COPY.needsReauth(c.institution_name)}</span>
          {canManage && <button onClick={() => reconnectBank(c.id)} disabled={!!bankFeedBusy} style={primary(!!bankFeedBusy)}>{BANK_FEED_COPY.reconnect}</button>}
        </div>
      ))}
      {canManage && <button data-home-bank-add onClick={() => connectBank()} disabled={!!bankFeedBusy} style={{ marginTop: 10, background: "none", border: "none", padding: 0, fontSize: 12.5, color: "var(--sc-gold)", cursor: bankFeedBusy ? "default" : "pointer", fontWeight: 500 }}>{bankFeedBusy === "connect" ? BANK_FEED_COPY.connecting : HOME_SYNC_COPY.addAnother}</button>}
    </section>
  );
}
