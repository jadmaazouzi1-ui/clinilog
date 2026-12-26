# Backups and restore drill: ClinicLog MD

Owner: the site owner. Drill: every quarter (first week of January, April, July, October), and after any big schema change.

## What is backed up, and where

| Data | Backup | Notes |
|---|---|---|
| Supabase database (all user data) | Supabase's managed backups | **Check your plan.** Paid plans keep daily backups for 7 days (Point in Time Recovery is a paid add-on). On the **free plan, Supabase does not provide restorable backups in the dashboard**, so the copy below is the real backup. The Privacy Policy says backups are kept "for up to 7 days"; make sure that stays true for the plan you are on |
| Own logical copy | Weekly `pg_dump` to a private, encrypted location you control (steps below) | Required on the free plan. Keep at most 4 weekly copies (28 days) so deleted data does not outlive what the Privacy Policy says by much; update the policy if you keep longer |
| Schema | Git: `supabase/baseline/live_schema.sql` plus `supabase/migrations/` | Rebuilds every table, policy, function and grant without data |
| Code and config | Git and Netlify deploy history | Environment variable values live only in Netlify and your password manager |
| Stripe, Resend, Sentry | Held by each provider | Stripe is the record for billing; the app re-syncs subscriptions from Stripe |

Not backed up on purpose: rate limit counters, AI usage counters, webhook de-duplication rows (all rebuild themselves).

## Taking the weekly copy

Uses the database connection string from Supabase: Project Settings, then Database, then Connection string (URI, session pooler). Treat it like a password.

```bash
pg_dump "$SUPABASE_DB_URL" --schema=public --schema=private --format=custom --no-owner --file "cliniclog-$(date +%F).dump"
```

Encrypt before it leaves your machine (for example `age` or an encrypted disk image) and store it somewhere only you can read. Never put a dump in the repo, a shared drive or email.

## Restore drill (quarterly)

Never restore over production. Use a **separate, throwaway Supabase project**.

1. Create a new Supabase project named `cliniclog-restore-drill-YYYY-MM`.
2. Restore into it:
   - From a managed backup (paid plan): Database, then Backups, then "Restore to a new project".
   - From your own copy: `pg_restore --no-owner --dbname "$DRILL_DB_URL" cliniclog-YYYY-MM-DD.dump`. Run `supabase/baseline/live_schema.sql` first only if the dump is data-only.
3. Open the SQL editor on the drill project and run `scripts/verify-restore.sql`. Save the output.
4. Run the same file on production (it is read only) and compare:
   - `rows`: counts should match, or be lower only by what was added since the backup.
   - `rls`: every line must say `on`. Any `OFF` is a failed drill.
   - `policies`, `definer_grants`, `trigger`: must match exactly.
   - `cron`: the job `cliniclog-retention-daily` must exist. pg_cron jobs are not always restored; recreate it with the last statement of `supabase/migrations/20261225120000_legal_risk_pass.sql` if missing.
   - `app_config`: the same key names.
5. Point a local copy of the app at the drill project (`.env.local` with the drill URL and keys, never committed) and sign in with a test account you create in the drill project. Do not sign in as a real user.
6. Time the whole drill. Target: under 2 hours from start to a verified copy.
7. Delete the drill project, and delete the local `.env.local` values for it.
8. Write one line in the log below.

## Drill log

| Date | Backup used | Time to verified copy | Result | Follow-ups |
|---|---|---|---|---|
| | | | | |
