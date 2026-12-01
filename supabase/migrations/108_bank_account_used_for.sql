-- 108 — WHAT EACH ACCOUNT IS USED FOR (C812).
--
-- The owner says, once per bank or card account, whether it is used only for the business, for business and
-- personal mixed, or mostly for personal spending. The app files that account's charges accordingly:
--   business  → as before (book business; the weekly "Were these personal?" list still asks about the obvious ones)
--   mixed     → a charge that could go either way (Spotify, Amazon, Target, Venmo, restaurants…) is asked, not booked
--   personal  → charges are recorded as personal (Owner's Draw) unless they clearly match the business
-- null = not answered yet (works as before, and Home asks).
-- Additive and nullable; written by the app under bank_accounts' existing writer policies (099).
--
-- Apply in the Supabase SQL editor (or `supabase db query --linked -f`) ON THE OPERATOR'S GO-AHEAD.
-- Verify with supabase/verify/108_bank_account_used_for.sql.

begin;

alter table public.bank_accounts
  add column if not exists used_for text;

alter table public.bank_accounts drop constraint if exists bank_accounts_used_for_check;
alter table public.bank_accounts
  add constraint bank_accounts_used_for_check check (used_for is null or used_for in ('business', 'mixed', 'personal'));

commit;
