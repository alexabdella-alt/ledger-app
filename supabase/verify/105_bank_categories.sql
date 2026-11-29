-- Verify migration 105 (the bank's own category). TWO standalone checks — paste ONE at a time. Read-only.

-- (A) the four columns exist
select case when count(*) = 4
  then 'PASS - bank_feed_lines.category_primary/detailed/confidence and bank_statement_lines.bank_category exist'
  else 'FAIL - ' || count(*) || ' of 4 columns found' end as verdict
from information_schema.columns
where table_schema = 'public'
  and ((table_name = 'bank_feed_lines' and column_name in ('category_primary', 'category_detailed', 'category_confidence'))
    or (table_name = 'bank_statement_lines' and column_name = 'bank_category'));

-- (B) 104's write boundary still holds: the app cannot write the bank's category on a feed line
select case
  when not has_column_privilege('authenticated', 'public.bank_feed_lines', 'category_detailed', 'UPDATE')
   and not has_table_privilege('authenticated', 'public.bank_feed_lines', 'INSERT')
   and has_column_privilege('authenticated', 'public.bank_feed_lines', 'status', 'UPDATE')
  then 'PASS - the bank''s category on a feed line is server-written only; status is still the app''s'
  else 'FAIL - the app can write the bank''s category, or lost its status update' end as verdict;
