// ═════════════════════════════════════════════════════════════════════════════
// C810 — THE ASSISTANT SAYS IT IS THERE (operator, 2026-12-01: "lets make it very clear that the ask chatbot is
// there to help. i like the note on the transactions tab that says 'ask if you need help'"). Three pieces:
//   · the floating button is labelled ("✦ Ask"), not a bare star;
//   · a one-line "Ask →" note at the foot of Home, Reports and Taxes, like the one Transactions already had;
//   · the first time someone signs in, a small bubble next to the button says what it is for — once, then never
//     again on that browser (a convenience kept in browser storage; nothing breaks without it).
// Pure: the words, which page gets which note, and whether the bubble shows.
// ═════════════════════════════════════════════════════════════════════════════
import { MONEY_PAGE_COPY } from "./moneyPage.js";

export const ASK_FAB = { label: "Ask", close: "Close" };

// One line per page, in the owner's words: what they'd be stuck on there, and that the assistant answers it.
export const ASK_HINTS = {
  home: "Not sure what something means, or where to find it? The assistant explains your books in plain English and can fix things for you.",
  reports: "Want a number explained, or a different view of it? The assistant can walk you through any report.",
  tax: "Questions about what you'll owe or what you can write off? The assistant can answer from your own books.",
  money: MONEY_PAGE_COPY.askHint,
};
export const ASK_BUTTON = MONEY_PAGE_COPY.askButton;
export const askHintFor = (view) => ASK_HINTS[view === "dashboard" ? "home" : view] || null;

// The first-visit bubble.
export const ASK_NUDGE_KEY = "sc.askNudgeSeen";
export const ASK_NUDGE = {
  title: "Questions? Just ask.",
  body: "What a charge was, how much tax to set aside, where something went — ask in your own words.",
  dismiss: "Got it",
};
// Shown only when the books have loaded, the chat is closed, and this browser hasn't seen it.
export function showAskNudge({ seen, chatOpen, loaded }) {
  return !!loaded && !chatOpen && !seen;
}
