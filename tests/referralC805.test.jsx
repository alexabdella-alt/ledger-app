// ★★ C805 — give a month, get a month: a share link per company; the friend gets 30 extra trial days at sign-up;
// the sharer gets a free month when the friend pays their first month.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { normalizeRefCode, refFromSearch, referralLink, storedRef, readClaim, keepRefAfterClaim, claimStoredReferral, referralSummary, REFERRAL_COPY, REF_KEY } from "../src/lib/referral.js";
import { earnsReferral, referralReward, referralCreditFields, REFERRAL_CAP_PER_YEAR } from "../supabase/functions/_shared/billingCore.js";
import { ReferralCard } from "../src/components/views/BillingView.jsx";
import AuthScreen from "../src/components/AuthScreen.jsx";

describe("C805 — the share link", () => {
  it("★★ an 8-character code, read from ?ref= (any case, stray characters dropped), and the link to share", () => {
    expect(normalizeRefCode("abcd2345")).toBe("ABCD2345");
    expect(normalizeRefCode("ABCD-2345")).toBe("ABCD2345");
    expect(normalizeRefCode("short")).toBeNull();
    expect(refFromSearch("?ref=k7m2p9qa&utm=x")).toBe("K7M2P9QA");
    expect(refFromSearch("?invite=abc")).toBeNull();
    expect(referralLink("K7M2P9QA")).toBe("https://www.shadowcfo.org/?ref=K7M2P9QA");
    expect(referralLink(null)).toBeNull();
  });
  it("★★ kept between the link and the new company for 30 days — then forgotten", () => {
    const now = Date.parse("2026-11-29T12:00:00Z");
    expect(storedRef(JSON.stringify({ code: "K7M2P9QA", at: now - 86400000 }), now)).toBe("K7M2P9QA");
    expect(storedRef(JSON.stringify({ code: "K7M2P9QA", at: now - 31 * 86400000 }), now)).toBeNull();
    expect(storedRef("not json", now)).toBeNull();
    expect(storedRef(null, now)).toBeNull();
  });
});

describe("C805 — claiming it (the server decides)", () => {
  it("★★★ a definite answer clears the code; a network failure or the change not applied yet keeps it for next time", () => {
    expect(readClaim({ ok: true, trial_ends_at: "2027-01-28" }, null)).toEqual({ ok: true, trialEndsAt: "2027-01-28" });
    expect(readClaim({ ok: false, why: "own_code" }, null)).toEqual({ ok: false, retry: false, why: "own_code" });
    expect(readClaim(null, { code: "PGRST202", message: "no function" })).toEqual({ ok: false, retry: true, why: "not_ready" });
    expect(keepRefAfterClaim({ ok: false, retry: true })).toBe(true);
    expect(keepRefAfterClaim({ ok: false, retry: false })).toBe(false);
    expect(keepRefAfterClaim({ ok: true })).toBe(false);
  });
  const store = (v) => { const m = new Map(v ? [[REF_KEY, v]] : []); return { getItem: (k) => m.get(k) ?? null, removeItem: (k) => m.delete(k), has: () => m.has(REF_KEY) }; };
  const fresh = JSON.stringify({ code: "K7M2P9QA", at: Date.now() });
  it("★★★ the call: the stored code for this company; cleared on an answer, kept on a failure; nothing stored → nothing asked", async () => {
    const calls = [];
    const ok = { rpc: async (fn, args) => { calls.push([fn, args]); return { data: { ok: true, trial_ends_at: "x" }, error: null }; } };
    const s1 = store(fresh);
    expect(await claimStoredReferral("co1", { client: ok, storage: s1 })).toEqual({ ok: true, trialEndsAt: "x" });
    expect(calls).toEqual([["claim_referral", { p_company_id: "co1", p_code: "K7M2P9QA" }]]);
    expect(s1.has()).toBe(false);
    const s2 = store(fresh);
    await claimStoredReferral("co1", { client: { rpc: async () => { throw new Error("offline"); } }, storage: s2 });
    expect(s2.has()).toBe(true);
    const s3 = store(fresh);
    await claimStoredReferral("co1", { client: { rpc: async () => ({ data: { ok: false, why: "too_late" }, error: null }) }, storage: s3 });
    expect(s3.has()).toBe(false);
    expect(await claimStoredReferral("co1", { client: ok, storage: store(null) })).toBeNull();
  });
});

describe("C805 — the sharer's free month (stripe-webhook)", () => {
  it("★★★ earned by a paid invoice that charged money — not a $0 trial invoice, not anything else", () => {
    expect(earnsReferral({ type: "invoice.paid", data: { object: { amount_paid: 2900 } } })).toBe(true);
    expect(earnsReferral({ type: "invoice.paid", data: { object: { amount_paid: 0 } } })).toBe(false);
    expect(earnsReferral({ type: "customer.subscription.created", data: { object: { amount_paid: 2900 } } })).toBe(false);
  });
  it("★★★ a Stripe customer: a month's credit; never subscribed: 30 more trial days from the later of today or the trial's end; 12 a year at most", () => {
    const now = new Date("2026-11-29T00:00:00Z");
    expect(referralReward({ sub: { stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1", status: "active" }, monthCents: 2900, now })).toEqual({ kind: "credit", amountCents: 2900 });
    expect(referralReward({ sub: { stripe_customer_id: "cus_1", status: "canceled" }, monthCents: 2900, now }).kind).toBe("credit");   // credited for when they come back
    expect(referralReward({ sub: { status: "trialing", trial_ends_at: "2026-12-10T00:00:00Z" }, now })).toEqual({ kind: "trial", trialEndsAt: "2027-01-09T00:00:00.000Z" });
    expect(referralReward({ sub: { status: "trialing", trial_ends_at: "2026-10-01T00:00:00Z" }, now })).toEqual({ kind: "trial", trialEndsAt: "2026-12-29T00:00:00.000Z" });
    expect(referralReward({ sub: null, now }).kind).toBe("trial");
    expect(referralReward({ sub: { stripe_customer_id: "cus_1" }, monthCents: 2900, rewardedLastYear: REFERRAL_CAP_PER_YEAR, now })).toEqual({ kind: "capped" });
    expect(referralCreditFields({ amountCents: 2900 })).toEqual({ amount: "-2900", currency: "usd", description: "Free month — a friend you referred subscribed to Shadow" });
  });
});

describe("C805 — on screen", () => {
  it("★★ Plan & billing: the link, Copy, and what it has earned", () => {
    const h = renderToStaticMarkup(<ReferralCard referral={{ code: "K7M2P9QA", ...referralSummary([{ status: "rewarded", reward_kind: "credit", reward_amount_cents: 2900 }, { status: "joined" }]) }} />).replace(/&#x27;/g, "'");
    expect(h).toContain("Give a month, get a month");
    expect(h).toContain('value="https://www.shadowcfo.org/?ref=K7M2P9QA"');
    expect(h).toContain("data-referral-copy");
    expect(h).toContain("2 people have signed up with your link · 1 free month earned · 1 more when they subscribe.");
    expect(renderToStaticMarkup(<ReferralCard referral={null} />)).toBe("");
    expect(renderToStaticMarkup(<ReferralCard referral={{ code: null, joined: 0 }} />)).toContain(REFERRAL_COPY.notReady);
    expect(REFERRAL_COPY.stats({ joined: 0 })).toBe("No one has used your link yet.");
  });
  it("★★ arriving from a link: the sign-up form, with the two-months-free line", () => {
    const h = renderToStaticMarkup(<AuthScreen onAuth={() => {}} referred />);
    expect(h).toContain("data-auth-referred");
    expect(h).toContain("your first two months are free");
    expect(h).toContain("Get started");   // opens on sign-up, not sign-in
    expect(renderToStaticMarkup(<AuthScreen onAuth={() => {}} />)).not.toContain("data-auth-referred");
  });
});

describe("C805 — wired in", () => {
  const app = readFileSync("src/App.jsx", "utf8");
  it("★★★ the link is remembered on arrival; the new company claims it once it's open; this company's link and stats load", () => {
    expect(app).toContain("if (fromUrl) localStorage.setItem(REF_KEY, JSON.stringify({ code: fromUrl, at: Date.now() }));");
    expect(app).toContain("referred={!!referredCode && !inviteToken}");
    expect(app).toContain("claimStoredReferral(currentCompany.id, { client: supabase, storage }).then((r) => {");
    expect(app).toContain('const { data: rc, error } = await supabase.from("referral_codes").select("code").eq("company_id", cid).maybeSingle();');
    expect(app).toContain("estPaidFound, recordPayoutFees, referral,");
  });
  it("★★★ the webhook CLAIMS the referral before crediting, credits with an idempotency key, and puts it back on failure", () => {
    const w = readFileSync("supabase/functions/stripe-webhook/index.ts", "utf8");
    const i = w.indexOf("async function rewardReferral");
    const block = w.slice(i, w.indexOf("serve(async", i));
    expect(block.indexOf('.update({ status: "rewarding" }).eq("referred_company_id", companyId).eq("status", "joined")')).toBeGreaterThan(-1);
    expect(block.indexOf('.update({ status: "rewarding" })')).toBeLessThan(block.indexOf("balance_transactions"));
    expect(block).toContain("`referral-${ref.id}`");
    expect(block).toContain('await admin.from("referrals").update({ status: "joined" }).eq("id", ref.id)');
    expect(w).toContain("if (earnsReferral(event)) await rewardReferral(admin, companyId);");
  });
  it("★★★ the migration: the claim refuses unless the caller owns a NEW company, hasn't claimed, and isn't using their own code; nobody signed in writes the tables", () => {
    const m = readFileSync("supabase/migrations/107_referrals.sql", "utf8");
    expect(m).toContain("cu.role = 'owner' and cu.accepted_at is not null");
    expect(m).toContain("v_created < now() - interval '14 days'");
    expect(m).toContain("return jsonb_build_object('ok', false, 'why', 'already')");
    expect(m).toContain("exists (select 1 from public.company_users cu where cu.company_id = v_referrer and cu.user_id = v_uid)");
    expect(m).toContain("where s.company_id = p_company_id and s.status = 'trialing' and s.stripe_subscription_id is null");
    expect(m).toContain("revoke insert, update, delete on public.referrals from anon, authenticated;");
    expect(m).toContain("grant execute on function public.claim_referral(uuid, text) to authenticated;");
  });
});
