-- 106 — EVERYTHING ELSE THE BANK SAYS ABOUT A TRANSACTION, KEPT (C798).
--
-- Operator, 2026-11-29: "please use any useful info that these institutions provide … we need to use all available
-- info to help categorize at the most accurate rate possible." Plaid sends more than a name, an amount and a category
-- (105): who the money went to (`counterparties`: name, type — merchant / financial_institution / payment_app /
-- marketplace / payment_terminal / income_source — website, confidence), the merchant's website and logo, how it was
-- paid (online / in store / other), the bank's original wording, a check number, and the merchant's stable id.
-- Kept as one jsonb per line (`hints`), so the app can recognise a merchant by its website, tell a card payoff from a
-- purchase by who was paid, show the merchant's logo, and hand all of it to the categoriser.
--   • bank_feed_lines        — hints   (written by the server; the app may still update only status/handed_at — 104)
--   • bank_statement_lines   — bank_hints (on lines that came from a connection; uploaded statements are unchanged)
-- Additive and nullable.
--
-- Apply in the Supabase SQL editor (or `supabase db query --linked -f`) ON THE OPERATOR'S GO-AHEAD, BEFORE deploying
-- the bank-feed function that writes `hints` (its insert would otherwise fail). Verify with supabase/verify/106_bank_hints.sql.

begin;

alter table public.bank_feed_lines
  add column if not exists hints jsonb;

alter table public.bank_statement_lines
  add column if not exists bank_hints jsonb;

commit;
