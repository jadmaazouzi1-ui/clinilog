# Security run 4: operational security, ClinicLog MD

Date: 26 Dec 2026. Branch `security/run-4` (stacked on `security/run-2`). Nothing was changed in production; one migration is proposed for review.

Result key: DONE (in this branch), MANUAL (needs your hands, steps given), PROPOSED (SQL for review, not applied).

| Area | Item | Result | Where |
|---|---|---|---|
| Backups | Backup plan | DONE | `RESTORE_DRILL.md`: what is backed up, the free plan gap (no restorable managed backups), weekly encrypted `pg_dump` kept 28 days |
| Backups | Restore drill and verification | DONE | `RESTORE_DRILL.md` step by step into a throwaway project; `scripts/verify-restore.sql` compares row counts, RLS on every table, policies, definer grants, triggers, cron jobs and config keys (tested on the in-memory copy: 30 tables, all RLS on) |
| Backups | Quarterly drill | MANUAL | Calendar reminder for the first week of each quarter; log table in `RESTORE_DRILL.md` |
| Monitoring | Sentry with PII scrubbing | DONE (code), MANUAL (account) | Already SDK-less and sends no PII; `MONITORING.md` lists the Sentry settings (scrubbers on, IP storage off, 90 day retention). Browser source maps stay private (off) |
| Monitoring | `/api/health` | DONE | No internal details. **Fixed** so it keeps returning 200 after the run 1 migration removes anon read access (that fix is on the run 1 branch) |
| Monitoring | `/api/health/deep` | DONE | Bearer `HEALTH_DEEP_SECRET` (constant-time compare), 404 otherwise; reports only ok or fail per dependency |
| Monitoring | Uptime, certificate (30 and 7 days), deploy failures, webhook failures, Resend bounces | MANUAL | `MONITORING.md`: exact monitors and where to turn on each alert |
| Logging | Audit of every log statement | DONE | No log prints user text, emails, IPs or AI content; database error messages leave out row values; long SDK messages capped at 200 characters (run 2). Test fails on a log call that prints a body, form value, email, password, prompt or AI text |
| Logging | Structured logs with request and user ids only | DONE | `src/lib/log.ts`: JSON lines, allowlisted fields, short tokens only, so free text is dropped even if passed by mistake |
| Logging | Retention | DONE | `MONITORING.md` retention table, in line with the Privacy Policy |
| Security events | Failed logins, password resets, webhook signature failures, rate limit hits, unusual AI usage | DONE | `auth.login_failed`, `auth.password_reset_requested`, `auth.signup_rejected`, `rate_limit.hit`, `csrf.origin_rejected`, `webhook.signature_failed`, `webhook.user_mismatch`, `ai.limit_reached`, `ai.global_cap_reached`, `ai.safety_blocked`. No content, no email, no IP |
| Security events | Alerts | DONE (code), MANUAL (Sentry alert rule) | Webhook signature failures, webhook user mismatches and the global AI cap also go to Sentry |
| Security events | RLS denials | MANUAL | Inside Supabase, not the app: Logs Explorer, API logs, status 401 and 403 (`MONITORING.md`) |
| Incident response | `INCIDENT_RESPONSE.md` rewrite | DONE | Severity levels, rotation steps and side effects for all 11 secrets plus account logins, three ways to go offline, notification templates, 72 hour timeline, post-incident review template, four tabletop scenarios |
| Incident response | Taking the site offline | DONE | `MAINTENANCE_MODE=true` serves a 503 page on every route except `/api/health` (tested locally: 503 with title "ClinicLog MD", health 200) |
| Deployment | Branch protection and required CI | MANUAL | `DEPLOYMENT.md`: exact rule settings; the workflow first needs moving from `ci/security.yml` |
| Deployment | Staging or preview | MANUAL | Deploy previews act as staging once they use a test Supabase project and Stripe test keys; scoping table in `DEPLOYMENT.md` |
| Deployment | Deploy notifications | MANUAL | Netlify notifications (`DEPLOYMENT.md`) |
| Deployment | Rollback guide | DONE | `DEPLOYMENT.md`: Netlify publish a previous deploy and stop auto publishing; Supabase rollback files and reverse migrations |
| Data lifecycle | Purge jobs match the Privacy Policy | DONE | Existing daily job: signed-out support messages after 2 years, AI safety events after 1 year. Tested (`tests/db/retention.spec.ts`), including that nothing a user logged is touched and that every foreign key to a user cascades (page visits are anonymized) |
| Data lifecycle | Operational rows kept forever | PROPOSED | `supabase/migrations/20261226130000_security_run_4_retention.sql`: expired rate limit counters (some are keyed by email) after 1 day, webhook de-duplication rows after 90 days. Rollback in `supabase/rollback/`. Tested on the in-memory copy |

## Checks run

- `npx tsc --noEmit`: pass
- `npx eslint src scripts tests`: 0 errors
- `npm run test:unit`: 59 pass
- `npm run test:db`: 91 pass (RLS red team, AI quota, retention)
- `npm run build`: pass (runs design check, legal check and the database tests first)
- Local production server: `/api/health` 200, `/api/health/deep` 404 without the secret and ok or fail per dependency with it, cross-site sign-out 403, injected login error text not shown, maintenance mode 503

## Needs your hands

1. Review and apply `20261226130000_security_run_4_retention.sql` (after the run 1 migration).
2. Sentry: set `SENTRY_DSN`, turn on scrubbers, turn off IP storage, set 90 day retention, add the two alert rules.
3. Set `HEALTH_DEEP_SECRET` in Netlify (Production only), then create the uptime monitors in `MONITORING.md`.
4. Turn on Netlify deploy failure emails, Stripe webhook failure emails (check the account email), Resend bounce monitoring and a Google Cloud budget alert.
5. Enable CI, then branch protection (`DEPLOYMENT.md`).
6. Scope Netlify environment variables so deploy previews never get production secrets (`DEPLOYMENT.md`).
7. Set up the weekly encrypted backup and put the quarterly drill and a twice-yearly tabletop exercise on your calendar.
8. Confirm your Supabase plan's backups match the Privacy Policy's "up to 7 days" sentence.
9. Fill in the [bracketed] contacts and state notice rules in `INCIDENT_RESPONSE.md` with your attorney.
