-- Rollback for 20261226140000_live_review_performance.sql.
-- The policy rewrites are logically identical to the originals, so only the indexes are dropped.
begin;
drop index if exists public.experiences_user_id_idx;
drop index if exists public.fee_waivers_user_id_idx;
drop index if exists public.feedback_user_id_idx;
drop index if exists public.interviews_user_id_idx;
drop index if exists public.page_visits_user_id_idx;
drop index if exists public.postbacc_courses_user_id_idx;
drop index if exists public.recommendations_user_id_idx;
drop index if exists public.referrals_referrer_id_idx;
drop index if exists public.waitlist_updates_interview_id_idx;
drop index if exists public.waitlist_updates_user_id_idx;
commit;
