-- 104 — BANK AND CARD CONNECTIONS (Plaid), READ-ONLY (C782).
--
-- Three tables:
--   • bank_connections        — one row per bank login an owner connected (a Chase login can cover
--                               checking, savings and a card). Members READ it (Settings shows the
--                               connection, its accounts and when it last synced); writers may UPDATE
--                               it (the app records which of the company's accounts each bank account
--                               feeds). Only the server (the `bank-feed` edge function, service role)
--                               creates or removes one.
--   • bank_connection_secrets — the provider's access token and sync cursor. RLS ON with NO policies
--                               and every privilege revoked from anon/authenticated: the browser can
--                               never read it. (The token is also useless without the server-held
--                               PLAID_CLIENT_ID + PLAID_SECRET.)
--   • bank_feed_lines         — each POSTED transaction the bank sent, once (unique per connection and
--                               provider transaction id — the dedupe key no human typed). The server
--                               inserts; the app reads the 'new' ones, runs them through the SAME path
--                               an uploaded statement takes, and marks them 'handed'.
--
-- Nothing here can move money: the connection is created with the read-only "transactions" product.
-- Tenancy on every cross-row reference is enforced by composite (id, company_id) keys, as in 092.
--
-- Apply in the Supabase SQL editor (or `supabase db query --linked -f`) ON THE OPERATOR'S GO-AHEAD.
-- Verify with supabase/verify/104_bank_connections.sql.

begin;

create table if not exists public.bank_connections (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies(id) on delete cascade,
  provider         text not null default 'plaid' check (provider in ('plaid')),
  item_id          text not null,
  institution_id   text,
  institution_name text,
  status           text not null default 'active' check (status in ('active', 'needs_reauth', 'disconnected')),
  accounts         jsonb not null default '[]'::jsonb,
  last_synced_at   timestamptz,
  last_error       text,
  created_by       uuid,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (provider, item_id)
);
create unique index if not exists bank_connections_id_company_idx on public.bank_connections (id, company_id);
create index if not exists bank_connections_company_idx on public.bank_connections (company_id);

create table if not exists public.bank_connection_secrets (
  connection_id uuid primary key,
  company_id    uuid not null,
  access_token  text not null,
  cursor        text,
  updated_at    timestamptz not null default now(),
  constraint bank_connection_secrets_connection_company_fkey
    foreign key (connection_id, company_id) references public.bank_connections (id, company_id) on delete cascade
);

create table if not exists public.bank_feed_lines (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null,
  connection_id   uuid not null,
  feed_account_id text not null,
  feed_txn_id     text not null,
  date            date not null,
  description     text,
  merchant        text,
  amount          numeric(14,2) not null,          -- signed: + money in, − money out (the statement convention)
  status          text not null default 'new' check (status in ('new', 'handed', 'removed', 'skipped')),
  handed_at       timestamptz,
  created_at      timestamptz not null default now(),
  constraint bank_feed_lines_connection_company_fkey
    foreign key (connection_id, company_id) references public.bank_connections (id, company_id) on delete cascade,
  unique (connection_id, feed_txn_id)
);
create index if not exists bank_feed_lines_company_status_idx on public.bank_feed_lines (company_id, status);

-- RLS
alter table public.bank_connections enable row level security;
alter table public.bank_connection_secrets enable row level security;
alter table public.bank_feed_lines enable row level security;

drop policy if exists bank_connections_select on public.bank_connections;
drop policy if exists bank_connections_update on public.bank_connections;
create policy bank_connections_select on public.bank_connections for select using (public.is_company_member(company_id));
create policy bank_connections_update on public.bank_connections for update
  using (public.is_company_writer(company_id)) with check (public.is_company_writer(company_id));
revoke insert, update, delete on public.bank_connections from anon, authenticated;
grant update (accounts, updated_at) on public.bank_connections to authenticated;   -- which account each feeds; nothing else

revoke all on public.bank_connection_secrets from anon, authenticated;

drop policy if exists bank_feed_lines_select on public.bank_feed_lines;
drop policy if exists bank_feed_lines_update on public.bank_feed_lines;
create policy bank_feed_lines_select on public.bank_feed_lines for select using (public.is_company_member(company_id));
create policy bank_feed_lines_update on public.bank_feed_lines for update
  using (public.is_company_writer(company_id)) with check (public.is_company_writer(company_id));
revoke insert, update, delete on public.bank_feed_lines from anon, authenticated;
grant update (status, handed_at) on public.bank_feed_lines to authenticated;      -- what the bank sent is never edited

commit;
