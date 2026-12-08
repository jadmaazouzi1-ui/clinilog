-- Pro features enforced in the database, not only in server actions.
--
-- Until now RLS let a signed-in user write their own rows in the Pro tables,
-- so a Free user could add rows through the Supabase API with their own
-- session token, skipping the app's checks. This adds a database check that
-- mirrors src/lib/billing/resolve.ts. Keep the two in step:
--   - active or trialing: Pro
--   - past_due: Pro for 7 days from current_period_start (PAST_DUE_GRACE_DAYS),
--     falling back to current_period_end for rows synced before that column
--   - accounts created before 2026-12-07 are Pro until 2027-03-01 (EARLY_ACCESS)
--
-- Billing off: while the app has no Stripe key, everyone gets Pro features
-- ("billing_off"). The database cannot see the key, so it uses a flag,
-- private.app_config 'billing_enforced'. Until it is 'true' every check here
-- passes, exactly as today. The app sets it automatically the first time a
-- checkout starts or a verified Stripe webhook arrives, which only happens
-- once billing is configured.
--
-- Reading and deleting stay open on purpose: people can always see and
-- remove their own data. Nothing existing is changed or deleted.

create or replace function public.has_pro_access()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_sub record;
  v_created timestamptz;
begin
  if coalesce((select value from private.app_config where key = 'billing_enforced'), 'false') <> 'true' then
    return true;
  end if;
  if v_uid is null then
    return false;
  end if;

  select status, current_period_start, current_period_end into v_sub
  from public.subscriptions where user_id = v_uid;
  if found then
    if v_sub.status in ('active', 'trialing') then
      return true;
    end if;
    if v_sub.status = 'past_due'
       and coalesce(v_sub.current_period_start, v_sub.current_period_end) is not null
       and now() < coalesce(v_sub.current_period_start, v_sub.current_period_end) + interval '7 days' then
      return true;
    end if;
  end if;

  select created_at into v_created from public.profiles where id = v_uid;
  if v_created is not null and v_created < timestamptz '2026-12-07 00:00:00+00' and now() < timestamptz '2027-03-01 00:00:00+00' then
    return true;
  end if;
  return false;
end;
$$;

revoke all on function public.has_pro_access() from public, anon;
grant execute on function public.has_pro_access() to authenticated, service_role;

-- Called by the server (service role) once billing is live. Idempotent.
create or replace function public.mark_billing_enforced()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.app_config (key, value) values ('billing_enforced', 'true')
  on conflict (key) do update set value = 'true';
$$;

revoke all on function public.mark_billing_enforced() from public, anon, authenticated;
grant execute on function public.mark_billing_enforced() to service_role;

-- Restrictive policies are ANDed with the existing "own rows" policies, so
-- they can only narrow access. Inserts and updates need Pro; select and
-- delete are untouched.
do $$
declare
  t text;
begin
  foreach t in array array['fee_waivers', 'gap_year_data', 'recommendations', 'interviews', 'waitlist_updates'] loop
    execute format('drop policy if exists %I on public.%I', t || '_insert_requires_pro', t);
    execute format('create policy %I on public.%I as restrictive for insert to authenticated with check ((select public.has_pro_access()))', t || '_insert_requires_pro', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_requires_pro', t);
    execute format('create policy %I on public.%I as restrictive for update to authenticated using ((select public.has_pro_access())) with check ((select public.has_pro_access()))', t || '_update_requires_pro', t);
  end loop;
end;
$$;

-- school_applications mixes the free school list (school_name, school_id,
-- status) with Pro secondary essay fields. A trigger blocks only changes to
-- the Pro fields. The service role is not affected.
create or replace function public.guard_school_application_pro_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.role()) is distinct from 'authenticated' or public.has_pro_access() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.secondary_prompt is not null or new.word_limit is not null or new.deadline is not null
       or new.notes is not null or coalesce(new.secondary_fee, 0) <> 0
       or coalesce(new.secondary_status, 'Not Started') <> 'Not Started'
       or coalesce(new.fee_waiver_status, 'None') <> 'None' then
      raise exception 'Secondary essays and application details are part of Pro.' using errcode = '42501';
    end if;
  elsif new.secondary_prompt is distinct from old.secondary_prompt
     or new.word_limit is distinct from old.word_limit
     or new.secondary_status is distinct from old.secondary_status
     or new.deadline is distinct from old.deadline
     or new.secondary_fee is distinct from old.secondary_fee
     or new.fee_waiver_status is distinct from old.fee_waiver_status
     or new.notes is distinct from old.notes then
    raise exception 'Secondary essays and application details are part of Pro.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists school_applications_pro_fields on public.school_applications;
create trigger school_applications_pro_fields
  before insert or update on public.school_applications
  for each row execute function public.guard_school_application_pro_fields();
