import React from "react";
import { useERP } from "./ERPContext";
import { askHintFor, ASK_BUTTON } from "../lib/askHint";

// C810 — "Can't find something? … Ask →" at the foot of a page. Opens the assistant.
export default function AskHint({ view, text }) {
  const { setChatOpen } = useERP();
  const line = text || askHintFor(view);
  if (!line || !setChatOpen) return null;
  return (
    <div data-ask-hint={view || ""} style={{ marginTop: 18, fontSize: 13, lineHeight: 1.5, color: "var(--sc-text-2)" }}>
      <span aria-hidden="true" style={{ color: "var(--sc-gold)", marginRight: 6 }}>✦</span>
      {line}{" "}
      <button onClick={() => setChatOpen(true)} style={{ background: "none", border: "none", padding: 0, color: "var(--sc-gold)", fontWeight: 600, cursor: "pointer", fontSize: 13 }}>{ASK_BUTTON}</button>
    </div>
  );
}
