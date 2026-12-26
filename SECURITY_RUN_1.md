# Security run 1: ClinicLog MD

Date: 26 Dec 2026. Branch `security/run-1`. Nothing in this run wrote to the live database or touched real accounts. Database tests run on an in-memory Postgres (PGlite) built from a schema-only copy of the live database (`supabase/baseline/live_schema.sql`, made with read-only catalog queries) plus the proposed migrations. Fix migrations are **proposed**: they are in the repo for review and have not been applied to the live project.

Result key: PASS (already safe), FAIL (still open), FIXED (fixed in this branch; for SQL, fixed once the proposed migration is applied).

## Part A: access control (RLS red team)

Inventory (live, read-only): 30 tables in `public`, 1 in `private`, 0 views, 18 functions, 0 storage buckets, 0 edge functions, `pg_graphql` not installed. Every table has RLS on. Test: `tests/db/rls-redteam.spec.ts` (`npm run test:db`), 83 checks. Against the live baseline alone: 75 pass, 8 fail. With the fix migration: 83 pass.

| Test | Result | Evidence | Fix |
|---|---|---|---|
| A1 Every table has RLS enabled | PASS | All 31 tables `relrowsecurity = true` (catalog query) | Catalog test now fails the build if a new table lacks RLS |
| A1 Tables with RLS but no policies | PASS (intended) | `ai_global_daily`, `ai_safety_events`, `auth_rate_limits`, `processed_stripe_events`, `support_messages`, `private.app_config`: service role only | None needed |
| A1 Policy using `true` | FIXED | `story_submissions` insert policy `with check (true)`; signed-in users could also insert `reviewed = true` and skip consent | Column-limited insert grant and policy `consent_at is not null and reviewed = false` |
| A1 SECURITY DEFINER callable by anon | FIXED | `public_stats()` (unused by the app) let anyone read total accounts and total hours. `check_auth_rate_limit` is anon-callable by design and refuses without the server secret (tested) | Revoked `public_stats` from anon and authenticated |
| A1 SECURITY DEFINER callable by signed-in users | PASS | `accept_legal`, `admin_insights` (checks admin email), `check_user_rate_limit`, `claim_referral`, `delete_my_account`, `has_pro_access`, `log_ai_safety_event`: each acts only on `auth.uid()`; all pin `search_path` | Catalog test enforces pinned `search_path` |
| A1 Excess table grants | FIXED | `anon` held full privileges (including TRUNCATE, which skips RLS) on 14 user tables; `authenticated` held TRUNCATE everywhere and write grants on `referrals`, `user_rate_limits`, `auth_rate_limits` | Revoked; anon keeps only `insert (path, user_id)` on `page_visits` |
| A1 Default privileges | FIXED | Every new table and function was granted to anon and authenticated automatically | New objects now start closed (tested by creating a probe table and function) |
| A2 User B vs user A, every table (select, insert as A, update, delete) | PASS | 24 tables x 2 callers (B and signed out): 0 rows read, 0 rows changed, inserts as A refused | Test kept in CI |
| A2 Storage objects | PASS | 0 buckets, 0 objects; `legal-check` fails on a public bucket | None needed |
| A2 Every RPC with A's ids, as B and signed out | PASS | `reserve_ai_generation` and `refund_ai_generation` (the only functions taking a user id) are not executable by API roles; `delete_my_account` as B removes only B | Test kept in CI |
| A3 Users cannot write server-managed tables | PASS | B cannot insert or update `subscriptions`, `ai_usage`, `processed_stripe_events`, `digest_sends`, `support_messages`, `ai_global_daily`, `ai_safety_events`, `notification_log`, `referrals`, `user_rate_limits`, `auth_rate_limits`, `private.app_config` | None needed |
| A3 Users cannot change their own plan or reset usage | PASS | Update `subscriptions.plan`, update or delete `ai_usage`: refused; plan stays `free` | None needed |
| A3 Users cannot read others' billing | PASS | B and signed out read 0 rows of other users' `subscriptions` | None needed |
| A3 Users cannot forge legal acceptance | FIXED | Direct insert of `legal_version` on `profiles` was granted | Revoked; acceptance only via `accept_legal()` and the signup trigger |
| A3 Pro gating in the database | PASS | Free user cannot create interviews, recommendations, fee waivers, gap year data or secondary fields; Pro user can (restrictive policies plus trigger) | None needed |
| A4 Fixes as new migrations, old ones untouched | FIXED | `supabase/migrations/20261226120000_security_run_1_access_control.sql`, rollback in `supabase/rollback/` | **Apply after review** |
| A4 CI fails on a new table without RLS | FIXED | `npm run test:db` runs in `prebuild` (every Netlify build) and in CI; catalog rules cover RLS, `true` policies, anon definer functions, anon grants, default privileges | |
| A4 Repo can rebuild the database | FIXED | Four early migrations were applied in the dashboard and never saved; `schema.sql` covered 2 of 31 tables | `supabase/baseline/live_schema.sql` (schema only, no data or secrets) |
