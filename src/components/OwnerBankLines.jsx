import React from "react";
import { useERP } from "./ERPContext";
import { ownerLineGroups } from "../lib/bankLineSort";
import { bankLineQuestion, BANK_CHAT_COPY } from "../lib/bankLineChat";
import { bankCategoryLabel } from "../lib/bankCategories";
import Icon from "./Icon";

// ═════════════════════════════════════════════════════════════════════════════
// C785 → C788 — "WHAT WERE THESE FOR?", ON HOME, AS A CONVERSATION. Each vendor group the app couldn't
// categorise is one question from the CFO ("What were the 6 payments to Tectra Inc ($3,000) for?"). The
// owner answers in their own words — or taps our best guess, "It was personal", or "Not sure — ask our
// team". If the words aren't enough, one follow-up comes back. A settled group is filed at once (every
// payment in it, against the account it came from) and its vendor is remembered. The owner always
// answers (C786); the team only gets what the owner sends. Not on the accountant's seat; nothing for a
// view-only teammate.
// ═════════════════════════════════════════════════════════════════════════════
function GroupChat({ g, chart, interpret, settle, onDone }) {
  const [thread, setThread] = React.useState([]);   // { who: "owner"|"cfo", text }
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState(null);
  const guessName = g.guess ? (chart.find((a) => String(a.code) === String(g.guess))?.name || null) : null;

  const finish = async (result, said) => {
    const r = await settle(g, result, said);
    if (!r) { setNote(BANK_CHAT_COPY.couldNot); return; }
    onDone(g.key, result.kind === "account" ? BANK_CHAT_COPY.filed(result.name, g.count) : result.kind === "personal" ? BANK_CHAT_COPY.filedPersonal(g.count) : (result.why && BANK_CHAT_COPY.teamWhy[result.why]) || BANK_CHAT_COPY.sentTeam);
  };
  const send = async (said) => {
    const words = String(said || "").trim();
    if (!words || busy) return;
    const next = [...thread, { who: "owner", text: words }];
    setThread(next); setText(""); setNote(null); setBusy(true);
    try {
      const result = await interpret(g, next);
      if (result.kind === "question") setThread([...next, { who: "cfo", text: result.text }]);
      else if (result.kind === "error") setNote(BANK_CHAT_COPY.couldNot);
      else await finish(result, words);
    } finally { setBusy(false); }
  };
  const tap = async (result, said) => { if (busy) return; setBusy(true); try { await finish(result, said); } finally { setBusy(false); } };
  const chip = { padding: "6px 11px", borderRadius: 999, fontSize: 12.5, border: "1px solid var(--sc-border-2)", background: "transparent", color: "var(--sc-text)", cursor: busy ? "default" : "pointer" };

  return (
    <div data-owner-line-group={g.key} style={{ padding: "12px 0", borderTop: "1px solid var(--sc-surface-2)" }}>
      <div data-cfo-question style={{ fontSize: 14, fontWeight: 500, color: "var(--sc-text)", lineHeight: 1.45 }}>{bankLineQuestion(g)}</div>
      {bankCategoryLabel(g.bankCategory) && <div data-bank-calls style={{ fontSize: 12, color: "var(--sc-text-mut)", marginTop: 2 }}>{BANK_CHAT_COPY.bankCalls(bankCategoryLabel(g.bankCategory))}</div>}
      {thread.map((x, i) => (
        <div key={i} data-chat-line={x.who} style={{ fontSize: 13, marginTop: 6, lineHeight: 1.45, color: x.who === "owner" ? "var(--sc-text-2)" : "var(--sc-text)", paddingLeft: x.who === "owner" ? 12 : 0, borderLeft: x.who === "owner" ? "2px solid var(--sc-border-2)" : "none" }}>{x.text}</div>
      ))}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
        {guessName && !thread.length && <button data-chat-guess disabled={busy} onClick={() => tap({ kind: "account", code: String(g.guess), name: guessName }, guessName)} style={{ ...chip, borderColor: "var(--sc-gold)" }}>{BANK_CHAT_COPY.guess(guessName)}</button>}
        {!g.moneyIn && <button data-chat-personal disabled={busy} onClick={() => tap({ kind: "personal" }, "personal")} style={chip}>{BANK_CHAT_COPY.personal}</button>}
        <button data-chat-team disabled={busy} onClick={() => tap({ kind: "team" }, "")} style={{ ...chip, color: "var(--sc-text-mut)" }}>{BANK_CHAT_COPY.askTeam}</button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(text); }} style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <input data-chat-input aria-label={bankLineQuestion(g)} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} placeholder={BANK_CHAT_COPY.placeholder}
          style={{ flex: 1, minWidth: 0, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 9, padding: "9px 11px", color: "var(--sc-text)", fontSize: 13.5, outline: "none" }} />
        <button type="submit" data-chat-send disabled={busy || !text.trim()} style={{ padding: "9px 14px", borderRadius: 9, fontSize: 13, fontWeight: 600, border: "none", background: busy || !text.trim() ? "var(--sc-border)" : "var(--sc-gold)", color: busy || !text.trim() ? "var(--sc-text-mut)" : "var(--sc-on-accent)", cursor: busy || !text.trim() ? "default" : "pointer" }}>{busy ? BANK_CHAT_COPY.thinking : BANK_CHAT_COPY.send}</button>
      </form>
      {note && <div style={{ fontSize: 12, color: "var(--sc-warning)", marginTop: 6 }}>{note}</div>}
    </div>
  );
}

export default function OwnerBankLines() {
  const { statementExceptions, CHART_OF_ACCOUNTS, interpretBankLineAnswer, settleBankLineGroup, isViewer, navSeat } = useERP();
  const chart = CHART_OF_ACCOUNTS || [];
  const groups = React.useMemo(() => ownerLineGroups(statementExceptions || [], { chart }), [statementExceptions, chart]);
  const [done, setDone] = React.useState([]);   // { key, text } — what was just settled, said back
  if (isViewer || !interpretBankLineAnswer || !settleBankLineGroup || (navSeat && navSeat.isReviewerSeat)) return null;
  const open = groups.filter((g) => !done.some((d) => d.key === g.key));
  if (!open.length && !done.length) return null;
  const lineCount = open.reduce((n, g) => n + g.count, 0);

  return (
    <section data-owner-bank-lines aria-label="What were these for?" style={{ background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 14, padding: "16px 18px", marginBottom: 20 }}>
      <div style={{ fontSize: 15, fontWeight: 600, color: "var(--sc-text)", display: "flex", alignItems: "center", gap: 8 }}><Icon name="card" size={18} style={{ color: "var(--sc-gold)" }} />{open.length ? (lineCount === 1 ? "What was this for?" : "What were these for?") : "All answered — thanks"}</div>
      {open.length > 0 && <div style={{ fontSize: 12.5, color: "var(--sc-text-2)", marginTop: 4, lineHeight: 1.5 }}>Just tell us in your own words — a few words is plenty. We'll file it and remember it for next time.</div>}
      {done.map((d) => <div key={d.key} data-chat-done style={{ fontSize: 13, color: "var(--sc-success)", marginTop: 8 }}>✓ {d.text}</div>)}
      <div style={{ marginTop: 6 }}>
        {open.map((g) => <GroupChat key={g.key} g={g} chart={chart} interpret={interpretBankLineAnswer} settle={settleBankLineGroup} onDone={(key, text) => setDone((d) => [...d, { key, text }])} />)}
      </div>
    </section>
  );
}
