// ═════════════════════════════════════════════════════════════════════════════
// C782 — BANK AND CARD CONNECTIONS (Plaid): THE PURE PART OF THE SERVER.
//
// Used by the `bank-feed` edge function and tested in vitest. READ-ONLY by construction: the products
// requested are "transactions" (transactions and balances) and, with consent, "liabilities" (a card's
// last statement balance and date — C840). Neither can move money.
//
// Plaid's sign convention is the opposite of a statement's: a POSITIVE Plaid amount is money LEAVING
// the account (a purchase on a card, a debit on checking), a negative one money arriving. Every row
// stored here is flipped to the statement convention (+ in, − out) once, at the door, so nothing
// downstream has to know which provider a line came from.
// ═════════════════════════════════════════════════════════════════════════════

export const PLAID_HOSTS = { sandbox: "https://sandbox.plaid.com", production: "https://production.plaid.com" };
export const DAYS_REQUESTED = 180;   // history asked for on a new connection (free; Plaid bills per login per month)
// ★ C817 — the owner may choose how far back ("Bring in transactions from…"); Plaid allows up to two years. Anything
// unreadable falls back to the default; the app clamps too, and only offers what the service says it can do.
export const MAX_DAYS_REQUESTED = 730;
export function daysRequestedFrom(v) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(MAX_DAYS_REQUESTED, Math.max(30, n)) : DAYS_REQUESTED;
}

export function plaidBase(env = "") {
  return PLAID_HOSTS[String(env || "sandbox").toLowerCase()] || null;
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// The link-token request. A new connection asks for "transactions" only; an existing one that needs
// the owner to sign in again opens in update mode (its access token, no products).
// ★ C840 — `statements: true` also asks the owner's consent for "liabilities" (read-only: a card's last
// statement balance and date), as ADDITIONAL CONSENT — Plaid bills it only once /liabilities/get is
// called, which the sync does only for a connection that holds a card. In update mode the same field is
// how an existing connection gives that consent (no `products` there, per Plaid).
export const STATEMENT_PRODUCT = "liabilities";
export function linkTokenBody({ clientUserId, accessToken = null, daysRequested = DAYS_REQUESTED, redirectUri = null, statements = false } = {}) {
  const b = {
    client_name: "Shadow CFO",
    language: "en",
    country_codes: ["US"],
    user: { client_user_id: String(clientUserId || "") },
  };
  if (accessToken) b.access_token = accessToken;
  else { b.products = ["transactions"]; b.transactions = { days_requested: daysRequested }; }
  if (statements) b.additional_consented_products = [STATEMENT_PRODUCT];
  if (redirectUri) b.redirect_uri = redirectUri;
  return b;
}

// ★ C840 — A CARD'S LAST STATEMENT, AS THE CARD COMPANY REPORTS IT (Plaid /liabilities/get →
// liabilities.credit[], one object per card with its own account_id). Positive = owed, the same
// convention as a card's balance. Pure.
export function cardStatementsFrom(resp = {}) {
  const out = new Map();
  for (const c of ((resp && resp.liabilities && resp.liabilities.credit) || [])) {
    if (!c || !c.account_id) continue;
    const bal = c.last_statement_balance;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(c.last_statement_issue_date || "")) ? String(c.last_statement_issue_date) : null;
    if (bal == null || !Number.isFinite(Number(bal)) || !date) continue;
    out.set(String(c.account_id), { statement_balance: round2(bal), statement_date: date });
  }
  return out;
}

// Why the card company's statement couldn't be read, in one word the app understands. A consent
// refusal is the only one the owner can fix (one tap, update mode); the rest are said, not asked.
const STATEMENT_CONSENT_CODES = new Set(["ADDITIONAL_CONSENT_REQUIRED", "INVALID_PRODUCT", "PRODUCTS_NOT_SUPPORTED_BY_ITEM", "ACCESS_NOT_GRANTED"]);
const STATEMENT_UNSUPPORTED_CODES = new Set(["PRODUCTS_NOT_SUPPORTED", "NO_LIABILITY_ACCOUNTS", "INSTITUTION_NOT_SUPPORTED", "PRODUCT_NOT_ENABLED"]);
export function statementStatusFromPlaidError(err = {}) {
  const code = String((err && err.error_code) || "");
  if (STATEMENT_CONSENT_CODES.has(code)) return "needs_consent";
  if (STATEMENT_UNSUPPORTED_CODES.has(code)) return "unsupported";
  if (code === "PRODUCT_NOT_READY") return "not_ready";
  return "error";
}

// Plaid refreshes a card's statement about once a day; reading it more often only costs time. Due when the
// connection holds a card whose statement was never read, or was read 20+ hours ago. Pure.
export const STATEMENT_READ_EVERY_MS = 20 * 60 * 60 * 1000;
export function statementReadDue(accounts = [], now = Date.now()) {
  return (accounts || []).filter((a) => a && a.kind === "credit_card").some((a) => {
    // C842 — Plaid refused the statement permission for this app: reading would only fail. Read again once the owner
    // gets through "Try again" (readStatementsNext clears the time), never on a timer.
    if (a.statement_status === STATEMENTS_NOT_ENABLED && a.statement_checked_at) return false;
    const t = Date.parse(a.statement_checked_at || a.statement_at || "");
    // a card company that doesn't report statements is asked again weekly, not daily
    const every = a.statement_status === "unsupported" ? 7 * 24 * 60 * 60 * 1000 : STATEMENT_READ_EVERY_MS;
    return !Number.isFinite(t) || now - t >= every;
  });
}

// ★★ C842 — WHEN PLAID WON'T ASK FOR THE STATEMENT PERMISSION. "Allow statement checks" opens Plaid's window with
// the statement permission added; if Plaid refuses to make that window (the product isn't switched on for this app),
// the window the owner would get is a plain sign-in that can't grant anything — so none is opened, and each card on
// the connection records why (the line then says so, with "Try again"). The Plaid code is kept for us. Pure.
export const STATEMENTS_NOT_ENABLED = "not_enabled";
export function withStatementsRefused(accounts = [], { code = null, now = new Date().toISOString() } = {}) {
  return (accounts || []).map((a) => (a && a.kind === "credit_card" && a.statement_status !== "ok"
    ? { ...a, statement_status: STATEMENTS_NOT_ENABLED, statement_checked_at: now, statement_refused_code: code ? String(code).slice(0, 60) : null }
    : a));
}

// After the owner signs in again (update mode, which also carries the statement consent), a card that was
// waiting on consent is read on the very next sync rather than tomorrow. Pure.
export function readStatementsNext(accounts = []) {
  return (accounts || []).map((a) => (a && a.kind === "credit_card" && a.statement_status && a.statement_status !== "ok"
    ? { ...a, statement_checked_at: null } : a));
}

// Fold what the card company said (or why it couldn't) into the stored accounts. A card keeps its last
// known statement when this read fails — a passing error must not erase a figure already checked.
export function withCardStatements(accounts = [], statements = new Map(), { status = null, now = new Date().toISOString() } = {}) {
  return (accounts || []).map((a) => {
    if (!a || a.kind !== "credit_card") return a;
    const got = statements.get(String(a.feed_account_id));
    if (got) return { ...a, ...got, statement_status: "ok", statement_at: now, statement_checked_at: now };
    // Read, but this card wasn't in the answer: the card company doesn't report its statement.
    return { ...a, statement_status: status || "unsupported", statement_checked_at: now };
  });
}

// What kind of account this is in the app's words, or null for one we don't bring in (loans,
// investments). A card is a "credit_card"; checking, savings and other cash accounts are bank accounts.
export function accountKind(a = {}) {
  const type = String(a.type || "").toLowerCase();
  const sub = String(a.subtype || "").toLowerCase();
  if (type === "credit") return "credit_card";
  if (type === "depository") return sub === "savings" || sub === "money market" || sub === "cd" ? "savings" : "checking";
  return null;
}

// The provider's accounts → what the connection row keeps. An earlier row's choice of which company
// account each one feeds (`bank_account_id`, `opening_given`) is carried over; balances are refreshed.
export function accountsFromPlaid(plaidAccounts = [], previous = [], now = new Date().toISOString()) {
  const prev = new Map((previous || []).map((p) => [String(p.feed_account_id), p]));
  return (plaidAccounts || []).map((a) => {
    const old = prev.get(String(a.account_id)) || {};
    const bal = a.balances || {};
    return {
      feed_account_id: String(a.account_id),
      name: a.name || a.official_name || "Account",
      mask: a.mask || null,
      kind: accountKind(a),
      subtype: a.subtype || null,
      current: bal.current == null ? null : round2(bal.current),
      available: bal.available == null ? null : round2(bal.available),
      currency: bal.iso_currency_code || null,
      balance_at: now,
      bank_account_id: old.bank_account_id || null,
      opening_given: !!old.opening_given,
      // C840 — a card's last statement survives a balance refresh (it is read separately, and less often true)
      ...(old.statement_date ? { statement_balance: old.statement_balance, statement_date: old.statement_date, statement_at: old.statement_at || null } : {}),
      ...(old.statement_status ? { statement_status: old.statement_status, statement_checked_at: old.statement_checked_at || null } : {}),
      ...(old.statement_refused_code ? { statement_refused_code: old.statement_refused_code } : {}),   // C842
    };
  });
}

// One Plaid transaction → one stored line, or null. Pending lines are never stored: the bank can still
// change or drop them, and when one posts it arrives again with its own id.
export function feedRowFromPlaid(t = {}, { companyId, connectionId } = {}) {
  if (!t || t.pending) return null;
  if (!t.transaction_id || !t.account_id || !/^\d{4}-\d{2}-\d{2}$/.test(String(t.date || ""))) return null;
  const amount = round2(-Number(t.amount));
  if (!Number.isFinite(amount) || amount === 0) return null;
  return {
    company_id: companyId,
    connection_id: connectionId,
    feed_account_id: String(t.account_id),
    feed_txn_id: String(t.transaction_id),
    date: String(t.date),
    description: String(t.name || t.merchant_name || "Bank transaction").slice(0, 300),
    merchant: t.merchant_name ? String(t.merchant_name).slice(0, 200) : null,
    amount,
    // C789 — the bank's own label (migration 105), kept so the long tail can be filed and the owner told what the bank calls it
    category_primary: (t.personal_finance_category && t.personal_finance_category.primary) || null,
    category_detailed: (t.personal_finance_category && t.personal_finance_category.detailed) || null,
    category_confidence: (t.personal_finance_category && t.personal_finance_category.confidence_level) || null,
    // C798 — everything else the bank says (migration 106): who was paid, their website and logo, how, the bank's own words
    hints: hintsFromPlaid(t),
  };
}
// ★ C798 — the rest of what Plaid knows about a transaction, compact. Null when there is nothing to keep.
export function hintsFromPlaid(t = {}) {
  const cps = Array.isArray(t.counterparties) ? t.counterparties : [];
  const cp = cps.find((c) => c && c.type === "merchant") || cps[0] || null;
  const clip = (v, n) => (v == null || v === "" ? null : String(v).slice(0, n));
  const h = {
    website: clip(t.website || (cp && cp.website), 120),
    logo: clip(t.logo_url || (cp && cp.logo_url), 300),
    channel: clip(t.payment_channel, 20),                       // online | in store | other
    counterparty: cp ? clip(cp.name, 120) : null,
    counterparty_type: cp ? clip(cp.type, 40) : null,           // merchant | financial_institution | payment_app | marketplace | payment_terminal | income_source
    counterparty_confidence: cp ? clip(cp.confidence_level, 20) : null,
    merchant_id: clip(t.merchant_entity_id, 80),
    original: clip(t.original_description, 300),                // the bank's own wording
    check: clip(t.check_number, 30),
    payee: clip(t.payment_meta && t.payment_meta.payee, 120),
    payer: clip(t.payment_meta && t.payment_meta.payer, 120),
  };
  for (const k of Object.keys(h)) if (h[k] == null) delete h[k];
  return Object.keys(h).length ? h : null;
}

// The pages of one /transactions/sync run → what to write. A transaction added and then modified in
// the same run is written once, as modified; one added and removed is not written at all.
export function planSync(pages = [], ids = {}) {
  const added = new Map(), modified = new Map(), removed = new Set();
  for (const p of pages || []) {
    for (const t of p.added || []) { const r = feedRowFromPlaid(t, ids); if (r) added.set(r.feed_txn_id, r); }
    for (const t of p.modified || []) { const r = feedRowFromPlaid(t, ids); if (r) { if (added.has(r.feed_txn_id)) added.set(r.feed_txn_id, r); else modified.set(r.feed_txn_id, r); } }
    for (const t of p.removed || []) { const id = String(t && t.transaction_id || ""); if (!id) continue; if (added.has(id)) added.delete(id); else { modified.delete(id); removed.add(id); } }
  }
  return { insert: [...added.values()], update: [...modified.values()], remove: [...removed] };
}

// ★★ C828 — READ EVERYTHING NEW, OR NOTHING. Pages through /transactions/sync from the saved place (`startCursor`).
// If the bank changes its data mid-read, Plaid asks for the read to start again from the saved place — every
// page of the broken run is thrown away and the read starts over (up to `attempts`). Returns only a COMPLETE run:
// one that reached the end (has_more false) or the page cap (each page's place is a valid point to resume from).
// When the restarts run out it THROWS, so the caller never saves a place from the middle of a broken run — before
// C828 the loop fell through and saved it, which could skip what the bank changed.
export const SYNC_RESTARTS_EXHAUSTED = "SYNC_RESTARTS_EXHAUSTED";
export async function pullSyncPages(fetchPage, startCursor, { attempts = 3, maxPages = 50, isRestart = () => false } = {}) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const pages = [];
    let cursor = startCursor || undefined, accounts = null;
    try {
      for (let i = 0; i < maxPages; i++) {
        const r = await fetchPage(cursor);
        pages.push(r);
        cursor = r.next_cursor;
        if (Array.isArray(r.accounts) && r.accounts.length) accounts = r.accounts;
        if (!r.has_more) break;
      }
      return { pages, cursor, accounts };
    } catch (e) {
      if (isRestart(e)) continue;
      throw e;
    }
  }
  throw new Error(SYNC_RESTARTS_EXHAUSTED);
}

// ★★ C828 — A FAILED SAVE STOPS THE SYNC (CLAUDE.md §9: an empty catch, or an unchecked result, around a write is
// forbidden). Supabase answers { error } instead of throwing; this turns that into a throw, so the sync stops BEFORE
// it saves its place, and the next sync reads the same transactions again (every write here is safe to repeat).
export function mustWrite(res, what) {
  if (res && res.error) throw new Error(`${what}: ${res.error.message || res.error}`);
  return res;
}

// What the owner's connection row says when a sync stopped on our side (never Supabase's or Plaid's raw text).
export function syncFailureNote(e) {
  return String(e && e.message) === SYNC_RESTARTS_EXHAUSTED
    ? "Your bank was updating while we read it. We'll read it again on the next sync."
    : "Something went wrong saving what your bank sent. Nothing was lost: the next sync reads it again.";
}

// A Plaid error → the connection's new status. The owner has to sign in again for these; anything else
// is a passing failure that the next sync retries.
const REAUTH_CODES = new Set(["ITEM_LOGIN_REQUIRED", "INVALID_CREDENTIALS", "INVALID_MFA", "ITEM_LOCKED", "USER_SETUP_REQUIRED", "PENDING_EXPIRATION", "ACCESS_NOT_GRANTED", "NO_ACCOUNTS"]);
export function statusFromPlaidError(err = {}) {
  return REAUTH_CODES.has(String(err && err.error_code || "")) ? "needs_reauth" : null;
}

// Is this company's plan locked (an ended trial or a canceled plan)? Mirrors src/lib/billing.js.
export function subscriptionLocked(sub, now = new Date()) {
  if (!sub) return false;
  const status = String(sub.status || "");
  if (status === "active" || status === "past_due") return false;
  if (status === "canceled") return true;
  const t = Date.parse(sub.trial_ends_at || "");
  return Number.isFinite(t) && t <= now.getTime();
}

export const WRITER_ROLES = ["owner", "admin", "accountant"];
export const MANAGER_ROLES = ["owner", "admin"];
