# Deployment safety: ClinicLog MD

## How a change reaches production

1. Work on a branch, open a pull request into `main`.
2. CI runs on the pull request (`.github/workflows/security.yml`, see "Enable CI" below): secret scan, npm audit, typecheck, lint, unit security tests, the RLS red team, build, build secret scan, legal and AI safety checks, OSV-Scanner, Semgrep and CodeQL.
3. Netlify builds a **deploy preview** for the pull request. The build itself also runs the design check, the legal check and the RLS red team (`prebuild`), so a failing check also fails the deploy.
4. Merge to `main`: Netlify builds and publishes production.

## Enable CI (one time)

The workflow is saved at `ci/security.yml` because the GitHub token used here cannot write workflow files. From a session or token with the `workflow` scope:

```bash
git mv ci/security.yml .github/workflows/security.yml
```

Commit and push, or create the file in GitHub's web editor.

## Branch protection (one time)

GitHub, the repo, Settings, Branches (or Rules, Rulesets), add a rule for `main`:

- Require a pull request before merging (0 approvals is fine for a solo owner; it still forces CI to run).
- Require status checks to pass: `Secret scan (full history)`, `Typecheck, lint, RLS red team, build, bundle scan`, `OSV-Scanner (lockfile)`, `Semgrep ...`, `CodeQL`. They appear in the list after the workflow has run once.
- Require branches to be up to date before merging.
- Block force pushes and deletions.
- Do not allow bypassing the settings (or allow only yourself, for emergencies).

## Deploy previews and secrets

Netlify, Site configuration, Environment variables: give every secret a **Production** scope only, and set separate values (or none) for **Deploy previews** and **Branch deploys**:

| Variable | Production | Deploy previews |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | production project | a separate test Supabase project (recommended), otherwise the same public values |
| `SUPABASE_SERVICE_ROLE_KEY` | production | **test project only, or unset** |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | live or test as intended | test mode keys only |
| `RESEND_API_KEY` | production | unset (previews then send no email) |
| `GEMINI_API_KEY` | production | unset, or a separate key with a low budget |
| `CRON_SECRET`, `UNSUBSCRIBE_SECRET`, `RATE_LIMIT_SECRET`, `HEALTH_DEEP_SECRET` | production | different values |

A deploy preview is public to anyone with its URL. With production secrets it would be a second production site with weaker oversight, so keep them apart. Netlify can also password-protect previews (Site configuration, Access and security, Visitor access) on paid plans.

## Deploy notifications

Netlify, Site configuration, Notifications: email on "Deploy failed" (required) and "Deploy succeeded" (optional, gives a record). GitHub shows the Netlify status on each pull request.

## Rolling back

### Code (Netlify)

1. Netlify, Deploys, click the last good deploy, "Publish deploy". It is live in seconds.
2. Click "Stop auto publishing" so the next push does not replace it.
3. Fix forward on a branch, merge, then "Start auto publishing".

### Database (Supabase migrations)

Migrations are applied by hand after review, so a rollback is also by hand:

1. Every security migration has a matching file in `supabase/rollback/` (same name with `_down`). Read it, then run it in the Supabase SQL editor.
2. For other migrations, write the reverse as a **new** migration (never edit an applied one), review it, apply it.
3. Data changes cannot be undone by a schema rollback. Before any migration that changes or deletes data, take a copy (`RESTORE_DRILL.md`).
4. Run `npm run test:db` locally after writing any migration: it applies every migration to an in-memory copy of the live schema and runs the RLS red team.

## Staging

There is no separate staging site. Deploy previews serve that role once they point at a test Supabase project and Stripe test keys (table above). Security run 3 (scanning and load tests) runs only against such a preview.
