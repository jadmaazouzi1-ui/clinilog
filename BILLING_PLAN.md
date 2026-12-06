# Billing plan (draft for review)

Status: Phase 0, nothing built yet. Stripe runs in **test mode only**. Every number below is a placeholder you confirm.

## What exists today (audit, 6 Dec 2026)

- **Users:** 4 accounts. Sign-up is limited to @wfu.edu. Everything is free.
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
- The webhook writes to `subscriptions` through the service role, and records every event in `processed_stripe_events` so replays do nothing.
- **Status mapping:**
  - `active` and `trialing` count as Pro.
  - `past_due` stays Pro for 7 days after the period end.
  - Anything else is Free.
- **Guard rails:**
  - Billing code refuses to start unless `STRIPE_SECRET_KEY` starts with `sk_test_` or `ALLOW_LIVE_BILLING=true` is set.
  - A "Test mode" banner shows whenever the key is a test key.

### Customer Portal: steps you do by hand (Stripe dashboard, test mode)

1. Turn on **Test mode** (top right).
2. Go to **Settings > Billing > Customer portal**.
3. Under **Business information**, add the name "ClinicLog MD" and links to `https://www.cliniclogmd.com/terms` and `/privacy`.
4. Under **Invoices**, turn on "Invoice history".
5. Under **Customer information**, allow updating the email address and billing address.
6. Under **Payment methods**, allow updating payment methods.
7. Under **Subscriptions**, turn on cancellation:
   - Mode: "At end of billing period".
   - Collect a cancellation reason: optional.
8. Under **Subscriptions**, turn on "Customers can switch plans".
   - Add the Pro product with its monthly and annual prices.
   - Proration: "Prorate charges and credits".
9. Save. Copy nothing: the app creates portal sessions with the default configuration.
10. Go to **Developers > Webhooks > Add endpoint**.
    - URL: `https://www.cliniclogmd.com/api/stripe/webhook`
    - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`.
    - Copy the signing secret into `STRIPE_WEBHOOK_SECRET` in the hosting settings.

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
5. The 4 current accounts are treated like everyone else; the founding coupon is the thank-you. See question 4.
6. The `LEGAL_VERSION` bump is how existing users get notice that features are moving to Pro.

## Questions before building

1. **Existing data on gated pages.** When someone is on Free, can they still see what they saved in Applications, Interviews, Letters, Fees and Gap year?
   - Proposed: they can see it read-only and download it. New entries and edits need Pro.
   - The alternative is to hide the pages entirely, with the data kept and still in the JSON download.
2. **"Full schools filtering".** Proposed: Free keeps search, state and degree filters, and Pro adds the GPA and MCAT match filters. Is that the line you want?
3. **PDF export.** The all-entries PDF is the thing students most want for AMCAS. Should all four PDFs be Pro, or should one PDF of hours stay free and Pro add the rest?
4. **Current users.** Gate the 4 existing accounts on launch day, or give them Pro free until a date you choose?
5. **The AI Advisor at 5 a month.** Five Advisor messages are used up in one short chat. Keep one shared pool, or give the Advisor its own small free allowance?
6. **Gemini free tier with paying users.** Google's free tier may use prompts to improve its products, and the Privacy Policy says so. Once people pay, you may want the paid Gemini tier. That would change the AI section of the Privacy Policy, which you asked me not to touch beyond the Stripe row. Leave it as is for now?
