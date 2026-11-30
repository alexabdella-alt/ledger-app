// ═════════════════════════════════════════════════════════════════════════════
// ★★ C805 — GIVE A MONTH, GET A MONTH (operator, 2026-11-29: "I wonder if we can offer a special where if you refer
// someone you get a free month" → "yes build the referral program").
//
// Each company has a share link (www.shadowcfo.org/?ref=CODE — migration 107 makes the code). Someone who opens it:
//   · gets 30 extra free days on their trial (60 in all), added the moment they create their company
//     (`claim_referral`, server-side — the caller must own the new company, it must be new, and nobody can use
//     their own code);
//   · and when they pay their first month, the friend who shared the link gets a free month (a credit on their
//     next bill, or 30 more trial days if they aren't paying yet — the stripe-webhook function; at most 12 a year).
// The code rides in browser storage from the link to the company being created (the email-confirmation round
// trip loses the URL), and is cleared once claimed or refused for good. Pure here.
// ═════════════════════════════════════════════════════════════════════════════
export const REF_KEY = "sc.ref";
export const REF_TTL_DAYS = 30;
export const SHARE_ORIGIN = "https://www.shadowcfo.org";

export const normalizeRefCode = (s) => {
  const c = String(s || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z0-9]{8}$/.test(c) ? c : null;
};
export const refFromSearch = (search = "") => { try { return normalizeRefCode(new URLSearchParams(search).get("ref")); } catch { return null; } };
export const referralLink = (code, origin = SHARE_ORIGIN) => (normalizeRefCode(code) ? `${origin}/?ref=${normalizeRefCode(code)}` : null);

// What's stored between the link and the company: { code, at }. Stale after 30 days.
export function storedRef(stored, now = Date.now()) {
  try {
    const v = typeof stored === "string" ? JSON.parse(stored) : stored;
    const code = normalizeRefCode(v && v.code);
    if (!code || !(now - Number(v.at) <= REF_TTL_DAYS * 86400000)) return null;
    return code;
  } catch { return null; }
}
// After a claim: keep the code only when trying again could still work (a network failure, the database change
// not applied yet) — never after a definite answer.
export const keepRefAfterClaim = (res) => !!(res && res.retry);
export function readClaim(data, error) {
  if (error) return { ok: false, retry: true, why: String(error.code) === "PGRST202" ? "not_ready" : "error" };
  if (data && data.ok) return { ok: true, trialEndsAt: data.trial_ends_at || null };
  return { ok: false, retry: false, why: (data && data.why) || "unknown" };
}

// Claim the stored code for a company (the server decides — claim_referral). → null (nothing stored) | readClaim's shape.
export async function claimStoredReferral(companyId, { client, storage } = {}) {
  let code = null;
  try { code = storage ? storedRef(storage.getItem(REF_KEY)) : null; } catch { code = null; }
  if (!code || !companyId || !client) return null;
  let res;
  try { const { data, error } = await client.rpc("claim_referral", { p_company_id: companyId, p_code: code }); res = readClaim(data, error); }
  catch { res = { ok: false, retry: true, why: "error" }; }
  if (!keepRefAfterClaim(res)) { try { storage.removeItem(REF_KEY); } catch { /* storage blocked */ } }
  return res;
}

// The referring company's rows → what it has earned.
export function referralSummary(rows = []) {
  const live = (rows || []).filter(Boolean);
  const rewarded = live.filter((r) => r.status === "rewarded");
  return {
    joined: live.length,
    rewarded: rewarded.length,
    waiting: live.filter((r) => r.status === "joined" || r.status === "rewarding").length,
    creditCents: rewarded.reduce((s, r) => s + (r.reward_kind === "credit" ? Number(r.reward_amount_cents) || 0 : 0), 0),
  };
}

export const REFERRAL_COPY = {
  title: "Give a month, get a month",
  sub: "Share your link. Anyone who signs up with it gets an extra month free — and when they subscribe, you get a month free too.",
  copy: "Copy link", copied: "Copied ✓", share: "Share",
  shareText: "I use Shadow for my bookkeeping — sign up with my link and your first two months are free.",
  stats: (s) => (!s.joined ? "No one has used your link yet."
    : `${s.joined} ${s.joined === 1 ? "person has" : "people have"} signed up with your link · ${s.rewarded} free month${s.rewarded === 1 ? "" : "s"} earned${s.waiting ? ` · ${s.waiting} more when they subscribe` : ""}.`),
  rules: "Your free month is added when your friend pays their first month: taken off your next bill, or added to your trial if you aren't paying yet. Up to 12 free months a year.",
  notReady: "Your share link is being set up — check back shortly.",
  authBanner: "✦ A friend invited you — sign up and your first two months are free.",
  claimed: "Welcome! Because a friend invited you, your free trial is two months instead of one.",
};
