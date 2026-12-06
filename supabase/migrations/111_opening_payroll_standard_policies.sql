-- 111 — STARTING BALANCES AND PAYROLL IMPORTS GET THE SAME POLICIES AS THE LEDGER (C835).
--
-- Found 2026-12-06 on a tester's company (EazyRepair): in Support Mode, "Yes, start from $3,005.93" posted the
-- opening entry (post_journal_entry checks is_company_writer, which includes the platform admin) but the
-- opening_balances row was refused — audit_log `opening_rows_save_failed`: "new row violates row-level security
-- policy for table opening_balances". The screen then said "press Save again", which could never help.
--
-- Cause: opening_balances and payroll_imports still carry an OLDER policy generation built on auth_company_ids() /
-- auth_company_role(), which read company_users only — so the platform admin (§3 Option A, aal2 since 110) can post
-- the entry but not the row beside it. Two more defects in the same policies, the C199 shape:
--   • the UPDATE policies have USING and no WITH CHECK, so a member could move a row to another company_id;
--   • (payroll_imports has no DELETE policy — kept that way; nothing in the app deletes them.)
--
-- After: SELECT = is_company_member(company_id); INSERT/UPDATE/DELETE = is_company_writer(company_id), UPDATE with
-- WITH CHECK. For every ordinary user this is the same set of people as before (accepted membership; writes need
-- owner/admin/accountant). The only widening is the platform admin with a two-step sign-in — what every ledger
-- table already allows.
--
-- One generation per command (the §11 invariant): the old policies are dropped in the same transaction.
-- Apply ON THE OPERATOR'S GO-AHEAD. Verify with supabase/verify/111_opening_payroll_standard_policies.sql.

begin;

-- opening_balances
drop policy if exists ob_select on public.opening_balances;
drop policy if exists ob_insert on public.opening_balances;
drop policy if exists ob_update on public.opening_balances;
drop policy if exists ob_delete on public.opening_balances;
drop policy if exists opening_balances_select on public.opening_balances;
drop policy if exists opening_balances_insert on public.opening_balances;
drop policy if exists opening_balances_update on public.opening_balances;
drop policy if exists opening_balances_delete on public.opening_balances;

create policy opening_balances_select on public.opening_balances for select using (public.is_company_member(company_id));
create policy opening_balances_insert on public.opening_balances for insert with check (public.is_company_writer(company_id));
create policy opening_balances_update on public.opening_balances for update using (public.is_company_writer(company_id)) with check (public.is_company_writer(company_id));
create policy opening_balances_delete on public.opening_balances for delete using (public.is_company_writer(company_id));

-- payroll_imports (no delete policy before; none after)
drop policy if exists payroll_select on public.payroll_imports;
drop policy if exists payroll_insert on public.payroll_imports;
drop policy if exists payroll_update on public.payroll_imports;
drop policy if exists payroll_imports_select on public.payroll_imports;
drop policy if exists payroll_imports_insert on public.payroll_imports;
drop policy if exists payroll_imports_update on public.payroll_imports;

create policy payroll_imports_select on public.payroll_imports for select using (public.is_company_member(company_id));
create policy payroll_imports_insert on public.payroll_imports for insert with check (public.is_company_writer(company_id));
create policy payroll_imports_update on public.payroll_imports for update using (public.is_company_writer(company_id)) with check (public.is_company_writer(company_id));

commit;
