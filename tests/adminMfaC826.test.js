// ★★★ C826 — two-step sign-in for the platform-admin account: the app won't open for it without an authenticator
// code, and migration 110 makes the database's admin bypass need the same code.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { mfaStep, MFA_STEP, cleanCode, verifiedTotp, staleTotp, mfaErrorCopy, MFA_COPY } from "../src/lib/mfa.js";

describe("C826 — who must do what before the app opens", () => {
  const aal = (currentLevel, nextLevel) => ({ currentLevel, nextLevel });
  it("★★★ the admin account: no authenticator yet → set one up; set up → type the code; code typed → in", () => {
    expect(mfaStep({ isAdmin: true, aal: aal("aal1", "aal1") })).toBe(MFA_STEP.ENROLL);
    expect(mfaStep({ isAdmin: true, aal: aal("aal1", "aal2") })).toBe(MFA_STEP.CHALLENGE);
    expect(mfaStep({ isAdmin: true, aal: aal("aal2", "aal2") })).toBe(MFA_STEP.NONE);
  });
  it("★★★ fail closed: if Supabase can't say, the admin is asked — never let in", () => {
    expect(mfaStep({ isAdmin: true, aal: null })).toBe(MFA_STEP.CHALLENGE);
  });
  it("★★ everyone else: never asked to set one up; asked for the code only if they chose to add an authenticator", () => {
    expect(mfaStep({ isAdmin: false, aal: aal("aal1", "aal1") })).toBe(MFA_STEP.NONE);
    expect(mfaStep({ isAdmin: false, aal: null })).toBe(MFA_STEP.NONE);
    expect(mfaStep({ isAdmin: false, aal: aal("aal1", "aal2") })).toBe(MFA_STEP.CHALLENGE);
    expect(mfaStep({ isAdmin: false, aal: aal("aal2", "aal2") })).toBe(MFA_STEP.NONE);
  });
});

describe("C826 — the code and the factors", () => {
  it("★★ the 6 digits out of whatever was typed or pasted; anything else is not a code", () => {
    expect(cleanCode("123 456")).toBe("123456");
    expect(cleanCode("123-456")).toBe("123456");
    expect(cleanCode("12345")).toBeNull();
    expect(cleanCode("1234567")).toBeNull();
    expect(cleanCode(null)).toBeNull();
  });
  it("★★ a verified authenticator is the one asked for; half-finished set-ups are cleared before a new one", () => {
    const list = { all: [
      { id: "p", factor_type: "phone", status: "verified" },
      { id: "u", factor_type: "totp", status: "unverified" },
      { id: "v", factor_type: "totp", status: "verified" },
    ] };
    expect(verifiedTotp(list).id).toBe("v");
    expect(staleTotp(list).map((f) => f.id)).toEqual(["u"]);
    expect(verifiedTotp({ all: [] })).toBeNull();
  });
  it("★★ Supabase's error text becomes a sentence a person can act on — never the raw message", () => {
    expect(mfaErrorCopy("Invalid TOTP code entered")).toBe(MFA_COPY.badCode);
    expect(mfaErrorCopy("mfa_verification_failed")).toBe(MFA_COPY.badCode);
    expect(mfaErrorCopy("Too many requests")).toMatch(/wait a minute/);
    expect(mfaErrorCopy("MFA enroll is disabled for TOTP")).toMatch(/Supabase dashboard/);
    expect(mfaErrorCopy("something internal: relation x")).toBe(MFA_COPY.startFailed);
  });
});

describe("C826 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("★★★ the gate sits after sign-in and before anything of a company loads on screen", () => {
    const signIn = app.indexOf("if (!session) return <AuthScreen");
    const gate = app.indexOf("if (mfaStep({ isAdmin: isAdminAccount, aal }) !== MFA_STEP.NONE) {");
    const erp = app.indexOf("<ERP\n");
    expect(signIn).toBeGreaterThan(-1);
    expect(gate).toBeGreaterThan(signIn);
    expect(erp).toBeGreaterThan(gate);
    expect(app.indexOf("if (companiesLoadError) {", signIn)).toBeGreaterThan(gate);
    expect(app).toContain("return <MfaScreen onDone={refreshAal} onSignOut={handleSignOut} />;");
  });
  it("★★★ it waits for the sign-in level instead of flashing the app, and re-reads it whenever the token changes", () => {
    expect(app).toContain("if (aal === undefined) {");
    expect(app).toContain("}, [session?.access_token, refreshAal]);");
    expect(app).toContain("const isAdminAccount = PLATFORM_ADMIN_EMAILS.includes(String(session.user?.email || \"\").toLowerCase());");
  });
  it("★★ the screen: sets up (clearing half-finished ones) or asks — and verifies through Supabase, never locally", () => {
    const scr = readFileSync("src/components/MfaScreen.jsx", "utf8");
    expect(scr).toContain('supabase.auth.mfa.enroll({ factorType: "totp"');
    expect(scr).toContain("supabase.auth.mfa.challengeAndVerify({ factorId, code: c })");
    expect(scr).toContain("for (const f of staleTotp(list))");
    expect(scr).toContain('autoComplete="one-time-code"');
  });
});

describe("C826 — migration 110, the database half", () => {
  const m = readFileSync("supabase/migrations/110_platform_admin_needs_aal2.sql", "utf8");
  it("★★★ the live body with exactly one added condition: the token must say the code was passed", () => {
    expect(m).toContain("and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';");
    expect(m).toContain("(select u.email from auth.users u where u.id = auth.uid()),");
    expect(m).toContain("SET search_path TO 'public', 'auth', 'pg_temp'");
    expect(m).toMatch(/^begin;$/m);
    expect(m).toMatch(/^commit;$/m);
    expect(m).not.toMatch(/\bgrant\b|\brevoke\b/i);   // create or replace keeps the existing grants — none re-asserted
  });
  it("★★ its checks: one standalone verdict each; the two pretend sessions roll back and say so first", () => {
    const v = readFileSync("supabase/verify/110_platform_admin_needs_aal2.sql", "utf8");
    expect((v.match(/^-- \([A-D]\)/gm) || []).length).toBe(4);
    expect((v.match(/CHECK RESULT \(not an error — this rolled back on purpose\)/g) || []).length).toBeGreaterThanOrEqual(2);
    expect(v).toContain("'aal', 'aal1'");
    expect(v).toContain("'aal', 'aal2'");
  });
});
