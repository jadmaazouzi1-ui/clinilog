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
| Contact email | PARTIAL | Owner chose the Help Center form; no email address exists |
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
