-- Verify migration 108 (what each account is used for). THREE standalone checks — paste ONE at a time.
-- (A) and (B) are read-only. (C) attempts a write and rolls it back on purpose.

-- (A) the column exists
select case when count(*) = 1
  then 'PASS - bank_accounts.used_for exists'
  else 'FAIL - bank_accounts.used_for not found' end as verdict
from information_schema.columns
where table_schema = 'public' and table_name = 'bank_accounts' and column_name = 'used_for';

-- (B) the app (authenticated) can write it — under the same policies as the rest of the row
select case when has_column_privilege('authenticated', 'public.bank_accounts', 'used_for', 'UPDATE')
  then 'PASS - the app can save what an account is used for'
  else 'FAIL - authenticated cannot update bank_accounts.used_for' end as verdict;

-- (C) the check refuses a value that is not one of the three (rolls back on purpose — the red "Failed" is the verdict)
do $$
declare v text;
begin
  begin
    update public.bank_accounts set used_for = 'sometimes' where id = (select id from public.bank_accounts limit 1);
    v := 'FAIL - used_for accepted ''sometimes''';
  exception when check_violation then
    v := 'PASS - the check refused ''sometimes''';
  end;
  raise exception 'CHECK RESULT (not an error — this rolled back on purpose): %', v;
end $$;
