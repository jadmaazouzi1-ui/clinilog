# ClinicLog MD legal risk audit

Audit date: 25 Dec 2026. Scope: the "vibe coded app" lawsuit traps in the brief. Status is what the audit found before this pass; the fix column says what changed. **None of this replaces review by a licensed attorney.**

| # | Risk | Status before | Evidence | Fix applied |
|---|---|---|---|---|
| 1 | Privacy Policy and Terms exist, are linked, show effective date and version | OK | `src/app/privacy/page.tsx`, `src/app/terms/page.tsx`, `src/components/LegalPage.tsx` ("Effective ... Version ..."), links in `PublicPage` footer, sidebar, sign-up checkbox, email footers | (in progress) |
| 2 | Privacy Policy is accurate against the real data | PARTIAL | Missing: billing fields stored in `subscriptions`, `cliniclog-install-dismissed` local storage, AI inputs as a category, tour and dismissal data. Promised "signed-out support messages deleted after 2 years" with no job doing it | (in progress) |
| 2b | Policy cannot silently fall behind the schema | MISSING | No check existed | (in progress) |
| 3 | Uploads and storage buckets are private, own-folder only, signed URLs | OK (nothing stored) | `storage.buckets`: 0 rows; `storage.objects`: 0 rows. CSV import parsed in the browser (`src/app/import/ImportView.tsx`); PDFs built client side (`jspdf`); export streamed by `src/app/api/account/export/route.ts`. No `getPublicUrl` or `createSignedUrl` in the code | (in progress) |
| 4 | Deletion promises are true in code | PARTIAL | `delete_my_account()` + `ON DELETE CASCADE` on every user table; Stripe customer deleted in `src/app/api/account/delete/route.ts`. Gaps: no job for the 2 year support message promise; signed-out support messages from the same address survived deletion; delete copy in Profile and Help understated what is removed and gave no backup window | (in progress) |
| 5 | No fake testimonials or invented proof | OK, one gap | Scan of `src/` and `public/` found no testimonials, ratings, user counts, logos, press or awards. Hero image captioned "filled with sample data" (`src/app/page.tsx`), share image says "Sample data" (`src/app/opengraph-image.tsx`), demo banner "You are viewing sample data" (`src/components/demo/DemoShell.tsx`), AI examples badged "Example output". Gap: story submissions collected no publishing consent | (in progress) |
