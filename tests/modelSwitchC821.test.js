// ★★ C821 — the AI moves to Claude Sonnet 5.5 and Claude Haiku 5.5 with thinking off (as the old models ran), the
// settings each model accepts, a refusal fallback, and reply headroom for the newer tokenizer.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { PROFILES, buildAnthropicPayload, MODEL_SETTINGS, previousModelPayload } from "../supabase/functions/ai-proxy/aiProfiles.js";

describe("C821 — the newer models", () => {
  const models = new Set(Object.values(PROFILES).map((p) => p.model));
  it("★★ every profile is on one of the two newer models — nothing left on Sonnet 4.6 / Haiku 4.5", () => {
    expect([...models].sort()).toEqual(["claude-haiku-5-5", "claude-sonnet-5-5"]);
  });
  it("★★★ Sonnet 5.5: thinking off the way it accepts (`between_tools`, never `disabled` — a 400), effort high (the most `between_tools` allows), the fallback and its beta", () => {
    const b = buildAnthropicPayload("categorize-bank", { messages: [{ role: "user", content: "x" }], slots: {} });
    expect(b.payload).toMatchObject({ model: "claude-sonnet-5-5", thinking: { type: "between_tools" }, output_config: { effort: "high" }, fallbacks: "default" });
    expect(b.payload.max_tokens).toBe(Math.ceil(6000 * 1.35));
    expect(b.betas).toEqual(["server-side-fallback-2026-07-01"]);
    expect(Object.keys(b.payload.thinking)).toEqual(["type"]);   // nothing else may ride with between_tools
  });
  it("★★★ Haiku 5.5: thinking disabled (it would otherwise spend the 20-token reply), no beta, no headroom", () => {
    const k = Object.keys(PROFILES).find((key) => PROFILES[key].model === "claude-haiku-5-5");
    const b = buildAnthropicPayload(k, { messages: [{ role: "user", content: "x" }], slots: {} });
    expect(b.payload).toMatchObject({ model: "claude-haiku-5-5", thinking: { type: "disabled" }, max_tokens: 20 });
    expect(b.payload.fallbacks).toBeUndefined();
    expect(b.betas).toEqual([]);
  });
  it("★★ nothing the newer models reject is sent: no sampling settings, no forced tool choice", () => {
    for (const key of Object.keys(PROFILES)) {
      const p = buildAnthropicPayload(key, { messages: [{ role: "user", content: "x" }], slots: {}, temperature: 0.2, tool_choice: { type: "any" } }).payload;
      for (const f of ["temperature", "top_p", "top_k", "tool_choice"]) expect(p[f]).toBeUndefined();
    }
  });
  it("★★ the proxy sends the beta header the payload asks for", () => {
    const src = readFileSync("supabase/functions/ai-proxy/index.ts", "utf8");
    expect(src).toContain('...(withBetas.length ? { "anthropic-beta": withBetas.join(",") } : {}),');
    expect(src).toContain("let upstream = await send(outbound, betas);");
    expect(MODEL_SETTINGS["claude-sonnet-5-5"].tokenHeadroom).toBe(1.35);
  });
  it("★★★ the safety net: a request the new model refuses as invalid goes once more to the model it replaced, without the new settings", () => {
    const b = buildAnthropicPayload("categorize-bank", { messages: [{ role: "user", content: "x" }], slots: {} });
    expect(b.previous).toMatchObject({ model: "claude-sonnet-4-6", max_tokens: 6000, messages: b.payload.messages, system: b.payload.system });
    for (const f of ["thinking", "output_config", "fallbacks"]) expect(b.previous[f]).toBeUndefined();
    expect(previousModelPayload({ model: "claude-haiku-5-5", thinking: { type: "disabled" }, max_tokens: 20 }, 20)).toEqual({ model: "claude-haiku-4-5-20251001", max_tokens: 20 });
    expect(previousModelPayload({ model: "something-else" })).toBeNull();
    const src = readFileSync("supabase/functions/ai-proxy/index.ts", "utf8");
    expect(src).toContain("if (upstream.status === 400 && previous) {");
    expect(src).toContain("upstream = await send(previous, []);");
  });
});
