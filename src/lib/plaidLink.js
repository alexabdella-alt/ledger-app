// C782 — loads Plaid Link (the "connect your bank" window) from Plaid's own CDN, once, on demand —
// Plaid requires Link to be served from cdn.plaid.com, so it is never bundled. Resolves window.Plaid.
export const PLAID_LINK_SRC = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";
let loading = null;
export function loadPlaidLink() {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.Plaid) return Promise.resolve(window.Plaid);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = PLAID_LINK_SRC; s.async = true;
    s.onload = () => (window.Plaid ? resolve(window.Plaid) : reject(new Error("Plaid Link did not load")));
    s.onerror = () => { loading = null; reject(new Error("Plaid Link did not load")); };
    document.head.appendChild(s);
  });
  return loading;
}

// Opens Link with a token and settles once the owner finishes or closes it:
// { ok: true, publicToken, metadata } or { ok: false }.
export async function openPlaidLink(linkToken) {
  const Plaid = await loadPlaidLink();
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (done) return; done = true; try { handler && handler.destroy && handler.destroy(); } catch { /* already gone */ } resolve(v); };
    const handler = Plaid.create({
      token: linkToken,
      onSuccess: (publicToken, metadata) => finish({ ok: true, publicToken, metadata: metadata || {} }),
      onExit: (err) => finish({ ok: false, error: err || null }),
    });
    handler.open();
  });
}

// ═════════════════════════════════════════════════════════════════════════════
// ★ C807 — BIG BANKS (Chase, Bank of America, Wells Fargo, Capital One…) SIGN IN ON THEIR OWN SITE (OAuth).
// On a computer Plaid opens the bank in a pop-up and needs nothing from us. On a phone — especially a
// browser inside Instagram, Mail or Messages, which can't open pop-ups — the bank sends the person BACK
// to our address (the "redirect URI", registered in Plaid's dashboard and given to the server as
// PLAID_REDIRECT_URI) with `?oauth_state_id=…`, a fresh page load. That page must open Link again with
// the SAME link token and the exact address it landed on; then the connection finishes as usual.
// So the token is kept in browser storage while Link is open (4 hours for a new connection, 30 minutes
// for signing in again — Plaid's own lifetimes), with the company it belongs to.
// ═════════════════════════════════════════════════════════════════════════════
export const PENDING_LINK_KEY = "sc.plaidLink";
// The address this page loaded at — read once, before anything tidies the URL.
export const BOOT_HREF = typeof window !== "undefined" && window.location ? window.location.href : "";

// C842 — "statements" is a sign-in-again window opened from "Allow statement checks" (same lifetime as "reconnect").
const linkMode = (m) => (m === "reconnect" || m === "statements" ? m : "connect");
export const pendingLinkRecord = ({ linkToken, mode = "connect", connectionId = null, companyId, now = Date.now() }) =>
  JSON.stringify({ linkToken, mode: linkMode(mode), connectionId: connectionId || null, companyId, at: now });

// The address the bank sent the person back to, or null.
export function oauthReturnOf(href = "") {
  try { const u = new URL(href); return u.searchParams.get("oauth_state_id") ? u.toString() : null; } catch { return null; }
}
// What was open for THIS company, still within the token's lifetime — or null.
export function pendingLinkFor(stored, companyId, now = Date.now()) {
  try {
    const v = typeof stored === "string" ? JSON.parse(stored) : stored;
    if (!v || !v.linkToken || !companyId || String(v.companyId) !== String(companyId)) return null;
    const life = (v.mode === "reconnect" || v.mode === "statements" ? 30 : 4 * 60) * 60000;
    if (!(now - Number(v.at) >= 0 && now - Number(v.at) < life)) return null;
    return { linkToken: String(v.linkToken), mode: linkMode(v.mode), connectionId: v.connectionId || null };
  } catch { return null; }
}
// The address without the bank's state, for the address bar afterwards.
export function withoutOAuthState(href = "") {
  try { const u = new URL(href); u.searchParams.delete("oauth_state_id"); return u.toString(); } catch { return href; }
}

// Opens Link for the return trip: the same token, the address the bank sent us to. Same result shape.
export async function resumePlaidLink(linkToken, receivedRedirectUri) {
  const Plaid = await loadPlaidLink();
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (done) return; done = true; try { handler && handler.destroy && handler.destroy(); } catch { /* already gone */ } resolve(v); };
    const handler = Plaid.create({
      token: linkToken,
      receivedRedirectUri,
      onSuccess: (publicToken, metadata) => finish({ ok: true, publicToken, metadata: metadata || {} }),
      onExit: (err) => finish({ ok: false, error: err || null }),
    });
    handler.open();
  });
}
