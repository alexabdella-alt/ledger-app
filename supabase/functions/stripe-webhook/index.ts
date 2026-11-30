// supabase/functions/stripe-webhook/index.ts
//
// C771 — Stripe tells Shadow what happened (subscribed, renewed, payment failed, cancelled), and this
// writes the company's `subscriptions` row. The ONLY writer of that row once migration 102 is applied.
// C805 — and on a company's first paid invoice, gives the friend who referred it their free month (migration 107).
//
// ★ Stripe cannot send a Supabase JWT, so this one function is deployed WITHOUT JWT verification —
//   its security is Stripe's signature instead: every request is rejected unless its Stripe-Signature
//   header is a valid HMAC of the body under STRIPE_WEBHOOK_SECRET, sent within five minutes.
//   (CLAUDE.md's "never --no-verify-jwt" is about ai-proxy, which spends money on a caller's behalf;
//   this endpoint only accepts signed facts from Stripe.)
//
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_STARTER, STRIPE_PRICE_PRO.
// Deploy: supabase functions deploy stripe-webhook --project-ref hhhuvoycumjzcjbawwff --no-verify-jwt
// Stripe Dashboard → Developers → Webhooks → endpoint https://hhhuvoycumjzcjbawwff.supabase.co/functions/v1/stripe-webhook
//   with the events in HANDLED_EVENTS.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { verifyStripeSignature, subscriptionPatch, companyOf, HANDLED_EVENTS, earnsReferral, referralReward, referralCreditFields, priceIdFor } from "../_shared/billingCore.js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const env = {
  STRIPE_SECRET_KEY: Deno.env.get("STRIPE_SECRET_KEY") || "",
  STRIPE_WEBHOOK_SECRET: Deno.env.get("STRIPE_WEBHOOK_SECRET") || "",
  STRIPE_PRICE_STARTER: Deno.env.get("STRIPE_PRICE_STARTER") || "",
  STRIPE_PRICE_PRO: Deno.env.get("STRIPE_PRICE_PRO") || "",
};

async function getSubscription(id: string) {
  const res = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` } });
  if (!res.ok) throw new Error(`Stripe ${res.status}`);
  return await res.json();
}

async function stripeCall(path: string, fields?: Record<string, string>, idempotencyKey?: string) {
  const headers: Record<string, string> = { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const res = await fetch(`https://api.stripe.com/v1/${path}`, { method: fields ? "POST" : "GET", headers,
    body: fields ? Object.entries(fields).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&") : undefined });
  const data = await res.json();
  if (!res.ok) throw new Error((data && data.error && data.error.message) || `Stripe ${res.status}`);
  return data;
}

// ★ C805 — the friend who shared the link gets their free month (billingCore.referralReward). The referral row is
// CLAIMED first (joined → rewarding), so a duplicate delivery of the event finds nothing to do; the Stripe credit
// carries an idempotency key, so a retry after a half-finished run never credits twice. A failure puts the row
// back to `joined` and Stripe retries the event.
async function rewardReferral(admin: ReturnType<typeof createClient>, companyId: string) {
  const { data: claimed, error } = await admin.from("referrals").update({ status: "rewarding" }).eq("referred_company_id", companyId).eq("status", "joined").select("*");
  if (error) { if (String(error.code) === "42P01") return; throw new Error(error.message); }   // before migration 107: nothing to reward
  const ref = (claimed || [])[0] as Record<string, any> | undefined;
  if (!ref) return;
  try {
    const since = new Date(Date.now() - 365 * 86400000).toISOString();
    const { count } = await admin.from("referrals").select("id", { count: "exact", head: true }).eq("referrer_company_id", ref.referrer_company_id).eq("status", "rewarded").gte("rewarded_at", since);
    const { data: subs } = await admin.from("subscriptions").select("*").eq("company_id", ref.referrer_company_id).order("created_at", { ascending: false }).limit(1);
    const sub = ((subs || [])[0] || null) as Record<string, any> | null;
    let monthCents = 0, currency = "usd";
    const priceId = sub ? priceIdFor(sub.plan, env) || priceIdFor("starter", env) : null;
    if (sub && sub.stripe_customer_id && priceId) { const price = await stripeCall(`prices/${encodeURIComponent(priceId)}`); monthCents = Number(price.unit_amount) || 0; currency = price.currency || "usd"; }
    const reward = referralReward({ sub, monthCents, rewardedLastYear: count || 0 });
    const nowIso = new Date().toISOString();
    if (reward.kind === "capped") {
      await admin.from("referrals").update({ status: "capped" }).eq("id", ref.id);
      return;
    }
    if (reward.kind === "credit") {
      await stripeCall(`customers/${encodeURIComponent(sub!.stripe_customer_id)}/balance_transactions`, referralCreditFields({ amountCents: reward.amountCents, currency }), `referral-${ref.id}`);
    } else if (sub) {
      const { error: te } = await admin.from("subscriptions").update({ trial_ends_at: reward.trialEndsAt, status: "trialing", updated_at: nowIso }).eq("id", sub.id);
      if (te) throw new Error(te.message);
    } else {
      const { error: ie } = await admin.from("subscriptions").insert({ company_id: ref.referrer_company_id, plan: "trial", status: "trialing", trial_ends_at: reward.trialEndsAt });
      if (ie) throw new Error(ie.message);
    }
    await admin.from("referrals").update({ status: "rewarded", reward_kind: reward.kind, reward_amount_cents: reward.kind === "credit" ? reward.amountCents : null, rewarded_at: nowIso }).eq("id", ref.id);
    await admin.from("audit_log").insert({ company_id: ref.referrer_company_id, action: "referral_rewarded",
      detail: reward.kind === "credit" ? `A friend you referred subscribed — a free month ($${(reward.amountCents / 100).toFixed(2)}) was credited to your next bill` : "A friend you referred subscribed — 30 more free days were added to your trial",
      performed_by: "Stripe" }).then(() => {}, () => {});
  } catch (e) {
    await admin.from("referrals").update({ status: "joined" }).eq("id", ref.id).then(() => {}, () => {});
    throw e;
  }
}

serve(async (req) => {
  if (req.method !== "POST") return new Response("method", { status: 405 });
  const raw = await req.text();
  const ok = await verifyStripeSignature(raw, req.headers.get("stripe-signature") || "", env.STRIPE_WEBHOOK_SECRET);
  if (!ok) return new Response("bad signature", { status: 400 });

  let event: { type?: string; data?: { object?: Record<string, unknown> } } = {};
  try { event = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
  if (!HANDLED_EVENTS.includes(String(event.type))) return new Response("ignored", { status: 200 });

  const obj = (event.data && event.data.object) || {};
  try {
    // Every handled event leads back to a subscription; read it fresh from Stripe so the row is the truth, not the event's snapshot.
    let subId: string | null = null;
    if (String(event.type).startsWith("customer.subscription.")) subId = String(obj.id || "");
    else if (event.type === "checkout.session.completed") subId = (obj.subscription as string) || null;
    else if (String(event.type).startsWith("invoice.")) subId = (obj.subscription as string) || ((obj.parent as any)?.subscription_details?.subscription ?? null);
    if (!subId) return new Response("no subscription", { status: 200 });

    const sub = await getSubscription(subId);
    const companyId = companyOf(sub) || companyOf(obj);
    if (!companyId) { console.error("[stripe-webhook] no company on", subId); return new Response("no company", { status: 200 }); }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const patch = subscriptionPatch(sub, env);
    const { data: rows } = await admin.from("subscriptions").select("id").eq("company_id", companyId).order("created_at", { ascending: false }).limit(1);
    const existing = (rows || [])[0];
    const { error } = existing
      ? await admin.from("subscriptions").update(patch).eq("id", existing.id)
      : await admin.from("subscriptions").insert({ company_id: companyId, ...patch });
    if (error) { console.error("[stripe-webhook] write failed", error.message); return new Response("write failed", { status: 500 }); }   // Stripe retries
    await admin.from("audit_log").insert({ company_id: companyId, action: "billing_updated", detail: `Plan ${patch.plan} · ${patch.status} (Stripe ${event.type})`, performed_by: "Stripe" }).then(() => {}, () => {});
    if (earnsReferral(event)) await rewardReferral(admin, companyId);   // C805 — throws → 500 → Stripe retries (the plan write above is idempotent)
    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error("[stripe-webhook]", (e as Error).message);
    return new Response("error", { status: 500 });   // Stripe retries with backoff
  }
});
