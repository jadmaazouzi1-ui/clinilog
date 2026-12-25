-- Legal risk pass (25 Dec 2026). See LEGAL_RISK_AUDIT.md.
-- Additive: no existing row is changed or deleted when this runs. The
-- retention job removes only what the Privacy Policy already says is removed
-- (signed-out support messages older than 2 years); none are that old today.

-- 1. Checkout consent: which Terms version the subscriber accepted, and when.
alter table public.subscriptions
  add column if not exists terms_version text,
  add column if not exists terms_accepted_at timestamptz;

-- 2. Story publishing consent. Stories are shown only with consent_at set.
alter table public.story_submissions
  add column if not exists consent_at timestamptz;

-- 3. The optional "tell us why" box after cancelling is stored as feedback.
alter table public.feedback drop constraint if exists feedback_kind_check;
alter table public.feedback
  add constraint feedback_kind_check check (kind in ('problem', 'idea', 'cancel'));

-- 4. AI safety monitoring: event type, feature and time only. No message
--    text and no user id, by design.
create table if not exists public.ai_safety_events (
  id bigint generated always as identity primary key,
  feature text not null check (feature in ('advisor', 'archetype', 'outline', 'mock_interview')),
  event_type text not null check (event_type in ('crisis_blocked', 'crisis_note', 'output_blocked', 'model_blocked')),
  created_at timestamptz not null default now()
);
alter table public.ai_safety_events enable row level security;
revoke all on public.ai_safety_events from anon, authenticated;

create or replace function public.log_ai_safety_event(p_feature text, p_event text)
returns void
language sql
security definer
set search_path = public, pg_catalog
as $$
  insert into public.ai_safety_events (feature, event_type) values (p_feature, p_event);
$$;
revoke all on function public.log_ai_safety_event(text, text) from public, anon;
grant execute on function public.log_ai_safety_event(text, text) to authenticated;

-- 5. Account deletion also removes support messages the person sent from the
--    same address while signed out.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $function$
declare
  v_uid uuid := auth.uid();
  v_email text;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select lower(email) into v_email from auth.users where id = v_uid;
  delete from public.page_visits where user_id = v_uid;
  if v_email is not null then
    delete from public.auth_rate_limits where key = 'email:' || v_email;
    delete from public.support_messages where user_id is null and lower(email) = v_email;
  end if;
  delete from auth.users where id = v_uid;
end;
$function$;

-- 6. Retention job, run daily inside the database so it does not depend on
--    any hosting setting.
create or replace function public.purge_expired_data()
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  delete from public.support_messages where user_id is null and created_at < now() - interval '2 years';
  delete from public.ai_safety_events where created_at < now() - interval '1 year';
end;
$$;
revoke all on function public.purge_expired_data() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.unschedule('cliniclog-retention-daily')
  where exists (select 1 from cron.job where jobname = 'cliniclog-retention-daily');
select cron.schedule('cliniclog-retention-daily', '17 4 * * *', 'select public.purge_expired_data()');
