// The click paths to subscribe and to cancel, starting from the dashboard of a
// signed-in account. Cancelling must never take more clicks than subscribing,
// and the Cancel button must be reachable in at most 2 clicks.
// scripts/legal-check.mjs counts these arrays, and
// tests/billing/cancel-path.spec.ts clicks through the real pages and fails
// if the UI drifts from them. Update both when the flow changes.

/** Free account on the dashboard to a paid Pro subscription. */
export const SUBSCRIBE_CLICKS = [
  "Sidebar or tab bar: Profile",
  "Plan and billing: See Pro",
  "Pricing: I agree to the Terms checkbox",
  "Pricing: Subscribe",
  "Stripe Checkout: Subscribe (after entering card details)",
];

/** Pro account on the dashboard to a cancelled subscription. */
export const CANCEL_CLICKS = [
  "Sidebar or tab bar: Profile",
  "Plan and billing: Cancel subscription",
  "Confirmation: Cancel subscription",
];

/** Clicks from the dashboard until the Cancel subscription button has been pressed. */
export const CANCEL_REACH_CLICKS = [
  "Sidebar or tab bar: Profile",
  "Plan and billing: Cancel subscription",
];
