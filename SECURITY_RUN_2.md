# Security run 2: ClinicLog MD

Date: 26 Dec 2026. Branch `security/run-2` (stacked on `security/run-1`). Static analysis, dependencies, input handling and AI abuse. No production systems were touched; every test runs locally.

Result key: PASS (already safe), FAIL (still open), FIXED (fixed in this branch).

## Static analysis

| Test | Result | Evidence | Fix |
|---|---|---|---|
| Semgrep: p/owasp-top-ten, p/typescript, p/nextjs, p/react, p/secrets | PASS | 263 files, 0 findings. Also p/javascript, p/xss, p/jwt, p/command-injection: 0 findings | CI job (in `ci/security.yml`, pinned semgrep 1.190.0, fails on any finding) |
| CodeQL | Added | `security-extended` queries for JavaScript and TypeScript | CI job; results appear under the repo's Security tab once the workflow is enabled |
| eslint-plugin-security | FIXED (added) | 11 warnings in `src`: 10 "unsafe regex" and 1 timing compare. Each was measured, not guessed (next rows). The timing warning compares two password fields the user typed, which is not a secret check | `security.configs.recommended` in `eslint.config.mjs`; `detect-object-injection` off as noise in typed code |
| ReDoS in `redactIdentifiers` (AI fence) | FIXED | The email pattern rescanned from every position: 4.7 s on a 100,000 digit string | Bounded the pattern (`{1,64}@{1,255}`) and cut text to size before redaction. Now under 5 ms |
| ReDoS in `sanitizeText` (every form) | FIXED | `<[^>]*>` on 100,000 `<` characters: 3.5 s. Bodies are capped well below that, so not reachable today | Tag pattern stops at the next `<`; input capped at 4 x maxLen + 1000 before any pattern runs |
| Crisis and output patterns in `safety.ts` | PASS | Flagged by the heuristic; measured under 250 ms on every adversarial shape at 100,000 characters | `tests/unit/redos.spec.ts` keeps all four functions under 250 ms |
| `dangerouslySetInnerHTML`, `eval`, `new Function`, `child_process`, raw SQL | PASS | One `dangerouslySetInnerHTML`: the fixed theme script in `layout.tsx`, with the CSP nonce. No eval, Function, child_process or raw SQL (all queries go through supabase-js or RPCs with bound parameters) | Test fails if a new raw HTML sink appears |
| Unvalidated redirects | PASS, hardened | Server redirects go through `safeNextPath` (run 1). The billing button followed any URL in the API response | It now follows only `https://checkout.stripe.com/` and `https://billing.stripe.com/` |

## Dependencies and supply chain

| Test | Result | Evidence | Fix |
|---|---|---|---|
| npm audit | FIXED | 1 high (`es-toolkit`), 1 moderate (`semver`), both dev-only and transitive under `eslint-config-next` | `npm audit fix`: 0 vulnerabilities |
| OSV-Scanner on `package-lock.json` | FIXED | Same 3 package versions (GHSA-mc5p-3gj7-h877, GHSA-rfgr-cjwv-66j6) | Fixed by the same update; CI job added |
| Unused dependencies | PASS | None. The dev packages not imported directly (tailwindcss, typescript, @types/*) are build tooling | |
| Lockfile committed, `npm ci` in CI | PASS | `package-lock.json` is tracked; CI uses `npm ci` | |
| Dependabot | FIXED | Covered npm only | Added GitHub Actions updates, grouped; security updates grouped separately |
| Actions pinned to commit SHAs, read-only token | FIXED | Every `uses:` is a full SHA with the tag in a comment; `permissions: contents: read` at the top; only CodeQL gets `security-events: write` | |
| Install scripts | PASS | Two: `core-js` (prints a funding notice) and `unrs-resolver` (picks a native binary, dev only) | |
| CI fails on new high vulnerabilities | FIXED | | `npm audit --audit-level=high` and OSV-Scanner in CI |

## Input handling

| Test | Result | Evidence | Fix |
|---|---|---|---|
| Stored XSS in pages | PASS | React escapes text everywhere; no raw HTML sinks besides the theme script; stored text is also tag-stripped by `sanitizeText` | `tests/unit/stored-xss.spec.ts` |
| Stored XSS in emails | PASS, hardened | Support email: name and message escaped; confirmation and digest emails carry no user text; `esc` did not encode `'` (every attribute uses double quotes, so not exploitable) | `esc` now encodes `'`; payload tests on the email builders |
| Stored XSS in PDFs | PASS | PDFs are drawn with jsPDF text calls, which do not interpret HTML | |
| Stored XSS in AI output | PASS | AI answers render as React text, never HTML; output is screened before it is returned | |
| CSP | PASS | `script-src 'self' 'nonce-...' 'strict-dynamic'`, no `unsafe-eval` in production, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`. `style-src` keeps `'unsafe-inline'` (style attributes); `report-to` is covered in run 3 | |
| CSV formula injection | PASS (N/A) | The app exports no CSV of user data (only an empty import template); exports are PDFs | |
| CSV import limits and validation | PASS, one fix | 1 MB file cap, 500 rows per call, 3 imports a day, every field sanitized or parsed on the server. A crafted `null` row crashed the action | Rows that are not objects are refused |
| SQL injection | PASS | No string-built SQL; supabase-js and RPCs bind parameters; `.or()` and `.filter()` take no user strings | |
| SSRF | PASS | Server fetches go only to fixed hosts (Resend, Stripe and Gemini SDKs) or a URL from server config (error reporter) | |
| Path traversal | PASS | No server file reads from request input | |
| Email header injection | PASS | Resend's JSON API, not raw SMTP; subjects are fixed text plus an enum topic; Reply-To is a validated address | |
| Oversized bodies | PASS | `readJson` caps every JSON route (1 KB to 8 KB, webhook 1 MB); server actions use Next's 1 MB default | |

## AI abuse

| Test | Result | Evidence | Fix |
|---|---|---|---|
| Prompt injection: closing or forging the data fence | FIXED | `</user_data>` was removed, but `<user_data name="system">` (with attributes) got through | Fence tags with any attributes or spacing are removed; `tests/unit/prompt-injection.spec.ts` |
| AI output treated as untrusted | PASS | `screenOutput` or `screenOutputDeep` on every route; rendered as text; JSON output parsed and validated | |
| Cost caps | PASS, one fix | Per-user monthly and daily limits plus a global daily cap in one locked function (run 1); input caps per plan. No per-call output cap | `maxOutputTokens: 8192` on every call (`src/lib/ai/limits.ts`) |
| Timeouts | FIXED | No timeout on the Gemini calls (the safety classifier already had 4 s) | 25 s request timeout; the reservation is refunded on failure |
| Kill switch | PASS | `AI_ENABLED=false` turns every AI route off with a 503 | |
| Crisis tests re-run | PASS | `node scripts/legal-check.mjs`: AI safety and legal unit tests pass | |
| No user text or AI content in logs | PASS, hardened | Logs hold tags, ids, status codes and database error messages (which leave out row values); `serverError` printed an SDK message at full length | Capped at 200 characters |

## Needs your hands

1. Enable the workflow (see run 1): `ci/security.yml` now also runs npm audit, OSV-Scanner, Semgrep and CodeQL.
2. After it is enabled, check the repo's Security tab for CodeQL results and triage anything new.
