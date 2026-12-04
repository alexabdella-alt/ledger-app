// ─────────────────────────────────────────────────────────────────────────────
// THE CHAT'S TOOL LOOP (C831), pulled out of `runAIBrain` so it can be run in a test.
//
// ★★ THE INCIDENT (2026-12-04, live audit log). Asked to move six NordVPN charges, the model
// called a TOOL named "none" instead of putting the change in its answer's `actions` array. The
// loop answered "Unknown tool: none", and the model then wrote "I'll resend the change as a
// proper request… a confirmation card will appear" — in prose, with no action. No card was
// staged, nothing moved, and the owner was told to look for a card that did not exist.
//
// Two fixes here, one in `chatReply.js`:
//  1. A tool call NAMED AFTER AN ACTION (recode, add_rule, …) is taken as that action. It goes
//     through exactly the same gate as one in the actions array (`routeAIActions`: a change to
//     the books is staged behind the owner's Confirm), so nothing is trusted more than before;
//     the change simply arrives instead of being lost to the wrong channel.
//  2. "none", or an action call with nothing in it, gets a tool result that says what to do
//     (finish the answer and put the change in "actions") instead of a bare "Unknown tool".
// ─────────────────────────────────────────────────────────────────────────────
import { AI_ALLOWED_ACTIONS_SET } from "./aiCapabilities";
import { promisesConfirmCard } from "./chatReply";

export const ACTION_IS_NOT_A_TOOL =
  'That is not a tool. To change something, finish with your JSON answer and put the change in its "actions" array — the app then shows the owner a card to confirm. Do not tell the owner a card is coming unless you put the change in "actions".';
export const ACTION_RECEIVED =
  "Received. The app will handle this change after your answer (a change to the books is shown to the owner on a card to confirm). Do not send it again — finish your answer.";

// What a tool call means: a real tool (null), or an action sent through the wrong channel.
export function actionFromToolCall(name, input) {
  if (!AI_ALLOWED_ACTIONS_SET.has(name)) return null;
  const body = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  if (name === "none" || !Object.keys(body).length) return { action: null, result: { note: ACTION_IS_NOT_A_TOOL } };
  return { action: { ...body, type: name }, result: { note: ACTION_RECEIVED } };
}

// The answer's actions plus any that came as tool calls, each once.
export function mergeActions(actions = [], extra = []) {
  const out = [];
  const seen = new Set();
  for (const a of [...(Array.isArray(actions) ? actions : []), ...(extra || [])]) {
    if (!a) continue;
    const k = JSON.stringify(a);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(a);
  }
  return out;
}

// Run the loop: call → run any tools → feed the results back → … → the final text.
// `callModel(messages)` returns the proxy's response; `runTool(name, input)` a real tool's result;
// `capResult(out)` the tool_result content. Returns { text, toolActions }.
export async function runToolLoop({ messages, callModel, runTool, capResult = (o) => JSON.stringify(o), onToolCall = null, maxTurns = 6 }) {
  const msgs = messages.map((m) => ({ ...m }));
  const toolActions = [];
  let lastText = "";
  for (let turn = 0; turn < maxTurns; turn++) {
    const data = await callModel(msgs);
    const blocks = Array.isArray(data && data.content) ? data.content : [];
    const tb = [...blocks].reverse().find((b) => b.type === "text");
    if (tb && tb.text) lastText = tb.text;
    const toolUses = blocks.filter((b) => b.type === "tool_use");
    if (data && data.stop_reason === "tool_use" && toolUses.length) {
      msgs.push({ role: "assistant", content: blocks });
      const toolResults = [];
      for (const tu of toolUses) {
        let out;
        try {
          if (onToolCall) onToolCall(tu.name, tu.input || {});
          const asAction = actionFromToolCall(tu.name, tu.input || {});
          if (asAction) { if (asAction.action) toolActions.push(asAction.action); out = asAction.result; }
          else out = await runTool(tu.name, tu.input || {});
        } catch (e) { out = { error: String((e && e.message) || e) }; }
        toolResults.push({ type: "tool_result", tool_use_id: tu.id, content: capResult(out) });
      }
      msgs.push({ role: "user", content: toolResults });
      continue;
    }
    if (!lastText) throw new Error("Empty tool-loop response");
    return { text: lastText, toolActions, finished: true };
  }
  return { text: lastText, toolActions, finished: false };
}

// ★★ C832 — PAST ANSWERS GO BACK TO THE MODEL IN THE SHAPE IT MUST ANSWER IN. Only the reply text
// of each earlier answer is kept, so the model saw a conversation of plain prose and, a few turns
// in, answered in plain prose too — with no "actions" — while still saying "a confirm card will
// appear" (live, 2026-12-04: four turns in a row, no action, no card). Each earlier answer now
// goes back as {"reply": …, "actions": []}, so the format it is copying is the right one.
export function asModelHistory(history = []) {
  return (history || []).filter((m) => m && (m.role === "user" || m.role === "assistant")).map((m) => (
    m.role === "assistant"
      ? { role: "assistant", content: JSON.stringify({ reply: String(m.content || ""), actions: [] }) }
      : { role: "user", content: String(m.content || "") }
  ));
}

// An answer that promises a confirm card but carries no change gets ONE more chance to send it.
const isChange = (a) => a && a.type && !["none", "navigate", "render_chart", "export_csv", "render_summary"].includes(a.type);
export function needsActionRepair(parsed = {}) {
  return !(parsed.actions || []).some(isChange) && promisesConfirmCard(parsed.reply);
}
export const ACTION_REPAIR_PROMPT =
  '(This message is from the app, not the owner.) Your last answer told the owner a card is coming for them to confirm, but it had no change in "actions", so no card was made. Answer again as the JSON object {"reply": "...", "actions": [...]} with the change in "actions" — for example {"type":"recode","invoiceIds":["<ids from search_transactions>"],"gl_code":"<code>","gl_name":"<name>"}. If you are not making a change, answer without mentioning a card.';
