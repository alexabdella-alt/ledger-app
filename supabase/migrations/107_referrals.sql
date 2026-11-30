-- 107 — GIVE A MONTH, GET A MONTH (C805; operator 2026-11-29: "yes build the referral program").
--
-- Every company has a share code. Someone who signs up from a friend's link gets 30 extra free days on
-- their trial; when they pay their first month, the friend who shared it gets a free month (a Stripe
-- credit, or 30 more trial days if they aren't paying yet — written by the stripe-webhook function).
--
--   • referral_codes — one per company, made by a trigger when a company is created (and backfilled here).
--     Members may READ their own company's code; nobody signed in may write it.
--   • referrals — one row per company that signed up from a link. Written ONLY by claim_referral (below)
--     and by the stripe-webhook function (the service role). Members of the REFERRING company may read
--     their rows (to show "2 friends joined · 1 free month earned") — the friend's company id only, never
--     its name (companies' own RLS keeps that private).
--   • claim_referral(company, code) — SECURITY DEFINER. Refuses unless the caller OWNS that company, the
--     company is new (created in the last 14 days), it hasn't claimed before, the code exists, and the
--     caller is not a member of the referring company (no referring yourself). It records the referral and
--     adds 30 days to the new company's trial (only while it is still a trial with no Stripe subscription).
--
-- Apply in the Supabase SQL editor (or `supabase db query --linked -f`) on the operator's go-ahead.
-- Verify with supabase/verify/107_referrals.sql.

begin;

create table if not exists public.referral_codes (
  company_id uuid primary key references public.companies(id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{8}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_company_id uuid not null references public.companies(id) on delete cascade,
  referred_company_id uuid not null unique references public.companies(id) on delete cascade,
  code text not null,
  status text not null default 'joined' check (status in ('joined', 'rewarding', 'rewarded', 'capped')),
  referred_trial_days integer not null default 0,
  reward_kind text check (reward_kind in ('credit', 'trial')),
  reward_amount_cents integer,
  rewarded_at timestamptz,
  created_at timestamptz not null default now(),
  check (referrer_company_id <> referred_company_id)
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_company_id);

alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;
drop policy if exists referral_codes_select on public.referral_codes;
create policy referral_codes_select on public.referral_codes for select using (public.is_company_member(company_id));
drop policy if exists referrals_select on public.referrals;
create policy referrals_select on public.referrals for select using (public.is_company_member(referrer_company_id));
revoke insert, update, delete on public.referral_codes from anon, authenticated;
revoke insert, update, delete on public.referrals from anon, authenticated;
revoke all on public.referral_codes from anon;
revoke all on public.referrals from anon;

-- A fresh 8-character code (no 0/O/1/I, so it can be read aloud); retried on the rare collision.
create or replace function public.new_referral_code()
returns text
language plpgsql
set search_path = ''
as $fn$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text;
  i integer;
begin
  loop
    c := '';
    for i in 1..8 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.referral_codes r where r.code = c);
  end loop;
  return c;
end;
$fn$;
revoke all on function public.new_referral_code() from public, anon, authenticated;

create or replace function public.make_company_referral_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  insert into public.referral_codes (company_id, code) values (new.id, public.new_referral_code())
  on conflict (company_id) do nothing;
  return new;
end;
$fn$;
revoke all on function public.make_company_referral_code() from public, anon, authenticated;

drop trigger if exists companies_referral_code on public.companies;
create trigger companies_referral_code after insert on public.companies
  for each row execute function public.make_company_referral_code();

-- every existing company gets one
insert into public.referral_codes (company_id, code)
select c.id, public.new_referral_code() from public.companies c
where not exists (select 1 from public.referral_codes r where r.company_id = c.id);

create or replace function public.claim_referral(p_company_id uuid, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_referrer uuid;
  v_created timestamptz;
  v_trial timestamptz;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'why', 'signed_out'); end if;
  if not exists (select 1 from public.company_users cu where cu.company_id = p_company_id and cu.user_id = v_uid and cu.role = 'owner' and cu.accepted_at is not null) then
    return jsonb_build_object('ok', false, 'why', 'not_owner');
  end if;
  select c.created_at into v_created from public.companies c where c.id = p_company_id;
  if v_created is null or v_created < now() - interval '14 days' then return jsonb_build_object('ok', false, 'why', 'too_late'); end if;
  if exists (select 1 from public.referrals r where r.referred_company_id = p_company_id) then return jsonb_build_object('ok', false, 'why', 'already'); end if;
  select rc.company_id into v_referrer from public.referral_codes rc where rc.code = v_code;
  if v_referrer is null then return jsonb_build_object('ok', false, 'why', 'unknown_code'); end if;
  if v_referrer = p_company_id or exists (select 1 from public.company_users cu where cu.company_id = v_referrer and cu.user_id = v_uid) then
    return jsonb_build_object('ok', false, 'why', 'own_code');
  end if;

  insert into public.referrals (referrer_company_id, referred_company_id, code, referred_trial_days)
  values (v_referrer, p_company_id, v_code, 30);

  update public.subscriptions s
     set trial_ends_at = greatest(coalesce(s.trial_ends_at, now()), now()) + interval '30 days', updated_at = now()
   where s.company_id = p_company_id and s.status = 'trialing' and s.stripe_subscription_id is null
  returning s.trial_ends_at into v_trial;

  insert into public.audit_log (company_id, action, detail, performed_by)
  values (p_company_id, 'referral_joined', 'Signed up from a friend''s link — 30 extra free days added to the trial', 'Shadow');
  insert into public.audit_log (company_id, action, detail, performed_by)
  values (v_referrer, 'referral_friend_joined', 'A friend signed up from your link — you''ll get a free month when they subscribe', 'Shadow');

  return jsonb_build_object('ok', true, 'trial_ends_at', v_trial);
end;
$fn$;
revoke all on function public.claim_referral(uuid, text) from public, anon;
grant execute on function public.claim_referral(uuid, text) to authenticated;

commit;
