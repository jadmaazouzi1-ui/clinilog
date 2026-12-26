-- Security run 1, part A: tighten grants and policies found by the RLS review.
-- PROPOSED: written for review, not yet applied to the live project.
-- Tested locally against supabase/baseline/live_schema.sql by tests/rls/.
-- Rollback: supabase/rollback/20261226120000_security_run_1_access_control_down.sql
--
-- None of these changes touch rows. Every one is a grant or policy change, and
-- the red team test shows the app's own paths (page views, profile upserts,
-- stories, feedback, digest settings, Pro gating) still work afterwards.

begin;

-- 1. public_stats() is no longer used by the app, and it let anyone read the
--    total number of accounts and total logged hours without signing in.
revoke execute on function public.public_stats() from public, anon, authenticated;

-- 2. story_submissions: signed-in users could insert reviewed = true, and the
--    insert policy was "with check (true)". Only the form's columns may be
--    written now, and consent is required.
revoke all on public.story_submissions from anon, authenticated;
grant insert (name, undergrad_school, medical_school, background, quote, consent_at)
  on public.story_submissions to authenticated;
drop policy if exists "Signed-in users can submit a story" on public.story_submissions;
create policy story_submissions_insert_with_consent on public.story_submissions
  as permissive for insert to authenticated
  with check (consent_at is not null and coalesce(reviewed, false) = false);

-- 3. anon (signed-out) had full table privileges on 14 user tables. RLS blocked
--    every row, but one forgotten policy would have exposed data. Signed-out
--    visitors only need to record a page view.
revoke all on all tables in schema public from anon;
grant insert (path, user_id) on public.page_visits to anon;
grant usage on sequence public.page_visits_id_seq to anon;

-- 4. Signed-in users keep exactly what the app uses. TRUNCATE skips RLS
--    entirely, so it is removed everywhere, along with REFERENCES and TRIGGER.
revoke truncate, references, trigger on all tables in schema public from authenticated;
-- Server-managed tables: read your own row at most, never write.
revoke insert, update, delete on public.referrals, public.user_rate_limits, public.auth_rate_limits from authenticated;
revoke select on public.auth_rate_limits from authenticated;
revoke select, update, delete on public.page_visits from authenticated;
revoke select, update, delete on public.feedback from authenticated;
revoke insert, update, delete on public.notification_log from authenticated;
-- Profiles: legal acceptance goes only through accept_legal() and the signup
-- trigger, so users cannot backdate or forge it with a direct insert.
revoke insert (legal_version, legal_accepted_at) on public.profiles from authenticated;

-- 5. Trigger functions never need EXECUTE for API roles.
revoke execute on function public.guard_school_application_pro_fields() from public, anon, authenticated;

-- 6. Future objects: Supabase's default grants give every new table and
--    function to anon and authenticated. New ones now start closed, so a new
--    table or SECURITY DEFINER function must be granted on purpose.
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke truncate, references, trigger on tables from authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;
-- Postgres gives EXECUTE to PUBLIC globally; a per-schema rule cannot remove it.
alter default privileges for role postgres revoke execute on functions from public;

commit;
