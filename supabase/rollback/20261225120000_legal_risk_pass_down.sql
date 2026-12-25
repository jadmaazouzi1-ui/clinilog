-- Rollback for 20261225120000_legal_risk_pass.sql. Drops only what it added.
select cron.unschedule('cliniclog-retention-daily')
  where exists (select 1 from cron.job where jobname = 'cliniclog-retention-daily');
drop function if exists public.purge_expired_data();
drop function if exists public.log_ai_safety_event(text, text);
drop table if exists public.ai_safety_events;
-- Restore the previous delete_my_account (without the support_messages line).
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, pg_catalog
as $function$
declare v_uid uuid := auth.uid(); v_email text;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select lower(email) into v_email from auth.users where id = v_uid;
  delete from public.page_visits where user_id = v_uid;
  if v_email is not null then delete from public.auth_rate_limits where key = 'email:' || v_email; end if;
  delete from auth.users where id = v_uid;
end;
$function$;
-- Feedback rows of kind 'cancel' would block the old constraint; keep them by
-- leaving the wider constraint unless there are none.
do $$ begin
  if not exists (select 1 from public.feedback where kind = 'cancel') then
    alter table public.feedback drop constraint if exists feedback_kind_check;
    alter table public.feedback add constraint feedback_kind_check check (kind in ('problem', 'idea'));
  end if;
end $$;
alter table public.story_submissions drop column if exists consent_at;
alter table public.subscriptions drop column if exists terms_accepted_at, drop column if exists terms_version;
