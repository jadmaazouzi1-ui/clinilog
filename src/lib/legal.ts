// The current Terms of Service and Privacy Policy. Changing LEGAL_VERSION
// makes every signed-in user accept again before continuing (src/proxy.ts
// sends them to /legal/accept). Use the date the new text takes effect.

export const LEGAL_VERSION = "2026-12-06";
export const LEGAL_EFFECTIVE = "Dec 6, 2026";

/** Shown on /legal/accept when the version changes. Keep it to what changed. */
export const LEGAL_CHANGES = [
  "Before text goes to Google's Gemini, we now remove email addresses, phone numbers, record numbers and dates of birth we can recognise.",
  "We may send error reports to Sentry. They hold no account details, cookies or form contents.",
  "Limits on AI requests, exports and page views are now also counted per network (IP address).",
  "The Terms have a placeholder section on paid features, billing and cancellation. Nothing costs money today.",
];

export const OPERATOR = "Jad Maazouzi";
export const GOVERNING_LAW = "North Carolina";
