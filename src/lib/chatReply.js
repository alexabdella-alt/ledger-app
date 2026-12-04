// The chatbot must NEVER claim an action succeeded unless the underlying write actually
// committed. The AI's free-text `reply` is generated BEFORE/independent of tool execution
// (it predicts success), so it can't be trusted as the success signal on its own. This
// composes the message shown to the user from the VERIFIED result of the action loop:
// if any mutating action failed to commit, surface that instead of the AI's optimistic
// "✓ done." (Trust-layer principle — never report a write that didn't happen; ties O60.)
export function composeAssistantReply({ reply, actionFailures = [], actionSummary = [] } = {}) {
  if (Array.isArray(actionFailures) && actionFailures.length) {
    // A failure is either a bare label (most callers) or `{ label, reason }`.
    const failed = actionFailures.map((f) => (f && f.label) || f).join(", ");
    const applied = (actionSummary && actionSummary.length)
      ? ` (Other changes did apply: ${actionSummary.join("; ")}.)`
      : "";
    // ★★ C546 — THE TAIL NAMED A CAUSE NOBODY HAD ESTABLISHED. "check your connection/permissions"
    // was appended to EVERY failure, and the live one it was appended to was neither: the
    // executor had resolved no transactions at all. §9 forbids exactly this (a claim about the
    // world derived from nothing), and `O114` records what it costs — an invented reason made a
    // whole drive undiagnosable, because everyone went looking where the sentence pointed.
    // A failure whose reason we KNOW says it; one we do not is left unexplained rather than
    // explained wrongly.
    const reason = actionFailures.map((f) => (f && f.reason) || "").find(Boolean);
    const tail = reason ? ` ${reason}` : " Nothing else changed.";
    return `That didn't go through — I couldn't save ${failed}, so ${actionFailures.length === 1 ? "it wasn't" : "those weren't"} changed.${applied}${tail}`;
  }
  return reply || "Done!";
}

// ★★ C831 — THE CHAT NEVER PROMISES A CARD IT DID NOT MAKE. The model writes its reply before
// the app decides anything, and on 2026-12-04 it wrote "a confirmation card will appear for you
// to approve" while sending no change at all — the owner looked for a card that did not exist.
// When the reply promises a card and the app staged none, the promise is replaced with what
// actually happened (the §9 rule: describe from the record, never from the intent).
export const UNMADE_CARD_COPY =
  "I meant to set that change up for you to confirm, but it didn't come through, so nothing has changed. Ask me once more, or change it yourself on the Transactions page.";
const CARD_PROMISE = /\b(confirm(?:ation)?\s+(?:card|below|button)|card\s+(?:will|should)\s+(?:appear|show)|(?:appear|show up|pop up)\s+for you to\s+(?:approve|confirm)|for you to (?:approve|confirm)|(?:tap|click|press|hit)\s+confirm|approve (?:it|the change|the changes) below)\b/i;
export function promisesConfirmCard(reply) {
  return CARD_PROMISE.test(String(reply || ""));
}
export function guardUnmadeCard(reply, { staged = false } = {}) {
  return !staged && promisesConfirmCard(reply) ? UNMADE_CARD_COPY : reply;
}
