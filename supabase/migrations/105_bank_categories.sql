-- 105 — THE BANK'S OWN CATEGORY, KEPT (C789).
--
-- Plaid labels every transaction it sends (`personal_finance_category`: a primary and a detailed
-- category, e.g. FOOD_AND_DRINK / FOOD_AND_DRINK_FAST_FOOD, with a confidence level). C782 threw it away.
-- Kept now, so the app can file the long tail of merchants its own list doesn't know, and so the owner's
-- "What was this for?" conversation can say what the bank calls it.
--   • bank_feed_lines        — category_primary, category_detailed, category_confidence (written by the
--                              server; the app may still update only status/handed_at — 104's column grants)
--   • bank_statement_lines   — bank_category (the detailed label, on lines that came from a connection)
-- Additive and nullable: uploaded statements are unchanged.
--
-- Apply in the Supabase SQL editor (or `supabase db query --linked -f`) ON THE OPERATOR'S GO-AHEAD.
-- Verify with supabase/verify/105_bank_categories.sql.

begin;

alter table public.bank_feed_lines
  add column if not exists category_primary    text,
  add column if not exists category_detailed   text,
  add column if not exists category_confidence text;

alter table public.bank_statement_lines
  add column if not exists bank_category text;

commit;
