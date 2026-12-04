import React from "react";
import { EclipseMark } from "./AuthScreen";

// C830 — the assistant's picture is Shadow's own logo (the eclipse, as on the sign-in screen and
// the app icon) on the dark tile. It was a ✦ in the default light text colour on a --sc-gold
// fill, and --sc-gold became off-white in C764, so the tile read as a blank white square.
// The mark's shadow disc is --sc-surface-2, the tile's own colour, so the eclipse reads cleanly.
export default function ShadowAvatar({ size = 28, radius = 8 }) {
  return (
    <div aria-hidden="true" data-shadow-avatar style={{
      width: size, height: size, borderRadius: radius, flexShrink: 0,
      background: "var(--sc-surface-2)", border: "1px solid var(--sc-border-2)",
      display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box",
    }}>
      <EclipseMark size={Math.round(size * 0.86)} />
    </div>
  );
}
