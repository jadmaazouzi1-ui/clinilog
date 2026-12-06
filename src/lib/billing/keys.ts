// Pure key check, kept apart from the Stripe client so tests can import it.

/**
 * Live mode can only be turned on on purpose: a key that is not a test key is
 * refused unless ALLOW_LIVE_BILLING is exactly "true". Kept separate from the
 * client below so it can be unit tested.
 */
export function checkStripeKey(key: string | undefined, allowLive: string | undefined): { ok: true; testMode: boolean } | { ok: false; reason: string } {
  if (!key) return { ok: false, reason: "STRIPE_SECRET_KEY is not set" };
  if (key.startsWith("sk_test_") || key.startsWith("rk_test_")) return { ok: true, testMode: true };
  if (allowLive === "true") return { ok: true, testMode: false };
  return { ok: false, reason: "STRIPE_SECRET_KEY is not a test key and ALLOW_LIVE_BILLING is not true" };
}
