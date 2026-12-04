// C831 — a change the assistant sends as a tool call is kept, and the chat never promises a card it didn't make.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { actionFromToolCall, mergeActions, runToolLoop, ACTION_IS_NOT_A_TOOL, ACTION_RECEIVED } from "../src/lib/aiToolLoop.js";
import { guardUnmadeCard, promisesConfirmCard, UNMADE_CARD_COPY } from "../src/lib/chatReply.js";
import { routeAIActions } from "../src/lib/aiActionGate.js";

const NORD_REPLY = "I can't see a confirmation yet, so I'll resend the change as a proper request.\n\nAll six NordVPN charges ($77.94 total) will move to Technology & Software (SaaS). A confirmation card will appear for you to approve. I'm also setting a vendor rule so future NordVPN charges go there automatically.";

describe("C831 — an action sent through the tool channel", () => {
  it("★★ a real tool is a tool; an action name is an action", () => {
    expect(actionFromToolCall("search_transactions", { vendor: "NordVPN" })).toBe(null);
    const r = actionFromToolCall("recode", { invoiceIds: ["a1", "a2"], gl_code: "6500", gl_name: "Technology & Software" });
    expect(r.action).toEqual({ invoiceIds: ["a1", "a2"], gl_code: "6500", gl_name: "Technology & Software", type: "recode" });
    expect(r.result.note).toBe(ACTION_RECEIVED);
  });
  it("★★ the incident: 'none' (or an empty action) gets told what to do, not 'Unknown tool'", () => {
    expect(actionFromToolCall("none", {})).toEqual({ action: null, result: { note: ACTION_IS_NOT_A_TOOL } });
    expect(actionFromToolCall("recode", {})).toEqual({ action: null, result: { note: ACTION_IS_NOT_A_TOOL } });
    expect(actionFromToolCall("none", { reason: "nothing to do" })).toEqual({ action: null, result: { note: ACTION_IS_NOT_A_TOOL } });   // "none" is never an action, with or without a body
    expect(ACTION_IS_NOT_A_TOOL).toMatch(/"actions"/);
  });
  it("★★★ a recode sent as a tool call is still staged behind the owner's Confirm", () => {
    const { action } = actionFromToolCall("recode", { invoiceIds: ["a1"], gl_code: "6500" });
    const routed = routeAIActions([action]);
    expect(routed.stage).toEqual([action]);
    expect(routed.execute).toEqual([]);
  });
  it("the answer's actions and the tool-call ones are merged, each once", () => {
    const a = { type: "recode", invoiceIds: ["a1"], gl_code: "6500" };
    const b = { type: "add_rule", vendor: "NordVPN", gl_code: "6500" };
    expect(mergeActions([a], [a, b])).toEqual([a, b]);
    expect(mergeActions(undefined, [b])).toEqual([b]);
  });
  it("★★ run end to end: a recode tool call then a prose answer → the recode is returned", async () => {
    const turns = [
      { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "search_transactions", input: { vendor: "NordVPN" } }] },
      { stop_reason: "tool_use", content: [{ type: "text", text: "Moving them now." }, { type: "tool_use", id: "t2", name: "recode", input: { invoiceIds: ["a1"], gl_code: "6500" } }] },
      { stop_reason: "end_turn", content: [{ type: "text", text: '{"reply":"All six will move — confirm below.","actions":[]}' }] },
    ];
    const seen = []; let i = 0; const ran = [];
    const out = await runToolLoop({
      messages: [{ role: "user", content: "move them" }],
      callModel: async (m) => { seen.push(m); return turns[i++]; },
      runTool: async (name) => { ran.push(name); return { rows: [] }; },
    });
    expect(out.finished).toBe(true);
    expect(out.toolActions).toEqual([{ invoiceIds: ["a1"], gl_code: "6500", type: "recode" }]);
    expect(ran).toEqual(["search_transactions"]);   // the action was never run as a tool
    const lastToolResult = seen[2][seen[2].length - 1].content[0];
    expect(lastToolResult).toMatchObject({ type: "tool_result", tool_use_id: "t2" });
    expect(lastToolResult.content).toContain("Received");
  });
  it("★ wired into runAIBrain: the loop's tool actions join the parsed ones", () => {
    const ai = readFileSync("src/lib/ai.js", "utf8");
    expect(ai).toMatch(/const loop = await runLoop\(baseMessages\);/);
    expect(ai).toMatch(/parsed\.actions = mergeActions\(parsed\.actions, loop\.toolActions\);/);
    expect(ai).toMatch(/p2\.actions = mergeActions\(p2\.actions, again\.toolActions\);/);
  });
});

describe("C831 — no promise of a card that wasn't made", () => {
  it("★★★ the live reply is caught and replaced when nothing was staged", () => {
    expect(promisesConfirmCard(NORD_REPLY)).toBe(true);
    expect(guardUnmadeCard(NORD_REPLY, { staged: false })).toBe(UNMADE_CARD_COPY);
  });
  it("★★ a reply whose card WAS made is left alone", () => {
    expect(guardUnmadeCard(NORD_REPLY, { staged: true })).toBe(NORD_REPLY);
  });
  it("★ the usual phrasings are caught; ordinary answers are not", () => {
    for (const t of ["I'll delete the Acme $47 charge from Jun 9 — confirm below.", "Tap Confirm to record it.", "A card should appear shortly.", "It'll pop up for you to approve."])
      expect(promisesConfirmCard(t)).toBe(true);
    for (const t of ["You've paid NordVPN 6 times, $12.99 each.", "Your card balance is $1,804.77.", "Can you confirm whether it's personal or business?"])
      expect(promisesConfirmCard(t)).toBe(false);
  });
  it("★ the chat's reply goes through it", () => {
    const app = readFileSync("src/App.jsx", "utf8");
    expect(app).toMatch(/const guardedReply = guardUnmadeCard\(result\.reply, \{ staged: !!staged \}\);/);   // C832 — computed once, logged when it fires
    expect(app).toMatch(/composeAssistantReply\(\{ reply: guardedReply, actionFailures, actionSummary \}\)/);
  });
});
