// ═════════════════════════════════════════════════════════════════════════════
// ★★ C825 — SIGNING OUT LEAVES NOTHING OF THE COMPANY BEHIND IN THE BROWSER (security review 2026-12-01, M11).
//
// Supabase's own `signOut()` removes its session key (`sb-*`), but the app's keys stayed: `sc.answerLog.<cid>` (a
// bank line's vendor, amount and the owner's answer), `cfai_tax_<cid>_<year>` (estimated tax paid, filed
// deadlines), `cfai_lastCompany_<uid>` (which company a user last opened). On a shared computer the next person at
// the browser could read them after logout. Every app key starts `sc.`, `sc_` or `cfai_`; all of them go on sign-out
// except the few a person needs BEFORE signing in — a pending invite, a referral code, "don't show the install hint".
// Pure here; App.jsx calls `clearAppStorage()` on the SIGNED_OUT event (every way out: the button, another tab,
// an expired session).
// ═════════════════════════════════════════════════════════════════════════════

const APP_KEY = /^(sc[._]|cfai_)/;

// Kept on sign-out: each is set before sign-in and read after it.
export const KEEP_ON_SIGN_OUT = new Set([
  "cfai_pending_invite",   // an invite link opened while signed out — accepted after sign-in
  "sc.ref",                // a referral code from ?ref= — claimed after sign-up
  "sc_a2hs_dismissed",     // "don't show me the add-to-home-screen hint" — a device choice, not company data
]);

export function keysToClear(keys = []) {
  return (keys || []).filter((k) => typeof k === "string" && APP_KEY.test(k) && !KEEP_ON_SIGN_OUT.has(k));
}

function allKeys(store) {
  const out = [];
  try { for (let i = 0; i < store.length; i++) { const k = store.key(i); if (k != null) out.push(k); } } catch { /* storage blocked */ }
  return out;
}

// → how many keys were removed (both stores). Never throws.
export function clearAppStorage(local = globalThis.localStorage, session = globalThis.sessionStorage) {
  let n = 0;
  for (const store of [local, session]) {
    if (!store) continue;
    for (const k of keysToClear(allKeys(store))) {
      try { store.removeItem(k); n += 1; } catch { /* storage blocked */ }
    }
  }
  return n;
}
