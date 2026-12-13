// supabase/functions/bank-feed/index.ts
//
// C782 — bank and card connections through Plaid, READ-ONLY ("transactions" reads transactions and
// balances; C840 adds "liabilities", with consent, for a card's last statement balance and date — neither
// can move money). The owner signs in to their bank inside Plaid's own
// window; Shadow never sees the bank password. Plaid's access token is kept ONLY here and in
// `bank_connection_secrets` (no browser access — migration 104).
//
// Actions (POST { action, companyId, ... } with the signed-in user's JWT):
//   status       any writer    → { ok } — the app shows the feature only when this answers
//   link_token   owner/admin   → a Link token; with connectionId, update mode (sign in again)
//   exchange     owner/admin   → swaps Link's public token for an access token; stores the connection
//   sync         any writer    → pulls new POSTED transactions into bank_feed_lines, refreshes balances
//   reconnected  owner/admin   → after update mode succeeds, the connection is active again
//   disconnect   owner/admin   → tells Plaid to drop the login (billing stops), deletes the token
// Until PLAID_CLIENT_ID / PLAID_SECRET are set it answers { error: "not_configured" } and the app hides
// the feature.
//
// Secrets (set by the operator in Supabase → Edge Functions → Secrets — never in the repo, never pasted
// into a chat): PLAID_CLIENT_ID, PLAID_SECRET, PLAID_ENV (sandbox | production), and optionally
// PLAID_REDIRECT_URI (C807 — e.g. https://www.shadowcfo.org/ — must ALSO be on Plaid's dashboard "Allowed
// redirect URIs" list, or Plaid refuses every link token; unset = the pop-up flow only, which works on a
// computer and most phone browsers but not in-app browsers like Instagram's or Mail's).
// Deploy: supabase functions deploy bank-feed --project-ref hhhuvoycumjzcjbawwff   (JWT verification ON)

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { plaidBase, linkTokenBody, daysRequestedFrom, MAX_DAYS_REQUESTED, accountsFromPlaid, cardStatementsFrom, statementStatusFromPlaidError, withCardStatements, withStatementsRefused, statementReadDue, readStatementsNext, planSync, pullSyncPages, mustWrite, syncFailureNote, statusFromPlaidError, subscriptionLocked, WRITER_ROLES, MANAGER_ROLES } from "../_shared/bankFeedCore.js";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PLAID_CLIENT_ID = Deno.env.get("PLAID_CLIENT_ID") || "";
const PLAID_SECRET = Deno.env.get("PLAID_SECRET") || "";
const PLAID_ENV = Deno.env.get("PLAID_ENV") || "sandbox";
const PLAID_REDIRECT_URI = (Deno.env.get("PLAID_REDIRECT_URI") || "").trim() || null;   // C807
const BASE = plaidBase(PLAID_ENV);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

class PlaidError extends Error { body: Record<string, unknown>; constructor(body: Record<string, unknown>) { super(String(body?.error_message || body?.error_code || "Plaid error")); this.body = body; } }

async function plaid(path: string, body: Record<string, unknown>) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "PLAID-CLIENT-ID": PLAID_CLIENT_ID, "PLAID-SECRET": PLAID_SECRET },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new PlaidError(data);
  return data;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "method" });
  if (!PLAID_CLIENT_ID || !PLAID_SECRET || !BASE) return json(200, { error: "not_configured" });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: { user }, error: userErr } = await admin.auth.getUser(jwt);
  if (userErr || !user) return json(401, { error: "unauthorized", message: "Please sign in again." });

  let body: { action?: string; companyId?: string; connectionId?: string; publicToken?: string; institution?: { id?: string; name?: string }; daysRequested?: number } = {};
  try { body = await req.json(); } catch { return json(400, { error: "bad_request" }); }
  const action = String(body.action || "");
  const companyId = String(body.companyId || "");
  if (!companyId) return json(400, { error: "bad_request" });

  const { data: member } = await admin.from("company_users").select("role").eq("company_id", companyId).eq("user_id", user.id).maybeSingle();
  const role = String(member?.role || "");
  if (!WRITER_ROLES.includes(role)) return json(403, { error: "forbidden", message: "Only the owner, an admin or the accountant can do this." });
  const managing = ["link_token", "exchange", "reconnected", "disconnect"].includes(action);
  if (managing && !MANAGER_ROLES.includes(role)) return json(403, { error: "forbidden", message: "Only the owner or an admin can connect or disconnect a bank." });

  if (action === "status") return json(200, { ok: true, env: PLAID_ENV, maxDays: MAX_DAYS_REQUESTED });   // C817 — how far back a new connection can go

  // A company whose trial or plan has ended adds nothing new (C781) — so no new connection and no sync.
  if (action === "link_token" || action === "exchange" || action === "sync") {
    const { data: subs } = await admin.from("subscriptions").select("status, trial_ends_at").eq("company_id", companyId).order("created_at", { ascending: false }).limit(1);
    if (subscriptionLocked((subs || [])[0] || null)) return json(403, { error: "locked", message: "Your free trial has ended — choose a plan to keep your bank connected." });
  }

  const connectionOf = async (id: string) => {
    const { data: c } = await admin.from("bank_connections").select("*").eq("id", id).eq("company_id", companyId).maybeSingle();
    if (!c) return null;
    const { data: s } = await admin.from("bank_connection_secrets").select("access_token, cursor").eq("connection_id", id).maybeSingle();
    return { c, s };
  };

  try {
    if (action === "link_token") {
      let accessToken: string | null = null;
      let found: Awaited<ReturnType<typeof connectionOf>> = null;
      if (body.connectionId) {
        found = await connectionOf(String(body.connectionId));
        if (!found?.s) return json(404, { error: "not_found" });
        accessToken = found.s.access_token;
      }
      const forStatements = !!found && body.purpose === "statements";   // C842 — "Allow statement checks", not a sign-in
      // C817 — a new connection asks for as much history as the owner chose (an existing one re-signing in asks for none)
      const linkBody = (statements: boolean) => linkTokenBody({ clientUserId: user.id, accessToken, redirectUri: PLAID_REDIRECT_URI, statements, ...(accessToken ? {} : { daysRequested: daysRequestedFrom(body.daysRequested) }) });
      // ★ C840 — ask consent for card statements too; if this Plaid account isn't enabled for them, a
      // connection still opens without (the statement check is a bonus, never a reason to refuse a bank).
      let r: { link_token: string };
      let statements = true;
      try { r = await plaid("/link/token/create", linkBody(true)); }
      catch (e) {
        if (!(e instanceof PlaidError)) throw e;
        const code = e.body?.error_code || e.message;
        // ★★ C842 — for "Allow statement checks" a window without the permission can't help: open none, record why on
        // the cards (the line says so, with "Try again"), and tell the app. A sign-in or a new bank still opens without.
        if (forStatements && found) {
          console.error("[bank-feed] statement permission refused by Plaid:", code);
          await admin.from("bank_connections").update({ accounts: withStatementsRefused(found.c.accounts || [], { code }), updated_at: new Date().toISOString() }).eq("id", found.c.id);
          return json(200, { statementsUnavailable: true, code });
        }
        console.error("[bank-feed] link_token with card statements refused:", code, "— retrying without");
        r = await plaid("/link/token/create", linkBody(false));
        statements = false;
      }
      return json(200, { linkToken: r.link_token, redirect: !!PLAID_REDIRECT_URI, statements });
    }

    if (action === "exchange") {
      const publicToken = String(body.publicToken || "");
      if (!publicToken) return json(400, { error: "bad_request" });
      const ex = await plaid("/item/public_token/exchange", { public_token: publicToken });
      const acc = await plaid("/accounts/get", { access_token: ex.access_token });
      const institutionName = String(body.institution?.name || "") || null;
      const { data: existing } = await admin.from("bank_connections").select("id, company_id, accounts").eq("provider", "plaid").eq("item_id", ex.item_id).maybeSingle();
      if (existing && String(existing.company_id) !== companyId) return json(409, { error: "elsewhere", message: "That bank login is already connected to another company." });
      const row = {
        company_id: companyId, provider: "plaid", item_id: ex.item_id,
        institution_id: body.institution?.id || acc.item?.institution_id || null, institution_name: institutionName,
        status: "active", accounts: accountsFromPlaid(acc.accounts, existing?.accounts || []),
        last_error: null, created_by: user.id, updated_at: new Date().toISOString(),
      };
      const { data: saved, error: sErr } = existing
        ? await admin.from("bank_connections").update(row).eq("id", existing.id).select("*").single()
        : await admin.from("bank_connections").insert(row).select("*").single();
      if (sErr || !saved) throw new Error(sErr?.message || "connection not saved");
      const { error: tErr } = await admin.from("bank_connection_secrets").upsert({ connection_id: saved.id, company_id: companyId, access_token: ex.access_token, updated_at: new Date().toISOString() }, { onConflict: "connection_id" });
      if (tErr) throw new Error(tErr.message);
      return json(200, { connection: saved });
    }

    if (action === "sync") {
      let q = admin.from("bank_connections").select("*").eq("company_id", companyId).eq("status", "active");
      if (body.connectionId) q = q.eq("id", String(body.connectionId));
      const { data: conns } = await q;
      const results: Record<string, unknown>[] = [];
      for (const c of conns || []) {
        const { data: s } = await admin.from("bank_connection_secrets").select("access_token, cursor").eq("connection_id", c.id).maybeSingle();
        if (!s) { results.push({ id: c.id, error: "no_token" }); continue; }
        try {
          // Page through everything new since the last saved place — a complete run or nothing (C828).
          let { pages, cursor, accounts } = await pullSyncPages(
            (cur: string | undefined) => plaid("/transactions/sync", { access_token: s.access_token, cursor: cur, count: 500, options: { include_original_description: true, include_personal_finance_category: true } }),   // C798 — the bank's own words too
            s.cursor || undefined,
            { isRestart: (e: unknown) => e instanceof PlaidError && e.body?.error_code === "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION" });
          const plan = planSync(pages, { companyId, connectionId: c.id });
          // ★★ C828 — every write is checked; a failure stops here, BEFORE the place is saved, so the next sync
          // reads these again (each write is safe to repeat).
          if (plan.insert.length) {
            mustWrite(await admin.from("bank_feed_lines").upsert(plan.insert, { onConflict: "connection_id,feed_txn_id", ignoreDuplicates: true }), "add lines");
          }
          for (const r of plan.update) {
            mustWrite(await admin.from("bank_feed_lines").update({ date: r.date, description: r.description, merchant: r.merchant, amount: r.amount, feed_account_id: r.feed_account_id, category_primary: r.category_primary, category_detailed: r.category_detailed, category_confidence: r.category_confidence, hints: r.hints })
              .eq("connection_id", c.id).eq("feed_txn_id", r.feed_txn_id).eq("status", "new"), "change a line");
          }
          let removedAfterHanded = 0;
          if (plan.remove.length) {
            mustWrite(await admin.from("bank_feed_lines").update({ status: "removed" }).eq("connection_id", c.id).in("feed_txn_id", plan.remove).eq("status", "new"), "withdraw lines");
            const { count } = mustWrite(await admin.from("bank_feed_lines").select("id", { count: "exact", head: true }).eq("connection_id", c.id).in("feed_txn_id", plan.remove).eq("status", "handed"), "count withdrawn lines");
            removedAfterHanded = count || 0;
          }
          if (!accounts) accounts = (await plaid("/accounts/get", { access_token: s.access_token })).accounts || [];
          mustWrite(await admin.from("bank_connection_secrets").update({ cursor, updated_at: new Date().toISOString() }).eq("connection_id", c.id), "save place");
          // ★ C840 — a card's last statement (balance + date) from the card company, read only for a connection
          // that holds a card, at most about once a day. Never fails the sync: why it couldn't be read is stored.
          let stored = accountsFromPlaid(accounts as never[], c.accounts || []);
          if (statementReadDue(stored)) {
            const cardIds = stored.filter((a: { kind: string }) => a.kind === "credit_card").map((a: { feed_account_id: string }) => a.feed_account_id);
            try {
              const lib = await plaid("/liabilities/get", { access_token: s.access_token, options: { account_ids: cardIds } });
              stored = withCardStatements(stored, cardStatementsFrom(lib));
            } catch (le) {
              const st = le instanceof PlaidError ? statementStatusFromPlaidError(le.body) : "error";
              console.error("[bank-feed] liabilities", c.id, le instanceof PlaidError ? le.body?.error_code : (le as Error).message);
              stored = withCardStatements(stored, new Map(), { status: st });
            }
          }
          mustWrite(await admin.from("bank_connections").update({ accounts: stored, last_synced_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString() }).eq("id", c.id), "save balances");
          results.push({ id: c.id, added: plan.insert.length, changed: plan.update.length, removed: plan.remove.length, removedAfterHanded });
        } catch (e) {
          const pe = e instanceof PlaidError ? e.body : null;
          const status = pe ? statusFromPlaidError(pe) : null;
          await admin.from("bank_connections").update({ ...(status ? { status } : {}), last_error: String((pe && (pe.display_message || pe.error_code)) || syncFailureNote(e)).slice(0, 300), updated_at: new Date().toISOString() }).eq("id", c.id);
          console.error("[bank-feed] sync", c.id, pe?.error_code || (e as Error).message);
          results.push({ id: c.id, error: status || "failed" });
        }
      }
      return json(200, { results });
    }

    if (action === "reconnected") {
      const found = await connectionOf(String(body.connectionId || ""));
      if (!found) return json(404, { error: "not_found" });
      await admin.from("bank_connections").update({ status: "active", last_error: null, accounts: readStatementsNext(found.c.accounts || []), updated_at: new Date().toISOString() }).eq("id", found.c.id);   // C840
      return json(200, { ok: true });
    }

    if (action === "disconnect") {
      const found = await connectionOf(String(body.connectionId || ""));
      if (!found) return json(404, { error: "not_found" });
      if (found.s) { try { await plaid("/item/remove", { access_token: found.s.access_token }); } catch (e) { console.error("[bank-feed] item/remove", (e as Error).message); } }
      await admin.from("bank_connection_secrets").delete().eq("connection_id", found.c.id);
      await admin.from("bank_connections").update({ status: "disconnected", last_error: null, updated_at: new Date().toISOString() }).eq("id", found.c.id);
      return json(200, { ok: true });
    }

    return json(400, { error: "bad_action" });
  } catch (e) {
    const pe = e instanceof PlaidError ? e.body : null;
    console.error("[bank-feed]", action, pe?.error_code || (e as Error).message);
    return json(502, { error: "provider", message: (pe && pe.display_message) || "Couldn't reach the bank connection service just now — please try again." });
  }
});
