-- Verify migration 107 (referrals). ONE STANDALONE STATEMENT PER CHECK — paste and run each on its own;
-- each returns a single verdict row.

-- (A) both tables exist with row-level security on, and a read policy each
select case when (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                   where n.nspname = 'public' and c.relname in ('referral_codes', 'referrals') and c.relrowsecurity) = 2
             and (select count(*) from pg_policies where schemaname = 'public' and tablename in ('referral_codes', 'referrals') and cmd = 'SELECT') = 2
            then 'PASS - both tables exist, RLS on, one read policy each'
            else 'FAIL - tables, RLS or read policies missing' end as verdict;

-- (B) every company has a share code
select case when not exists (select 1 from public.companies c where not exists (select 1 from public.referral_codes r where r.company_id = c.id))
            then 'PASS - every company has a code (' || (select count(*) from public.referral_codes) || ')'
            else 'FAIL - ' || (select count(*) from public.companies c where not exists (select 1 from public.referral_codes r where r.company_id = c.id)) || ' companies have no code' end as verdict;

-- (C) nobody signed in can write either table (Postgres's own resolver, PUBLIC grants included)
select case when not has_table_privilege('authenticated', 'public.referrals', 'INSERT') and not has_table_privilege('authenticated', 'public.referrals', 'UPDATE')
             and not has_table_privilege('authenticated', 'public.referral_codes', 'INSERT') and not has_table_privilege('authenticated', 'public.referral_codes', 'UPDATE')
             and not has_table_privilege('anon', 'public.referrals', 'SELECT')
            then 'PASS - signed-in users can only read; the public cannot read at all'
            else 'FAIL - a write (or public read) privilege is still granted' end as verdict;

-- (D) claim_referral: callable when signed in, never by the public; new companies get a code from the trigger
select case when has_function_privilege('authenticated', 'public.claim_referral(uuid, text)', 'EXECUTE')
             and not has_function_privilege('anon', 'public.claim_referral(uuid, text)', 'EXECUTE')
             and exists (select 1 from pg_trigger where tgname = 'companies_referral_code' and not tgisinternal)
            then 'PASS - claim_referral is for signed-in users only; the code trigger is installed'
            else 'FAIL - claim_referral privileges or the trigger are wrong' end as verdict;
