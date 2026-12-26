-- Live config review (security run 5): performance advisors. PROPOSED, not applied.
--
-- 1. unindexed_foreign_keys (10): every user-owned table is filtered by
--    user_id in RLS, so a missing index means a sequential scan per request
--    as the tables grow, and slow cascading deletes on account deletion.
-- 2. auth_rls_initplan (45 policies): auth.uid() written bare is evaluated
--    once per row; wrapped as (select auth.uid()) Postgres evaluates it once
--    per query. The rewritten expressions are logically identical, so access
--    does not change (the RLS red team, npm run test:db, passes with this
--    applied).
-- Generated from the live schema; review, then apply after the run 1
-- migration. Tables are small today, so plain CREATE INDEX is quick.

begin;

create index if not exists experiences_user_id_idx on public.experiences (user_id);
create index if not exists fee_waivers_user_id_idx on public.fee_waivers (user_id);
create index if not exists feedback_user_id_idx on public.feedback (user_id);
create index if not exists interviews_user_id_idx on public.interviews (user_id);
create index if not exists page_visits_user_id_idx on public.page_visits (user_id);
create index if not exists postbacc_courses_user_id_idx on public.postbacc_courses (user_id);
create index if not exists recommendations_user_id_idx on public.recommendations (user_id);
create index if not exists referrals_referrer_id_idx on public.referrals (referrer_id);
create index if not exists waitlist_updates_interview_id_idx on public.waitlist_updates (interview_id);
create index if not exists waitlist_updates_user_id_idx on public.waitlist_updates (user_id);

alter policy "interviews_update_own" on public.interviews
  using (((select auth.uid()) = user_id));
alter policy "Users can manage their own experiences" on public.experiences
  using (((select auth.uid()) = user_id))
  with check (((select auth.uid()) = user_id));
alter policy "Users can manage their own fee waivers" on public.fee_waivers
  using (((select auth.uid()) = user_id))
  with check (((select auth.uid()) = user_id));
alter policy "feedback_insert_own" on public.feedback
  with check ((user_id = (select auth.uid())));
alter policy "finding_dismissals_delete_own" on public.finding_dismissals
  using ((user_id = (select auth.uid())));
alter policy "finding_dismissals_insert_own" on public.finding_dismissals
  with check ((user_id = (select auth.uid())));
alter policy "finding_dismissals_select_own" on public.finding_dismissals
  using ((user_id = (select auth.uid())));
alter policy "Users can insert own profile" on public.profiles
  with check (((select auth.uid()) = id));
alter policy "finding_dismissals_update_own" on public.finding_dismissals
  using ((user_id = (select auth.uid())))
  with check ((user_id = (select auth.uid())));
alter policy "Users manage own gap year" on public.gap_year_data
  using (((select auth.uid()) = user_id))
  with check (((select auth.uid()) = user_id));
alter policy "interviews_delete_own" on public.interviews
  using (((select auth.uid()) = user_id));
alter policy "interviews_insert_own" on public.interviews
  with check (((select auth.uid()) = user_id));
alter policy "interviews_select_own" on public.interviews
  using (((select auth.uid()) = user_id));
alter policy "notification_log_select_own" on public.notification_log
  using ((user_id = (select auth.uid())));
alter policy "notification_prefs_insert_own" on public.notification_prefs
  with check ((user_id = (select auth.uid())));
alter policy "notification_prefs_select_own" on public.notification_prefs
  using ((user_id = (select auth.uid())));
alter policy "notification_prefs_update_own" on public.notification_prefs
  using ((user_id = (select auth.uid())))
  with check ((user_id = (select auth.uid())));
alter policy "page_visits_insert_any" on public.page_visits
  with check (((user_id IS NULL) OR (user_id = (select auth.uid()))));
alter policy "Users manage own postbacc courses" on public.postbacc_courses
  using (((select auth.uid()) = user_id))
  with check (((select auth.uid()) = user_id));
alter policy "Users manage own postbacc profile" on public.postbacc_profile
  using (((select auth.uid()) = user_id))
  with check (((select auth.uid()) = user_id));
alter policy "Users can delete own profile" on public.profiles
  using (((select auth.uid()) = id));
alter policy "Users can update own profile" on public.profiles
  using (((select auth.uid()) = id));
alter policy "Users can view own profile" on public.profiles
  using (((select auth.uid()) = id));
alter policy "recommendations_delete_own" on public.recommendations
  using (((select auth.uid()) = user_id));
alter policy "recommendations_insert_own" on public.recommendations
  with check (((select auth.uid()) = user_id));
alter policy "recommendations_select_own" on public.recommendations
  using (((select auth.uid()) = user_id));
alter policy "recommendations_update_own" on public.recommendations
  using (((select auth.uid()) = user_id));
alter policy "referrals_select_own" on public.referrals
  using (((select auth.uid()) = referrer_id));
alter policy "school_applications_delete_own" on public.school_applications
  using (((select auth.uid()) = user_id));
alter policy "school_applications_insert_own" on public.school_applications
  with check (((select auth.uid()) = user_id));
alter policy "school_applications_select_own" on public.school_applications
  using (((select auth.uid()) = user_id));
alter policy "school_applications_update_own" on public.school_applications
  using (((select auth.uid()) = user_id));
alter policy "tour_progress_delete_own" on public.tour_progress
  using ((user_id = (select auth.uid())));
alter policy "tour_progress_insert_own" on public.tour_progress
  with check ((user_id = (select auth.uid())));
alter policy "tour_progress_select_own" on public.tour_progress
  using ((user_id = (select auth.uid())));
alter policy "tour_progress_update_own" on public.tour_progress
  using ((user_id = (select auth.uid())))
  with check ((user_id = (select auth.uid())));
alter policy "user_breaks_delete_own" on public.user_breaks
  using ((user_id = (select auth.uid())));
alter policy "user_breaks_insert_own" on public.user_breaks
  with check ((user_id = (select auth.uid())));
alter policy "user_breaks_select_own" on public.user_breaks
  using ((user_id = (select auth.uid())));
alter policy "user_breaks_update_own" on public.user_breaks
  using ((user_id = (select auth.uid())))
  with check ((user_id = (select auth.uid())));
alter policy "Users can view own rate limits" on public.user_rate_limits
  using (((select auth.uid()) = user_id));
alter policy "waitlist_updates_delete_own" on public.waitlist_updates
  using (((select auth.uid()) = user_id));
alter policy "waitlist_updates_insert_own" on public.waitlist_updates
  with check ((((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1
   FROM interviews i
  WHERE ((i.id = waitlist_updates.interview_id) AND (i.user_id = (select auth.uid())))))));
alter policy "waitlist_updates_select_own" on public.waitlist_updates
  using (((select auth.uid()) = user_id));
alter policy "waitlist_updates_update_own" on public.waitlist_updates
  using (((select auth.uid()) = user_id))
  with check ((((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1
   FROM interviews i
  WHERE ((i.id = waitlist_updates.interview_id) AND (i.user_id = (select auth.uid())))))));
commit;
