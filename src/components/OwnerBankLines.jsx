import React from "react";
import { useERP } from "./ERPContext";
import { fmtMoney, fmtDate } from "../lib/format";
import { ownerLineGroups, categoryChoices, ownerLinePlan, ownerAskedUntil, PERSONAL_CHOICE, LEAVE_CHOICE, OWNER_LINES_COPY } from "../lib/bankLineSort";
import Icon from "./Icon";

// ═════════════════════════════════════════════════════════════════════════════
// C785 — "WHAT WERE THESE FOR?", ON HOME. The bank lines the app couldn't categorise, grouped by
// vendor, each with our best guess already picked; change any that are wrong and save. The owner
// answers first; whatever they leave goes to our team after a week (lib/bankLineSort.js decides who
// and what). Not on the accountant's seat (they have Review), nothing for a view-only teammate.
// ═════════════════════════════════════════════════════════════════════════════
export default function OwnerBankLines() {
  const { statementExceptions, CHART_OF_ACCOUNTS, getAccountByRole, answerBankLines, isViewer, navSeat } = useERP();
  const chart = CHART_OF_ACCOUNTS || [];
  const groups = React.useMemo(() => ownerLineGroups(statementExceptions || [], { chart }), [statementExceptions, chart]);
  const [answers, setAnswers] = React.useState({});
  const [busy, setBusy] = React.useState(false);
  if (isViewer || !answerBankLines || (navSeat && navSeat.isReviewerSeat) || !groups.length) return null;
  const draw = getAccountByRole?.("owners_draw") || null;
  const plan = ownerLinePlan(groups, answers, { chart, drawAccount: draw ? { code: draw.code, name: draw.name } : null });
  const lineCount = groups.reduce((n, g) => n + g.count, 0);
  const until = groups.flatMap((g) => g.lines).map((l) => ownerAskedUntil(l)).filter(Boolean).sort((a, b) => a - b)[0] || null;
  const save = async () => {
    setBusy(true);
    try { await answerBankLines(groups, answers); setAnswers({}); } finally { setBusy(false); }
  };
  const sel = { background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "7px 8px", color: "var(--sc-text)", fontSize: 12.5, maxWidth: "100%" };

  return (
    <section data-owner-bank-lines aria-label="What were these for?" style={{ background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 14, padding: "16px 18px", marginBottom: 20 }}>
      <div style={{ fontSize: 15, fontWeight: 600, color: "var(--sc-text)", display: "flex", alignItems: "center", gap: 8 }}><Icon name="card" size={18} style={{ color: "var(--sc-gold)" }} />{OWNER_LINES_COPY.title(lineCount)}</div>
      <div style={{ fontSize: 12.5, color: "var(--sc-text-2)", marginTop: 4, lineHeight: 1.5 }}>{OWNER_LINES_COPY.sub}</div>
      <div style={{ marginTop: 10 }}>
        {groups.map((g) => {
          const value = Object.prototype.hasOwnProperty.call(answers, g.key) ? answers[g.key] : (g.guess || LEAVE_CHOICE);
          const choices = categoryChoices(chart, g.moneyIn);
          return (
            <div key={g.key} data-owner-line-group={g.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderTop: "1px solid var(--sc-surface-2)", flexWrap: "wrap" }}>
              <div style={{ minWidth: 0, flex: "1 1 200px" }}>
                <div style={{ fontSize: 14, fontWeight: 500, color: "var(--sc-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.vendor} · {fmtMoney(g.total)}{g.moneyIn ? " in" : ""}</div>
                <div style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 2 }}>{g.count === 1 ? fmtDate(g.first) : `${g.count} times · ${fmtDate(g.first)} – ${fmtDate(g.last)}`}</div>
              </div>
              <select aria-label={`What ${g.vendor} was for`} value={value} disabled={busy} onChange={(e) => { const v = e.target.value; setAnswers((a) => ({ ...a, [g.key]: v })); }} style={sel}>
                <option value={LEAVE_CHOICE}>{g.guess ? OWNER_LINES_COPY.leave : OWNER_LINES_COPY.choose}</option>
                {!g.moneyIn && draw && <option value={PERSONAL_CHOICE}>{OWNER_LINES_COPY.personal}</option>}
                {choices.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </div>
          );
        })}
      </div>
      <button data-owner-lines-save onClick={save} disabled={busy || !plan.booked}
        style={{ marginTop: 10, padding: "9px 16px", borderRadius: 9, fontSize: 13.5, fontWeight: 600, border: "none", background: busy || !plan.booked ? "var(--sc-border)" : "var(--sc-gold)", color: busy || !plan.booked ? "var(--sc-text-mut)" : "var(--sc-on-accent)", cursor: busy || !plan.booked ? "default" : "pointer" }}>
        {busy ? "Saving…" : OWNER_LINES_COPY.save(plan.booked)}
      </button>
      <div style={{ fontSize: 12, color: "var(--sc-text-mut)", marginTop: 10, lineHeight: 1.5 }}>{OWNER_LINES_COPY.after(until ? until.toLocaleDateString([], { month: "short", day: "numeric" }) : null)}</div>
    </section>
  );
}
