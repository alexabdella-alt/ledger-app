-- Verify migration 106 (everything else the bank says). TWO standalone checks — paste ONE at a time. Read-only.

-- (A) the two columns exist, as jsonb
select case when count(*) = 2
  then 'PASS - bank_feed_lines.hints and bank_statement_lines.bank_hints exist (jsonb)'
  else 'FAIL - ' || count(*) || ' of 2 jsonb columns found' end as verdict
from information_schema.columns
where table_schema = 'public' and data_type = 'jsonb'
  and ((table_name = 'bank_feed_lines' and column_name = 'hints')
    or (table_name = 'bank_statement_lines' and column_name = 'bank_hints'));

-- (B) 104's write boundary still holds: the app cannot write what the bank said on a feed line
select case
  when not has_column_privilege('authenticated', 'public.bank_feed_lines', 'hints', 'UPDATE')
   and not has_table_privilege('authenticated', 'public.bank_feed_lines', 'INSERT')
   and has_column_privilege('authenticated', 'public.bank_feed_lines', 'status', 'UPDATE')
  then 'PASS - what the bank said on a feed line is server-written only; status is still the app''s'
  else 'FAIL - the app can write the bank''s hints, or lost its status update' end as verdict;
