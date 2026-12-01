import React from "react";
import { fmtMoney, fmtDate } from "../lib/format";
import { recurringQuestion, receiptQuestion, STACK_COPY } from "../lib/questionStack";
import { PERSONAL_SORT_COPY } from "../lib/personalSort";
import { ACCOUNT_USE_COPY, LEFT_OUT_COPY, USES } from "../lib/accountUse";
import { RECEIPTS_COPY } from "../lib/toldPurchase";
import Icon from "./Icon";

// ═════════════════════════════════════════════════════════════════════════════
// C796 — THE REST OF WHAT HOME ASKS, AS CARDS IN THE ONE STACK (operator: "shouldn't we have this in the cards
// section? Otherwise it's just questions all over the screen. Same with the receipts thing below."). Each card only
// ASKS: it hands the answer to the stack (`onAnswer`), which moves on at once and saves behind it (C793), and brings
// the card back if the save fails. Same look as the bank-line and document cards.
// ═════════════════════════════════════════════════════════════════════════════
const Q = ({ children }) => <div data-cfo-question style={{ fontSize: 16, fontWeight: 600, color: "var(--sc-text)", lineHeight: 1.4, letterSpacing: -0.2 }}>{children}</div>;
const Sub = ({ children }) => <div style={{ fontSize: 12.5, color: "var(--sc-text-2)", marginTop: 4, lineHeight: 1.5 }}>{children}</div>;
const Note = ({ text }) => (text ? <div data-card-note style={{ fontSize: 12.5, color: "var(--sc-warning)", marginBottom: 8 }}>{text}</div> : null);
const primary = { padding: "9px 15px", borderRadius: 10, fontSize: 13.5, fontWeight: 600, border: "none", background: "var(--sc-gold)", color: "var(--sc-on-accent)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 7 };
const quiet = { padding: "9px 14px", borderRadius: 10, fontSize: 13.5, fontWeight: 500, border: "1px solid var(--sc-border-2)", background: "transparent", color: "var(--sc-text)", cursor: "pointer" };
export const RECEIPTS_KIND = "Receipts to add";   // the assistant's guide names it (aiProfiles: Home shows "Receipts to add")
const Skip = ({ onSkip }) => (onSkip ? <button data-chat-skip onClick={onSkip} style={{ marginTop: 12, background: "none", border: "none", padding: 0, fontSize: 12.5, color: "var(--sc-text-mut)", cursor: "pointer" }}>{STACK_COPY.skip} →</button> : null);

// "Tectra Inc has charged you $500.00 every month … Set it up as a regular charge?"
export function RecurringCard({ r, note, onAnswer, onSkip }) {
  return (
    <div data-stack-recurring={r.vendorKey || r.vendor}>
      <Note text={note} />
      <Q>{recurringQuestion(r)}</Q>
      <Sub>We'll expect it each month, so a missing or different charge stands out.</Sub>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
        <button data-recurring-yes onClick={() => onAnswer("yes")} style={primary}>{STACK_COPY.recurringYes}</button>
        <button data-recurring-no onClick={() => onAnswer("no")} style={quiet}>{STACK_COPY.recurringNo}</button>
      </div>
      <Skip onSkip={onSkip} />
    </div>
  );
}

// "Do you have the receipt for Tectra Inc · $500.00?" — a photo or file, or "I don't have one".
export function ReceiptCard({ x, note, onAnswer, onSkip }) {
  const file = React.useRef(null);
  return (
    <div data-stack-receipt-card={x.entryId}>
      <Note text={note} />
      <div data-card-kind style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.4, color: "var(--sc-gold)", textTransform: "uppercase", marginBottom: 6 }}>{RECEIPTS_KIND}</div>
      <Q>{receiptQuestion(x)}</Q>
      <Sub>{fmtDate(x.date)}{x.told ? ` · ${RECEIPTS_COPY.told}` : ""} · Needed for anything $75 or more; a photo is fine.</Sub>
      {/* No `capture`: on a phone this offers the camera AND the photo library (screenshots, emailed PDFs). */}
      <input ref={file} type="file" accept="image/*,.pdf,.heic,.heif" style={{ display: "none" }}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onAnswer("add", f); }} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
        <button data-receipt-add onClick={() => file.current?.click()} style={primary}><Icon name="camera" size={15} />Add receipt</button>
        <button data-receipt-skip onClick={() => onAnswer("none")} style={quiet}>I don't have one</button>
      </div>
      <Skip onSkip={onSkip} />
    </div>
  );
}

// "Were these personal?" — the week's personal-looking charges, ticked; untick what was business.
export function PersonalCard({ items = [], note, onAnswer, onSkip }) {
  const [unticked, setUnticked] = React.useState(() => new Set());
  const personalIds = new Set(items.filter((i) => !unticked.has(i.entryId)).map((i) => i.entryId));
  const toggle = (id) => setUnticked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return (
    <div data-stack-personal>
      <Note text={note} />
      <Q>{PERSONAL_SORT_COPY.title(items.length)}</Q>
      <Sub>{PERSONAL_SORT_COPY.sub}</Sub>
      <div style={{ marginTop: 8 }}>
        {items.map((it) => {
          const on = !unticked.has(it.entryId);
          return (
            <label key={it.entryId} data-personal-item={it.entryId} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderTop: "1px solid var(--sc-surface-2)", cursor: "pointer" }}>
              <input type="checkbox" checked={on} onChange={() => toggle(it.entryId)} style={{ width: 18, height: 18, accentColor: "var(--sc-gold)", flexShrink: 0 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 500, color: "var(--sc-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.vendor} · {fmtMoney(it.amount)}</div>
                <div style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 2 }}>{fmtDate(it.date)} · {on ? "personal" : "business"}</div>
              </div>
            </label>
          );
        })}
      </div>
      <button data-personal-save onClick={() => onAnswer(items, personalIds)} style={{ ...primary, marginTop: 10 }}>{PERSONAL_SORT_COPY.save(personalIds.size)}</button>
      <div style={{ fontSize: 12, color: "var(--sc-text-mut)", marginTop: 10, lineHeight: 1.5 }}>{PERSONAL_SORT_COPY.separate}</div>
      <Skip onSkip={onSkip} />
    </div>
  );
}

// ★ C812 — "How do you use U.S. Bank Credit Card ••9314?" — three choices, each saying what it means.
export function AccountUseCard({ acct = {}, note, onAnswer, onSkip }) {
  const name = `${acct.name || "this account"}${acct.last4 && !String(acct.name || "").includes(acct.last4) ? ` ••${acct.last4}` : ""}`;
  return (
    <div data-stack-account-use={acct.id}>
      <Note text={note} />
      <Q>{ACCOUNT_USE_COPY.question(name)}</Q>
      <Sub>{ACCOUNT_USE_COPY.sub}</Sub>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
        {USES.map((u) => (
          <button key={u} data-account-use={u} onClick={() => onAnswer(u)} style={{ ...quiet, textAlign: "left", display: "block", padding: "11px 14px" }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{ACCOUNT_USE_COPY.options[u].label}</div>
            <div style={{ fontSize: 12.5, color: "var(--sc-text-2)", marginTop: 2, fontWeight: 400 }}>{ACCOUNT_USE_COPY.options[u].hint}</div>
          </button>
        ))}
      </div>
      <Skip onSkip={onSkip} />
    </div>
  );
}

// ★ C812 — "We left 12 charges out of your business" — unticked; tick what was business.
export function LeftOutCard({ items = [], note, onAnswer, onSkip }) {
  const [ticked, setTicked] = React.useState(() => new Set());
  const toggle = (id) => setTicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return (
    <div data-stack-left-out>
      <Note text={note} />
      <Q>{LEFT_OUT_COPY.title(items.length)}</Q>
      <Sub>{LEFT_OUT_COPY.sub}</Sub>
      <div style={{ marginTop: 8 }}>
        {items.map((it) => {
          const on = ticked.has(it.entryId);
          return (
            <label key={it.entryId} data-left-out-item={it.entryId} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", borderTop: "1px solid var(--sc-surface-2)", cursor: "pointer" }}>
              <input type="checkbox" checked={on} onChange={() => toggle(it.entryId)} style={{ width: 18, height: 18, accentColor: "var(--sc-gold)", flexShrink: 0 }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 500, color: "var(--sc-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{it.vendor} · {fmtMoney(it.amount)}</div>
                <div style={{ fontSize: 12, color: "var(--sc-text-2)", marginTop: 2 }}>{fmtDate(it.date)} · {on ? "business" : "personal"}</div>
              </div>
            </label>
          );
        })}
      </div>
      <button data-left-out-save onClick={() => onAnswer(items, ticked)} style={{ ...primary, marginTop: 10 }}>{LEFT_OUT_COPY.apply(ticked.size)}</button>
      <Skip onSkip={onSkip} />
    </div>
  );
}
