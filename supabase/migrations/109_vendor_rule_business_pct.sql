-- 109 — A VENDOR'S BILL SPLIT BETWEEN THE BUSINESS AND THE OWNER (C819).
--
-- "My phone is 60% business": the owner answers once, and every charge from that vendor is recorded as two parts —
-- the business share to its category, the rest as money the owner took out (Owner's Draw). Stored on the vendor's
-- rule as the business percentage (1–99); null = the whole charge goes where the rule says, as before.
-- Additive and nullable; written by the app under vendor_rules' existing policies.
--
-- Apply in the Supabase SQL editor (or `supabase db query --linked -f`) ON THE OPERATOR'S GO-AHEAD.
-- Verify with supabase/verify/109_vendor_rule_business_pct.sql.

begin;

alter table public.vendor_rules
  add column if not exists business_pct numeric;

alter table public.vendor_rules drop constraint if exists vendor_rules_business_pct_check;
alter table public.vendor_rules
  add constraint vendor_rules_business_pct_check check (business_pct is null or (business_pct > 0 and business_pct < 100));

commit;
