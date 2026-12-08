# Billing plan

Status: built and deployed in **Stripe test mode only** (6 Dec 2026). Prices, dates and limits are placeholders you confirm. Until a Stripe test key is set in the hosting environment, billing is off and every account gets Pro features, so nobody is locked out.

## What exists today (audit, 6 Dec 2026)

- **Users:** 4 accounts. Sign-up was limited to @wfu.edu at the time; it is open to any school since 6 Dec 2026. Everything is free.
- **AI features:** there are four, all on Gemini `gemini-2.5-flash`, free tier. There is no feature called "Narrative". The closest are the Statement outline and the "statement angle" inside Archetype.

  | Feature | Route | Gemini calls per use | Current limit |
  |---|---|---|---|
  | AI Advisor (chat) | `/api/advisor` | 1 per message | per user per day, plus per IP |
  | Archetype | `/api/archetype` | 1 | 3 per day |
  | Statement outline | `/api/outline` | 1 | 10 per day |
  | Mock interview questions | `/api/mock-interview` | 1 per question set | 10 per day |

  Limits live in `USER_LIMITS` in `src/lib/rateLimit.ts`, counted in `user_rate_limits`, with a per-IP guard of 150 a day.
- **PDF exports:** these are built in the browser with jsPDF and gated by `recordPdfExport()` at 10 a day.
  - All entries: `dashboard/ExportAllButton.tsx`
  - One entry: `dashboard/[id]/ExportButton.tsx`
  - School target list: `schools/ExportTargetList.tsx`
  - Wallet card: Profile
- **Account data export:** JSON, in Profile, from `/api/account/export`. This is a privacy right and stays free.
- **Settings page:** there is no separate one. Settings live on `/profile`, in titled sections. Billing would become a new section there.
- **Secondary essays:** there is no separate tracker. Secondary prompts are part of Applications (`school_applications`).
- **Fee assistance:** fee waivers sit inside `/fee-tracker` (`fee_waivers`).
- **Server key:** server writes use `SUPABASE_SERVICE_ROLE_KEY`, already used by the cron routes. It is not in `.env.local`, so it lives only in the hosting settings.
- **Deploys:** GitHub shows three Vercel projects building each push, while www.cliniclogmd.com answers from Netlify. New variables must go wherever the live domain is served.
- **Terms:** the Phase 2 "Paid features, billing and cancellation" section promises that features you already use "will not move behind a payment without notice". Gating existing pages therefore needs a `LEGAL_VERSION` bump, which shows every signed-in user the change and asks them to accept it.

## Proposed tiers

### Config, not components

One file, `src/lib/billing/plans.ts`, read by the server (entitlements, AI limits) and by the UI (pricing page, meters). Prices in Stripe are referenced by env var, never hardcoded.

```ts
export const PLANS = {
  free: {
    label: "Free",
    ai: { perMonth: 5, perDay: 3, maxInputChars: 4000 },
    features: {
      pdfExport: false,
      schoolMatchFilters: false,
      applications: false,   // includes secondary essays
      interviews: false,
      letters: false,
      feeAssistance: false,  // fee tracker and fee waivers
      gapYearPlan: false,
    },
  },
  pro: {
    label: "Pro",
    ai: { perMonth: 100, perDay: 20, maxInputChars: 12000 },
    features: { pdfExport: true, schoolMatchFilters: true, applications: true, interviews: true, letters: true, feeAssistance: true, gapYearPlan: true },
  },
} as const;

export const PRICES = {               // display only; Stripe is the source of truth
  monthly: { usd: 6,  envVar: "STRIPE_PRICE_PRO_MONTHLY" },
  annual:  { usd: 48, envVar: "STRIPE_PRICE_PRO_ANNUAL" },   // 4 months free
};
export const FOUNDING_COUPON = { code: "FOUNDING", percentOff: 50, durationMonths: 12, maxRedemptions: 100 };
export const PAST_DUE_GRACE_DAYS = 7;
export const AI_GLOBAL_DAILY_MAX = 200; // stays under the Gemini free-tier daily quota
```

### Feature map

| Feature | Page or route | Free | Pro | Notes |
|---|---|---|---|---|
| Log, edit, delete experiences | `/dashboard`, `/dashboard/new`, `/dashboard/[id]` | Yes | Yes | Never gated |
| Import CSV | `/import` | Yes | Yes | It is logging |
| Overview, hour totals, path tree, AMCAS tracker, insights | `/dashboard` | Yes | Yes | |
| School list: browse, search, state and degree filters, mark Applying | `/schools` | Yes | Yes | "Basic school list" |
| School GPA and MCAT match filters, "matches only" | `/schools` | No | Yes | "Full schools filtering", see question 2 |
| Reminder and weekly emails, breaks | `/profile` | Yes | Yes | |
| Specialties, Post-bacc GPA, Resources, Stories, Data sources | various | Yes | Yes | Not in your list, proposed free |
| Referral link, badge | `/profile`, `/badge` | Yes | Yes | |
| Account data download and deletion | `/profile` | Yes | Yes | Required by the Privacy Policy |
| PDF exports (all entries, one entry, school list, wallet card) | various | No | Yes | See question 3 |
| Applications and secondary essays | `/applications` | No | Yes | |
| Interviews and waitlist updates | `/interviews` | No | Yes | |
| Letters of recommendation | `/recommendations` | No | Yes | |
| Fee tracker and fee waivers | `/fee-tracker` | No | Yes | |
| Gap year plan | `/gapyear` | No | Yes | |
| AI Advisor, Archetype, Statement outline, Mock interview | Writing pages | 5 a month in total | 100 a month in total | One successful Gemini call counts as one generation |

### Dropping to Free

No row is ever deleted or locked by the database. On a gated page, a Free user sees what they already saved, read-only, with a short panel explaining what Pro adds. Their data still appears in the JSON download. See question 1.

## AI limits

- **One shared pool** across the four features, counted per calendar month (UTC).
- **A daily cap per plan** on top of the monthly total.
- **Per-feature counts** are stored for the usage meter.
- **Reserve, then confirm.** A Postgres function locks the user's row for the month, checks the monthly cap, the daily cap and the global daily cap, and reserves one generation. If Gemini fails, the route refunds it. Concurrent requests cannot go over the limit.
- **Old limits stay as a second line of defence.** The existing per-feature daily limits and the per-IP limits keep running.
- **Kill switch:** `AI_ENABLED=false` turns all four features off, with a calm message.
- **Spend guard:** `AI_GLOBAL_DAILY_MAX` caps all AI calls across all users per UTC day.

## Stripe (test mode)

- One product, "ClinicLog MD Pro", with monthly and annual prices, created by `scripts/stripe-setup.ts`.
  - The script refuses to run on anything except an `sk_test_` key.
- Checkout runs in subscription mode with promotion codes on. The founding coupon is attached to a promotion code, `FOUNDING`.
- Checkout uses **dynamic payment methods**. The session sets no `payment_method_types` (see `src/lib/billing/checkoutParams.ts` and its unit test). Stripe shows card, Apple Pay, Google Pay and Link based on your Dashboard settings and the visitor's device and browser:
  - Apple Pay shows in Safari on Apple devices with a card in Wallet.
  - Google Pay shows in Chrome with a saved card.
  - Link shows for customers who saved details with Link.
  - Do not add `payment_method_types` to the session; it turns this off.
- The webhook writes to `subscriptions` through the service role, and records every event in `processed_stripe_events` so replays do nothing.
- **Status mapping:**
  - `active` and `trialing` count as Pro.
  - `past_due` stays Pro for 7 days after the failed renewal (the start of the current period, stored as `current_period_start`). Stripe moves the period end forward when it bills the renewal, so the period end cannot be used.
  - Anything else is Free.
- **Guard rails:**
  - Billing code refuses to start unless `STRIPE_SECRET_KEY` starts with `sk_test_` or `ALLOW_LIVE_BILLING=true` is set.
  - The webhook ignores any event whose mode (live or test) does not match the key.
  - A "Test mode" banner shows whenever the key is a test key.

### Payment methods and Apple Pay: steps you do by hand (Stripe dashboard)

Do these in test mode first, then again in live mode before launch. Payment method settings are separate for each mode.

1. Go to **Settings > Payments > Payment methods**. Use the default configuration, the one Checkout uses.
2. Turn on **Cards**, **Apple Pay**, **Google Pay** and **Link**. Leave methods you do not want off. You can add more later without changing code.
3. **Apple Pay domain verification for `www.cliniclogmd.com`:**
   - Go to **Settings > Payments > Payment method domains**, click **Add a new domain**, and enter `www.cliniclogmd.com`.
   - Also add `cliniclogmd.com`, since the apex redirects to www.
   - Hosted Stripe Checkout runs on `checkout.stripe.com`, so Apple Pay works there without hosting any file. Registering the domain lets Stripe enable Apple Pay if the app later uses Elements or embedded Checkout on our own pages.
   - If Stripe ever asks for the verification file, it must be served at `https://www.cliniclogmd.com/.well-known/apple-developer-merchantid-domain-association`. Tell me and I will add it under `public/.well-known/`.
   - Check that the domain shows **Apple Pay: Enabled**.
4. **Test:** open Pricing on an iPhone in Safari with a card in Wallet, and in Chrome on Android or desktop with a saved card. Start checkout. Expect the Apple Pay or Google Pay button above the card form. In test mode Apple Pay uses your real Wallet card but no charge is made.

### Support email in Stripe: steps you do by hand

Stripe shows a support address on Checkout, receipts, invoices and the Customer Portal. Use the same address as the app's `SUPPORT_EMAIL` (`src/lib/config/contact.ts`). Today that is `cliniclogmd@gmail.com`; it becomes `support@cliniclogmd.com` once forwarding works (see EMAIL_SETUP.md). When it changes, update it here and in Stripe.

1. Go to **Settings > Business > Public details**:
   - Public business name: `ClinicLog MD`
   - Support email: `SUPPORT_EMAIL`
   - Support URL: `https://www.cliniclogmd.com/contact`
   - Website: `https://www.cliniclogmd.com`
   - Leave the support phone empty.
2. Go to **Settings > Business > Customer emails**:
   - Turn on "Successful payments" and "Refunds", so receipts are sent.
   - Receipts show the support email from step 1, and customer replies go to it.
3. Do this in test mode and again in live mode.

### Customer Portal: steps you do by hand (Stripe dashboard, test mode)

1. Turn on **Test mode** (top right).
2. Go to **Settings > Billing > Customer portal**.
3. Under **Business information**, add the name "ClinicLog MD", links to `https://www.cliniclogmd.com/terms` and `/privacy`, and the support email `SUPPORT_EMAIL` (the Portal shows the Public details support email; check it matches).
4. Under **Invoices**, turn on "Invoice history".
5. Under **Customer information**, allow updating the email address and billing address.
6. Under **Payment methods**, allow updating payment methods.
7. Under **Subscriptions**, turn on cancellation:
   - Mode: "At end of billing period".
   - Collect a cancellation reason: optional.
8. Under **Subscriptions**, turn on "Customers can switch plans".
   - Add the Pro product with its monthly and annual prices.
   - Proration: "Prorate charges and credits".
9. Save. This is the default configuration.
   - Faster: `npm run stripe:setup` now creates the same settings as a named configuration and prints `STRIPE_PORTAL_CONFIGURATION=bpc_...`. Set that in Netlify and the app uses it; without it, portal sessions use the default from steps 2 to 8.
10. Go to **Developers > Webhooks > Add endpoint**.
    - URL: `https://www.cliniclogmd.com/api/stripe/webhook`
    - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`.
    - Copy the signing secret into `STRIPE_WEBHOOK_SECRET` in the hosting settings.

## Implementation review (8 Dec 2026)

### Target plan

1. **Products and prices:** one Pro product with a $6 monthly price and a yearly price, both found by lookup key, plus the founding coupon behind the `FOUNDING` promotion code. Created by an idempotent test-mode script. The price ids reach the app only through env vars.
2. **Checkout:** hosted Checkout in subscription mode. The server picks the price from the interval the browser names. Dynamic payment methods, promotion codes on, `client_reference_id` and `metadata.user_id` on both the session and the subscription. One Stripe customer per user.
3. **Customer Portal:** a named configuration covering plan switching between the two prices, cancel at period end, card updates and invoice history, with links to the terms and privacy pages.
4. **Webhooks:** verify the signature over the raw body; record event ids so replays do nothing; on each subscription or invoice event, re-read the subscription from Stripe and store it, so order does not matter. Never act on an event from the other mode.
5. **Entitlements:** one server function decides the plan from the stored row. Every paid page, action and AI route calls it. The client never decides.
6. **Failed payments:** `past_due` keeps Pro for a short grace period while Stripe retries. Stripe emails the customer, and the subscription ends when retries run out.
7. **Safety:** test keys only, secrets only in env, `.env*` ignored by git.

### What was already in place

- Signature check on the raw body (`req.text()` into `constructEvent`), with a 512 KB cap and no logging of bodies or headers.
- Idempotency: `processed_stripe_events` is written only after success, so failures are retried. Replays and out-of-order events end at the right state, and events about an old subscription never overwrite a newer live one.
- `invoice.payment_failed`, `invoice.paid` and `customer.subscription.created`, `updated` and `deleted` are all handled by re-reading the subscription.
- Entitlements are checked on the server in every Pro page and action. Delete actions stay open on purpose, so people can always remove their own data.
- No secret keys in client code or in git history. `.env*` is ignored apart from the examples.
- Test key guard in the app (`sk_test_` or `rk_test_` unless `ALLOW_LIVE_BILLING=true`) and in the setup script (`sk_test_` only, no override).
- Price ids from env, with an allow list.
- Dynamic payment methods, and the Apple Pay domain step documented above.

### Gaps found and fixes, in priority order

1. **Fixed: past_due grace was about 5 weeks, not 7 days.** It was counted from the period end, but Stripe moves the period end a full interval ahead when it bills the renewal. A failed monthly payment kept Pro for about 37 days, and the billing page gave that date as the deadline to fix the card. Grace now counts from `current_period_start` (new column, migration `20261208120000_subscription_period_start.sql`). Rows synced before the change fall back to the old rule until their next webhook.
2. **Fixed: `NEXT_PUBLIC_APP_URL` was documented as the apex domain.** Success, cancel and Portal return URLs would have gone through the apex redirect. The table now says `https://www.cliniclogmd.com`. Check the value in Netlify.
3. **Fixed: no Customer Portal configuration in code.** `scripts/stripe-setup.ts` now creates or updates one (switch monthly and yearly, cancel at period end, card updates, invoice history, terms and privacy links). The portal route uses `STRIPE_PORTAL_CONFIGURATION` when it is set.
4. **Fixed: mode mismatch.** If the webhook secret and API key ever come from different modes, live events are now ignored on a test key, and test events on a live key.
5. **Fixed: duplicate customers.** A double click could create two Stripe customers. Customer creation now uses an idempotency key.
6. **Fixed: a customer deleted in the Dashboard broke Checkout and the Portal.** Checkout now creates a new customer when the stored one is deleted. The Portal returns the "no billing account yet" message instead of an error.
7. **Dashboard step: retries and failed-payment emails** (see below). Without them, the length of `past_due` and whether the customer is told depend on Stripe's defaults.
8. **Fixed: Pro tables could be written through the Supabase API directly.** Migration `20261208150000_pro_write_guard.sql` adds `public.has_pro_access()`, which mirrors `resolve.ts` (paid, 7-day past_due grace, early access). Restrictive policies require it for inserts and updates on `fee_waivers`, `gap_year_data`, `recommendations`, `interviews` and `waitlist_updates`. A trigger on `school_applications` blocks only the Pro secondary-essay fields, so the free school list keeps working. Reads and deletes stay open. The check is off until `private.app_config` has `billing_enforced = true`; the app sets it the first time a checkout starts or a verified webhook arrives, so it matches the app's "billing off" rule. **If you change `EARLY_ACCESS` or `PAST_DUE_GRACE_DAYS` in `plans.ts`, change the same values in `public.has_pro_access()`.** If you ever remove the Stripe key again after billing went live, run `delete from private.app_config where key = 'billing_enforced';` so the database matches the app.
9. **Fixed: the webhook now syncs only Pro subscriptions.** A subscription counts when one of its prices is a current `STRIPE_PRICE_PRO_*` price, or its product has metadata `cliniclog_key=pro` (so subscribers on an older Pro price keep Pro after a price change). Anything else is recorded and ignored (`not_pro_product`).

### Stripe test mode: done on 8 Dec 2026 (sandbox `ClinicLogMD sandbox`)

Done through the Dashboard and the Workbench shell, with the same metadata and lookup keys `scripts/stripe-setup.ts` uses, so rerunning the script finds them and creates nothing new.

| Item | Value |
|---|---|
| Product "ClinicLog MD Pro" (`cliniclog_key=pro`) | `prod_Vm5CrGUvaBZa00` |
| Monthly $6 (`cliniclog_pro_monthly`) | `price_1UkX2ORrje4DUJCCvQEETh84` |
| Yearly $48 (`cliniclog_pro_annual`) | `price_1UkX2URrje4DUJCC7RFsBUrU` |
| Coupon `cliniclog-founding` | 50% off for 12 months, 100 uses |
| Promotion code | `FOUNDING` |
| Customer Portal configuration (default) | `bpc_1UkX3bRrje4DUJCCnEx5OvuE` |
| Webhook destination `cliniclogmd-production` | `https://www.cliniclogmd.com/api/stripe/webhook`, 6 events, snapshot payloads, API `2026-11-18.endive` |
| Payment method domains | `www.cliniclogmd.com` and `cliniclogmd.com`, Apple Pay active |
| Payment methods | Cards, Apple Pay, Google Pay (turned on), Link |
| Customer emails | Receipts for successful payments and refunds turned on; failed payment and expiring card emails were already on |
| Retries | Already set to cancel the subscription when all retries fail |

Still to do by hand: copy the webhook signing secret and the test secret key into Netlify (see Environment variables), and add the public business details once the account is activated (Stripe requires activation for that page).

### Failed payments: steps you do by hand (Stripe dashboard, test mode, then live)

1. Go to **Settings > Billing > Revenue recovery > Retries**. Turn on Smart Retries, keep the retry window at 1 or 2 weeks, and set "If all retries for a payment fail" to **Cancel the subscription**. The app then moves the account to Free when Stripe cancels.
2. Go to **Settings > Billing > Revenue recovery > Emails** and turn on **Send emails when card payments fail**, using the Stripe-hosted page link, so the customer can update their card.
3. In the same area, turn on emails about expiring cards if you want them.

## Database (Phase 2, shown to you before it runs)

- `subscriptions`: one row per user.
- `ai_usage`: one row per user per month, with a total and per-feature counts.
- `processed_stripe_events`: event ids already handled.

Users can read only their own rows in the first two. No client can write any of them; only the service role writes. Per your standing rule, the migration file is shown to you before it is applied.

## Assumptions

1. Prices are in USD only, and taxes are off until you decide on Stripe Tax.
2. There is no free trial. Founding members get the coupon instead.
3. The month runs on the UTC calendar month, not the billing period, so Free and Pro reset on the same day. Pro users still get their full 100 from the moment they upgrade.
4. The existing per-feature daily limits stay as an extra guard.
5. Accounts created before 7 Dec 2026 get Pro until 1 Mar 2027 (`EARLY_ACCESS` in `plans.ts`).
6. The `LEGAL_VERSION` bump is how existing users get notice that features are moving to Pro.

## Decisions (6 Dec 2026)

1. **Gated data on Free:** read-only. Entries stay visible and can still be deleted, because the Privacy Policy promises "Edit or delete any entry at any time". Adding and editing need Pro. Everything stays in the JSON download.
2. **Schools:** Free keeps search, state and degree filters. Pro adds "Matches my numbers".
3. **PDF export:** the hours PDF stays free. Pro adds the one-entry, school-list and wallet-card PDFs.
4. **Current users:** Pro until 1 Mar 2027 (placeholder date).
5. **AI:** one shared pool of 5 a month on Free, 3 a day, 1000 characters of input. Pro: 100 a month, 20 a day, 2000 characters.
6. **Gemini text in the Privacy Policy:** unchanged for now (open question below).

## Final config (`src/lib/billing/plans.ts`)

| | Free | Pro |
|---|---|---|
| Price | $0 | $6 a month or $48 a year (placeholders) |
| AI generations | 5 a month, 3 a day | 100 a month, 20 a day |
| AI input | 1000 characters | 2000 characters |
| Logging hours, dashboard, hours PDF, JSON download | Yes | Yes |
| Applications, Interviews, Letters, Fee assistance, Gap year | Read-only | Yes |
| Extra PDFs, "Matches my numbers" | No | Yes |

- Founding coupon: code `FOUNDING`, 50% off for 12 months, 100 uses.
- `past_due` keeps Pro for 7 days after the period end, then Free. `active` and `trialing` are Pro. Every other status is Free. No data is ever deleted on a downgrade.
- Global guard: 200 AI generations a day across all users (`AI_GLOBAL_DAILY_MAX`). `AI_ENABLED=false` turns every AI feature off.

## Environment variables

Set in Netlify (and in `.env.local` for local work). Names only, never values, are in `.env.example`.

| Name | Value |
|---|---|
| `STRIPE_SECRET_KEY` | A **test** key, `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` from the test webhook endpoint |
| `STRIPE_PRICE_PRO_MONTHLY` | Printed by `npm run stripe:setup` |
| `STRIPE_PRICE_PRO_ANNUAL` | Printed by `npm run stripe:setup` |
| `STRIPE_PORTAL_CONFIGURATION` | Optional. `bpc_...`, printed by `npm run stripe:setup` |
| `NEXT_PUBLIC_APP_URL` | `https://www.cliniclogmd.com` (www, no trailing slash). Checkout success and cancel and the Portal return use it. |
| `SUPABASE_SERVICE_ROLE_KEY` | Needed by the webhook and the AI counters. Server only. |
| `AI_ENABLED` | Optional. `false` turns AI off. |
| `AI_GLOBAL_DAILY_MAX` | Optional. Default 200. |
| `ALLOW_LIVE_BILLING` | **Do not set.** Without it exactly equal to `true`, live keys are refused. |

## Stripe CLI (test mode)

```bash
brew install stripe/stripe-cli/stripe
```

```bash
stripe login
```

```bash
npm run stripe:setup
```

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Copy the `whsec_...` it prints into `.env.local` as `STRIPE_WEBHOOK_SECRET`, restart `npm run dev`, then in another terminal:

```bash
stripe trigger checkout.session.completed
```

```bash
stripe trigger customer.subscription.updated
```

```bash
stripe trigger customer.subscription.deleted
```

```bash
stripe trigger invoice.payment_failed
```

```bash
stripe trigger invoice.paid
```

Triggered events use fake customers with no `user_id`, so the app answers 200 and logs `no_user`. That proves signature checks and idempotency. The scenarios below prove the full flow.

## End-to-end scenarios (test mode, your own test account)

1. **Upgrade:** /pricing, Upgrade monthly, card `4242 4242 4242 4242`, any future date, any CVC. Expect: back on Profile with "Pro", trackers editable, meter shows "0 of 100".
2. **Founding code:** repeat with code `FOUNDING`. Expect 50% off on the Checkout page.
3. **Card declined at checkout:** Upgrade with `4000 0000 0000 0341`. Expect the payment refused, and the account stays Free.
3b. **Renewal fails:** subscribe with 4242, then in the Stripe dashboard (test mode) change the customer's default card to `4000 0000 0000 0341` and use a test clock, or "Advance" on the subscription, to reach the renewal. Expect `past_due`, Pro kept, Profile shows the grace end date; after 7 days past the period end, Free.
4. **Cancel:** Manage billing, cancel. Expect "Pro until <date>", then Free after the period ends, with every entry still there read-only.
5. **AI limit:** on Free, use 5 generations. The 6th shows the reset date and a link to Pro. A failed Gemini call does not count.
6. **Replay:** in the dashboard, resend a delivered event. Expect no change.
7. **Delete account:** Profile, delete. Expect the Stripe test customer removed.

## Before switching to live mode

Do not do any of this until every item is settled. None of it has been done.

1. Attorney review of the Terms billing section, the Privacy Policy Stripe row, and the governing-law clause. Update the Terms "changes to the service" section, which still says the service is not charged for.
2. Decide prices, refund policy, student discount and the early-access end date.
3. Activate the Stripe account (business details, bank account) in the Stripe dashboard yourself.
4. Decide on Stripe Tax and turn it on in Checkout if you use it.
5. Create the live product, prices, coupon and Customer Portal settings in live mode, and repeat the payment methods and Apple Pay domain steps in live mode.
6. Put the live keys and live price ids **only in Netlify's environment settings**, never in git or `.env.example`, and set `ALLOW_LIVE_BILLING=true` there.
7. Create the live webhook endpoint `https://www.cliniclogmd.com/api/stripe/webhook` (use www: the apex redirects, and Stripe does not follow redirects) with the same events, and put its secret in Netlify.
8. Consider the paid Gemini tier and update the Privacy Policy AI section if you switch.
9. Make one real small charge on your own card, check the app shows Pro, then refund it yourself in the Stripe dashboard.

## Test results (6 Dec 2026)

- Unit: 19 passed (key guard, entitlements, grace, early access, billing off, webhook idempotency, failed-write retry, stale events, customer lookup).
- RLS (run as SQL against the project): users read only their own rows; every client write and function call is refused.
- AI caps (SQL): monthly, daily and global caps refuse correctly; refunds work.
- 30-parallel atomicity test: written, skipped until `SUPABASE_SERVICE_ROLE_KEY` is in `.env.test.local`.
- Polish 66, checks 36, tour 16, security 19: all passed against a local production build in test mode.
- Stripe end-to-end and CLI scenarios: **not run**. They need your Stripe test keys and the Stripe CLI.

## Open questions

1. Prices, refund policy, student discount, Stripe Tax and governing law.
2. The early-access dates (sign-ups before 7 Dec 2026, Pro until 1 Mar 2027).
3. While in test mode, anyone can get Pro with a test card. Keep it that way until launch, or hide the Upgrade button?
4. Gemini free tier once people pay (see Decisions 6).
