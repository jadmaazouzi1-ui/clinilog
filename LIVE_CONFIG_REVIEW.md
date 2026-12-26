# Live configuration review: ClinicLog MD

Date: 26 Dec 2026. Read only: Supabase advisors, catalog queries, migration list and edge function list through the Supabase connector; production response headers and Supabase's public auth settings endpoint (`/auth/v1/settings`, anon key) by plain GET. **Nothing was changed.** SQL fixes are proposed migration files in this repo, not applied.

Settings the connector cannot read (most Auth settings, everything in Netlify) are listed as checks with click paths.

Project: Supabase `tsapqeaxqveiwvqxcaap` (free plan, production, the only project). Netlify site `clinilogmd`, canonical `https://www.cliniclogmd.com`.

## Summary

- **Critical: none found.** Every table has RLS on, no policy lets one user read or change another user's rows (83 check red team, run 1), no server secret was ever committed (run 2), email confirmation is on.
- **High: 4.** One information leak through a database function, leaked password protection off, deploy preview secret scoping unverified, and backups on the free plan.
- Medium: 8. Low: 7.

Apply order for the proposed migrations: `20261226120000_security_run_1_access_control.sql`, then `20261226130000_security_run_4_retention.sql`, then `20261226140000_live_review_performance.sql`. Each has a rollback in `supabase/rollback/`. Run `npm run test:db` after any change to them.

## Critical

None.

## High

**H1. `public_stats()` tells anyone your total accounts and total logged hours.** Advisor: `anon_security_definer_function_executable` (WARN). Unused by the app.
Fix: `supabase/migrations/20261226120000_security_run_1_access_control.sql`, section 1:
```sql
revoke execute on function public.public_stats() from public, anon, authenticated;
```

**H2. Leaked password protection is off.** Advisor: `auth_leaked_password_protection` (WARN). People can sign up with passwords from known breaches.
Click path: Supabase, Authentication, Sign In / Providers, Email, turn on "Prevent use of leaked passwords", Save. The signup form already shows a clear message when Supabase refuses a weak or breached password.

**H3. Deploy previews may run with production secrets.** Not readable from here. A deploy preview is public to anyone with its URL; with `SUPABASE_SERVICE_ROLE_KEY` or live Stripe keys it is a second production site.
Click path: Netlify, clinilogmd, Site configuration, Environment variables. For each secret, open it and check "Scopes" and "Values": set a Production value, and for "Deploy Previews" and "Branch deploys" either a test-project value or none. Table of what each should be: `DEPLOYMENT.md`, "Deploy previews and secrets".

**H4. Backups: the free plan has no restorable managed backups**, and the Privacy Policy says Supabase "keeps backups of the database for up to 7 days".
Click path: Supabase, Database, Backups. If it offers no restore, set up the weekly encrypted copy in `RESTORE_DRILL.md` (or move to Pro for daily backups), and make sure the Privacy Policy sentence matches what you actually have.

## Medium

**M1. Signed-out users hold full table privileges on 14 tables, and API roles hold TRUNCATE.** RLS blocks every row today, and PostgREST cannot issue TRUNCATE, so this is not reachable now, but a single permissive policy mistake later would be exposed. Fix: the run 1 migration, sections 3 and 4 (anon keeps only `insert (path, user_id)` on `page_visits`).

**M2. Default privileges hand every new table and function to `anon` and `authenticated`.** Fix: the run 1 migration, section 6. New objects start closed; the red team checks this.

**M3. `story_submissions` insert policy is `with check (true)`, and users could set `reviewed = true` themselves.** No public read path, so low impact. Fix: the run 1 migration, section 2.

**M4. Performance advisors: 10 unindexed foreign keys and 45 policies that evaluate `auth.uid()` per row.** Fix: `supabase/migrations/20261226140000_live_review_performance.sql` (generated from the live schema; red team passes with it; a new catalog rule fails the build on a new per-row `auth.uid()`).

**M5. Migration drift.** Live has 17 migrations; the repo had 13 with different timestamps, and the first four live migrations (`rate_limiting_infrastructure`, `application_cycle_tools`, `aggregate_rpcs`, `harden_referrals_and_rate_limits`) were never saved. Fixed in the repo by `supabase/baseline/live_schema.sql` (schema only, from catalog queries). From now on, write every change as a file in `supabase/migrations/` first and apply that file.

**M6. Auth settings to confirm** (not readable here). Supabase, Authentication:

| Setting | Click path | Should be |
|---|---|---|
| Confirm email | Sign In / Providers, Email | On (confirmed on: `mailer_autoconfirm` is false) |
| Secure email change | Sign In / Providers, Email | On |
| Minimum password length | Sign In / Providers, Email | 10 (the app enforces 10; set the same so the API cannot be used to skip it) |
| Password requirements | Sign In / Providers, Email | "Lowercase, uppercase letters and digits" at least |
| Email OTP expiry | Sign In / Providers, Email | 3600 seconds or less |
| Site URL | URL Configuration | `https://www.cliniclogmd.com` |
| Redirect URLs | URL Configuration | Only `https://www.cliniclogmd.com/**` and `https://clinilogmd.netlify.app/**`. No `*` wildcards in the host, no `http://`, no `localhost` in production (use a separate test project for local work) |
| Rate limits | Rate Limits | Emails sent: 30 an hour or less with custom SMTP; token verifications and sign-ins: defaults or lower. The app adds its own per IP and per email limits on top |
| JWT expiry | Project Settings, JWT Keys (access token expiry) | 3600 seconds or less. Shorter means a signed-out token stops working sooner |
| Refresh token reuse detection | Sessions | On |
| Custom SMTP | Emails, SMTP Settings | On, through Resend, sender on cliniclogmd.com (Supabase's built-in sender is limited and not for production) |
| Providers | Sign In / Providers | Only Email enabled (confirmed); phone, anonymous and SAML off |

**M7. Exposed API schemas include `graphql_public` although `pg_graphql` is not installed.** Click path: Supabase, Project Settings, Data API, Exposed schemas: keep `public` only (add `storage` back only if you start using Storage). `private`, `vault` and `cron` are correctly not exposed.

**M8. Missing HSTS `preload` and an exposed `x-powered-by: Next.js` header.** Live headers otherwise good: strict CSP with a per-request nonce and `strict-dynamic`, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy and a permissions policy. Fix in code (run 3 branch): `poweredByHeader: false`, add `preload` to HSTS, then submit at hstspreload.org.

## Low

**L1. `page_visits` accepts inserts straight from the REST API**, skipping the `/api/pageview` rate limit (spam rows, not a data leak). Option: route page views through the server with the service role and revoke the anon insert. Needs a code change too, so it is not in the proposed SQL; say if you want it.

**L2. Users can set their own `profiles.referral_code`** (vanity codes). The referral claim function still checks codes server-side. Optional: revoke `update (referral_code)` from `authenticated` once `src/lib/referral.ts` sets codes with the service role.

**L3. Six tables have RLS on and no policies** (advisor INFO `rls_enabled_no_policy`): `ai_global_daily`, `ai_safety_events`, `auth_rate_limits`, `processed_stripe_events`, `support_messages`, `private.app_config`. Intended: service role only. No action.

**L4. `check_auth_rate_limit` is callable by signed-out users** (advisor WARN). Intended: login and signup call it before a session exists, and it refuses without the server secret (tested). No action.

**L5. Six unused indexes** (advisor INFO). Leave until there is real traffic; drop then if still unused.

**L6. Extensions.** Installed: `pg_cron`, `pgcrypto`, `uuid-ossp`, `pg_stat_statements`, `supabase_vault`. `pg_net`, `http` and `pg_graphql` are not installed (good: no outbound HTTP from SQL). No action.

**L7. Netlify account hygiene** (not readable here):

| Check | Click path |
|---|---|
| Team members and roles | Netlify, Team settings, Members: only people who need access; owners have 2FA on |
| Build settings | Site configuration, Build and deploy: build command `npm run build`, publish directory `.next`, Node version pinned (environment variable `NODE_VERSION`, for example 24) |
| Deploy notifications | Site configuration, Notifications: "Deploy failed" email |
| Environment variable names | Site configuration, Environment variables: compare against `.env.example`. Expected server-only names: `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_ANNUAL`, `STRIPE_PORTAL_CONFIGURATION`, `RESEND_API_KEY`, `GEMINI_API_KEY`, `CRON_SECRET`, `UNSUBSCRIBE_SECRET`, `RATE_LIMIT_SECRET`, `HEALTH_DEEP_SECRET`, `SENTRY_DSN`, `EMAIL_MAILING_ADDRESS`, `EMAIL_FROM`, `EMAIL_REPLY_TO`. Public: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL`. Optional switches: `AI_ENABLED`, `ALLOW_LIVE_BILLING`, `TRIALS_ENABLED`, `MAINTENANCE_MODE`, `DIGEST_TEST_SECRET`, `DIGEST_MAX_PER_RUN`. Anything else there should be explained or removed |
| Redirects | The apex `cliniclogmd.com` redirects to `www` (it does today) and `clinilogmd.netlify.app` should too: Domain management, set the primary domain |
| Visitor access on previews | Site configuration, Access and security: password-protect deploy previews if your plan allows |

## Read-only evidence

- Advisors (security): 6 INFO `rls_enabled_no_policy`; WARN anon-executable SECURITY DEFINER: `check_auth_rate_limit`, `public_stats`; WARN authenticated-executable SECURITY DEFINER (9): `accept_legal`, `admin_insights`, `check_auth_rate_limit`, `check_user_rate_limit`, `claim_referral`, `delete_my_account`, `has_pro_access`, `log_ai_safety_event`, `public_stats` (each acts only on the caller, except `public_stats`; `admin_insights` checks the admin email inside); WARN leaked password protection.
- Advisors (performance): 45 `auth_rls_initplan`, 10 `unindexed_foreign_keys`, 6 `unused_index`.
- RLS on for all 31 tables; all Pro-gating policies are RESTRICTIVE.
- Storage: 0 buckets, 0 policies. Edge functions: none. Cron: `cliniclog-retention-daily` at 04:17 UTC.
- Auth (public settings): email provider only, `mailer_autoconfirm` false, signups open, phone autoconfirm false.
- Production headers: listed under M8.
