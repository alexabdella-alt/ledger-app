-- Verify migration 110 (the platform-admin bypass needs two-step sign-in, C826). FOUR standalone checks — paste ONE
-- at a time. (A) and (D) are read-only selects. (B) and (C) pretend to be a signed-in session inside a block that
-- rolls back on purpose — the red "Failed to run" is how the verdict is printed, not an error.
--
-- Before 110: (A) FAIL, (B) FAIL (the bypass holds without the code), (C) PASS, (D) PASS.
-- After 110:  all four PASS.

-- (A) the live function checks for the code
select case when pg_get_functiondef('public.is_platform_admin()'::regprocedure) like '%''aal'', '''') = ''aal2''%'
  then 'PASS - is_platform_admin() requires a sign-in that passed the code (aal2)'
  else 'FAIL - is_platform_admin() does not check the sign-in level' end as verdict;

-- (B) the admin account WITHOUT the code gets no bypass; WITH the code it does (rolls back on purpose)
do $$
declare v_uid uuid; v_email text; v_without boolean; v_with boolean; v text;
begin
  select id, email into v_uid, v_email from auth.users where lower(email) = 'alexabdella@gmail.com';
  if v_uid is null then raise exception 'CHECK RESULT (not an error — this rolled back on purpose): FAIL - admin account not found'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'email', v_email, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  v_without := public.is_platform_admin();
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'email', v_email, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  v_with := public.is_platform_admin();
  v := case when not v_without and v_with then 'PASS - admin bypass: off without the code (aal1), on with it (aal2)'
            when v_without then 'FAIL - the admin bypass still holds WITHOUT the code (aal1)'
            else 'FAIL - the admin bypass does not hold even WITH the code (aal2)' end;
  raise exception 'CHECK RESULT (not an error — this rolled back on purpose): %', v;
end $$;

-- (C) any other account never gets the bypass, even with a code (rolls back on purpose)
do $$
declare v_uid uuid; v_email text; v boolean;
begin
  select id, email into v_uid, v_email from auth.users where lower(email) <> 'alexabdella@gmail.com' order by created_at limit 1;
  if v_uid is null then raise exception 'CHECK RESULT (not an error — this rolled back on purpose): PASS - no other account exists to test (nothing to leak)'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'email', v_email, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  v := public.is_platform_admin();
  raise exception 'CHECK RESULT (not an error — this rolled back on purpose): %',
    case when v then 'FAIL - a non-admin account got the admin bypass' else 'PASS - a non-admin account gets no bypass, code or not' end;
end $$;

-- (D) the function's grants were not touched (policies call it as the signed-in user)
select case when has_function_privilege('authenticated', 'public.is_platform_admin()', 'EXECUTE')
  then 'PASS - authenticated can still run is_platform_admin() (policies keep working)'
  else 'FAIL - authenticated lost EXECUTE on is_platform_admin()' end as verdict;
