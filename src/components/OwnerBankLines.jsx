import React from "react";
import { useERP } from "./ERPContext";
import { ownerLineGroups, categoryChoices } from "../lib/bankLineSort";
import { SPLIT_COPY, cleanPct } from "../lib/billSplit";   // C819
import { bankLineQuestion, BANK_CHAT_COPY, groupLines, groupSubset, GROUP_DETAIL_MIN, GROUP_DETAIL_COPY } from "../lib/bankLineChat";
import { specialChoices } from "../lib/specialLines";
import { bankCategoryLabel } from "../lib/bankCategories";
import { stackOrder, stackMeter, homeQuestionItems, savingText, bankOutcomeText, STACK_COPY, answerRecord, addToAnswerLog, freshAnswerLog, changePrompt, ANSWER_LOG_COPY, chargeLabel } from "../lib/questionStack";
import { ClarificationCard } from "./ClarificationFlow";
import { RecurringCard, ReceiptCard, PersonalCard, AccountUseCard, LeftOutCard } from "./StackCards";
import { personalCandidates, personalSortDue, PERSONAL_SHOW } from "../lib/personalSort";
import { accountsToAsk, leftOutCandidates, leftOutDue, LEFT_OUT_SHOW, ACCOUNT_USE_COPY, LEFT_OUT_COPY } from "../lib/accountUse";   // C812
import { connectedAccountIds } from "../lib/bankFeed";
import { receiptsToAdd } from "../lib/toldPurchase";
import { todayLocal, fmtMoney } from "../lib/format";
import Icon from "./Icon";

// ═════════════════════════════════════════════════════════════════════════════
// C785 → C788 → C790 — "WHAT WERE THESE FOR?", ON HOME, AS A STACK OF CARDS. Each vendor group the app
// couldn't categorise is one card with one question from the CFO ("What were the 6 payments to Tectra Inc
// ($3,000) for?"); the next ones peek out behind it. The owner answers in their own words — or taps our
// best guess, "It was personal", or "Not sure — ask our team". If the words aren't enough, one follow-up
// comes back on the same card. A settled card slides away with a one-line receipt, the meter fills with
// what is actually sorted (count and dollars), and the last one ends on "You're all caught up". "Skip for
// now" sends a card to the back. The owner always answers (C786); the team only gets what the owner sends.
// Nothing for a view-only teammate.
// ★ C790 — the questions about UPLOADED documents ride the same stack (first, since each holds a booking):
// the same card that asks them anywhere else (`ClarificationCard`), framed by the stack. They replace the
// pop-up on the owner's Home — when new ones arrive (or "Answer these" is tapped) the stack scrolls into view.
// ★★ C793 — INSTANT, AND STILL EXACT (operator: "it needs to be more instant and fluid … easy and friendly for the
// user, but not sacrificing accuracy for transactions"). The card leaves the moment the owner answers and the next
// one is already there; the save runs behind it (bank answers one at a time, in order). Nothing claims success
// before the books say so: the line under the meter reads "Filing it under Utilities…" until the write lands, then
// "✓ Got it — filed…". A save that fails brings its card BACK to the front, saying so — never a silent drop.
// ═════════════════════════════════════════════════════════════════════════════
export function GroupChat({ g, chart, interpret, onAnswer, onSkip, canSkip, initialNote, autoFocus, legalForm = "", canSplit = false }) {
  const [thread, setThread] = React.useState([]);   // { who: "owner"|"cfo", text }
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);     // only while reading typed words — an answer itself never waits
  const [note, setNote] = React.useState(initialNote || null);
  const input = React.useRef(null);
  React.useEffect(() => { if (autoFocus && input.current) try { input.current.focus({ preventScroll: true }); } catch { /* old browsers */ } }, []); // eslint-disable-line
  const guessName = g.guess ? (chart.find((a) => String(a.code) === String(g.guess))?.name || null) : null;
  // ★ C816 — "See all 36": the payments behind the question; untick the ones that were something else
  const [listOpen, setListOpen] = React.useState(false);
  const [unticked, setUnticked] = React.useState(() => new Set());
  const rows = React.useMemo(() => groupLines(g), [g]);
  const tickedIds = unticked.size ? rows.filter((r) => !unticked.has(r.id)).map((r) => r.id) : null;   // null = all of them
  const scope = tickedIds ? groupSubset(g, tickedIds) : g;
  const toggle = (id) => setUnticked((u) => { const n = new Set(u); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const none = tickedIds && tickedIds.length === 0;
  React.useEffect(() => { setUnticked(new Set()); }, [g.count]);   // the ticked ones were answered: what's left starts ticked again
  // ★ C819 — "Part business, part personal": how much, and what the business part was for
  const [splitOpen, setSplitOpen] = React.useState(false);
  const [splitPct, setSplitPct] = React.useState(50);
  const spendCats = React.useMemo(() => categoryChoices(chart, false).filter((c) => !/^71[05]0$/.test(c.code)), [chart]);
  const [splitCode, setSplitCode] = React.useState(() => (g.guess && !g.moneyIn ? String(g.guess) : ""));
  const splitOk = canSplit && !g.moneyIn && !g.special;
  // ★ C803 — cash, a tax, big equipment: one tap for each thing it could be, in place of the guess and "personal"
  const special = g.special ? specialChoices(g, { chart, legalForm }) : [];

  const send = async (said) => {
    const words = String(said || "").trim();
    if (!words || busy) return;
    const next = [...thread, { who: "owner", text: words }];
    setThread(next); setText(""); setNote(null); setBusy(true);
    let result = null;
    try { result = await interpret(scope, next); } catch { result = { kind: "error" }; }
    setBusy(false);
    if (!result || result.kind === "error") { setNote(BANK_CHAT_COPY.couldNot); return; }
    if (result.kind === "question") { setThread([...next, { who: "cfo", text: result.text }]); return; }
    if (result.kind === "split" && !result.code) { setSplitPct(result.pct); setSplitOpen(true); return; }   // C819 — the share was said; which category is asked below
    onAnswer(result, words, true, tickedIds);
  };
  const tap = (result, said) => { if (!none) onAnswer(result, said, false, tickedIds); };
  const chip = { padding: "7px 12px", borderRadius: 999, fontSize: 13, border: "1px solid var(--sc-border-2)", background: "transparent", color: "var(--sc-text)", cursor: "pointer" };

  return (
    <div data-owner-line-group={g.key}>
      {note && <div data-card-note style={{ fontSize: 12.5, color: "var(--sc-warning)", marginBottom: 8 }}>{note}</div>}
      <div data-cfo-question style={{ fontSize: 16, fontWeight: 600, color: "var(--sc-text)", lineHeight: 1.4, letterSpacing: -0.2 }}>{bankLineQuestion(scope)}</div>
      {bankCategoryLabel(g.bankCategory) && <div data-bank-calls style={{ fontSize: 12, color: "var(--sc-text-mut)", marginTop: 3 }}>{BANK_CHAT_COPY.bankCalls(bankCategoryLabel(g.bankCategory))}</div>}
      {(g.count || 0) >= GROUP_DETAIL_MIN && (
        <div data-group-detail style={{ marginTop: 8 }}>
          <button data-group-see-all onClick={() => setListOpen((o) => !o)} style={{ background: "none", border: "none", padding: 0, fontSize: 12.5, color: "var(--sc-gold)", fontWeight: 600, cursor: "pointer" }}>
            {listOpen ? GROUP_DETAIL_COPY.hide : GROUP_DETAIL_COPY.seeAll(g.count)}{tickedIds ? ` · ${GROUP_DETAIL_COPY.selected(tickedIds.length, g.count)}` : ""}
          </button>
          {listOpen && (
            <div style={{ marginTop: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 12, color: "var(--sc-text-2)", marginBottom: 4 }}>
                <span style={{ flex: "1 1 220px" }}>{GROUP_DETAIL_COPY.hint}</span>
                <button onClick={() => setUnticked(unticked.size ? new Set() : new Set(rows.map((r) => r.id)))} style={{ background: "none", border: "none", padding: 0, fontSize: 12, color: "var(--sc-gold)", cursor: "pointer" }}>{unticked.size ? GROUP_DETAIL_COPY.all : GROUP_DETAIL_COPY.none}</button>
              </div>
              <div style={{ maxHeight: 260, overflowY: "auto", borderTop: "1px solid var(--sc-surface-2)" }}>
                {rows.map((r) => (
                  <label key={r.id} data-group-line={r.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 2px", borderBottom: "1px solid var(--sc-surface-2)", cursor: "pointer" }}>
                    <input type="checkbox" checked={!unticked.has(r.id)} onChange={() => toggle(r.id)} style={{ width: 16, height: 16, accentColor: "var(--sc-gold)", flexShrink: 0 }} />
                    <span style={{ fontSize: 12.5, color: "var(--sc-text-2)", width: 48, flexShrink: 0 }}>{r.when}</span>
                    <span style={{ fontSize: 12.5, color: "var(--sc-text)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.words}</span>
                    <span style={{ fontSize: 12.5, fontFamily: "'DM Mono',monospace", color: "var(--sc-text)", flexShrink: 0 }}>{fmtMoney(r.amount)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {thread.map((x, i) => (
        <div key={i} data-chat-line={x.who} className="sc-qline" style={{ fontSize: 13.5, marginTop: 8, lineHeight: 1.45, color: x.who === "owner" ? "var(--sc-text-2)" : "var(--sc-text)", paddingLeft: x.who === "owner" ? 12 : 0, borderLeft: x.who === "owner" ? "2px solid var(--sc-border-2)" : "none" }}>{x.text}</div>
      ))}
      {busy && <div data-chat-typing aria-label={BANK_CHAT_COPY.thinking} className="sc-qline" style={{ marginTop: 8, display: "flex", gap: 4 }}>{[0, 1, 2].map((d) => <span key={d} className="sc-qdot" style={{ animationDelay: `${d * 0.15}s` }} />)}</div>}
      {!busy && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
          {special.map((c) => <button key={c.key} data-chat-special={c.key} onClick={() => tap(c.result, c.label)} style={chip}>{c.label}</button>)}
          {!special.length && guessName && !thread.length && <button data-chat-guess onClick={() => tap({ kind: "account", code: String(g.guess), name: guessName }, guessName)} style={{ ...chip, borderColor: "var(--sc-gold)" }}>{BANK_CHAT_COPY.guess(guessName)}</button>}
          {!special.length && !g.moneyIn && <button data-chat-personal onClick={() => tap({ kind: "personal" }, "personal")} style={chip}>{BANK_CHAT_COPY.personal}</button>}
          {splitOk && <button data-chat-split onClick={() => setSplitOpen((o) => !o)} style={{ ...chip, ...(splitOpen ? { borderColor: "var(--sc-gold)" } : {}) }}>{SPLIT_COPY.chip}</button>}
          <button data-chat-team onClick={() => tap({ kind: "team" }, "")} style={{ ...chip, color: "var(--sc-text-mut)" }}>{BANK_CHAT_COPY.askTeam}</button>
        </div>
      )}
      {splitOk && splitOpen && !busy && (
        <div data-split-panel style={{ marginTop: 10, padding: "12px", borderRadius: 10, border: "1px solid var(--sc-border-2)", background: "var(--sc-surface-2)" }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--sc-text)", marginBottom: 8 }}>{SPLIT_COPY.ask}</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            {SPLIT_COPY.presets.map((p) => <button key={p} data-split-preset={p} onClick={() => setSplitPct(p)} style={{ ...chip, ...(Number(splitPct) === p ? { borderColor: "var(--sc-gold)", fontWeight: 600 } : {}) }}>{p}%</button>)}
            <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, color: "var(--sc-text-2)" }}>
              <input data-split-pct type="number" min="1" max="99" step="1" value={splitPct} onChange={(e) => setSplitPct(e.target.value)} style={{ width: 64, background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "6px 8px", color: "var(--sc-text)", fontSize: 13 }} />%
            </label>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13, color: "var(--sc-text-2)", marginTop: 10 }}>
            {SPLIT_COPY.forWhat}
            <select data-split-category value={splitCode} onChange={(e) => setSplitCode(e.target.value)} style={{ background: "var(--sc-surface)", border: "1px solid var(--sc-border-2)", borderRadius: 8, padding: "6px 8px", color: "var(--sc-text)", fontSize: 13, maxWidth: "100%" }}>
              <option value="">Choose…</option>
              {spendCats.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </label>
          <button data-split-save disabled={!cleanPct(splitPct) || !splitCode || none} onClick={() => { const c = spendCats.find((x) => x.code === splitCode); tap({ kind: "split", pct: cleanPct(splitPct), code: splitCode, name: c ? c.name : null }, `${cleanPct(splitPct)}% business`); }}
            style={{ marginTop: 10, padding: "8px 14px", borderRadius: 9, fontSize: 13, fontWeight: 600, border: "none", background: cleanPct(splitPct) && splitCode ? "var(--sc-gold)" : "var(--sc-border)", color: cleanPct(splitPct) && splitCode ? "var(--sc-on-accent)" : "var(--sc-text-mut)", cursor: cleanPct(splitPct) && splitCode ? "pointer" : "default" }}>
            {cleanPct(splitPct) ? SPLIT_COPY.save(cleanPct(splitPct)) : SPLIT_COPY.ask}
          </button>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); send(text); }} style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <input ref={input} data-chat-input aria-label={bankLineQuestion(g)} value={text} onChange={(e) => setText(e.target.value)} placeholder={BANK_CHAT_COPY.placeholder} enterKeyHint="send"
          style={{ flex: 1, minWidth: 0, background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)", borderRadius: 10, padding: "10px 12px", color: "var(--sc-text)", fontSize: 14, outline: "none" }} />
        <button type="submit" data-chat-send disabled={busy || !text.trim()} style={{ padding: "10px 15px", borderRadius: 10, fontSize: 13.5, fontWeight: 600, border: "none", background: busy || !text.trim() ? "var(--sc-border)" : "var(--sc-gold)", color: busy || !text.trim() ? "var(--sc-text-mut)" : "var(--sc-on-accent)", cursor: busy || !text.trim() ? "default" : "pointer" }}>{BANK_CHAT_COPY.send}</button>
      </form>
      {canSkip && <button data-chat-skip onClick={() => onSkip(g.key)} style={{ marginTop: 10, background: "none", border: "none", padding: 0, fontSize: 12.5, color: "var(--sc-text-mut)", cursor: "pointer" }}>{STACK_COPY.skip} →</button>}
    </div>
  );
}

const STACK_CSS = `
@keyframes scCardIn{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}
@keyframes scCardOut{0%{opacity:1;transform:none}100%{opacity:0;transform:translateX(60%) rotate(4deg)}}
@keyframes scCheckPop{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.15);opacity:1}100%{transform:scale(1)}}
@keyframes scLineIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes scDot{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
.sc-qcard-in{animation:scCardIn .2s cubic-bezier(.2,.8,.2,1)}
.sc-qcard-out{animation:scCardOut .26s cubic-bezier(.5,0,.75,0) forwards;pointer-events:none}
.sc-qcheck{animation:scCheckPop .4s cubic-bezier(.2,.9,.3,1.3)}
.sc-qline{animation:scLineIn .18s ease-out}
.sc-qdot{width:6px;height:6px;border-radius:50%;background:var(--sc-text-2);display:inline-block;animation:scDot 1s infinite ease-in-out}
.sc-qmeter-fill{transition:width .35s cubic-bezier(.2,.8,.2,1)}
@media (prefers-reduced-motion: reduce){
  .sc-qcard-in,.sc-qcheck,.sc-qline{animation:none}
  .sc-qcard-out{animation:scFade .15s forwards}
  @keyframes scFade{to{opacity:0}}
  .sc-qdot{animation:none;opacity:.6}
  .sc-qmeter-fill{transition:none}
}`;

const OUT_MS = 260;

// ★ C797 — "What we just did": each answer, where it went, and "Change" (opens the assistant on it).
export function AnswerLog({ log = [], onChange, onClear }) {
  const [all, setAll] = React.useState(false);
  if (!log.length) return null;
  const shown = all ? log : log.slice(0, 4);
  return (
    <div data-answer-log style={{ marginTop: 14, background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 14, padding: "12px 16px" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--sc-text)" }}>{ANSWER_LOG_COPY.title}</div>
        {onClear && <button data-answer-log-clear onClick={onClear} style={{ background: "none", border: "none", padding: 0, fontSize: 12, color: "var(--sc-text-mut)", cursor: "pointer" }}>{ANSWER_LOG_COPY.clear}</button>}
      </div>
      <div style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 2 }}>{onChange && shown.some((r) => r.changeable) ? ANSWER_LOG_COPY.sub : ANSWER_LOG_COPY.subNoChange}</div>
      {shown.map((r) => (
        <div key={r.key} data-answer-log-row={r.type} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "9px 0", borderTop: "1px solid var(--sc-surface-2)", marginTop: 6 }}>
          <span style={{ width: 18, height: 18, borderRadius: "50%", background: "var(--sc-success-soft)", color: "var(--sc-success)", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}><Icon name="check" size={12} strokeWidth={2.6} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--sc-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.title}</div>
            <div style={{ fontSize: 12.5, color: "var(--sc-text-2)", lineHeight: 1.45, marginTop: 1 }}>{r.text}</div>
          </div>
          {r.changeable && onChange && <button data-answer-change onClick={() => onChange(r)} style={{ flexShrink: 0, padding: "5px 11px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: "transparent", border: "1px solid var(--sc-border-2)", color: "var(--sc-text)", cursor: "pointer" }}>{ANSWER_LOG_COPY.change}</button>}
        </div>
      ))}
      {log.length > 4 && <button onClick={() => setAll((a) => !a)} style={{ marginTop: 4, background: "none", border: "none", padding: 0, fontSize: 12.5, fontWeight: 600, color: "var(--sc-gold)", cursor: "pointer" }}>{all ? ANSWER_LOG_COPY.less : ANSWER_LOG_COPY.more(log.length - 4)}</button>}
    </div>
  );
}
const logKey = (cid) => (cid ? `sc.answerLog.${cid}` : null);
const readLog = (cid) => { try { const k = logKey(cid); return k ? freshAnswerLog(JSON.parse(window.localStorage.getItem(k) || "[]")) : []; } catch { return []; } };
const writeLog = (cid, log) => { try { const k = logKey(cid); if (k) window.localStorage.setItem(k, JSON.stringify(log)); } catch { /* storage blocked: the log lasts the visit */ } };
const PERSONAL_TITLE = "Were these personal?";   // the slide-away; the next card is already in place underneath

export default function OwnerBankLines() {
  const { statementExceptions, CHART_OF_ACCOUNTS, interpretBankLineAnswer, settleBankLineGroup, isViewer, clarificationQueue, setClarificationQueue, uploadQueue,
    recurringSuggestions, acceptRecurringSuggestion, dismissRecurringSuggestion, invoices, docLibrary, attachReceipt, waiveReceipt, rules, sortPersonalCharges,
    currentCompany, setChatPrefill, setChatOpen, companySettings, splitReady, bankAccounts, bankConnections, saveAccountUse, sortLeftOut, getAccountByRole } = useERP();
  const cid = currentCompany?.id || null;
  const [answerLog, setAnswerLog] = React.useState(() => readLog(cid));
  React.useEffect(() => { setAnswerLog(readLog(cid)); }, [cid]);
  const logAnswer = (it, text) => setAnswerLog((prev) => { const next = addToAnswerLog(prev, answerRecord(it, text)); writeLog(cid, next); return next; });
  const clearLog = () => { setAnswerLog([]); writeLog(cid, []); };
  const askToChange = (rec) => { if (setChatPrefill) setChatPrefill({ at: Date.now(), text: changePrompt(rec) }); if (setChatOpen) setChatOpen(true); };
  const chart = CHART_OF_ACCOUNTS || [];
  // C816 — payments answered on their own (part of a group) leave the group at once, before the lines reload
  const [answeredIds, setAnsweredIds] = React.useState(() => new Set());
  React.useEffect(() => { setAnsweredIds(new Set()); }, [cid]);
  const groups = React.useMemo(() => ownerLineGroups((statementExceptions || []).filter((e) => !answeredIds.has(String(e.id))), { chart, cardIds: new Set((bankAccounts || []).filter((b) => b && b.type === "credit_card").map((b) => String(b.id))) }), [statementExceptions, chart, answeredIds, bankAccounts]);
  // C796 — the rest of what Home asks: repeating charges, the weekly personal sort, receipts still to add
  const personal = React.useMemo(() => { const all = personalCandidates({ invoices: invoices || [], rules: rules || [], today: todayLocal() }); return sortPersonalCharges && personalSortDue(all) ? all.slice(0, PERSONAL_SHOW) : []; }, [invoices, rules, sortPersonalCharges]);
  // C812 — what each account is used for, and the charges left out of the business
  const accountUse = React.useMemo(() => (saveAccountUse ? accountsToAsk(bankAccounts || [], { connectedIds: connectedAccountIds(bankConnections || []), invoices: invoices || [] }).slice(0, 3) : []), [bankAccounts, bankConnections, invoices, saveAccountUse]);
  const drawCode = getAccountByRole?.("owners_draw")?.code || null;
  const leftOut = React.useMemo(() => { if (!sortLeftOut) return []; const all = leftOutCandidates({ invoices: invoices || [], bankAccounts: bankAccounts || [], drawCode, rules: rules || [], today: todayLocal() }); return leftOutDue(all) ? all.slice(0, LEFT_OUT_SHOW) : []; }, [invoices, bankAccounts, drawCode, rules, sortLeftOut]);
  const receipts = React.useMemo(() => (attachReceipt ? receiptsToAdd({ invoices: invoices || [], docs: docLibrary || [], today: todayLocal() }) : []), [invoices, docLibrary, attachReceipt]);
  const items = React.useMemo(() => homeQuestionItems(clarificationQueue || [], groups, { recurring: acceptRecurringSuggestion ? (Array.isArray(recurringSuggestions) ? recurringSuggestions : []) : [], personal, receipts, accountUse, leftOut }),
    [clarificationQueue, groups, recurringSuggestions, acceptRecurringSuggestion, personal, receipts, accountUse, leftOut]);
  const [done, setDone] = React.useState([]);          // { key, text, total, count } — saved this visit
  const [pending, setPending] = React.useState([]);    // { key, label, total, count } — answered, saving behind the stack
  const [failed, setFailed] = React.useState({});      // key → why it came back
  const [skipped, setSkipped] = React.useState([]);    // keys sent to the back
  const [leaving, setLeaving] = React.useState(null);  // { it, text } — the card sliding away (visual only)
  const [hidden, setHidden] = React.useState(false);   // "Done" on the all-caught-up card
  const [typedLast, setTypedLast] = React.useState(false);
  const outTimer = React.useRef(null);
  const pendingRef = React.useRef([]); pendingRef.current = pending;
  const chain = React.useRef(Promise.resolve());       // bank answers save one at a time, in the order given
  const ref = React.useRef(null);
  React.useEffect(() => () => clearTimeout(outTimer.current), []);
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
  if (isViewer || !interpretBankLineAnswer || !settleBankLineGroup) return null;

  // ── the three moments of an answer ──
  const begin = (it, label, typed = false) => {
    setTypedLast(typed);
    setFailed((f) => { if (!f[it.key]) return f; const n = { ...f }; delete n[it.key]; return n; });
    setPending((p) => [...p.filter((x) => x.key !== it.key), { key: it.key, label, total: it.total, count: it.count }]);
    setLeaving({ it, text: label });
    clearTimeout(outTimer.current);
    outTimer.current = setTimeout(() => setLeaving(null), OUT_MS);
  };
  const finish = (it, text) => {
    setPending((p) => p.filter((x) => x.key !== it.key));
    setDone((d) => [...d.filter((x) => x.key !== it.key), { key: it.key, text, total: it.total, count: it.count }]);
    logAnswer(it, text);   // C797 — kept in sight, with "Change"
    // the card's own clean-up timer went with it when it left the stack: drop the answered question here
    if (it.type === "doc" && setClarificationQueue) setClarificationQueue((prev) => (prev || []).filter((c) => !(String(c.id) === String(it.item.id) && c.resolved)));
  };
  const fail = (it, why) => {
    setPending((p) => p.filter((x) => x.key !== it.key));
    setFailed((f) => ({ ...f, [it.key]: why }));
  };
  // ★ C816 — an answer for SOME of a group's payments: those are filed and leave the card; the rest stay on it
  const answerBankPart = (it, result, said, ids) => {
    const sub = groupSubset(it.g, ids);
    const idSet = new Set(sub.lines.map((l) => String(l.id)));
    setAnsweredIds((prev) => new Set([...prev, ...idSet]));
    chain.current = chain.current.then(async () => {
      let r = null;
      try { r = await settleBankLineGroup(sub, result, said); } catch { r = null; }
      if (r) logAnswer({ ...it, key: `${it.key}#${[...idSet][0]}`, g: sub, total: sub.total, count: sub.count }, bankOutcomeText(result, sub.count));
      else { setAnsweredIds((prev) => { const n = new Set(prev); for (const id of idSet) n.delete(id); return n; }); setFailed((f) => ({ ...f, [it.key]: STACK_COPY.didNotSave })); }
    });
  };
  const answerBank = (it, result, said, typed, ids = null) => {
    if (ids && ids.length && ids.length < (it.g.count || 0)) return answerBankPart(it, result, said, ids);
    begin(it, savingText(result), typed);
    chain.current = chain.current.then(async () => {
      let r = null;
      try { r = await settleBankLineGroup(it.g, result, said); } catch { r = null; }
      if (r) finish(it, bankOutcomeText(result, it.g.count)); else fail(it, STACK_COPY.didNotSave);
    });
  };

  // C796 — any other card: move on at once, run the save, then the outcome (or the card comes back, saying so)
  const answer = (it, label, fn, okText, failText) => {
    begin(it, label);
    (async () => { let ok = false; try { ok = await fn(); } catch { ok = false; } if (ok) finish(it, okText); else fail(it, failText); })();
  };
  const answerRecurring = (it, choice) => (choice === "yes"
    ? answer(it, STACK_COPY.recurringSaving(it.r.vendor), () => acceptRecurringSuggestion(it.r), STACK_COPY.recurringDone(it.r.vendor), STACK_COPY.recurringFailed)
    : answer(it, STACK_COPY.recurringDeclined(it.r.vendor), async () => { dismissRecurringSuggestion && dismissRecurringSuggestion(it.r, false); return true; }, STACK_COPY.recurringDeclined(it.r.vendor), STACK_COPY.recurringFailed));
  const answerReceipt = (it, choice, file) => (choice === "add"
    ? answer(it, STACK_COPY.receiptSaving, () => attachReceipt(file, it.x.entry), STACK_COPY.receiptDone(it.x.vendor), STACK_COPY.receiptFailed)
    : answer(it, STACK_COPY.receiptWaived(it.x.vendor), () => waiveReceipt(it.x.entry), STACK_COPY.receiptWaived(it.x.vendor), STACK_COPY.receiptFailed));
  const answerAccountUse = (it, use) => answer(it, ACCOUNT_USE_COPY.saving, () => saveAccountUse(it.acct.id, use), ACCOUNT_USE_COPY.saved(it.acct.name, use), ACCOUNT_USE_COPY.failed);
  const answerLeftOut = (it, list, ids) => answer(it, ACCOUNT_USE_COPY.saving, () => sortLeftOut(list, ids), LEFT_OUT_COPY.done(ids.size), ACCOUNT_USE_COPY.failed);
  const answerPersonal = (it, list, ids) => answer(it, STACK_COPY.personalSaving, () => sortPersonalCharges(list, ids), STACK_COPY.personalDone(ids.size), STACK_COPY.personalFailed);

  const openNow = new Set(items.map((x) => x.key));
  const pendingKeys = pending.map((x) => x.key);
  // a bank group stays listed until the bank lines reload, so a saved one is hidden by its key; a document question
  // is open while it is unresolved — and if a refused booking puts it back, it is open (and unsorted) again
  const bankDone = done.filter((d) => !d.key.startsWith("doc:")).map((d) => d.key);   // C796 — every kind but a document question is hidden by its key once saved
  const counted = done.filter((d) => !d.key.startsWith("doc:") || !openNow.has(d.key));
  const failedFirst = Object.keys(failed);
  const ordered = stackOrder(items, { skipped, doneKeys: [...bankDone, ...pendingKeys] });
  const open = [...ordered.filter((x) => failedFirst.includes(x.key)), ...ordered.filter((x) => !failedFirst.includes(x.key))];
  const meter = stackMeter([...counted, ...pending.filter((x) => !counted.some((d) => d.key === x.key))], open);
  if (!open.length && !counted.length && !pending.length && !leaving) {
    // nothing to ask: the recent answers stay in sight (and can be changed) until cleared or a week old
    return answerLog.length ? <section data-owner-bank-lines data-answers-only style={{ marginBottom: 20 }}><AnswerLog log={answerLog} onChange={askToChange} onClear={clearLog} /></section> : null;
  }
  if (!open.length && !pending.length && !leaving && hidden) return null;
  const saving = pending.length ? pending[pending.length - 1] : null;
  const last = counted.length ? counted[counted.length - 1].text : null;
  const hasDoc = open.some((x) => x.type !== "bank");   // anything but bank lines → "A few quick questions"
  const onSkip = (key) => setSkipped((s) => [...s.filter((k) => k !== key), key]);
  const top = open[0];
  const behind = Math.min(2, Math.max(0, open.length - 1));
  const card = { background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 16, padding: "18px 20px", boxShadow: "0 8px 24px rgba(0,0,0,0.10)" };
  const titleOf = (it) => it.type === "doc" ? STACK_COPY.docTitle(it.item.invoice) : it.type === "bank" ? bankLineQuestion(it.g)
    : it.type === "recurring" ? it.r.vendor : it.type === "receipt" ? chargeLabel(it.x) : PERSONAL_TITLE;
  const leavingTitle = leaving ? titleOf(leaving.it) : "";

  // ── all caught up (only once every save has landed) ──
  if (!top && !leaving && !pending.length) {
    return (
      <section ref={ref} data-owner-bank-lines data-stack-done aria-label={STACK_COPY.doneTitle} style={{ ...card, marginBottom: 20, textAlign: "center", padding: "26px 20px" }}>
        <style>{STACK_CSS}</style>
        <div className="sc-qcheck" style={{ width: 52, height: 52, borderRadius: "50%", background: "var(--sc-success)", color: "var(--sc-on-accent)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 12px" }}><Icon name="check" size={28} strokeWidth={2.6} /></div>
        <div style={{ fontSize: 18, fontWeight: 700, color: "var(--sc-text)", letterSpacing: -0.3 }}>{STACK_COPY.doneTitle}</div>
        <div style={{ fontSize: 13, color: "var(--sc-text-2)", marginTop: 6, lineHeight: 1.5 }}>{STACK_COPY.doneSub(meter)}</div>
        <button data-stack-dismiss onClick={() => setHidden(true)} style={{ marginTop: 14, padding: "8px 18px", borderRadius: 10, fontSize: 13, fontWeight: 600, border: "1px solid var(--sc-border-2)", background: "transparent", color: "var(--sc-text)", cursor: "pointer" }}>{STACK_COPY.doneDismiss}</button>
        <div style={{ textAlign: "left" }}><AnswerLog log={answerLog} onChange={askToChange} onClear={clearLog} /></div>
      </section>
    );
  }

  const waitingCount = open.reduce((n, x) => n + x.count, 0);
  const docHandlers = (it) => ({
    onPending: (started) => { if (started) begin(it, STACK_COPY.saving); else fail(it, STACK_COPY.didNotBook); },
    onSettled: (text) => {
      // an answer that books nothing (a duplicate, "personal", the GAAP path) settles without a pending step: slide it too
      if (!pendingRef.current.some((p) => p.key === it.key)) { setLeaving({ it, text }); clearTimeout(outTimer.current); outTimer.current = setTimeout(() => setLeaving(null), OUT_MS); }
      finish(it, text);
    },
  });
  return (
    <section ref={ref} id="clarification-section" data-owner-bank-lines aria-label={hasDoc ? STACK_COPY.titleMixed(open.length) : STACK_COPY.title(waitingCount)} style={{ marginBottom: 22, scrollMarginTop: 16 }}>
      <style>{STACK_CSS}</style>
      {/* header + the meter: what is actually sorted, never a "health" bar */}
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: "var(--sc-text)", display: "flex", alignItems: "center", gap: 8 }}><Icon name={hasDoc ? "chat" : "card"} size={18} style={{ color: "var(--sc-gold)" }} />{open.length ? (hasDoc ? STACK_COPY.titleMixed(open.length) : STACK_COPY.title(waitingCount)) : STACK_COPY.finishing}</div>
        <div data-stack-meter-text style={{ fontSize: 12.5, color: "var(--sc-text-2)", fontWeight: 600 }}>{STACK_COPY.meter(meter)}</div>
      </div>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={meter.total} aria-valuenow={meter.answered} aria-label={STACK_COPY.meter(meter)} style={{ height: 6, borderRadius: 999, background: "var(--sc-surface-2)", overflow: "hidden" }}>
        <div data-stack-meter className="sc-qmeter-fill" style={{ height: "100%", width: `${meter.pct}%`, background: "var(--sc-success)", borderRadius: 999 }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", fontSize: 12, color: "var(--sc-text-mut)", marginTop: 6, minHeight: 16 }}>
        <span data-stack-receipt aria-live="polite" style={{ color: saving ? "var(--sc-text-2)" : last ? "var(--sc-success)" : "var(--sc-text-mut)" }}>{saving ? saving.label : last ? `✓ ${last}` : STACK_COPY.sub}</span>
        {meter.lines > 0 && <span data-stack-filed>{STACK_COPY.filed(meter)}</span>}
      </div>

      {/* the stack: the top card, the next ones peeking out behind it */}
      <div style={{ position: "relative", marginTop: 12, paddingBottom: behind * 7, minHeight: top ? undefined : 0 }}>
        {Array.from({ length: behind }).map((_, i) => (
          <div key={`edge${i}`} aria-hidden="true" style={{ position: "absolute", left: 10 * (i + 1), right: 10 * (i + 1), bottom: (behind - 1 - i) * 7, height: 24, background: "var(--sc-surface)", border: "1px solid var(--sc-border)", borderRadius: 14, opacity: 1 - 0.3 * (i + 1), zIndex: 0 }} />
        ))}
        {top && (
          <div key={top.key} data-stack-card={top.type} className="sc-qcard-in" style={{ ...card, position: "relative", zIndex: 1 }}>
            <div style={{ fontSize: 11.5, color: "var(--sc-text-mut)", marginBottom: 6 }}>{STACK_COPY.more(open.length - 1)}</div>
            {top.type === "doc"
              ? <>{failed[top.key] && <div data-card-note style={{ fontSize: 12.5, color: "var(--sc-warning)", marginBottom: 8 }}>{failed[top.key]}</div>}
                  <ClarificationCard item={top.item} bare {...docHandlers(top)} onSkip={open.length > 1 ? () => onSkip(top.key) : undefined} /></>
              : top.type === "recurring" ? <RecurringCard r={top.r} note={failed[top.key] || null} onAnswer={(c) => answerRecurring(top, c)} onSkip={open.length > 1 ? () => onSkip(top.key) : null} />
              : top.type === "receipt" ? <ReceiptCard x={top.x} note={failed[top.key] || null} onAnswer={(c, f) => answerReceipt(top, c, f)} onSkip={open.length > 1 ? () => onSkip(top.key) : null} />
              : top.type === "accountUse" ? <AccountUseCard acct={top.acct} note={failed[top.key] || null} onAnswer={(u) => answerAccountUse(top, u)} onSkip={open.length > 1 ? () => onSkip(top.key) : null} />
              : top.type === "leftOut" ? <LeftOutCard items={top.items} note={failed[top.key] || null} onAnswer={(list, ids) => answerLeftOut(top, list, ids)} onSkip={open.length > 1 ? () => onSkip(top.key) : null} />
              : top.type === "personal" ? <PersonalCard items={top.items} note={failed[top.key] || null} onAnswer={(list, ids) => answerPersonal(top, list, ids)} onSkip={open.length > 1 ? () => onSkip(top.key) : null} />
              : <GroupChat g={top.g} chart={chart} canSplit={splitReady === true} legalForm={companySettings?.legalForm || ""} interpret={interpretBankLineAnswer} initialNote={failed[top.key] || null} autoFocus={typedLast}
                  onAnswer={(result, said, typed, ids) => answerBank(top, result, said, typed, ids)} onSkip={() => onSkip(top.key)} canSkip={open.length > 1} />}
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
      {/* ★ C797 — what each answer did, with "Change" */}
      <AnswerLog log={answerLog} onChange={askToChange} onClear={clearLog} />
    </section>
  );
}
