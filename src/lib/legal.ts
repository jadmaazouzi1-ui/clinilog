// The current Terms of Service and Privacy Policy. Changing LEGAL_VERSION
// makes every signed-in user accept again before continuing (src/proxy.ts
// sends them to /legal/accept). Use the date the new text takes effect.

export const LEGAL_VERSION = "2026-12-25";
export const LEGAL_EFFECTIVE = "Dec 25, 2026";

/** Shown on /legal/accept when the version changes. Keep it to what changed. */
export const LEGAL_CHANGES = [
  "You can now cancel Pro in the app, in Profile, Plan and billing, with one confirmation. We email a confirmation, and Pro stays on until the end of the period you paid for.",
  "Before you subscribe, the Pricing page shows the price, how often you are charged, that it renews automatically and how to cancel, and you tick a box to agree. We record which version of the Terms you agreed to and when.",
  "Yearly plans get a reminder email at least 7 days before each renewal. Pro has no trial period.",
  "AI features now check for signs that you may be in crisis. If they find them, they stop and show free support lines, and we keep only a record that it happened, never your words. AI results are not medical or mental health advice.",
  "Stories are published only with the author's written consent, which we now record.",
  "A daily job now deletes data past its retention period. Deleting your account also removes support messages sent from your email address while signed out, and your Stripe customer record. The Privacy Policy now lists every table we store.",
]

export const OPERATOR = "Jad Maazouzi";
export const GOVERNING_LAW = "North Carolina";
