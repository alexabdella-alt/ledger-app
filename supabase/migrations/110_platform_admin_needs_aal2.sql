-- 110 — THE PLATFORM-ADMIN BYPASS NEEDS TWO-STEP SIGN-IN (C826; security review 2026-12-01, H1).
--
-- is_platform_admin() makes the operator's account a member of every company (Support Mode, CLAUDE.md §3 Option A),
-- so that one password was the key to every client's books. The app now makes the admin account set up an
-- authenticator app and type its code at sign-in (MfaScreen, C826); this makes the DATABASE agree: the bypass holds
-- only for a session whose token says it passed the code ('aal2'). A password used straight against the API, or a
-- session from before the code was typed, gets the account's own companies and nothing else.
--
-- COPIED from the live definition (pg_get_functiondef, 2026-12-02) per CLAUDE.md section 6, with one added condition;
-- the mechanical diff is in the C826 note. CREATE OR REPLACE keeps the function's existing grants (none re-asserted).
--
-- Who this touches: only the platform-admin account. Every other user's access goes through company_users and is
-- unchanged. Service-role and pg_cron calls already returned false (no auth.uid()).
--
-- ORDER: apply AFTER the operator has signed in to the app once with the authenticator code (the app ships first),
-- so Support Mode keeps working without a gap.
--
-- Apply in the Supabase SQL editor (or supabase db query --linked -f) ON THE OPERATOR'S GO-AHEAD.
-- Verify with supabase/verify/110_platform_admin_needs_aal2.sql.

begin;

CREATE OR REPLACE FUNCTION public.is_platform_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
  select coalesce(lower(coalesce(
           (select u.email from auth.users u where u.id = auth.uid()),
           auth.jwt() ->> 'email'
         )) = any (array['alexabdella@gmail.com']), false)
     -- C826: and only for a sign-in that passed the authenticator code (two-step sign-in, 'aal2' in the token).
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$function$;

commit;
