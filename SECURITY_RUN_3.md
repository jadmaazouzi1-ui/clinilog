# Security run 3: dynamic testing, ClinicLog MD

Branch `security/run-3` (stacked on `security/run-5`). **Status: prepared, waiting for a target URL.** Scans run only against a Netlify deploy preview or staging URL that the owner provides, never production and never with real accounts. No scan has been run yet.

## Before and after: headers

"Before" is production today (one plain GET of the home page). "After" is this branch on a local production build. Scanner grades (securityheaders.com, Mozilla Observatory, SSL Labs) get filled in once the preview URL exists.

| Header | Before (production) | After (this branch) |
|---|---|---|
| Content-Security-Policy | Per-request nonce, `strict-dynamic`, no `unsafe-eval`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`; no reporting | Same, plus `report-uri /api/csp-report` and `report-to csp-endpoint` |
| `style-src 'unsafe-inline'` | Present | Kept on purpose: the UI uses style attributes, which nonces cannot cover. Scripts, the real XSS risk, need the nonce |
| Strict-Transport-Security | `max-age=63072000; includeSubDomains` | adds `preload` |
| X-Powered-By | `Next.js` | removed (`poweredByHeader: false`) |
| Cross-Origin-Opener-Policy | missing | `same-origin` |
| X-Permitted-Cross-Domain-Policies | missing | `none` |
| Reporting-Endpoints | missing | `csp-endpoint="/api/csp-report"` |
| Permissions-Policy | camera, microphone, geolocation, payment, usb off | adds `interest-cohort=()` |
| X-Frame-Options, X-Content-Type-Options, Referrer-Policy | `DENY`, `nosniff`, `strict-origin-when-cross-origin` | unchanged |

`/api/csp-report` logs only the violated directive and whether the blocked source was inline, eval or external. It never logs the page URL, blocked URL or a code sample (tested: a report carrying a token and an email produced `{"event":"csp.violation","reason":"script-src-elem","outcome":"external"}`).

## Other checks (local build)

| Check | Result |
|---|---|
| Browser source maps | None shipped (`productionBrowserSourceMaps: false`; 0 `.map` files in `.next/static`) |
| `robots.txt`, `sitemap.xml` | 200 |
| Unknown path | 307 to sign-in (unknown paths count as protected); no stack trace or framework error page |
| API status codes | Signed out: 401; cross-site POST: 403; bad input: 400; rate limited: 429; AI off or capped: 503 (from runs 1 and 2 tests) |
| Cost caps | Per-user and global AI caps, output token cap, 25 s timeout, kill switch (run 2) |

## Prepared tooling

| File | What it does |
|---|---|
| `ci/dast.yml` | GitHub Actions: refuses production hosts, then ZAP baseline against the given URL (manual input, or weekly from the repo variable `DAST_TARGET_URL`), optional k6 run. Actions pinned to SHAs, read-only token, URL passed through env (no script injection). Move to `.github/workflows/` like `ci/security.yml` |
| `tests/dast/zap-rules.tsv` | The two ZAP rule overrides, each with its reason |
| `tests/load/rate-limits.js` | k6, 50 users for 2 minutes: contact form, page view beacon, signed-out AI and checkout, cross-site POST. Thresholds: under 1% unexpected failures, p95 under 3 s |
| `tests/load/auth.js` | k6: login and password reset forms with made-up `example.test` addresses |
| `tests/load/lib.js` | Refuses `cliniclogmd.com`, `www.cliniclogmd.com` and `clinilogmd.netlify.app` |

## Plan once a URL is provided

1. Confirm the preview uses a **test Supabase project and Stripe test keys** (see `DEPLOYMENT.md`). If it uses production Supabase, the load and authenticated tests would write rate limit rows and test accounts into production, so stop there.
2. Header and TLS grades: securityheaders.com, Mozilla Observatory and SSL Labs against the preview host. Record before and after.
3. ZAP baseline (passive): `docker run --rm -v "$PWD/tests/dast:/zap/wrk" ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t <URL> -c zap-rules.tsv -r zap-baseline.html` (Docker is not running on this machine, so through `ci/dast.yml` or after starting Docker Desktop).
4. ZAP authenticated scan with a **test account created on the preview's test project**. Credentials only in a local untracked `.env.dast.local`, never in git.
5. k6: `k6 run -e BASE_URL=<URL> tests/load/rate-limits.js`, then `tests/load/auth.js`. Checkout stays in Stripe test mode.
6. Fill in the results here and open the PR.

## Needs your hands

1. **Give me the deploy preview or staging URL** and confirm which Supabase project and Stripe mode it uses.
2. After deploying to production: submit `www.cliniclogmd.com` at hstspreload.org. Preload needs the apex `cliniclogmd.com` to send the same HSTS header on its redirect; Netlify's domain redirect may not, so check the result page.
3. Move `ci/dast.yml` to `.github/workflows/dast.yml` (needs a token with the `workflow` scope) and, for weekly runs, set the repo variable `DAST_TARGET_URL` to a stable staging branch deploy.
