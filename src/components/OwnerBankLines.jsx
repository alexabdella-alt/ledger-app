import React from "react";
import { useERP } from "./ERPContext";
import { ownerLineGroups } from "../lib/bankLineSort";
import { bankLineQuestion, BANK_CHAT_COPY } from "../lib/bankLineChat";
import { bankCategoryLabel } from "../lib/bankCategories";
import { stackOrder, stackMeter, homeQuestionItems, STACK_COPY } from "../lib/questionStack";
import { ClarificationCard } from "./ClarificationFlow";
import Icon from "./Icon";

// ═════════════════════════════════════════════════════════════════════════════
// C785 → C788 → C790 — "WHAT WERE THESE FOR?", ON HOME, AS A STACK OF CARDS. Each vendor group the app
// couldn't categorise is one card with one question from the CFO ("What were the 6 payments to Tectra Inc
// ($3,000) for?"); the next ones peek out behind it. The owner answers in their own words — or taps our
// best guess, "It was personal", or "Not sure — ask our team". If the words aren't enough, one follow-up
// comes back on the same card. A settled card slides away with a one-line receipt, the meter fills with
// what is actually sorted (count and dollars), and the last one ends on "You're all caught up". "Skip for
// now" sends a card to the back. The owner always answers (C786); the team only gets what the owner sends.
// Not on the accountant's seat; nothing for a view-only teammate.
// ★ C790 — the questions about UPLOADED documents ride the same stack (first, since each holds a booking):
// the same card that asks them anywhere else (`ClarificationCard`), framed by the stack. They replace the
// pop-up on the owner's Home — when new ones arrive (or "Answer these" is tapped) the stack scrolls into view.
// ═════════════════════════════════════════════════════════════════════════════
function GroupChat({ g, chart, interpret, settle, onDone, onSkip, canSkip }) {
  const [thread, setThread] = React.useState([]);   // { who: "owner"|"cfo", text }
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState(null);
  const guessName = g.guess ? (chart.find((a) => String(a.code) === String(g.guess))?.name || null) : null;

  const finish = async (result, said) => {
    const r = await settle(g, result, said);
    if (!r) { setNote(BANK_CHAT_COPY.couldNot); return; }
    onDone(g, result.kind === "account" ? BANK_CHAT_COPY.filed(result.name, g.count) : result.kind === "personal" ? BANK_CHAT_COPY.filedPersonal(g.count) : (result.why && BANK_CHAT_COPY.teamWhy[result.why]) || BANK_CHAT_COPY.sentTeam);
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
  const chip = { padding: "7px 12px", borderRadius: 999, fontSize: 13, border: "1px solid var(--sc-border-2)", background: "transparent", color: "var(--sc-text)", cursor: busy ? "default" : "pointer" };

  return (
    <div data-owner-line-group={g.key}>
      <div data-cfo-question style={{ fontSize: 16, fontWeight: 600, color: "var(--sc-text)", lineHeight: 1.4, letterSpacing: -0.2 }}>{bankLineQuestion(g)}</div>
      {bankCategoryLabel(g.bankCategory) && <div data-bank-calls style={{ fontSize: 12, color: "var(--sc-text-mut)", marginTop: 3 }}>{BANK_CHAT_COPY.bankCalls(bankCategoryLabel(g.bankCategory))}</div>}
      {thread.map((x, i) => (
        <div key={i} data-chat-line={x.who} style={{ fontSize: 13.5, marginTop: 8, lineHeight: 1.45, color: x.who === "owner" ? "var(--sc-text-2)" : "var(--sc-text)", paddingLeft: x.who === "owner" ? 12 : 0, borderLeft: x.who === "owner" ? "2px solid var(--sc-border-2)" : "none" }}>{x.text}</div>
      ))}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
        {guessName && !thread.length && <button data-chat-guess disabled={busy} onClick={() => tap({ kind: "account", code: String(g.guess), name: guessName }, guessName)} style={{ ...chip, borderColor: "var(--sc-gold)" }}>{BANK_CHAT_COPY.guess(guessName)}</button>}
        {!g.moneyIn && <button data-chat-personal disabled={busy} onClick={() => tap({ kind: "personal" }, "personal")} style={chip}>{BANK_CHAT_COPY.personal}</button>}
        <button data-chat-team disabled={busy} onClick={() => tap({ kind: "team" }, "")} style={{ ...chip, color: "var(--sc-text-mut)" }}>{BANK_CHAT_COPY.askTeam}</button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(text); }} style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <input data-chat-input aria-label={bankLineQuestion(g)} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} placeholder={BANK_CHAT_COPY.placeholder}
          style={{ flex: 1, minWidth: 0, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 10, padding: "10px 12px", color: "var(--sc-text)", fontSize: 14, outline: "none" }} />
        <button type="submit" data-chat-send disabled={busy || !text.trim()} style={{ padding: "10px 15px", borderRadius: 10, fontSize: 13.5, fontWeight: 600, border: "none", background: busy || !text.trim() ? "var(--sc-border)" : "var(--sc-gold)", color: busy || !text.trim() ? "var(--sc-text-mut)" : "var(--sc-on-accent)", cursor: busy || !text.trim() ? "default" : "pointer" }}>{busy ? BANK_CHAT_COPY.thinking : BANK_CHAT_COPY.send}</button>
      </form>
      {note && <div style={{ fontSize: 12, color: "var(--sc-warning)", marginTop: 6 }}>{note}</div>}
      {canSkip && <button data-chat-skip disabled={busy} onClick={() => onSkip(g.key)} style={{ marginTop: 10, background: "none", border: "none", padding: 0, fontSize: 12.5, color: "var(--sc-text-mut)", cursor: busy ? "default" : "pointer" }}>{STACK_COPY.skip} →</button>}
    </div>
  );
}

const STACK_CSS = `
@keyframes scCardIn{from{opacity:.4;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}
@keyframes scCardOut{0%{opacity:1;transform:none}100%{opacity:0;transform:translateX(70%) rotate(5deg)}}
@keyframes scCheckPop{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.15);opacity:1}100%{transform:scale(1)}}
.sc-qcard-in{animation:scCardIn .32s cubic-bezier(.2,.8,.2,1)}
.sc-qcard-out{animation:scCardOut .42s cubic-bezier(.5,0,.75,0) forwards}
.sc-qcheck{animation:scCheckPop .45s cubic-bezier(.2,.9,.3,1.3)}
.sc-qmeter-fill{transition:width .5s cubic-bezier(.2,.8,.2,1)}
@media (prefers-reduced-motion: reduce){
  .sc-qcard-in,.sc-qcheck{animation:none}
  .sc-qcard-out{animation:scFade .2s forwards}
  @keyframes scFade{to{opacity:0}}
  .sc-qmeter-fill{transition:none}
}`;

export default function OwnerBankLines() {
  const { statementExceptions, CHART_OF_ACCOUNTS, interpretBankLineAnswer, settleBankLineGroup, isViewer, navSeat, clarificationQueue, setClarificationQueue, uploadQueue } = useERP();
  const chart = CHART_OF_ACCOUNTS || [];
  const groups = React.useMemo(() => ownerLineGroups(statementExceptions || [], { chart }), [statementExceptions, chart]);
  const items = React.useMemo(() => homeQuestionItems(clarificationQueue || [], groups), [clarificationQueue, groups]);
  const [done, setDone] = React.useState([]);          // { key, text, total, count } — answered this visit
  const [skipped, setSkipped] = React.useState([]);    // keys sent to the back
  const [leaving, setLeaving] = React.useState(null);  // { it, text } — the card sliding away
  const [hidden, setHidden] = React.useState(false);   // "Done" on the all-caught-up card
  const timer = React.useRef(null);
  const ref = React.useRef(null);
  React.useEffect(() => () => clearTimeout(timer.current), []);
  // The questions come to the owner (C374, without the pop-up): new document questions once the uploads have
  // settled, or "Answer these" on the waiting list → the stack scrolls into view (only if it isn't already).
  const docIds = items.filter((x) => x.type === "doc").map((x) => x.key).join("|");
  const seenDocs = React.useRef(null);
  const queueIdle = !(uploadQueue || []).some((q) => q && (q.status === "pending" || q.status === "classifying" || q.status === "processing"));
  const bringIntoView = () => {
    const el = ref.current;
    if (!el || typeof window === "undefined") return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.top > window.innerHeight * 0.6) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  React.useEffect(() => {
    const prev = seenDocs.current;
    seenDocs.current = docIds;
    if (prev === null || !queueIdle) { if (!queueIdle) seenDocs.current = prev; return; }
    const before = new Set(prev ? prev.split("|") : []);
    if (docIds && docIds.split("|").some((k) => !before.has(k))) { setHidden(false); setTimeout(bringIntoView, 50); }
  }, [docIds, queueIdle]);
  React.useEffect(() => {
    const onOpen = () => { setHidden(false); setTimeout(bringIntoView, 50); };
    window.addEventListener("sc:open-stepper", onOpen);
    return () => window.removeEventListener("sc:open-stepper", onOpen);
  }, []);
  if (isViewer || !interpretBankLineAnswer || !settleBankLineGroup || (navSeat && navSeat.isReviewerSeat)) return null;

  const openNow = new Set(items.map((x) => x.key));
  // a bank group stays listed until the bank lines reload, so an answered one is hidden by its key; a document
  // question is open while it is unresolved — and if a refused booking puts it back, it is open (and unsorted) again
  const bankDone = done.filter((d) => d.key.startsWith("bank:")).map((d) => d.key);
  const counted = done.filter((d) => d.key.startsWith("bank:") || !openNow.has(d.key));
  const open = stackOrder(items, { skipped, doneKeys: [...bankDone, ...(leaving ? [leaving.it.key] : [])] });
  const meter = stackMeter([...counted, ...(leaving && !counted.some((d) => d.key === leaving.it.key) ? [{ key: leaving.it.key, total: leaving.it.total, count: leaving.it.count }] : [])], open);
  if (!open.length && !counted.length && !leaving) return null;
  if (!open.length && !leaving && hidden) return null;
  const last = leaving ? leaving.text : counted.length ? counted[counted.length - 1].text : null;
  const hasDoc = open.some((x) => x.type === "doc");

  const onDone = (it, text) => {
    setLeaving({ it, text });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setDone((d) => [...d.filter((x) => x.key !== it.key), { key: it.key, text, total: it.total, count: it.count }]);
      setLeaving(null);
      // the card's own clean-up timer went with it when it left the stack: drop the answered question here
      if (it.type === "doc" && setClarificationQueue) setClarificationQueue((prev) => (prev || []).filter((c) => !(String(c.id) === String(it.item.id) && c.resolved)));
    }, 420);
  };
  const onSkip = (key) => setSkipped((s) => [...s.filter((k) => k !== key), key]);
  const top = open[0];
  const behind = Math.min(2, Math.max(0, open.length - 1));
  const card = { background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 16, padding: "18px 20px", boxShadow: "0 8px 24px rgba(0,0,0,0.10)" };
  const leavingTitle = leaving ? (leaving.it.type === "doc" ? STACK_COPY.docTitle(leaving.it.item.invoice) : bankLineQuestion(leaving.it.g)) : "";

  // ── all caught up ──
  if (!top && !leaving) {
    return (
      <section ref={ref} data-owner-bank-lines data-stack-done aria-label={STACK_COPY.doneTitle} style={{ ...card, marginBottom: 20, textAlign: "center", padding: "26px 20px" }}>
        <style>{STACK_CSS}</style>
        <div className="sc-qcheck" style={{ width: 52, height: 52, borderRadius: "50%", background: "var(--sc-success)", color: "var(--sc-on-accent)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 12px" }}><Icon name="check" size={28} strokeWidth={2.6} /></div>
        <div style={{ fontSize: 18, fontWeight: 700, color: "var(--sc-text)", letterSpacing: -0.3 }}>{STACK_COPY.doneTitle}</div>
        <div style={{ fontSize: 13, color: "var(--sc-text-2)", marginTop: 6, lineHeight: 1.5 }}>{STACK_COPY.doneSub(meter)}</div>
        <button data-stack-dismiss onClick={() => setHidden(true)} style={{ marginTop: 14, padding: "8px 18px", borderRadius: 10, fontSize: 13, fontWeight: 600, border: "1px solid var(--sc-border-2)", background: "transparent", color: "var(--sc-text)", cursor: "pointer" }}>{STACK_COPY.doneDismiss}</button>
      </section>
    );
  }

  const waitingCount = open.reduce((n, x) => n + x.count, 0);
  return (
    <section ref={ref} id="clarification-section" data-owner-bank-lines aria-label={hasDoc ? STACK_COPY.titleMixed(open.length) : STACK_COPY.title(waitingCount)} style={{ marginBottom: 22, scrollMarginTop: 16 }}>
      <style>{STACK_CSS}</style>
      {/* header + the meter: what is actually sorted, never a "health" bar */}
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: "var(--sc-text)", display: "flex", alignItems: "center", gap: 8 }}><Icon name={hasDoc ? "chat" : "card"} size={18} style={{ color: "var(--sc-gold)" }} />{hasDoc ? STACK_COPY.titleMixed(open.length) : STACK_COPY.title(waitingCount)}</div>
        <div data-stack-meter-text style={{ fontSize: 12.5, color: "var(--sc-text-2)", fontWeight: 600 }}>{STACK_COPY.meter(meter)}</div>
      </div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={meter.total} aria-valuenow={meter.answered} aria-label={STACK_COPY.meter(meter)} style={{ height: 6, borderRadius: 999, background: "var(--sc-surface-2)", overflow: "hidden" }}>
        <div data-stack-meter className="sc-qmeter-fill" style={{ height: "100%", width: `${meter.pct}%`, background: "var(--sc-success)", borderRadius: 999 }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", fontSize: 12, color: "var(--sc-text-mut)", marginTop: 6, minHeight: 16 }}>
        <span data-stack-receipt style={{ color: last ? "var(--sc-success)" : "var(--sc-text-mut)" }}>{last ? `✓ ${last}` : STACK_COPY.sub}</span>
        {meter.lines > 0 && <span data-stack-filed>{STACK_COPY.filed(meter)}</span>}
      </div>

      {/* the stack: the top card, the next ones peeking out behind it */}
      <div style={{ position: "relative", marginTop: 12, paddingBottom: behind * 7 }}>
        {Array.from({ length: behind }).map((_, i) => (
          <div key={`edge${i}`} aria-hidden="true" style={{ position: "absolute", left: 10 * (i + 1), right: 10 * (i + 1), bottom: (behind - 1 - i) * 7, height: 24, background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 14, opacity: 1 - 0.3 * (i + 1), zIndex: 0 }} />
        ))}
        {top && (
          <div key={top.key} data-stack-card={top.type} className="sc-qcard-in" style={{ ...card, position: "relative", zIndex: 1 }}>
            <div style={{ fontSize: 11.5, color: "var(--sc-text-mut)", marginBottom: 6 }}>{STACK_COPY.more(open.length - 1)}</div>
            {top.type === "doc"
              ? <ClarificationCard item={top.item} bare onSettled={(text) => onDone(top, text)} onSkip={open.length > 1 ? () => onSkip(top.key) : undefined} />
              : <GroupChat g={top.g} chart={chart} interpret={interpretBankLineAnswer} settle={settleBankLineGroup} onDone={(g, text) => onDone(top, text)} onSkip={() => onSkip(top.key)} canSkip={open.length > 1} />}
          </div>
        )}
        {leaving && (
          <div key={`out-${leaving.it.key}`} className="sc-qcard-out" aria-hidden="true" style={{ ...card, position: top ? "absolute" : "relative", top: 0, left: 0, right: 0, zIndex: 2 }}>
            <div style={{ fontSize: 16, fontWeight: 600, color: "var(--sc-text)", lineHeight: 1.4 }}>{leavingTitle}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 14, color: "var(--sc-success)", fontWeight: 600 }}>
              <span className="sc-qcheck" style={{ width: 24, height: 24, borderRadius: "50%", background: "var(--sc-success)", color: "var(--sc-on-accent)", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Icon name="check" size={15} strokeWidth={2.6} /></span>{leaving.text}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
