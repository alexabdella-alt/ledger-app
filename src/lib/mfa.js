// ═════════════════════════════════════════════════════════════════════════════
// ★★★ C826 — TWO-FACTOR SIGN-IN FOR THE PLATFORM-ADMIN ACCOUNT (security review 2026-12-01, H1; operator: "build the
// app MFA for my admin account").
//
// The platform-admin account reads and writes every company (Support Mode, §3 Option A), so its password alone was
// the key to every client's books. Now:
//   · the admin account cannot enter the app until it has an authenticator app enrolled (`enroll`), and after that
//     must type the 6-digit code at every sign-in (`challenge`);
//   · anyone else who has chosen to add an authenticator is asked for the code too (Supabase reports `nextLevel: aal2`
//     for them) — nobody else is asked to enrol;
//   · the database half (migration 110) makes `is_platform_admin()` true only for a session that passed the code
//     (`aal2` in the token), so a stolen password used straight against the API gets no admin access either.
// Pure here; the screen is MfaScreen.jsx.
// ═════════════════════════════════════════════════════════════════════════════

export const MFA_STEP = { NONE: "none", ENROLL: "enroll", CHALLENGE: "challenge" };

// What the signed-in person must do before the app opens. `aal` is Supabase's getAuthenticatorAssuranceLevel() data;
// null/undefined (still loading or the call failed) → for the admin, ask (fail closed); for anyone else, let them in.
export function mfaStep({ isAdmin = false, aal = null } = {}) {
  const current = aal && aal.currentLevel;
  const next = aal && aal.nextLevel;
  if (current === "aal2") return MFA_STEP.NONE;
  if (next === "aal2") return MFA_STEP.CHALLENGE;          // has a verified authenticator, hasn't typed the code yet
  if (isAdmin) return aal ? MFA_STEP.ENROLL : MFA_STEP.CHALLENGE;
  return MFA_STEP.NONE;
}

// The 6 digits out of whatever was typed or pasted ("123 456", "123-456").
export function cleanCode(text) {
  const digits = String(text == null ? "" : text).replace(/\D/g, "");
  return digits.length === 6 ? digits : null;
}

// Authenticator-app factors, verified first (Supabase lists every factor in `all`).
export function totpFactors(list) {
  const all = (list && (list.all || list.totp)) || [];
  return all.filter((f) => f && f.factor_type === "totp");
}
export const verifiedTotp = (list) => totpFactors(list).find((f) => f.status === "verified") || null;
// Half-finished enrolments (QR shown, code never typed) — removed before starting a new one, or Supabase refuses a
// second factor with the same name.
export const staleTotp = (list) => totpFactors(list).filter((f) => f.status !== "verified");

export const MFA_COPY = {
  enrollTitle: "Turn on two-step sign-in",
  enrollWhy: "This account can open every company's books, so it needs a code from your phone as well as your password.",
  enrollStep1: "1. Open an authenticator app (Google Authenticator, 1Password, Authy…) and scan this code.",
  enrollTwoDevices: "Scan it on a second device too (or save it in your password manager) — if you lose your only phone you'd be locked out until the account is reset from the Supabase dashboard.",
  enrollStep2: "2. Type the 6-digit code the app shows.",
  cantScan: "Can't scan? Enter this key instead:",
  challengeTitle: "Enter your sign-in code",
  challengeWhy: "Open your authenticator app and type the 6-digit code for Shadow.",
  verify: "Confirm →",
  verifying: "Checking…",
  badCode: "That code didn't work. Codes change every 30 seconds — type the one showing now.",
  needSix: "Type the 6 digits from your authenticator app.",
  startFailed: "We couldn't start two-step sign-in. Try again in a moment.",
  signOut: "Sign out",
};

// Supabase's error text → a sentence a person can act on. Never shows the raw message.
export function mfaErrorCopy(message) {
  const m = String(message || "").toLowerCase();
  if (/invalid.*(code|totp)|code.*(invalid|expired)|mfa_verification_failed/.test(m)) return MFA_COPY.badCode;
  if (/rate|too many/.test(m)) return "Too many tries — wait a minute, then type the newest code.";
  if (/disabled|not enabled|mfa_totp_enroll_not_enabled/.test(m)) return "Two-step sign-in is switched off for this project. Turn on TOTP under Authentication → Sign In / Providers → Multi-Factor in the Supabase dashboard, then try again.";
  return MFA_COPY.startFailed;
}
