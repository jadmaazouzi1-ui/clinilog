# Monitoring, logging and alerts: ClinicLog MD

## Error tracking: Sentry (free tier)

The app reports server errors to Sentry without the Sentry SDK (`src/lib/errorReport.ts`), so nothing is collected that the code does not send:

- Sent: the route, the HTTP method, the error type and message (first 1,000 characters) and the stack.
- Never sent: headers, cookies, IP address, query string, request body, user id, email, log entries or AI text.
- Source maps: production browser source maps are off (Next.js default), so no source is public. Server stacks point at compiled server files, which is enough to find the line.

Setup:

1. Create a Sentry account, then a project of type "Next.js" or "Node". Data region: US or EU as you prefer.
2. Copy the DSN into Netlify as `SENTRY_DSN` (Production scope only) and redeploy.
3. In Sentry, Project Settings: turn on "Data Scrubber" and "Use Default Scrubbers", turn off "Store client IP addresses", set data retention to 90 days or less (the Privacy Policy says up to 90 days).
4. Alerts: create an issue alert "A new issue is created" sending email, and a metric alert for more than 20 errors in 5 minutes.

## Uptime

Use UptimeRobot (free, 5 minute checks) or Better Stack (free tier, 3 minute checks).

| Monitor | URL | Expect | Alert |
|---|---|---|---|
| Site | `https://www.cliniclogmd.com/` | 200 | 2 failures in a row |
| Health | `https://www.cliniclogmd.com/api/health` | 200 and body contains `"status":"ok"` | 2 failures in a row |
| Deep health | `https://www.cliniclogmd.com/api/health/deep` with header `Authorization: Bearer <HEALTH_DEEP_SECRET>` | 200 | 2 failures in a row. Needs a monitor that can send headers (UptimeRobot Pro or Better Stack) |
| Certificate | the site monitor's SSL check | Valid | 30 days and 7 days before expiry (UptimeRobot: SSL monitoring; Better Stack: "SSL expiration") |

`/api/health` answers only `ok` or `degraded` and the database state. `/api/health/deep` answers `ok` or `fail` for the database, billing, email, AI, rate limits and cron configuration, nothing more, and is a 404 without the secret.

## Provider alerts to turn on

| What | Where |
|---|---|
| Deploy failures | Netlify, Site configuration, Notifications, "Deploy failed" email (and "Deploy succeeded" if you want a record of every deploy) |
| Webhook failures | Stripe, Developers, Webhooks, the endpoint: Stripe emails the account owner when deliveries keep failing; check the email on the account |
| Email bounces and complaints | Resend, Webhooks or the dashboard's domain health; keep bounce rate under 4% and complaints under 0.08% |
| Gemini spend | Google Cloud, Billing, Budgets and alerts on the project that owns the API key |
| Supabase usage | Supabase, Organization, Usage: free plan limits (database size, egress) email you as you near them |

## Logging

Function logs are written by `src/lib/log.ts` as one JSON line per event:

```json
{"ts":"2026-12-26T10:00:00.000Z","level":"warn","event":"rate_limit.hit","action":"login"}
```

Only these fields can appear: `requestId` (Netlify's `x-nf-request-id`), `userId` (a UUID), `route`, `action`, `outcome`, `reason`, `status`, `count`. Strings must be short tokens, so sentences, emails and IP addresses are dropped even if passed by mistake. A test fails if a `console` call prints a body, form value, email, password, prompt or AI text.

Security events logged:

| Event | When | Alert (Sentry) |
|---|---|---|
| `auth.login_failed` | Wrong password, unknown email or unconfirmed email (Supabase error code only) | No; watch volume |
| `auth.password_reset_requested` | Every reset request, with `sent` or `rate_limited` | No |
| `auth.signup_rejected` | Supabase refused a signup (code only) | No |
| `rate_limit.hit` | Any auth or user rate limit refused a request (action only, never the IP or email key) | No; watch volume |
| `csrf.origin_rejected` | A mutating request came from another origin | No |
| `webhook.signature_failed` | A request to the Stripe webhook had a missing or bad signature | **Yes** |
| `webhook.user_mismatch` | A signed Stripe event named different users in different places | **Yes** |
| `ai.limit_reached` | A user hit their daily or monthly AI limit | No |
| `ai.global_cap_reached` | The global daily AI cap was hit | **Yes** |
| `ai.safety_blocked` | The AI safety layer answered instead of the model (feature and event type only) | No |

RLS denials happen inside Supabase, not in the app: Supabase, Logs Explorer, "API" logs filtered to status 401 and 403 show them.

### Retention

| Log | Kept | Where set |
|---|---|---|
| Netlify function logs | Netlify's plan retention (about 1 day on free, longer on paid) | Netlify |
| Supabase API, Auth and Postgres logs | 1 day on free, 7 days on Pro | Supabase plan |
| Sentry events | 90 days maximum (set it in Sentry) | Sentry project settings |
| Stripe events | 30 days in the dashboard | Stripe |
| `ai_safety_events` table | 1 year, then purged daily | `purge_expired_data()` |
| Rate limit counters, webhook de-duplication rows | 1 day after their window, 90 days (after the run 4 migration) | `purge_expired_data()` |

Keep these in line with the Privacy Policy. If you add a log drain, it needs a retention setting and a line in the Privacy Policy.
