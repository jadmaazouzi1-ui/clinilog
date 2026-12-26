-- Security run 4: data lifecycle. PROPOSED, not applied. Review, then apply.
--
-- purge_expired_data() already deletes what the Privacy Policy promises
-- (signed-out support messages after 2 years, AI safety events after 1 year).
-- This adds the operational rows that were kept forever:
--   * auth_rate_limits: counters keyed by IP address or email address. Once a
--     window has ended (reset_at in the past) the row does nothing, but an
--     email-keyed row is still personal data. Kept 1 day past the window.
--   * user_rate_limits: same, per account (also deleted with the account).
--   * processed_stripe_events: webhook de-duplication. Stripe retries for up to
--     3 days, so 90 days is far more than enough; the rows hold only an event
--     id and type.
-- Nothing a user wrote or logged is touched.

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
  delete from public.auth_rate_limits where reset_at < now() - interval '1 day';
  delete from public.user_rate_limits where reset_at < now() - interval '1 day';
  delete from public.processed_stripe_events where processed_at < now() - interval '90 days';
end;
$function$;

revoke all on function public.purge_expired_data() from public, anon, authenticated;

commit;
