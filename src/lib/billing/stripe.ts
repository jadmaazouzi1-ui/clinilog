import "server-only";
import Stripe from "stripe";
import { PRICES, type BillingInterval } from "./plans";
import { SITE_URL } from "@/lib/site";
import { checkStripeKey } from "./keys";

export { checkStripeKey };

let cached: Stripe | null = null;

/** The Stripe client, or null when billing is not configured or the key is refused. */
export function getStripe(): Stripe | null {
  const check = checkStripeKey(process.env.STRIPE_SECRET_KEY, process.env.ALLOW_LIVE_BILLING);
  if (!check.ok) {
    if (process.env.STRIPE_SECRET_KEY) console.error(`[billing] disabled: ${check.reason}`);
    return null;
  }
  cached ??= new Stripe(process.env.STRIPE_SECRET_KEY!, { appInfo: { name: "ClinicLog MD" } });
  return cached;
}

export function billingConfigured(): boolean {
  return getStripe() !== null;
}

/** True when billing runs on a test key, which is when the "Test mode" banner shows. */
export function isStripeTestMode(): boolean {
  const check = checkStripeKey(process.env.STRIPE_SECRET_KEY, process.env.ALLOW_LIVE_BILLING);
  return check.ok && check.testMode;
}

/** Only these price ids may be sent to Checkout. */
export function priceIdFor(interval: BillingInterval): string | null {
  return process.env[PRICES[interval].envVar] || null;
}

export function allowedPriceIds(): string[] {
  return (Object.keys(PRICES) as BillingInterval[]).map(priceIdFor).filter((p): p is string => !!p);
}

export function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || SITE_URL).replace(/\/$/, "");
}
