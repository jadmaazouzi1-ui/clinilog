# Launch readiness

Status of every item in the launch brief. DONE means built and verified, PARTIAL means some of it exists or it needs an action only the owner can take, MISSING means not built. Updated as each phase lands.

## Phase 0: audit (6 Dec 2026, before any change)

### Phase 1: security
| # | Item | Status | Evidence |
|---|---|---|---|
| 1a | RLS on every table, own-rows policies | DONE | All public tables have RLS; `tests/security/users.spec.ts` test 12 checks two accounts; `supabase/migrations/20261027120000_security_hardening.sql` |
| 1b | No service role key in client code or NEXT_PUBLIC vars | DONE | Used only in `src/app/api/cron/*`, `src/app/api/unsubscribe/route.ts`; bundle check in `tests/security/public.spec.ts` test 6 |
| 1c | Supabase security advisor clean | PARTIAL | 2 INFO (RLS with no policy on `auth_rate_limits`, `private.app_config`: intended, deny all), 9 WARN on SECURITY DEFINER functions (intended, each checks `auth.uid()` or a server secret), 1 WARN leaked password protection off (Auth setting, owner) |
| 2a | Email verification required | DONE | `src/proxy.ts` redirects unconfirmed users to `/auth/verify-email` |
| 2b | Strong password rules | PARTIAL | 10 to 128 characters enforced server side in `src/app/auth/signup/page.tsx`; breached-password check depends on the Supabase setting above |
| 2c | Rate limited login and reset | DONE, but see 4 | `src/app/auth/login/page.tsx` (login 10/h per IP, reset 3/h per IP and per email) |
| 2d | Secure session cookies | PARTIAL | `@supabase/ssr` defaults (SameSite Lax, served only over HTTPS with HSTS); no explicit `secure` flag |
| 2e | Safe redirects | DONE | `src/lib/safeRedirect.ts`, test 4 and unit tests |
| 2f | Site URL and redirect URLs for www and Netlify | UNKNOWN | Supabase dashboard setting, not readable from the repo |
| 3a | Every API route authenticated | DONE | Each route checks `getUser()` (or `settingsRequest`); cron routes check `CRON_SECRET`; test 2 |
| 3b | zod on every input | PARTIAL | `theme` and `pageview` routes parse JSON by hand |
| 3c | Generic errors, no stack traces | DONE | `serverError()` in `src/lib/http.ts` |
| 3d | CSRF safe | DONE | `isSameOrigin()` on route handlers, Server Actions check Origin; test 3 |
| 3e | Request size limits | MISSING | Route handlers call `request.json()` with no cap |
| 4 | Per-user and per-IP limits on login, signup, reset, exports, AI | PARTIAL | Per IP: login, signup, reset. Per user: AI, exports. Missing per IP on AI and exports. **Bug:** `clientIpFrom()` in `src/lib/rateLimit.ts` trusts `x-vercel-forwarded-for`, which a client can set freely on Netlify, so every per-IP limit can be bypassed |
| 5 | Security headers | DONE | CSP with nonce, no `unsafe-inline` for scripts (`src/proxy.ts`); HSTS, nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options and `frame-ancestors 'none'` (`next.config.ts`). Styles keep `unsafe-inline` because the UI uses style attributes |
| 6a | No secrets in repo or history | DONE | History scan: only the Supabase anon key (public by design) ever appears; other matches are a test regex and the word "re_pending" |
| 6b | .env ignored | DONE | `.gitignore` has `.env*` |
| 6c | Keys in Netlify env, rotation list | PARTIAL | Code reads env only; Netlify settings not visible from here |
| 7a | npm audit high and critical fixed | MISSING | 1 high (next), 1 moderate, plus dev-only brace-expansion and @babel/core |
| 7b | Pinned versions | MISSING | `package.json` uses `^` ranges |
| 7c | Dependabot | DONE | `.github/dependabot.yml` |
| 8a | AI input fenced and capped | DONE | `src/lib/aiGuard.ts` `fence()` with per-call caps |
| 8b | Patient identifier stripping | MISSING | Notes in the UI, but text goes to Gemini unchanged |
| 8c | No full user text in logs, key server only | DONE | No route logs prompts; key read only in API routes |
| 9a | Backups enabled, restore steps | UNKNOWN | Plan and backup schedule are dashboard settings |
| 9b | Error tracking | MISSING | No Sentry or equivalent |
| 9c | `/api/health` with database check | MISSING | |
| 9d | UptimeRobot and certificate alert notes | MISSING | |
| 10 | Rerunnable security checklist | PARTIAL | `npm run test:security` exists; no single script that also runs audit and reports |

### Phase 2: privacy and terms
| Item | Status | Evidence |
|---|---|---|
| Privacy Policy from a code audit | DONE | `src/app/privacy/page.tsx`, `DATA_AUDIT.md` |
| Terms | DONE, one gap | `src/app/terms/page.tsx`; no billing and cancellation placeholder |
| Contact email | DONE (7 Dec 2026) | Public `/contact` form and `SUPPORT_EMAIL` (`cliniclogmd@gmail.com`, later `support@cliniclogmd.com`); see EMAIL_SETUP.md |
| Summary boxes, attorney comment | DONE | Both pages |
| Patient information section and field notes | DONE | `/privacy#patients`, `src/app/dashboard/ExperienceForm.tsx`, `OnboardingModal.tsx` |
| Acceptance at sign-up, stored version and time, re-acceptance | DONE | `supabase/migrations/20261121120000_legal_acceptance.sql`, `src/app/legal/accept/page.tsx`, `src/proxy.ts` |
| Export JSON and Delete account | DONE | `src/app/profile/AccountData.tsx`, `/api/account/*` |
| Footer links on every page | DONE | `PublicPage.tsx`, landing, app sidebar, mobile menu, Help Center |
| `/data-sources` | DONE | `src/app/data-sources/page.tsx`, `SOURCES_AUDIT.md` |

### Phase 3: PWA
| Item | Status | Evidence |
|---|---|---|
| Manifest (name, start_url, standalone, colours, icons 192/512/maskable) | DONE | `src/app/manifest.ts`, `public/icon-*.png` |
| apple-touch-icon, iOS meta | PARTIAL | `src/app/apple-icon.png`; no `appleWebApp` metadata |
| Service worker, offline page | MISSING | |
| Install prompt (Android) and iOS hint | MISSING | |
| 16px inputs | DONE | `.field` in `src/app/globals.css` |
| 44px targets | DONE | `.btn`, `.field`, nav items have `min-height: 44px` |
| Safe-area insets | PARTIAL | Bottom nav only (`src/components/AppShell.tsx`) |
| Bottom-friendly logger actions | MISSING | Save button sits at the end of a long form |

## Phase 1 results (6 Dec 2026)

| # | Item | Status | What changed or what is left |
|---|---|---|---|
| 1a | RLS, two accounts | DONE | All 21 public tables have RLS on. Two-account test run inside a rolled-back transaction on the live database: A read 0 of B's experiences, schools and profile, updated 0 and deleted 0 of B's rows, inserting a row as B was refused (42501), A could write its own. The Playwright version (`tests/security/users.spec.ts`) still needs two test accounts in `.env.test.local` |
| 1b | Service role key | DONE | Server routes only; script check in `scripts/security-check.sh` |
| 1c | Security advisor | PARTIAL | Remaining findings are intended: `auth_rate_limits` and `private.app_config` deny all access (no policy by design); SECURITY DEFINER functions each check `auth.uid()` or a server-held secret (`check_auth_rate_limit`), and `public_stats` returns only totals for the landing page. **Owner:** leaked password protection is an Auth setting, available on the Pro plan |
| 2b | Password rules | PARTIAL | 10 to 128 characters, checked on the server. Breach check needs the setting above |
| 2d | Session cookies | DONE | `secure`, `SameSite=Lax`, `path=/` set in production on all three Supabase clients (`src/lib/supabase/*.ts`, `src/proxy.ts`) |
| 2f | Site URL and redirect URLs | PARTIAL, owner | Supabase > Authentication > URL Configuration. Site URL `https://www.cliniclogmd.com`. Redirect URLs: `https://www.cliniclogmd.com/**`, `https://cliniclogmd.com/**`, `https://clinilogmd.netlify.app/**`, `http://localhost:3000/**` |
| 3b | zod everywhere | DONE | `theme` and `pageview` now validate with zod |
| 3e | Request size limits | DONE | `readJson()` in `src/lib/http.ts`: 16 KB default, 64 KB for the advisor, 1 KB for theme and pageview; used by every route that reads a body. Test 14 in `tests/security/public.spec.ts` |
| 4 | Rate limits | DONE | Fixed the IP bypass: `clientIpFrom()` now trusts Netlify's `x-nf-client-connection-ip` and ignores `x-vercel-forwarded-for` off Vercel (unit test added). Added per-IP limits: AI 150 a day, exports 40 a day, anonymous page views 2000 a day, on top of the per-user limits. Uses the existing Supabase table, no new service |
| 7a | npm audit | DONE | `npm audit fix`: Next.js 16.4.3 to 16.5.0 (fixes the high advisory). 0 vulnerabilities |
| 7b | Pinned versions | DONE | Every dependency in `package.json` is an exact version; Dependabot proposes updates weekly |
| 8b | Patient identifiers | DONE | `redactIdentifiers()` in `src/lib/aiGuard.ts` removes emails, phone numbers, SSN-style numbers, record numbers and dates of birth from everything sent to Gemini; ordinary dates stay. Unit tested. Names cannot be caught this way, so the logger warning stays |
| 9a | Backups | PARTIAL, owner | The organisation is on the Supabase **free plan**, which has no backups you can restore yourself. See "Backups and restore" below |
| 9b | Error tracking | DONE, needs key | `src/instrumentation.ts` sends every server error to Sentry when `SENTRY_DSN` is set in Netlify (no SDK, no cookies, headers, query strings or bodies sent); without it errors go to the Netlify function log. Browser errors are not reported |
| 9c | `/api/health` | DONE | `src/app/api/health/route.ts`: 200 with `{"status":"ok","database":"ok"}`, 503 if the database does not answer. Test 13 |
| 9d | Monitoring notes | DONE | Below |
| 10 | Security check | DONE | `npm run security-check` (or `BASE_URL=https://www.cliniclogmd.com npm run security-check`) |

### Backups and restore
- Free plan: Supabase keeps internal copies for its own recovery only. Until you move to Pro (daily backups kept 7 days, restore from Dashboard > Database > Backups), take your own:
  1. Supabase Dashboard > Project Settings > Database: copy the connection string (session pooler) and your database password.
  2. On your Mac: `npx supabase db dump --db-url "<connection string>" -f backup-$(date +%F).sql` and `npx supabase db dump --db-url "<connection string>" --data-only -f data-$(date +%F).sql`.
  3. Keep the files somewhere private (not in the repo). Weekly is enough at launch.
- Restore into a new project: create the project, run every file in `supabase/migrations` in order, then `psql "<new connection string>" -f data-<date>.sql`, then point the Netlify env vars at the new project.

### Monitoring
- **UptimeRobot** (free): add an HTTP(s) monitor for `https://www.cliniclogmd.com/api/health`, every 5 minutes, keyword `"database":"ok"`, alert to your email.
- **Certificates:** Netlify renews Let's Encrypt certificates automatically. In Netlify > Domain management > HTTPS, check the renewal date after launch, and turn on email notifications for deploy and domain events (User settings > Notifications). UptimeRobot also warns when a certificate is near expiry if you enable SSL monitoring on the monitor.
- **Sentry:** create a free project (platform Node), copy the DSN into Netlify > Site configuration > Environment variables as `SENTRY_DSN`, redeploy.

### Keys
No secret was ever committed: git history holds only the Supabase anon key, which is public by design. Rotation is not required. If you want a clean start before launch, these are the server keys, all in Netlify environment variables:
`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `RATE_LIMIT_SECRET` (also update its SHA-256 in `private.app_config`), `CRON_SECRET`, `UNSUBSCRIBE_SECRET` (rotating it breaks unsubscribe links in emails already sent). The GitHub token used for pushes was replaced on 25 Nov 2026.

## Phase 2 results (6 Dec 2026)

| Item | Status | Notes |
|---|---|---|
| Privacy Policy from the code audit | DONE | Now also discloses redaction before Gemini, Sentry error reports, and the per-IP counters (`src/app/privacy/page.tsx`, `DATA_AUDIT.md` section 8) |
| Third parties | DONE | Supabase, Netlify, Google Gemini, Resend, Sentry (when enabled). No Stripe and no analytics service exist in the code |
| Terms billing section | FILLED, needs attorney review | `/terms#billing`, filled by the Stripe test-mode work; see BILLING_PLAN.md |
| Version bump and re-acceptance | DONE | `LEGAL_VERSION` 2026-12-06; signed-in users see the four changes on `/legal/accept` at their next visit |
| Contact email | DONE, owner to finish DNS | Policies list `SUPPORT_EMAIL` and `/contact`, no account needed. Forwarding and Resend domain steps are in EMAIL_SETUP.md |
| Governing law | PARTIAL, owner | North Carolina, confirmed by you on 21 Nov; please confirm again before launch, with a lawyer |
| Minimum age | DONE | 18 and older (also required by Google's Gemini terms) |
| Data sources | DONE, 2 UNKNOWN | `SOURCES_AUDIT.md`: the hour benchmarks (100, 40, 20, 40, 150) and the AMCAS 700-character note have no recorded source |
| Everything else in Phase 2 | DONE | See the Phase 0 table |

## Phase 3 results (6 Dec 2026)

| Item | Status | Notes |
|---|---|---|
| Manifest | DONE | `src/app/manifest.ts`: "ClinicLog MD", start `/dashboard`, standalone, black theme and background from `PALETTE`, icons 192, 512 and maskable 512 (`public/`, made by `npm run icons` from the logo) |
| iOS | DONE | `appleWebApp` in `src/app/layout.tsx` (capable, title, solid black status bar), `apple-touch-icon` from `src/app/apple-icon.png`, `viewport-fit=cover` |
| Service worker | DONE | `public/sw.js`, registered in production by `src/components/pwa/ServiceWorker.tsx`. Caches only hashed `/_next/static/` files and icons; pages always come from the network and are never stored; `/api/`, `/auth/`, Supabase and non-GET requests are not touched. Verified on a production build: 16 cache entries, none of them pages or API responses |
| Offline page | DONE | `public/offline.html`, shown when a page load fails offline (verified) |
| CSP for the worker | DONE | `worker-src 'self'` and `manifest-src 'self'` in `src/proxy.ts`; `/sw.js` served with `no-cache` (`next.config.ts`) |
| Install prompt | DONE | `src/components/pwa/InstallPrompt.tsx`: Android and desktop Chrome use the browser prompt; iPhone and iPad Safari get a one-time "tap Share, then Add to Home Screen" note. Overview only, dismissed for good once closed, hidden when installed |
| Safe areas | DONE | Left and right insets on `body`, bottom inset on the tab bar (now `64px` plus the inset), the page padding and the install card |
| 44px targets, 16px inputs, no sideways scroll | DONE | Checked at 390px on the logger and Overview: inputs 16px, no horizontal scroll; only inline text links are shorter than 44px, which WCAG allows |
| Bottom-friendly logger | DONE | Save and Cancel stick just above the tab bar on phones (`.form-actions` in `src/app/globals.css`) |

## Phase 4 results (6 Dec 2026)

| Check | Result |
|---|---|
| Type check (`npx tsc --noEmit`) | Pass |
| Lint | 0 errors. 6 older warnings (unused variables in `PostbaccView.tsx`, `SchoolList.tsx`, `build-schools.mjs`, one in `AccountData.tsx`, one stale directive in `sanitize.ts`); none affect behaviour. The one error, in the new `InstallPrompt.tsx`, was fixed |
| Design check (no em dashes, palette) | Pass |
| Production build | Pass |
| `npm audit` | 0 vulnerabilities |
| axe (WCAG 2.1 AA and best practice) | 0 violations on 10 public pages at 1280px and 390px. Fixed one: the landing hero sat outside `<main>` (`src/app/page.tsx`) |
| Lighthouse 12 | Accessibility 100, Best practices 100, SEO 100 on `/`, `/about`, `/auth/login`, `/auth/signup`, `/privacy`, `/data-sources`. Performance 92 to 95. Lighthouse 12 no longer has a PWA category; the manifest, icons, service worker and offline page were checked by hand in Phase 3 |
| Playwright (security, polish, checks, tour logic, auth, navigation) | 144 passed, 4 skipped. The 4 need two test accounts in `.env.test.local` (see below) |
| Two-account isolation | DONE in SQL (Phase 1): each user sees and changes only their own rows on every table; forged inserts for another user are refused. The browser version is `tests/security/users.spec.ts`, waiting on test accounts |
| Sign-up acceptance | DONE: the checkbox is required (`tests/polish/legal.spec.ts`) and the version and time are stored with the profile |
| Export and deletion | DONE: export returns only the signed-in user's rows; delete removes the account and every row through cascades (checked in a rolled-back transaction) |

## Still open, all owner actions

| Item | Status |
|---|---|
| Two test accounts for the browser RLS tests | MISSING: add `TEST_USER_A_*` and `TEST_USER_B_*` to `.env.test.local`, then `npm run test:security` |
| Leaked password protection | PARTIAL: needs the Supabase Pro plan |
| Backups | PARTIAL: free plan, so run the manual dump above before launch and weekly |
| Sentry | PARTIAL: code is ready; set `SENTRY_DSN` in Netlify to turn it on. Browser-side errors are not reported |
| UptimeRobot | MISSING: create the monitor on `/api/health` as described above |
| Site URL and redirect URLs | PARTIAL: confirm in Supabase as listed in 2f |
| Contact email | DONE: `/contact` and `SUPPORT_EMAIL`, no account needed |
| Governing law | PARTIAL: North Carolina, confirm with a lawyer |
| Data sources marked unknown | PARTIAL: the hour benchmarks and the 700-character note on `/data-sources` |

## Deploy (6 Dec 2026)

The first push failed every deploy: the Next 16.5.0 upgrade had left three optional Linux packages in `package-lock.json` with no version, so `npm ci` broke on the Linux build hosts while local builds passed. Repaired in `885ca97`; `npm run security-check` now fails on that problem. All three Vercel deploy checks passed afterwards, and on www.cliniclogmd.com: `/api/health` returns `"database":"ok"`, `/sw.js` and `/offline.html` are served, the CSP includes `worker-src` and `manifest-src`, the iOS meta is present, and the public security and polish tests pass (80 of 80).
