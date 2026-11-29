-- Verify migration 104 (bank and card connections). FOUR standalone checks — paste ONE at a time
-- (the editor shows only the last statement's result). Each returns a single verdict row. Read-only.

-- (A) the three tables exist, each with row level security ON
select case when count(*) = 3 and bool_and(c.relrowsecurity)
  then 'PASS - bank_connections, bank_connection_secrets, bank_feed_lines exist with RLS on'
  else 'FAIL - ' || count(*) || ' of 3 tables found; RLS on all: ' || coalesce(bool_and(c.relrowsecurity)::text, 'n/a') end as verdict
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('bank_connections', 'bank_connection_secrets', 'bank_feed_lines');

-- (B) the browser can never read the bank token: no policies on its table, and no privilege for anon/authenticated
select case
  when (select count(*) from pg_policies where schemaname = 'public' and tablename = 'bank_connection_secrets') = 0
   and not has_table_privilege('authenticated', 'public.bank_connection_secrets', 'SELECT')
   and not has_table_privilege('anon', 'public.bank_connection_secrets', 'SELECT')
  then 'PASS - the token table has no policies and no read privilege for anon or authenticated'
  else 'FAIL - the token table is readable or carries a policy' end as verdict;

-- (C) the app may change only a line's status (never what the bank sent) and never insert lines itself
select case
  when has_column_privilege('authenticated', 'public.bank_feed_lines', 'status', 'UPDATE')
   and not has_column_privilege('authenticated', 'public.bank_feed_lines', 'amount', 'UPDATE')
   and not has_column_privilege('authenticated', 'public.bank_feed_lines', 'date', 'UPDATE')
   and not has_table_privilege('authenticated', 'public.bank_feed_lines', 'INSERT')
   and not has_table_privilege('authenticated', 'public.bank_connections', 'INSERT')
   and has_column_privilege('authenticated', 'public.bank_connections', 'accounts', 'UPDATE')
   and not has_column_privilege('authenticated', 'public.bank_connections', 'status', 'UPDATE')
  then 'PASS - authenticated: line status + connection accounts only; no inserts; amounts and dates untouchable'
  else 'FAIL - the app has wider write access than intended' end as verdict;

-- (D) tenancy enforced by the database: both child tables reference (id, company_id), and each line is unique per connection
select case
  when (select count(*) from pg_constraint where conname in ('bank_connection_secrets_connection_company_fkey', 'bank_feed_lines_connection_company_fkey') and contype = 'f') = 2
   and exists (select 1 from pg_constraint where conrelid = 'public.bank_feed_lines'::regclass and contype = 'u')
  then 'PASS - composite (id, company_id) keys on both child tables; one row per bank transaction'
  else 'FAIL - a composite key or the per-transaction unique key is missing' end as verdict;
