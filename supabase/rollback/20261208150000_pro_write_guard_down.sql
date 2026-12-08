-- Removes the database Pro checks. The app's own checks stay in place.
begin;
drop trigger if exists school_applications_pro_fields on public.school_applications;
drop function if exists public.guard_school_application_pro_fields();
do $$
declare
  t text;
begin
  foreach t in array array['fee_waivers', 'gap_year_data', 'recommendations', 'interviews', 'waitlist_updates'] loop
    execute format('drop policy if exists %I on public.%I', t || '_insert_requires_pro', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_requires_pro', t);
  end loop;
end;
$$;
drop function if exists public.mark_billing_enforced();
drop function if exists public.has_pro_access();
delete from private.app_config where key = 'billing_enforced';
commit;
