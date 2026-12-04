import { getAuthHeaders } from "./supabase";
import { DEFAULT_CHART_OF_ACCOUNTS, PROJECTS, AI_PROXY_URL } from "./constants";
import { formatProfileForPrompt } from "./clientProfile";
import { fmtSignedMoney, todayLocal } from "./format";
import { fetchLedger } from "./ledger";
import { perEntry } from "./txnPresent";
import { executeAITool } from "./aiTools";
import { runToolLoop, mergeActions, asModelHistory, needsActionRepair, ACTION_REPAIR_PROMPT } from "./aiToolLoop";   // C831, C832
import { sent1099For } from "./form1099";
import { taxYearFor1099 } from "./tax";
import { capToolResult } from "./toolResultCap";
import { classifyAIFailure } from "./aiFailure";
import { readBudgetHeaders, recordBudget } from "./aiBudget";
import { aiTextOf } from "./aiJson";
import { ownerAccountName } from "./categoryLabel";   // C833
import {
  computeRevenue, computeExpenses, computeNetIncome, computeCategoryTotals,
  computeBurnRate, computeRunway, computeAR,
} from "./reports";

// Build a compact live financial snapshot from the full ledger so the AI always
// answers with REAL numbers (burn, runway, top categories MoM, overdue AR, net).
// Every figure flows through the canonical layer (reports.js) so the snapshot the
// AI sees is identical to the dashboard and the reports. cashBalance from the app.
export function buildFinancials(invoices, cashBalance, { arCode = null, cardsOwed = 0 } = {}) {   // C532 — the company's A/R code, so the legacy snapshot's receivables are the code-aware figure Home shows
  const now = new Date();
  const today = todayLocal();            // local period boundaries (were toISOString UTC)
  const thisMonth = today.slice(0, 7);
  const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonth = `${lm.getFullYear()}-${String(lm.getMonth() + 1).padStart(2, "0")}`;   // local month key
  const year = String(now.getFullYear());
  const money = n => fmtSignedMoney(n);   // canonical cents (was ad-hoc whole-dollar)
  const monthRange = ym => ({ from: `${ym}-01`, to: `${ym}-31` });

  const yearRange = { from: `${year}-01-01`, to: `${year}-12-31` };
  const revYTD = computeRevenue(invoices, yearRange);
  const expYTD = computeExpenses(invoices, yearRange);
  const netYTD = computeNetIncome(invoices, yearRange);
  const cash = Number(cashBalance) || 0;   // GL cash on hand, passed in from the app
  const burn = computeBurnRate(invoices, { asOf: today });
  const runway = computeRunway(cash, burn);
  const ar = computeAR(invoices, { now, arCode });

  const catLast = Object.fromEntries(computeCategoryTotals(invoices, monthRange(lastMonth)).map(c => [c.category, c.total]));
  const topThis = computeCategoryTotals(invoices, monthRange(thisMonth)).slice(0, 5)
    .map(c => `${c.category} ${money(c.total)}${catLast[c.category] != null ? ` (last month ${money(catLast[c.category])})` : " (new this month)"}`);

  const lines = [
    `FINANCIAL SNAPSHOT (live from the books — use these exact figures, do not invent numbers):`,
    `Cash on hand: ${money(cash)}${cash < 0 ? " (overdrawn — the books show more out than in)" : ""}`,   // C493 — GL-derived; zero or negative is a figure, not a missing setting
    `Net income YTD (${year}): ${money(netYTD)} (revenue ${money(revYTD)} − expenses ${money(expYTD)})`,
    `Monthly burn (trailing 3-mo avg of expenses): ${burn > 0 ? money(burn) : "n/a"}`,
    `Runway: ${runway != null ? `${runway.toFixed(1)} months at current burn` : (cash > 0 ? "effectively unlimited (no recent burn)" : "none — there is no cash on hand to spend down")}`,
    `Top expense categories THIS month vs last: ${topThis.length ? topThis.join("; ") : "no expenses booked this month yet"}`,
    `Overdue receivables: ${ar.overdueCount > 0 ? `${money(ar.overdue)} across ${ar.overdueCount} invoice(s) past due` : "none past due"}`,
    // C672 — card debt is not in cash (C666); say it, so "how much do I owe?" includes it
    ...(Number(cardsOwed) > 0 ? [`Owed on credit cards: ${money(Number(cardsOwed))} (not included in cash on hand or in bills you owe)`] : []),
  ];
  return { runway, burn, cash, text: lines.join("\n") };
}

// Walk from `start` (an opening `open` char) and return the index of its matching
// close, respecting nesting. Returns -1 if unbalanced. Used so we can strip whole
// action objects/arrays (including nested data arrays) from leaked reply text.
function matchBracket(s, start, open, close) {
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === open) depth++;
    else if (s[i] === close) { depth--; if (depth === 0) return i; }
  }
  return -1;
}

// Scrub any leaked JSON out of the user-visible reply. Unlike a regex, this is
// brace-balanced so it removes a COMPLETE action object — e.g.
// {"type":"render_chart", ... ,"data":[{...},{...}],"report_view":"category"} —
// rather than stopping at the first nested "}".
function scrubLeakedActionJson(input) {
  let s = String(input || "");

  // 1. Remove every balanced { "type":"<action>" ... } object (with nesting).
  const typeRe = /\{\s*"?type"?\s*:\s*"[a-zA-Z_]+"/;
  for (let guard = 0; guard < 100; guard++) {
    const m = s.match(typeRe);
    if (!m) break;
    const end = matchBracket(s, m.index, "{", "}");
    s = end === -1 ? s.slice(0, m.index) : s.slice(0, m.index) + s.slice(end + 1);
  }

  // 2. Remove a leaked "actions": [ ... ] array (bracket-balanced).
  const am = s.match(/,?\s*"?actions"?\s*:\s*\[/i);
  if (am) {
    const br = s.indexOf("[", am.index);
    const end = br === -1 ? -1 : matchBracket(s, br, "[", "]");
    s = end === -1 ? s.slice(0, am.index) : s.slice(0, am.index) + s.slice(end + 1);
  }

  // 3. Tidy up stray structural leftovers without touching real prose.
  return s
    .replace(/^\s*[,}\]]+/, "")        // leading stray commas/closers
    .replace(/[,{[\s]+$/g, "")          // trailing stray commas/openers/space
    .replace(/^\s*[}\]]\s*$/gm, "")     // lone braces/brackets on a line
    .trim();
}

// Find and JSON.parse every balanced {"type":"..."} object in arbitrary text, so
// we can still recover (and render) actions even when the wrapper JSON is malformed.
function extractActionObjects(text) {
  const out = [];
  const typeRe = /\{\s*"?type"?\s*:\s*"[a-zA-Z_]+"/g;
  let m;
  while ((m = typeRe.exec(text)) !== null) {
    const end = matchBracket(text, m.index, "{", "}");
    if (end === -1) break;
    try { out.push(JSON.parse(text.slice(m.index, end + 1))); } catch { /* skip */ }
    typeRe.lastIndex = end + 1;
  }
  return out;
}

// Parse the AI's final text into { reply, actions }. The reply is scrubbed of any
// leaked action JSON; actions are recovered even from malformed wrapper JSON.
export function parseAIReply(text) {
  const cleaned = String(text || "").replace(/```json|```/g, "").trim();
  const result = (reply, actions) => ({ reply: scrubLeakedActionJson(reply), actions: Array.isArray(actions) ? actions : [] });

  // 1. Clean JSON object (the normal case): reply + actions are already separate.
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return result(parsed.reply ?? "", parsed.actions);
  } catch { /* fall through */ }

  // 2. JSON wrapped in surrounding prose — grab the outermost object and parse it.
  const objMatch = cleaned.match(/\{[\s\S]*\}/);
  if (objMatch) {
    try {
      const parsed = JSON.parse(objMatch[0]);
      if (parsed && typeof parsed === "object" && (parsed.reply != null || parsed.actions != null)) {
        return result(parsed.reply ?? cleaned.replace(objMatch[0], ""), parsed.actions);
      }
    } catch { /* fall through */ }
  }

  // 3. Malformed JSON: recover the reply string + any action objects individually.
  const replyMatch = cleaned.match(/"reply"\s*:\s*"([\s\S]*?)(?:"\s*[,}])/);
  // ★ C712 — a reply cut off before its closing quote has no match above, and fell back to the
  // WHOLE text — `{"reply":"Here's…` on the owner's screen. Take what follows "reply": instead,
  // and unescape the JSON string escapes either way.
  const unescape = (t) => t.replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\t/g, " ").replace(/\\\\/g, "\\");
  const cut = !replyMatch ? cleaned.match(/"reply"\s*:\s*"([\s\S]*)$/) : null;
  const replyText = replyMatch ? unescape(replyMatch[1]) : cut ? unescape(cut[1]).replace(/"\s*,?\s*"actions"[\s\S]*$/, "").trim() + " …" : cleaned;
  return result(replyText, extractActionObjects(cleaned));
}

// Validate an ai-proxy Response: throw on non-2xx OR an error body, otherwise
// return the parsed JSON. Use this anywhere a fetch to the proxy is already
// written so failures surface instead of being parsed as empty results.
async function okAIResponse(res) {
  if (!res.ok) {
    // ★★ CARRY THE STRUCTURE THROUGH THE THROW. This flattened everything into
    // `AI service error (429 Too Many Requests): …` — jargon on an owner surface, and it
    // discarded the fields the proxy had gone to the trouble of sending (`blocked_bucket`,
    // `resets_in_minutes` — O113a). Four situations needing four different responses
    // arrived as one string, so callers could only ever say one thing about them.
    let body = null, detail = "";
    try { body = await res.json(); detail = body?.error?.message || body?.error || body?.message || JSON.stringify(body); }
    catch { try { detail = await res.text(); } catch {} }
    const err = new Error(`AI service error (${res.status} ${res.statusText})${detail ? `: ${detail}` : ""}`);
    err.status = res.status;              // `classifyFailure` (intakeDrain) already reads this
    err.aiFailure = classifyAIFailure({ status: res.status, body, message: detail });
    // ★ A REFUSAL IS ALSO A READING. A 429 names the bucket that ran out, so we know that
    // one is at zero — and knowing it here is what lets the surface say "we've read as much
    // as we can this hour" instead of leaving the count stale at its last healthy value.
    if (res.status === 429 && body?.blocked_bucket) {
      recordBudget(body.blocked_bucket === "upload" ? { upload: 0 } : { ai: 0 });
    }
    throw err;
  }
  // ★ THE READER `O113a` NEVER WROTE. The proxy computes the remaining budget to make its
  // own decision and returns it anyway, exposed through CORS — and nothing consumed it, so
  // the ceiling stayed something you could only discover by hitting it (O113b).
  recordBudget(readBudgetHeaders(res.headers));
  const data = await res.json();
  if (data?.error) {
    const err = new Error(`AI error: ${data.error.message || data.error}`);
    err.aiFailure = classifyAIFailure({ status: 200, body: data, message: data.error.message || data.error });
    throw err;
  }
  return data;
}

// Single entry point for the ai-proxy edge function (does the fetch for you).
async function callAIProxy(payload, headers) {
  const res = await fetch(AI_PROXY_URL, {
    method: "POST",
    headers: headers || getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  return okAIResponse(res);
}

// ── AI BRAIN ──────────────────────────────────────────────────────────────────
// Sends full ledger context + rules + chat history to Claude.
// Claude responds with a JSON action plan + a plain-English reply.
// ── INTENT CLASSIFIER ─────────────────────────────────────────────────────────
// Cheap pre-flight call (~150 tokens) that decides how much context the main
// call actually needs. Runs on claude-haiku for speed + cost.
async function classifyIntent(userMessage, recentHistory) {
  // Best-effort pre-flight — never let it block the main call. On any failure
  // we fall back to "ledger" so the main model still gets full context.
  try {
    // Model + system are SERVER-OWNED (profile "classifier" in ai-proxy/aiProfiles.js).
    const d = await callAIProxy({
      profile: "classifier",
      messages: [
        ...recentHistory.slice(-3).map(m => ({ role: m.role, content: m.content })),
        { role: "user", content: userMessage }
      ]
    });
    const t = aiTextOf(d).trim().toLowerCase();
    if (t.includes("ledger")) return "ledger";
    if (t.includes("contacts")) return "contacts";
    if (t.includes("rules")) return "rules";
    return "general";
  } catch (e) {
    console.warn("classifyIntent failed, defaulting to ledger:", e.message);
    return "ledger";
  }
}

// ★★ C822 — WHAT THE BANK SAYS, FOR "HOW MUCH DO I OWE ON MY CARD?" Asked that, the assistant read the card's balance in
// the books — −$2,733.62 — while the bank and Home said $1,721.70 owed: 143 charges the owner hadn't said what they were
// for weren't in the books yet. Each connected account's live balance, what the books hold and what's still waiting, so
// the answer to "what do I owe / have" is the bank's figure, and any gap is explained instead of guessed at. Pure.
export function bankTieSection(tie = []) {
  const rows = (tie || []).filter(Boolean);
  if (!rows.length) return "";
  const money = (n) => `${Number(n) < 0 ? "-" : ""}$${Math.abs(Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  // ★ C823 — what's still to sort, said by DIRECTION ("payments in" and "charges out" for a card; "money in" and "money
  // out" for a bank account) — one net figure read as that much in charges (operator: "make it say them separately …
  // it should be clear what is coming from where").
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const lines = rows.map((t) => {
    const bank = `${t.name}: the bank reports ${money(t.bankSays)}${t.owed ? " owed" : " in the account"} right now; the books show ${money(t.books)}`;
    const inW = t.owed ? ["payment", "payments"] : ["deposit", "deposits"], outW = t.owed ? ["charge", "charges"] : ["payment out", "payments out"];
    const parts = [];
    if (Number(t.unsortedIn) >= 0.01) parts.push(`${plural(t.unsortedInCount || 0, ...inW)} coming in (${money(t.unsortedIn)})`);
    if (Number(t.unsortedOut) >= 0.01) parts.push(`${plural(t.unsortedOutCount || 0, ...outW)} going out (${money(t.unsortedOut)})`);
    const sort = parts.length ? `; still to be sorted on Home: ${parts.join(" and ")} — they are in the books under "Not sorted yet", so the balance is complete, but they aren't counted as income or costs until the owner says what they were` : "";
    const outside = Math.abs(Number(t.waiting) || 0) >= 0.01 ? `; ${money(Math.abs(t.waiting))} the bank sent hasn't reached the books yet` : "";
    const state = t.status === "match" ? " — the books agree with the bank exactly"
      : t.status === "off" ? ` — the books differ from the bank by ${money(Math.abs(t.diff))}` : " — no starting balance in the books yet";
    return `- ${bank}${sort}${outside}${state}.`;
  });
  return `CONNECTED BANK AND CARD ACCOUNTS — LIVE FROM THE BANK. For "how much do I owe on my card" / "how much is in my account", answer with the bank's figure below (it is current and exact); never quote the books' figure as the answer. When something is still to be sorted, say the money coming in and the money going out SEPARATELY, each with its count and amount — never as one net figure — and point to the questions on Home:\n${lines.join("\n")}`;
}

async function runAIBrain({ userMessage, invoices, rules, projects, chatHistory, memory, contacts, chartOfAccounts, clientProfile, cashBalance, cardsOwed = 0, payFromLabels = [], trackedAccountLabels = [], bankTie = [], taxAssets = null, taxProfile = null, taxProfilePrev = null, cutoffDate = null, estPaidThisYear = 0, estPaidPrevYear = 0, anomalies, businessType, supabase, companyId, getAccountByRole, recurring, onToolCall, aliasIndex = null, legalForm = null }) {
  // ── 1. Truncate history to last 10 turns (5 user + 5 assistant) ───────────────
  // ★ C833 — THE ASSISTANT READS THE CATEGORIES BY THE NAMES THE OWNER SEES. It was handed the
  // textbook names ("Owner's Draw / Distributions", "Technology & Software (SaaS)") and repeated
  // them — "All six are filed as Owner's Draw" — on a screen that everywhere else says "Money
  // you've taken out". Codes are unchanged (every action is keyed on the code), only the words.
  chartOfAccounts = (chartOfAccounts || DEFAULT_CHART_OF_ACCOUNTS).map((acc) => (acc && acc.name ? { ...acc, name: ownerAccountName(acc.name) } : acc));
  invoices = (invoices || []).map((i) => (i && i.gl_name ? { ...i, gl_name: ownerAccountName(i.gl_name) } : i));
  const truncatedHistory = chatHistory.slice(-10);

  // ── 2. Classify intent to decide what context to load ────────────────────────
  const intent = await classifyIntent(userMessage, truncatedHistory);

  // ── 3. Build context payload based on intent ──────────────────────────────────
  const needsLedger   = intent === "ledger";
  const needsContacts = intent === "ledger" || intent === "contacts";
  const needsRules    = intent === "ledger" || intent === "rules" || intent === "contacts";

  // The ledger snapshot is ONLY used by the legacy fallback (when tool-calling is
  // unavailable). In tool mode the AI queries the database directly via tools.
  // C521 — one line per ENTRY at its total (the ledger arrives expanded, one row per line), so a
  // two-line bill is not told to the model as two purchases and an "Accounts Payable" one.
  const ledgerEntries = perEntry(invoices);
  const legacyLedgerSection = needsLedger
    ? `Current Ledger (${ledgerEntries.length} entries — showing most recent 80):
${ledgerEntries.length === 0 ? "Empty." : ledgerEntries.slice(0, 80).map(inv =>
  `ID:${inv.id} | ${inv.vendor} | ${fmtSignedMoney(inv.amount)} | ${inv.date} | GL:${inv.gl_code} ${inv.gl_name}${inv._lineCount > 1 ? ` (+${inv._lineCount - 1} more lines)` : ""} | Project:${inv.project||"General"} | Status:${inv.payment_status||"unpaid"}`
).join("\n")}`
    : `Ledger: not loaded for this query (${ledgerEntries.length} total entries available — ask a specific financial question to query it).`;

  const contactsSection = needsContacts && contacts.length > 0
    ? `Contacts (${contacts.length}):
${contacts.map(c =>
  `- [${c.type.toUpperCase()}] ${c.name} | BizType: ${c.business_type||"unknown"}${c.is_1099_exempt?" (1099-exempt)":""}${sent1099For(c, taxYearFor1099())?` (1099 sent for ${taxYearFor1099()})`:""} | Terms: ${c.payment_terms||"—"} | GL: ${c.gl_code||"—"} ${c.gl_name||""} | Email: ${c.email||"—"} | Phone: ${c.phone||"—"} | Tags: ${(c.tags||[]).join(", ")||"none"}`
).join("\n")}`
    : contacts.length > 0
      ? `Contacts: ${contacts.length} on file (not loaded — ask about a specific vendor or customer to query).`
      : "Contacts: None yet.";

  const rulesSection = needsRules
    ? `Vendor Rules:\n${rules.length === 0 ? "None yet." : rules.map(r => `- ${r.vendor} → GL ${r.gl_code} (${r.gl_name})${r.project ? `, Project: ${r.project}` : ""}`).join("\n")}`
    : `Vendor Rules: ${rules.length} active (not loaded for this query).`;

  // Your memory of past conversations with this user (last ~20 turns, with the
  // actions you took). Reference it naturally; answer "what did you do" from it.
  const memorySection = (memory && memory.length)
    ? `Recent conversation history (your memory of past exchanges with this user):\n${memory.map(m => {
        const when = m.created_at
          ? new Date(m.created_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
          : "earlier";
        if (m.role === "user") return `[${when}] User: ${m.content}`;
        const acts = (m.actions && m.actions.length) ? ` — Actions taken: ${m.actions.join("; ")}` : "";
        return `[${when}] Assistant: ${m.content}${acts}`;
      }).join("\n")}`
    : "Recent conversation history: none yet (this is an early conversation).";

  // ── 4. Build the DATA context ─────────────────────────────────────────────────
  // The CFO instruction prompt lives SERVER-SIDE (profile "chat-brain" /
  // "chat-brain-fallback" in ai-proxy/aiProfiles.js). The client builds ONLY the
  // live-data context and passes it as the {{LEDGER_CONTEXT}} untrusted data slot,
  // so document-derived vendor/description/memo strings can never sit in
  // instruction position (CR-10). Today's date + calendar year are computed
  // server-side too.
  const profileBlock = formatProfileForPrompt(clientProfile);
  const anomalyList = Array.isArray(anomalies) ? anomalies : [];
  const anomalyBlock = anomalyList.length
    ? `DETECTED ANOMALIES (${anomalyList.length}) — unusual activity flagged automatically. Proactively raise the HIGH-severity ones when relevant; if the user asks "anything unusual?"/"any anomalies?" give the full rundown:\n${anomalyList.slice(0, 12).map(a => `- [${String(a.severity).toUpperCase()}] ${a.title}: ${a.description}`).join("\n")}`
    : "DETECTED ANOMALIES: none right now — the books look normal.";

  const toolMode = !!(supabase && companyId);

  // Build the DATA context only. In tool mode the ledger/financial SNAPSHOTS are
  // omitted (the AI queries the DB via server-owned tools); the legacy (no-tools)
  // fallback keeps the snapshots so it can still answer. The instruction prompt is
  // server-owned; this string becomes the {{LEDGER_CONTEXT}} untrusted data slot.
  const buildContext = (useTools) => {
    const financialsText = useTools ? "" : buildFinancials(invoices, cashBalance, { arCode: getAccountByRole?.("accounts_receivable")?.code ?? null, cardsOwed }).text;
    const ledgerSection = useTools ? "" : legacyLedgerSection;
    const coaList = (chartOfAccounts || DEFAULT_CHART_OF_ACCOUNTS).map(a => `${a.code} - ${a.name} (${a.category})`).join("\n");
    const projectsList = [...PROJECTS, ...projects].filter((v, i, a) => a.indexOf(v) === i).join(", ");
    // C778 — the accounts whose statements the books track, so the assistant knows whether "my
    // personal account" is one of them (and asks once if it isn't).
    const tracked = (trackedAccountLabels || []).filter(Boolean);
    return `Chart of Accounts:
${coaList}

ACCOUNTS THE BOOKS TRACK (their statements come in here): ${tracked.length ? tracked.join("; ") : "none named yet"}
${bankTieSection(bankTie)}

Available Projects: ${projectsList}
${businessType ? `\nBUSINESS TYPE: ${businessType}. Tailor your guidance to this kind of business (e.g. SaaS → MRR/runway; Consulting → AR/collections; Restaurant/Retail → COGS/margins).` : ""}

${financialsText ? financialsText + "\n\n" : ""}${anomalyBlock}
${profileBlock ? `\n${profileBlock}\n` : ""}
${memorySection}

${rulesSection}

${contactsSection}

${ledgerSection}`;
  };

  // ── 5. Call the main model ────────────────────────────────────────────────────
  const baseMessages = [
    ...asModelHistory(truncatedHistory),   // C832 — earlier answers in the JSON shape, so the model keeps answering in it
    { role: "user", content: userMessage }
  ];

  // ── 5a. Tool-calling path (industry standard): the AI queries the DB directly ──
  if (toolMode) {
    try {
      let _ledger = null;
      const ctx = {
        supabase, companyId, chartOfAccounts, getAccountByRole, cashBalance, cardsOwed, payFromLabels, taxAssets, taxProfile, taxProfilePrev, cutoffDate, estPaidThisYear, estPaidPrevYear, anomalies, recurring, aliasIndex, legalForm, contacts: contacts || [],   // C712 — the 1099 tool   // C559 legalForm · C488 — one supplier under two names is one vendor in the tools too
        getLedger: async () => { if (!_ledger) _ledger = await fetchLedger(supabase, companyId, chartOfAccounts); return _ledger; },
      };
      const ledgerContext = buildContext(true);
      // C831 — the loop lives in aiToolLoop.js (testable); an action sent as a tool call is kept.
      const runLoop = (messages) => runToolLoop({
        messages,
        callModel: (msgs) => callAIProxy({ profile: "chat-brain", clientToday: todayLocal(), slots: { LEDGER_CONTEXT: ledgerContext }, messages: msgs }),
        runTool: (name, input) => executeAITool(name, input, ctx),
        capResult: capToolResult,   // C567 — whole rows, and says so
        onToolCall,
      });
      const loop = await runLoop(baseMessages);
      const lastText = loop.text;
      // C712 — the tool loop ran out: never end on "Let me check…" with no answer
      if (!loop.finished && (!lastText || /^\s*(let me|i'll|i will|checking|one moment)\b/i.test(lastText))) throw new Error("tool loop ended without an answer");
      const parsed = { ...parseAIReply(lastText), rawText: lastText };
      parsed.actions = mergeActions(parsed.actions, loop.toolActions);
      // ★ C832 — promised a card, sent no change: one more chance, told exactly what was missing.
      if (needsActionRepair(parsed)) {
        try {
          const again = await runLoop([...baseMessages, { role: "assistant", content: lastText }, { role: "user", content: ACTION_REPAIR_PROMPT }]);
          const p2 = { ...parseAIReply(again.text), rawText: again.text, repaired: true };
          p2.actions = mergeActions(p2.actions, again.toolActions);
          if (!needsActionRepair(p2)) return p2;
        } catch (e) { console.warn("[ai] action repair failed:", e?.message || e); }
      }
      return parsed;
    } catch (e) {
      // Backwards-compatible fallback: if anything in the tool path fails, fall back
      // to the legacy single call with the ledger snapshot baked into the prompt.
      console.warn("[ai] tool path failed, falling back to ledger snapshot:", e?.message || e);
    }
  }

  // ── 5b. Legacy single-call path (no tools; ledger + financial snapshot in prompt) ──
  const data = await callAIProxy({ profile: "chat-brain-fallback", clientToday: todayLocal(), slots: { LEDGER_CONTEXT: buildContext(false) }, messages: baseMessages });
  const text = aiTextOf(data);
  if (!text) throw new Error("AI returned an empty response. Check that the ai-proxy edge function and model are configured.");
  return { ...parseAIReply(text), rawText: text };
}

export { classifyIntent, runAIBrain, callAIProxy, okAIResponse };
