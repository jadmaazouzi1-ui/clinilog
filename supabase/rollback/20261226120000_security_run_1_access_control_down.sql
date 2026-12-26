-- Rollback for 20261226120000_security_run_1_access_control.sql.
-- Restores the grants and policies exactly as they were on 2026-12-26.
begin;

grant execute on function public.public_stats() to anon, authenticated;

drop policy if exists story_submissions_insert_with_consent on public.story_submissions;
create policy "Signed-in users can submit a story" on public.story_submissions
  as permissive for insert to authenticated with check (true);
grant all on public.story_submissions to anon, authenticated;

grant all on public.auth_rate_limits, public.experiences, public.fee_waivers, public.gap_year_data,
  public.interviews, public.page_visits, public.postbacc_courses, public.postbacc_profile,
  public.recommendations, public.referrals, public.school_applications, public.user_rate_limits,
  public.waitlist_updates to anon;
grant select, insert, delete, truncate, references, trigger on public.profiles to anon;

grant all on public.auth_rate_limits, public.experiences, public.fee_waivers, public.gap_year_data,
  public.interviews, public.page_visits, public.postbacc_courses, public.postbacc_profile,
  public.recommendations, public.referrals, public.school_applications, public.user_rate_limits,
  public.waitlist_updates, public.feedback, public.finding_dismissals, public.notification_prefs,
  public.tour_progress, public.user_breaks to authenticated;
grant select, truncate, references, trigger on public.notification_log to authenticated;
grant truncate, references, trigger on public.profiles to authenticated;
grant insert (legal_version, legal_accepted_at) on public.profiles to authenticated;

grant execute on function public.guard_school_application_pro_fields() to anon, authenticated;

alter default privileges for role postgres in schema public grant all on tables to anon;
alter default privileges for role postgres in schema public grant truncate, references, trigger on tables to authenticated;
alter default privileges for role postgres in schema public grant execute on functions to public, anon, authenticated;
alter default privileges for role postgres grant execute on functions to public;

commit;
