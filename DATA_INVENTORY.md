# ClinicLog MD data inventory

Built from the code and the live database on 25 Dec 2026 (Supabase project `tsapqeaxqveiwvqxcaap`, region us-east-2). The machine-checked version is `src/lib/legal/dataMap.ts`: the Privacy Policy renders its "Data we store, table by table" section from it, and `npm run legal-check` fails the build if a table or column exists in `supabase/schema.columns.json` or a migration without an entry there.

## 1. Database tables (schema `public`, plus `private.app_config`)

Every table has row level security. Every table with a `user_id` references `auth.users` with `ON DELETE CASCADE`, so deleting the account deletes the row. `delete_my_account()` also deletes `page_visits`, the email-keyed password reset counter and support messages sent from the same address while signed out.

| Table | What it holds | Personal? | Policy category | Leaves Supabase to | Retention |
|---|---|---|---|---|---|
| auth.users (Supabase Auth) | Email, password hash, name in metadata, confirmation and sign-in times | Yes | Account | Supabase Auth email (confirm, reset) | Until account deletion |
| profiles | Name, undergraduate school, graduation year, specialty, AMCAS target date, committee letter fields, archetype result, theme, referral code, recap month, digest opt-out, legal version and acceptance time | Yes | Profile, AI results | Gemini: graduation year, specialty, archetype (AI features only) | Until deleted |
| experiences | Title, organization, category, dates, hours, description, reflection | Yes, may be sensitive | Experiences | Gemini (AI features only, see section 6) | Until deleted |
| school_applications | School list, status, secondary prompt, word limit, deadline, fee, fee waiver status, notes | Yes | Application tracking | None | Until deleted |
| interviews, waitlist_updates | Interview school, format, date, status, reflection; waitlist notes | Yes | Application tracking | None | Until deleted |
| recommendations | Recommender name and relationship, request date, status, schools, notes | Yes (also third parties' names) | Application tracking | None | Until deleted |
| fee_waivers, gap_year_data, postbacc_courses, postbacc_profile, user_breaks | Trackers, course grades, goals, breaks | Yes | Application tracking | None | Until deleted |
| ai_usage | Monthly and daily AI counts per feature | Yes (counts) | AI results and usage | None | Until account deletion |
| ai_global_daily | Total AI calls per day | No | Operations | None | Kept |
| ai_safety_events | Feature, event type, time. No text, no user id | No | Operations | None | 1 year (daily job) |
| page_visits | Path and time, with user id when signed in | Yes (usage) | Usage data | None | Until account deletion |
| tour_progress, finding_dismissals | Tour step reached; dismissed checks | Yes (usage) | Usage data | None | Until account deletion |
| referrals | Referrer and referred account ids | Yes | Usage data | None | Until account deletion |
| subscriptions | Stripe customer and subscription ids, status, price id, plan, period start and end, cancel flag, Terms version and time accepted at checkout | Yes | Billing | Stripe holds the source records | Until account deletion |
| processed_stripe_events | Stripe event id and type | No | Operations | None | Kept |
| support_messages | Email, optional name, topic, message, status, user id if signed in | Yes | Support | Resend delivers each message to the support inbox | With account; signed-out messages 2 years (daily job) |
| feedback | Kind (problem, idea, cancel), message, page | Yes | Support | None | Until account deletion |
| digest_prefs, digest_sends | Weekly summary settings, time zone, sunset state; each send's week, status, Resend id, error | Yes | Email | Resend (the email itself) | Until account deletion |
| notification_prefs, notification_log | Reminder settings; each reminder's status | Yes | Email | Resend (the email itself) | Until account deletion |
| user_rate_limits | Per-account daily counters | Yes (counts) | Security | None | Reset on a window; deleted with account |
| auth_rate_limits | Counters keyed `ip:<address>` or `email:<address>` | Yes (IP address, email) | Security | None | Rolling window; email key deleted with account; IP keys not linked to accounts |
| story_submissions | Name, undergrad and medical school, background, quote, consent time, reviewed flag | Yes | Stories | None | Until removed on request (not linked to accounts) |
| private.app_config | Internal switches (billing enforced) | No | Operations | None | Kept |

## 2. Storage buckets and files

- `storage.buckets`: none. `storage.objects`: 0 rows. ClinicLog MD stores no files.
- CSV import (`src/app/import/ImportView.tsx`): parsed in the browser; only rows the user saves become `experiences` rows. The file is never uploaded.
- PDFs and exports (`jspdf`, `src/app/api/account/export`): generated in the browser or streamed in the response. Nothing is written to storage.
- Images: only static assets in `public/`. No avatars or user uploads.
- If a bucket is ever added: private, RLS on `storage.objects` limited to `(storage.foldername(name))[1] = auth.uid()::text`, signed URLs of 3600 seconds or less. `legal-check` fails on public buckets, `getPublicUrl` and longer signed URLs.

## 3. Cookies and browser storage

| Name | Type | Set by | Purpose |
|---|---|---|---|
| `sb-<ref>-auth-token` (and chunked `.0`, `.1`) | Cookie | `@supabase/ssr` | Session |
| PKCE code verifier cookie | Cookie, short lived | `@supabase/ssr` | Completes email confirmation and password reset |
| `cliniclog_ref` | Cookie, 30 days | `src/app/auth/signup/page.tsx` | Referral code until sign-in |
| `cliniclog-theme` | localStorage | `src/components/ThemeToggle.tsx` | Light or dark mode |
| `cliniclog-install-dismissed` | localStorage | `src/components/pwa/InstallPrompt.tsx` | Add to home screen card closed |

No analytics, advertising or tracking scripts. No third-party scripts at all; fonts are self-hosted. Page view counting is first-party (`page_visits`), cookieless beyond the session.

## 4. Logs and IP addresses

- Netlify request logs: IP address, path, user agent, time. Kept by Netlify under its policy.
- Server `console.error` lines: route name and a short error message. Webhook logs never include payloads or signatures.
- Error reports (`src/lib/errorReport.ts`): only when `SENTRY_DSN` is set. Error message, path without query string, time.
- IP addresses are stored only as `auth_rate_limits.key` values (`ip:<address>`) for abuse protection.

## 5. Third parties

| Service | Receives | Where in code |
|---|---|---|
| Supabase | Everything in section 1 (database, auth) | `src/lib/supabase/*` |
| Netlify | Every request | hosting |
| Google Gemini (unpaid API) | AI inputs per section 6, only when a feature is used and the input passes the crisis screen | `src/app/api/{advisor,archetype,outline,mock-interview}` |
| Stripe | Email, `metadata.user_id`, chosen price; card and billing details entered directly on Stripe | `src/app/api/billing/*`, `src/app/api/stripe/webhook` |
| Resend | Recipient email and content of: weekly summary (counts), reminders (entry titles and dates), billing notices (plan, price, dates), contact form messages | `src/lib/email/resend.ts` |
| Sentry | Error reports, when enabled | `src/lib/errorReport.ts` |

## 6. What is sent to Gemini

Every route screens the input first on our server (`src/lib/ai/safety.ts`, `src/lib/ai/safetyServer.ts`). Text that shows clear first-person crisis is never sent. Text that is unclear is sent in a separate classification call (only the flagged sentences, up to 2,000 characters) before the main request. Crisis text is never stored; `ai_safety_events` keeps the feature, event type and time only.

| Feature | Payload |
|---|---|
| AI Advisor | The conversation (up to 30 messages of 2,000 characters) plus the profile summary from `src/lib/aiProfile.ts`: archetype, specialty, graduation year, total and category hours, and for the 12 entries with the most hours: title, organization, category, hours, first 300 characters of description and reflection |
| Archetype | Graduation year, specialty, every entry with full description and reflection |
| Statement Outline | Profile summary |
| Safety classification | Only the sentences the screen flagged as unclear, from the same input the feature would send |
| Mock Interview | Profile summary (the questions are generated; no answers are sent or stored) |

Identifiers that match the patterns in `src/lib/aiGuard.ts` (email, phone, SSN style, record numbers, dates of birth) are removed before sending. Names are not.

## 7. Data not collected or not kept

GPA, MCAT and home state on Schools (page memory only); CSV file contents; Advisor chats, outlines and mock interview transcripts; crisis message text; payment card data; location; contacts.
