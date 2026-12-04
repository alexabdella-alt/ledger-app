// C830 — the chat box wraps and grows as you type; the assistant's picture is Shadow's logo.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ChatComposer, { isSendKey, composerFit, COMPOSER_MAX_HEIGHT } from "../src/components/ChatComposer.jsx";
import ShadowAvatar from "../src/components/ShadowAvatar.jsx";

const app = readFileSync("src/App.jsx", "utf8");
const composer = readFileSync("src/components/ChatComposer.jsx", "utf8");

describe("C830 — the chat box wraps and grows", () => {
  it("★★ it is a text area (wraps), one line to start, not a one-line input", () => {
    const html = renderToStaticMarkup(<ChatComposer onSend={() => true} />);
    expect(html).toMatch(/<textarea[^>]*class="sc-chat-input"/);
    expect(html).toMatch(/rows="1"/);
    expect(html).not.toMatch(/<input/);
    expect(html).toMatch(/resize:none/);
  });
  it("★★ it grows with the text up to about six lines, then scrolls", () => {
    expect(composerFit(42)).toEqual({ height: 42, scrolls: false });
    expect(composerFit(102)).toEqual({ height: 102, scrolls: false });
    expect(composerFit(COMPOSER_MAX_HEIGHT)).toEqual({ height: COMPOSER_MAX_HEIGHT, scrolls: false });
    expect(composerFit(400)).toEqual({ height: COMPOSER_MAX_HEIGHT, scrolls: true });
    expect(COMPOSER_MAX_HEIGHT).toBeGreaterThanOrEqual(120);
    // re-measured on every change of the text, so it shrinks back after a send clears it
    expect(composer).toMatch(/useLayoutEffect\(\(\) => \{[\s\S]*?el\.style\.height = "auto";[\s\S]*?composerFit\(el\.scrollHeight\)[\s\S]*?\}, \[text\]\);/);
  });
  it("★ Enter sends; Shift+Enter makes a new line; a word still being composed is not a send", () => {
    expect(isSendKey({ key: "Enter" })).toBe(true);
    expect(isSendKey({ key: "Enter", shiftKey: true })).toBe(false);
    expect(isSendKey({ key: "Enter", nativeEvent: { isComposing: true } })).toBe(false);
    expect(isSendKey({ key: "a" })).toBe(false);
    // and the Enter that sends does not also leave a new line in the box
    expect(composer).toMatch(/if \(!isSendKey\(e\)\) return; e\.preventDefault\(\); send\(\);/);
  });
  it("the send button stays at the bottom beside a tall box", () => {
    expect(composer).toMatch(/className="sc-composer"[^>]*alignItems: "flex-end"/);
  });
});

describe("C830 — the assistant's picture is the logo, not a blank white square", () => {
  it("★★ the avatar draws the eclipse mark on the dark tile", () => {
    const html = renderToStaticMarkup(<ShadowAvatar size={28} />);
    expect(html).toMatch(/<svg/);
    expect(html).toMatch(/background:var\(--sc-surface-2\)/);
    expect(html).not.toMatch(/✦/);
  });
  it("★★ header, each reply and the 'thinking' row all use it — no ✦ on an off-white tile left", () => {
    expect((app.match(/<ShadowAvatar /g) || []).length).toBe(3);
    expect(app).not.toMatch(/background:"linear-gradient\(135deg,var\(--sc-gold\),var\(--sc-gold\)\)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:1\d(, flexShrink:0)?[^}]*\}\}>✦<\/div>/);
  });
});
