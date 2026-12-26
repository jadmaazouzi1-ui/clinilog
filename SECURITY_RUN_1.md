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

## Part B: secrets

| Test | Result | Evidence | Fix |
|---|---|---|---|
| B1 gitleaks over full git history (151 commits) | PASS | 10 raw hits, all safe: 3 Supabase JWTs in a build folder committed once in `ab74b77` and removed in `84e2419` (decoded: `role: anon`, the public key); per-build Next.js keys in the same folder (regenerated every build, unused since); the SHA-256 hash of the rate limit secret in `20261028020000_rate_limit_secret_hash.sql` (a hash, not the key) | `.gitleaks.toml` allowlists each with a reason; `npm run secrets:scan` now reports no leaks |
| B1 gitleaks over the working tree | PASS | Hits only in gitignored or untracked files: `.env.local`, `.next/`, `.netlify/`, `tiktok-bot/.env` | None in git. Keep `tiktok-bot/` out of this repo |
| B1 Keys that must be rotated | PASS | None. No server secret has ever been committed | Optional: rotate `RATE_LIMIT_SECRET` only if it was short or guessable, since its hash is public in git |
| B2 Build output scan (`.next`, 1,621 files) | PASS | No `sk_live`, `sk_test`, `whsec_`, Resend `re_`, `AIza`, private keys or service role JWT; client bundles hold only the anon JWT; no local secret value appears anywhere in the build | `scripts/scan-build-secrets.mjs` (`npm run secrets:build`) in CI after every build |
| B2 NEXT_PUBLIC variables are safe | PASS | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (public by design, RLS enforced), `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPPORT_EMAIL` | `scripts/security-check.sh` also fails on a `NEXT_PUBLIC_` name containing SECRET, SERVICE, RESEND or GEMINI |
| B3 `.env` files gitignored | PASS | `.gitignore` line 35 `.env*` with `.env.example` allowed; `git ls-files` holds no `.env` | |
| B3 `.env.example` complete | FIXED | Missing `EMAIL_MAILING_ADDRESS`, `DIGEST_TEST_SECRET`, `DIGEST_MAX_PER_RUN`, `TRIALS_ENABLED` | Added with comments |
| B3 Pre-commit secret scan | FIXED | No hook existed | `.githooks/pre-commit` runs `gitleaks --staged`; `npm install` enables it (`prepare` script). Needs `brew install gitleaks` on each machine |
| B3 CI secret scan | FIXED | None existed | `.github/workflows/security.yml`: gitleaks over full history on every PR, push and weekly; actions pinned to commit SHAs; read-only token |

## Part C: billing abuse

Tests: `tests/billing/abuse.spec.ts` (offline, Stripe's own signing helper with fake keys, no Stripe calls) plus the existing `tests/billing/unit.spec.ts`; AI quota in `tests/db/rls-redteam.spec.ts`.

| Test | Result | Evidence | Fix |
|---|---|---|---|
| C1 Webhook with no signature | PASS | Route returns 400 before reading the body; `constructEvent` throws on an empty header | Test added |
| C1 Webhook with a bad signature or changed body | PASS | Wrong secret and a body edited after signing both throw; route answers 400 "Bad signature." and logs no payload | Test added |
| C1 Replay of a captured event | PASS | Older than Stripe's 5 minute tolerance: refused. Inside the window: `processed_stripe_events` makes a repeat a no-op (`duplicate`) | Tests added and existing |
| C1 Out-of-order events | PASS | Every event re-reads the subscription from Stripe, so the stored row is Stripe's current state; an event about an old ended subscription never overwrites a newer live one | Existing tests |
| C1 Fake event that gives Pro to another user | FIXED | A checkout session's `client_reference_id` was trusted over the subscription's own `user_id` metadata and the customer's owner. Needs a valid signature to reach, so not exploitable from outside, but a mistake in the Dashboard could move Pro to the wrong account | Webhook now refuses (`user_mismatch`) when the session, subscription metadata and customer owner disagree |
| C2 Price tampering | PASS | The browser sends only `monthly` or `annual`; the price id comes from env and must be in the allowlist | Body schema made `.strict()`: extra fields (price, customer, coupon, success URL, trial) now get 400 instead of being dropped |
| C2 Another user's customer id | PASS | Customer comes only from the signed-in user's own `subscriptions` row (server-side) | |
| C2 Modified success or cancel URL | PASS | Built from the server's base URL; not accepted from the request | |
| C2 CSRF on checkout | PASS | `isSameOrigin` check before anything else | |
| C3 Pro features as a Free user (API and direct URLs) | PASS | Every Pro write action calls `requireFeature` on the server; Pro pages render read-only with an upgrade panel; the database refuses Free inserts and updates on Pro tables through RESTRICTIVE policies and a trigger (Part A). Deleting your own rows and saving schools stay free by design | |
| C4 50 parallel AI requests from a Free user | PASS | `reserve_ai_generation` takes row locks (`for update`) on the daily global row and the user's usage row, so parallel calls queue; 50 at once with a limit of 3 reserve exactly 3 | Test added |
| C5 Coupons | PASS (config) | Promotion codes are entered on Stripe's page and checked by Stripe; the founding coupon has a redemption cap (100) and a 12 month limit; the app never applies a discount from the request | Check in the Stripe Dashboard that no 100% off code is active |
| C5 Live mode guard | PASS | A live key is refused unless `ALLOW_LIVE_BILLING=true` | Existing test plus one added |

## Part D: auth flows

Tests: `tests/unit/auth-flows.spec.ts` plus the existing `tests/security/unit.spec.ts`. Live timing and Supabase token behaviour need a test project (see "Needs your hands").

| Test | Result | Evidence | Fix |
|---|---|---|---|
| D1 Rate limits on signup, login, password reset | PASS | Per IP and per email through `check_auth_rate_limit` (secret-gated, atomic upsert): signup 5/h per IP and 3/h per email; login 10/h per IP and 20/h per email; reset 3/h per IP and 3/h per email. Supabase's own auth limits apply underneath | Test pins every limit |
| D1 Resend verification | PASS (N/A) | The app has no resend endpoint; Supabase's built-in limit on its email sends applies | |
| D1 Account enumeration by message | PASS | Login: one message for unknown email, wrong password and unconfirmed. Reset: same page whether the account exists or a limit was hit. Signup: "already registered" takes the same path as success | Test added |
| D1 Account enumeration by timing | PASS (by design), live check pending | Reset and signup always call the same code path; login timing is Supabase's. Measuring it needs a test project | Manual |
| D2 Email verification bypass | PASS | Supabase refuses password sign-in until confirmed (the generic login error covers it); Pro and data pages require a session | Confirm "Confirm email" is on in the dashboard |
| D2 Reset token reuse and expiry | PASS (Supabase) | Recovery links are one-time PKCE codes exchanged in `/auth/callback`; Supabase expires them (default 1 hour) | Check OTP expiry in the dashboard |
| D2 Session fixation | PASS | Sessions are created only by Supabase after login or code exchange, which issues new tokens; no session id is accepted from the URL | |
| D2 Logout invalidation | PASS, one fix | `signOut()` revokes refresh tokens and clears cookies. The access JWT stays valid until it expires (Supabase default 1 hour); shorter JWT expiry is a dashboard setting. Sign-out accepted cross-site POSTs (forced logout) | `/auth/signout` now checks the origin |
| D2 Open redirects | PASS | `safeNextPath` allows only same-site relative paths (tested against `//`, backslash, absolute, `.evil.com`, `@evil.com`, control characters, `javascript:`); reset and signup links use the canonical origin or an allowlisted host, never the raw Host header | Test added |
| D2 Error text injection on auth pages | FIXED | `/auth/login?error=` and `/auth/signup?error=` showed any text from the URL (React escapes it, so no XSS, but a crafted link could show "your account is locked, call ...") | Only known messages are shown (`src/lib/authMessages.ts`); a test checks every message the code sends is on the list |
| D3 CSRF on server actions | PASS | Next.js server actions compare Origin with Host and refuse a mismatch (built in, no `allowedOrigins` widening in `next.config`) | |
| D3 CSRF on mutating API routes | PASS, one fix | Every POST, PUT, PATCH and DELETE route checks the origin (`isSameOrigin` or `settingsRequest`), a Stripe signature, a cron secret or a signed link. Only sign-out was missing | Test fails on any new mutating route without a guard |
| D3 Cookie flags | PASS | Supabase session cookies: `Secure` in production, `SameSite=Lax`, `Path=/`. Not `HttpOnly`, by Supabase's design: the browser client reads the session. XSS is the risk that matters for that, covered by the CSP | |

## Needs your hands

1. **Turn on the CI workflow.** GitHub refuses workflow files from the saved token (no `workflow` scope), so it is at `ci/security.yml`. Move it with `git mv ci/security.yml .github/workflows/security.yml`, commit and push from a session or token that has the `workflow` scope (or paste it in GitHub's web editor under `.github/workflows/`).
2. **Review and apply** `supabase/migrations/20261226120000_security_run_1_access_control.sql` (rollback in `supabase/rollback/`). Nothing was applied to the live database.
3. **Keys to rotate:** none required. No server secret was ever committed. Optional: rotate `RATE_LIMIT_SECRET` if it was short, since its SHA-256 hash is in git.
4. **Supabase dashboard:** turn on leaked password protection (Authentication, then Sign In / Providers, then Email); confirm "Confirm email" is on; consider a shorter JWT expiry (Authentication, then Sessions).
5. **Stripe Dashboard:** check that no active promotion code gives 100% off forever.
6. **Live auth timing and token tests** need a separate Supabase test project with test accounts; this run did not touch production auth.
7. Run `brew install gitleaks` on any other machine you commit from, so the pre-commit hook scans there too.
