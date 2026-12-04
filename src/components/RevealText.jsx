import React from "react";

// ─────────────────────────────────────────────────────────────────────────────
// C833 — A NEW REPLY APPEARS AS IF TYPED, FAST. Operator: "have the bot replies show up as the
// bot types them… I don't want to slow down the process, I want it to feel smooth and fast."
//
// The whole answer has already arrived when this starts, so nothing waits on it: the reveal only
// paces what is already there — about 250 characters a second, a whole word at a time, never
// longer than a second for any reply. Only a reply that arrived while the chat was open is
// revealed; history (and a reply already revealed once) shows whole. Reduced motion → whole.
// ─────────────────────────────────────────────────────────────────────────────

export const REVEAL_MS_PER_CHAR = 4;
export const REVEAL_MIN_MS = 250;
export const REVEAL_MAX_MS = 1000;

export const revealDuration = (len) => Math.min(REVEAL_MAX_MS, Math.max(REVEAL_MIN_MS, Math.round((len || 0) * REVEAL_MS_PER_CHAR)));

// How much of the text shows `elapsed` ms in: proportional, rounded UP to the end of the word.
export function revealedLength(text, elapsed, duration = revealDuration(String(text || "").length)) {
  const s = String(text || "");
  if (elapsed >= duration) return s.length;
  if (elapsed <= 0) return 0;
  let n = Math.ceil((s.length * elapsed) / duration);
  while (n < s.length && !/\s/.test(s[n])) n++;
  return n;
}

const revealed = new Set();   // ids already revealed this session — reopening the chat never replays them

export default function RevealText({ id, text, onGrow }) {
  const s = String(text || "");
  const reduce = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const skip = !id || revealed.has(id) || reduce || typeof window === "undefined";
  const [n, setN] = React.useState(skip ? s.length : 0);
  React.useEffect(() => {
    if (skip) return undefined;
    const duration = revealDuration(s.length);
    const start = performance.now();
    let raf = 0;
    const tick = (now) => {
      const k = revealedLength(s, now - start, duration);
      setN(k);
      if (onGrow) onGrow();
      if (k < s.length) raf = requestAnimationFrame(tick);
      else revealed.add(id);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); revealed.add(id); };
  }, [id, s]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <>{n >= s.length ? s : s.slice(0, n)}</>;
}
