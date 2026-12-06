-- Verify migration 111 (starting balances + payroll imports get the ledger's policies, C835). FOUR standalone
-- checks — paste ONE at a time. (A) and (B) are read-only selects. (C) and (D) act as a signed-in session inside a
-- block that rolls back on purpose — the red "Failed to run" is how the verdict is printed, not an error.
--
-- Before 111: (A) FAIL, (B) FAIL, (C) FAIL (Support Mode refused), (D) PASS.
-- After 111:  all four PASS.

-- (A) opening_balances: one standard policy per command, none on the old helpers, update re-checks the row
select case when count(*) = 4
             and count(*) filter (where coalesce(qual,'') || coalesce(with_check,'') like '%auth_company_%') = 0
             and count(distinct cmd) = 4
             and bool_and(cmd <> 'UPDATE' or with_check like '%is_company_writer%')
             and bool_and(cmd <> 'SELECT' or qual like '%is_company_member%')
  then 'PASS - opening_balances: 4 policies (member reads, writer writes, update re-checked)'
  else 'FAIL - opening_balances policies: ' || string_agg(policyname || '/' || cmd, ', ') end as verdict
from pg_policies where schemaname = 'public' and tablename = 'opening_balances';

-- (B) payroll_imports: same shape, three commands (no delete, as before)
select case when count(*) = 3
             and count(*) filter (where coalesce(qual,'') || coalesce(with_check,'') like '%auth_company_%') = 0
             and count(distinct cmd) = 3
             and bool_and(cmd <> 'UPDATE' or with_check like '%is_company_writer%')
             and bool_and(cmd <> 'SELECT' or qual like '%is_company_member%')
  then 'PASS - payroll_imports: 3 policies (member reads, writer writes, update re-checked)'
  else 'FAIL - payroll_imports policies: ' || string_agg(policyname || '/' || cmd, ', ') end as verdict
from pg_policies where schemaname = 'public' and tablename = 'payroll_imports';

-- (C) Support Mode (platform admin, two-step sign-in) can save a starting-balance row (rolls back on purpose)
do $$
declare v_uid uuid; v_email text; v_cid uuid; v_aid uuid; v text;
begin
  select id, email into v_uid, v_email from auth.users where lower(email) = 'alexabdella@gmail.com';
  select c.id into v_cid from public.companies c
   where not exists (select 1 from public.company_users cu where cu.company_id = c.id and cu.user_id = v_uid)
   order by c.created_at desc limit 1;
  select id into v_aid from public.accounts where company_id = v_cid order by code limit 1;
  if v_uid is null or v_cid is null or v_aid is null then
    raise exception 'CHECK RESULT (not an error — this rolled back on purpose): FAIL - no company outside the admin''s own to test with';
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'email', v_email, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
  begin
    insert into public.opening_balances (company_id, account_id, balance, as_of_date, posted)
    values (v_cid, v_aid, 1.00, current_date, true)
    on conflict (company_id, account_id) do update set balance = excluded.balance;
    v := 'PASS - Support Mode can save a starting-balance row';
  exception when insufficient_privilege then
    v := 'FAIL - Support Mode is refused by opening_balances RLS';
  end;
  raise exception 'CHECK RESULT (not an error — this rolled back on purpose): %', v;
end $$;

-- (D) an account that is NOT a member of the company is still refused (rolls back on purpose)
do $$
declare v_uid uuid; v_email text; v_cid uuid; v_aid uuid; v text;
begin
  select c.id into v_cid from public.companies c order by c.created_at desc limit 1;
  select u.id, u.email into v_uid, v_email from auth.users u
   where lower(u.email) <> 'alexabdella@gmail.com'
     and not exists (select 1 from public.company_users cu where cu.company_id = v_cid and cu.user_id = u.id)
   order by u.created_at limit 1;
  select id into v_aid from public.accounts where company_id = v_cid order by code limit 1;
  if v_uid is null or v_aid is null then
    raise exception 'CHECK RESULT (not an error — this rolled back on purpose): FAIL - no outside account to test with';
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'email', v_email, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
  begin
    insert into public.opening_balances (company_id, account_id, balance, as_of_date, posted)
    values (v_cid, v_aid, 1.00, current_date, true);
    v := 'FAIL - an outside account could write another company''s starting balance';
  exception when insufficient_privilege then
    v := 'PASS - an outside account is refused';
  end;
  raise exception 'CHECK RESULT (not an error — this rolled back on purpose): %', v;
end $$;
