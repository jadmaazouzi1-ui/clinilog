# Incident response plan: ClinicLog MD

Items in [brackets] need your input. This is not legal advice: breach notice rules differ by state, so confirm them with a licensed attorney before you need them.

## 1. Contacts

| Role | Name | How to reach |
|---|---|---|
| Owner and incident lead | [name] | [phone, email] |
| Backup | [name or "none"] | [phone, email] |
| Attorney | [name, firm] | [phone, email] |
| Supabase support | | https://supabase.com/dashboard/support |
| Netlify support | | https://www.netlify.com/support/ |
| Stripe support | | https://support.stripe.com |
| Resend support | | https://resend.com/help |
| Google (Gemini API) | | https://aistudio.google.com |
| Sentry | | https://sentry.io/support/ |

## 2. Severity levels

| Level | Meaning | Examples | Respond within |
|---|---|---|---|
| **SEV1** | User data exposed or changed by someone else, or a server secret exposed | Leaked service role key; RLS gap reading other users' entries; wrong person receives another user's data; webhook secret leaked | Start now, contain within 1 hour |
| **SEV2** | Security control broken, no known exposure yet; money wrong for users | Rate limits off; webhook signature failures in bulk; charges after cancelling; AI answers a crisis message | Same day |
| **SEV3** | Degraded or risky, limited impact | Site down; email bounces spike; AI over its daily cap; one user's account taken over | Within 2 days |
| **SEV4** | Hygiene | Dependency advisory, scanner finding, certificate expiring in 30 days | Next working week |

When in doubt, pick the higher level and lower it later.

## 3. First hour (SEV1 and SEV2)

1. **Start a log** (a private note): time you learned of it, how, and every action with its time. Times in UTC.
2. **Contain.** Pick what fits:
   - A secret is exposed: rotate it now (section 4).
   - Data is exposed through the app: take the site offline (section 5), then work out the cause.
   - One feature is the problem: turn it off. AI: set `AI_ENABLED=false` in Netlify and redeploy.
   - An account is taken over: Supabase, Authentication, Users, find the user, "Sign out user" (revokes all sessions), then send a password reset.
3. **Keep evidence. Do not delete anything.** Export for the affected period: Supabase logs (Logs Explorer: API, Auth, Postgres), Netlify function logs, Sentry issues, Stripe events (Developers, Events), Resend logs.
4. **Decide the severity** and write it in the log.

## 4. Rotating each secret

After any rotation: Netlify, Site configuration, Environment variables, update the value (Production scope), then Deploys, "Trigger deploy", "Clear cache and deploy site". Confirm with `GET /api/health/deep` (section 8). Then update your password manager and local `.env.local`.

| Secret | Where to rotate | Side effects |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase, Project Settings, API Keys. With the new key system: create a new secret key, deploy it, then delete the old one. With legacy JWT keys: "Generate a new JWT secret" | Legacy JWT rotation also changes the anon key and **signs every user out**. Update `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the same deploy |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same page (it is public by design; rotate only with the JWT secret) | Signs everyone out if done through the JWT secret |
| `STRIPE_SECRET_KEY` | Stripe, Developers, API keys, "Roll key" (choose an expiry of now for a leak) | None for users. Restricted keys (`rk_`) roll the same way |
| `STRIPE_WEBHOOK_SECRET` | Stripe, Developers, Webhooks, the endpoint, "Roll secret" | Events signed with the old secret fail until the deploy is live; Stripe retries them for 3 days, so none are lost |
| `RESEND_API_KEY` | Resend, API Keys: create a new key (sending access, this domain only), deploy, delete the old one | None |
| `GEMINI_API_KEY` | Google AI Studio, API keys: create, deploy, delete the old one. Check Google Cloud billing for unexpected use | AI is off between delete and deploy if done in that order; create first |
| `CRON_SECRET` | Generate: `openssl rand -hex 32`. Update in Netlify and wherever the cron caller sends it (Netlify scheduled functions read the same env) | Also signs cancel links when `UNSUBSCRIBE_SECRET` is unset |
| `UNSUBSCRIBE_SECRET` | Generate: `openssl rand -hex 32` | **Every unsubscribe and email cancel link already sent stops working.** People can still unsubscribe from Profile; say so if anyone writes in |
| `RATE_LIMIT_SECRET` | Generate: `openssl rand -hex 32`. Then write a migration that updates `private.app_config` key `rate_limit_secret_sha256` to `encode(sha256('<new secret>'::bytea), 'hex')`. Apply it and deploy together | Until both match, auth rate limit checks fail open (logged). Do the migration and deploy back to back |
| `HEALTH_DEEP_SECRET`, `DIGEST_TEST_SECRET` | Generate: `openssl rand -hex 24`; update the uptime monitor header too | None |
| Supabase dashboard, Netlify, Stripe, GitHub, Google, Resend logins | Change password, sign out other sessions, check 2FA is on, review team members and recent audit logs | |
| GitHub token on this machine | GitHub, Settings, Developer settings, tokens: revoke and create a new fine-grained token for this repo only | |

## 5. Taking the site offline

Fastest to slowest:

1. **Maintenance page (recommended).** Netlify: set `MAINTENANCE_MODE=true`, then "Clear cache and deploy site". Every page and API returns a 503 maintenance page; `/api/health` still answers. Stripe retries webhooks, so no billing events are lost. Undo: delete the variable and redeploy.
2. **Roll back** to a known good deploy: Netlify, Deploys, pick the deploy, "Publish deploy". Then "Stop auto publishing" so a push does not replace it. Use this when a code change caused the problem.
3. **Cut database access.** Supabase, Project Settings, General, "Pause project" (free plan) or rotate keys (section 4). Everything that needs data stops. Last resort.

## 6. Notification templates

Plain words, no blame on the user, no speculation. Have your attorney review before sending a breach notice.

**Users, data incident**

> Subject: Security incident affecting your ClinicLog MD account
>
> On [date], we learned that [what happened, in one sentence]. Between [start] and [end], [what data: for example, the hours and descriptions in your log] [was / may have been] [seen / changed] by [who, if known].
>
> What we have done: [contained it, rotated keys, fixed the cause].
> What you can do: [change your password if you reuse it elsewhere / nothing is needed].
> We do not store card numbers; payments are handled by Stripe.
>
> Questions: reply to this email or write to [support address]. We are sorry this happened.
>
> [Name], ClinicLog MD

**Users, service outage or billing error**

> Subject: [Billing error / Outage] on ClinicLog MD
>
> On [date], [what went wrong]. [Who was affected]. Your log was not affected. [What we did: refunds issued on date, service restored at time]. If anything still looks wrong, reply to this email.

**Status note for the site or social** (short): "ClinicLog MD is [down / partly down] because of [plain cause]. Your data is safe. Next update by [time]."

**Providers**: Stripe (if billing keys or payments are involved), Supabase support (if their platform may be involved), Google (if the Gemini key was abused, to dispute charges).

## 7. The first 72 hours

| When | Do |
|---|---|
| 0 to 1 h | Log, contain (section 3), keep evidence, set severity |
| 1 to 4 h | Rotate all secrets that could be involved; take the site offline if data is still exposed; tell your backup and attorney (SEV1) |
| 4 to 24 h | Find the cause and the window; list affected users with a read-only query; fix and deploy with a test; bring the site back |
| 24 to 48 h | Decide on notice with your attorney (users, state regulators; [fill in the states your users live in and their rules]); draft notices from section 6 |
| 48 to 72 h | Send required notices; post a status note if the public noticed; confirm monitoring would catch it next time |
| Within 2 weeks | Post-incident review (section 9) |

## 8. Detection: where alerts come from

- Sentry (when `SENTRY_DSN` is set): server errors, plus `webhook.signature_failed`, `webhook.user_mismatch` and `ai.global_cap_reached` security events.
- Uptime monitor on `/api/health` (public) and `/api/health/deep` (with the secret). See `MONITORING.md`.
- Netlify deploy failure emails; Stripe webhook failure emails; Resend bounce alerts.
- Function logs: one JSON line per security event (`auth.login_failed`, `rate_limit.hit`, `csrf.origin_rejected`, `ai.limit_reached`, `ai.safety_blocked`). No emails, IPs or content are logged.

## 9. Post-incident review template

Blameless: the question is what let it happen, not who.

```
Incident: [title]           Severity: [SEV1 to 4]          Date: [UTC]
Duration: [detected] to [contained] to [resolved]
Summary: [two sentences]
Impact: [users affected, data involved, money involved]
Timeline: [UTC time, event] ...
Root cause: [technical cause]
Why it was not caught earlier: [missing test, alert, review]
What went well:
What to improve:
Actions: [action, owner, due date, done?]
Notices sent: [who, when]
```

## 10. Tabletop exercise (twice a year, 30 minutes)

Pick one scenario, read it aloud, and walk through this plan without touching anything live. Note every step that was unclear or slow and fix the plan.

1. **Leaked key.** GitHub emails you that `SUPABASE_SERVICE_ROLE_KEY` appeared in a public gist an hour ago. What do you rotate first, what breaks, how do you check whether it was used (Supabase API logs filtered to the service role), and do you have to notify anyone?
2. **RLS gap.** A user writes that they can see another person's interview notes. How do you take the site offline, confirm the gap with a read-only query, find who was affected, and fix it with a new migration and a red team test?
3. **Billing.** Ten users write that they were charged after cancelling. Where do you look in Stripe, how do you refund, and what template do you send?
4. **AI.** A user posts a screenshot of the AI answering a crisis message. How do you turn AI off, reproduce it safely, and add it to the crisis tests?

Last exercise: [date, scenario, follow-ups].

## 11. AI safety escalation

The AI layer stores no crisis text, only counts in `ai_safety_events`. If a user reports that the AI answered a crisis message or produced harmful text:

1. Thank them and give the resources on `/help/struggling`.
2. Reproduce with a test phrase, add it to `tests/checks/ai-safety.spec.ts`, fix `src/lib/ai/safety.ts`, deploy.
3. Do not ask the user to resend what they wrote.

## 12. Upkeep

Review this plan once a year and after every SEV1 or SEV2. Last reviewed: [date].

## Log

| Date | Severity | What happened | Users affected | Notice sent | Fix |
|---|---|---|---|---|---|
| | | | | | |
