-- Verify migration 109 (a vendor's bill split). THREE standalone checks — paste ONE at a time.
-- (A) and (B) are read-only. (C) attempts a write and rolls it back on purpose.

-- (A) the column exists
select case when count(*) = 1
  then 'PASS - vendor_rules.business_pct exists'
  else 'FAIL - vendor_rules.business_pct not found' end as verdict
from information_schema.columns
where table_schema = 'public' and table_name = 'vendor_rules' and column_name = 'business_pct';

-- (B) the app (authenticated) can write it
select case when has_column_privilege('authenticated', 'public.vendor_rules', 'business_pct', 'INSERT')
  then 'PASS - the app can save a business percentage on a rule'
  else 'FAIL - authenticated cannot insert vendor_rules.business_pct' end as verdict;

-- (C) the check refuses 100 (that is not a split — it is the whole charge) (rolls back on purpose — the red "Failed" is the verdict)
do $$
declare v text;
begin
  begin
    update public.vendor_rules set business_pct = 100 where id = (select id from public.vendor_rules limit 1);
    v := case when found then 'FAIL - business_pct accepted 100' else 'FAIL - no vendor rule to test against' end;
  exception when check_violation then
    v := 'PASS - the check refused 100';
  end;
  raise exception 'CHECK RESULT (not an error — this rolled back on purpose): %', v;
end $$;
