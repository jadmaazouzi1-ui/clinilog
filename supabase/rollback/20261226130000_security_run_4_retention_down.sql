-- Rollback for 20261226130000_security_run_4_retention.sql: the previous body.
begin;
create or replace function public.purge_expired_data()
 returns void
 language plpgsql
 security definer
 set search_path to 'public', 'pg_catalog'
as $function$
begin
  delete from public.support_messages where user_id is null and created_at < now() - interval '2 years';
  delete from public.ai_safety_events where created_at < now() - interval '1 year';
end;
$function$;
revoke all on function public.purge_expired_data() from public, anon, authenticated;
commit;
