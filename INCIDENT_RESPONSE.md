# Incident response plan: ClinicLog MD

A template for the owner to complete. Items in [brackets] need your input.
This is not legal advice. Breach notice rules differ by state; confirm them with a licensed attorney.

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
| Google (Gemini API) | | https://ai.google.dev |

## 2. What counts as an incident

- Someone outside the owner reads, changes or deletes user data (for example a leaked service role key, an RLS policy gap, a stolen admin login).
- A secret is exposed: `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `GEMINI_API_KEY`, `CRON_SECRET`, `UNSUBSCRIBE_SECRET`.
- Email is sent to the wrong people, or with someone else's data.
- Patient information is found in user content.
- Billing errors: wrong charges, charges after cancelling, a missed renewal reminder.
- The AI safety layer fails: a crisis message gets a generated answer, or harmful output reaches a user.

## 3. First hour

1. Write down the time you learned of it and how. Keep a running log (time, what you saw, what you did).
2. Contain it:
   - Exposed secret: rotate it now in the provider dashboard, then update it in Netlify environment variables and redeploy.
   - Data exposure through the app: turn the affected feature off or put the site in maintenance (Netlify: deploy a previous build or lock deploys).
   - Compromised account: sign out all sessions in Supabase Auth and reset the password.
3. Keep evidence: do not delete logs. Export Supabase logs, Netlify function logs, and the Stripe event list for the period.

## 4. Within 72 hours

1. Work out what data, which users, and what time window.
   - Tables and columns: see `DATA_INVENTORY.md` and `src/lib/legal/dataMap.ts`.
2. Decide whether users must be told. Talk to your attorney. [Fill in the states your users live in and the rules that apply.]
3. If notice is needed, email affected users: what happened, what data, what you did, what they should do, how to reach you. Plain words, no blame on the user.
4. If payment data is involved, contact Stripe. ClinicLog MD does not store card numbers; Stripe does.

## 5. After

- Fix the cause and add a test or a check (for example a new rule in `scripts/legal-check.mjs`).
- Note the incident and the fix here, under "Log".
- Review this plan once a year. Last reviewed: [date].

## 6. AI safety escalation

The AI layer stores no crisis text, only counts in `ai_safety_events`. If a user reports that the AI answered a crisis message or produced harmful text:

1. Thank them and give the resources on `/help/struggling`.
2. Reproduce with a test phrase, add the phrase to `tests/checks/ai-safety.spec.ts`, fix `src/lib/ai/safety.ts`, and deploy.
3. Do not ask the user to resend what they wrote.

## Log

| Date | What happened | Users affected | Notice sent | Fix |
|---|---|---|---|---|
| | | | | |
