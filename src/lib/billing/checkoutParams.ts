import type Stripe from "stripe";
import { z } from "zod";

/**
 * The only fields the browser may send to start checkout. Strict: a request
 * that also names a price, customer, coupon or return URL is refused rather
 * than quietly trimmed, because the server chooses all of those.
 */
export const CheckoutBody = z.object({ interval: z.enum(["monthly", "annual"]), acceptTerms: z.literal(true) }).strict();

export type CheckoutInput = {
  customerId: string;
  userId: string;
  price: string;
  baseUrl: string;
  termsVersion: string;
  termsAcceptedAt: string;
};

/**
 * Trials are off. A trial may only be configured when TRIALS_ENABLED=true,
 * which also needs: the trial_will_end reminder email (src/lib/billing/
 * webhook.ts, at least 3 days before the first charge), and the price and
 * first charge date shown before any card is entered. This throws if a trial
 * slips into the session parameters without that switch, so no one is ever
 * charged after a trial they were not warned about.
 */
export function assertNoUnsafeTrial(params: Stripe.Checkout.SessionCreateParams, env: Record<string, string | undefined> = process.env): Stripe.Checkout.SessionCreateParams {
  const sub = params.subscription_data ?? {};
  const hasTrial = sub.trial_period_days !== undefined || sub.trial_end !== undefined || sub.trial_settings !== undefined; // legal-check: allow (the guard itself)
  if (hasTrial && env.TRIALS_ENABLED !== "true") {
    throw new Error("Trial configuration refused: set TRIALS_ENABLED=true only after the trial reminder and disclosure are in place.");
  }
  return params;
}

/**
 * Parameters for the Pro subscription Checkout Session.
 *
 * Payment methods are dynamic on purpose: there is no `payment_method_types`
 * here, so Stripe picks what to show from the Dashboard settings
 * (Settings > Payments > Payment methods) and the visitor's device and browser.
 * Cards always appear; Apple Pay, Google Pay and Link appear where supported.
 * Do not add `payment_method_types`, it turns this off. Apple Pay also needs
 * the domain registered in the Dashboard (see BILLING_PLAN.md).
 */
export function checkoutSessionParams(input: CheckoutInput): Stripe.Checkout.SessionCreateParams {
  const { customerId, userId, price, baseUrl, termsVersion, termsAcceptedAt } = input;
  const consent = { user_id: userId, terms_version: termsVersion, terms_accepted_at: termsAcceptedAt };
  return assertNoUnsafeTrial({
    mode: "subscription",
    customer: customerId,
    client_reference_id: userId,
    line_items: [{ price, quantity: 1 }],
    allow_promotion_codes: true,
    metadata: consent,
    subscription_data: { metadata: consent },
    success_url: `${baseUrl}/profile?billing=success#billing`,
    cancel_url: `${baseUrl}/pricing?checkout=cancelled`,
  });
}
