import React from "react";
import { useERP } from "./ERPContext";
import { fmtMoney } from "../lib/format";
import { BANK_FEED_COPY } from "../lib/bankFeed";
import Icon from "./Icon";

// ═════════════════════════════════════════════════════════════════════════════
// C782 — CONNECTED BANKS AND CARDS, in Settings → Your business. Connect once (Plaid's own window; we
// never see the password), and new transactions come in daily through the same path as a statement.
// Read-only. Shows nothing until the bank-feed service answers (deployed + keys set), so it can ship
// before it is switched on. Only the owner or an admin connects or disconnects; a view-only teammate
// sees nothing here.
// ═════════════════════════════════════════════════════════════════════════════
const when = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  return `${d.toLocaleDateString([], { month: "short", day: "numeric" })} at ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
};

export default function BankConnections() {
  const { bankFeedCounts, bankConnections, bankFeedConfigured, bankFeedBusy, checkBankFeed, connectBank, reconnectBank, disconnectBank, syncBankFeeds, isViewer, isOwner, isAdmin, bankAccounts } = useERP();
  React.useEffect(() => { if (!isViewer) checkBankFeed?.(); }, []); // eslint-disable-line
  if (isViewer || !connectBank || bankFeedConfigured !== true) return null;
  const canManage = !!(isOwner || isAdmin);
  const conns = (bankConnections || []).filter((c) => c && c.status !== "disconnected");
  const acctName = (id) => (bankAccounts || []).find((b) => String(b.id) === String(id))?.name || null;
  const btn = (primary) => ({ padding: "8px 14px", borderRadius: 9, fontSize: 13, fontWeight: 600, border: primary ? "none" : "1px solid var(--sc-border-2)", background: primary ? (bankFeedBusy ? "var(--sc-border)" : "var(--sc-gold)") : "transparent", color: primary ? (bankFeedBusy ? "var(--sc-text-mut)" : "var(--sc-on-accent)") : "var(--sc-text)", cursor: bankFeedBusy ? "default" : "pointer" });

  return (
    <div data-bank-connections style={{ background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 14, padding: 24, marginBottom: 16 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--sc-gold)", letterSpacing: 0.5, marginBottom: 8, display: "flex", alignItems: "center", gap: 8 }}><Icon name="card" size={16} />{BANK_FEED_COPY.title.toUpperCase()}</div>
      <div style={{ fontSize: 12.5, color: "var(--sc-text-2)", lineHeight: 1.55, marginBottom: 14 }}>{BANK_FEED_COPY.sub}</div>
      {conns.map((c) => (
        <div key={c.id} data-bank-connection={c.id} style={{ borderTop: "1px solid var(--sc-surface-2)", padding: "12px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--sc-text)" }}>{c.institution_name || "Bank"}</div>
            <div style={{ fontSize: 12, color: c.status === "needs_reauth" ? "var(--sc-amber, #DC6803)" : "var(--sc-text-mut)" }}>
              {c.status === "needs_reauth" ? BANK_FEED_COPY.needsReauth(c.institution_name) : BANK_FEED_COPY.lastSynced(when(c.last_synced_at))}
            </div>
          </div>
          {bankFeedCounts && bankFeedCounts[c.id] && bankFeedCounts[c.id].received > 0 && (
            <div data-bank-counts style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 4 }}>{BANK_FEED_COPY.counts(bankFeedCounts[c.id], (d) => new Date(`${d}T12:00:00`).toLocaleDateString([], { month: "short", day: "numeric" }))}</div>
          )}
          {(c.accounts || []).filter((a) => a.kind).map((a) => (
            <div key={a.feed_account_id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5, color: "var(--sc-text-2)", marginTop: 6 }}>
              <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}{a.mask ? ` ••${a.mask}` : ""}{acctName(a.bank_account_id) ? ` → ${acctName(a.bank_account_id)}` : ""}</span>
              {a.current != null && <span style={{ fontFamily: "'DM Mono', monospace", flexShrink: 0 }}>{a.kind === "credit_card" ? `${fmtMoney(a.current)} owed` : fmtMoney(a.current)}</span>}
            </div>
          ))}
          {canManage && (
            <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
              {c.status === "needs_reauth" && <button data-bank-reconnect onClick={() => reconnectBank(c.id)} disabled={bankFeedBusy} style={btn(true)}>{BANK_FEED_COPY.reconnect}</button>}
              <button data-bank-disconnect onClick={() => disconnectBank(c.id)} disabled={bankFeedBusy} style={btn(false)}>{BANK_FEED_COPY.disconnect}</button>
            </div>
          )}
        </div>
      ))}
      <div style={{ display: "flex", gap: 8, marginTop: conns.length ? 10 : 0, flexWrap: "wrap" }}>
        {canManage && <button data-bank-connect onClick={() => connectBank()} disabled={bankFeedBusy} style={btn(true)}>{bankFeedBusy === "connect" ? BANK_FEED_COPY.connecting : BANK_FEED_COPY.connect}</button>}
        {conns.some((c) => c.status === "active") && <button data-bank-sync onClick={() => syncBankFeeds({ quiet: false })} disabled={bankFeedBusy} style={btn(false)}>{bankFeedBusy === "sync" ? BANK_FEED_COPY.syncing : BANK_FEED_COPY.syncNow}</button>}
      </div>
      {!canManage && <div style={{ fontSize: 12, color: "var(--sc-text-mut)", marginTop: 10 }}>{BANK_FEED_COPY.viewOnly}</div>}
    </div>
  );
}
