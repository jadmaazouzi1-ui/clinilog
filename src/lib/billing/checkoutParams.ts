import type Stripe from "stripe";

export type CheckoutInput = {
  customerId: string;
  userId: string;
  price: string;
  baseUrl: string;
};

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
  const { customerId, userId, price, baseUrl } = input;
  return {
    mode: "subscription",
    customer: customerId,
    client_reference_id: userId,
    line_items: [{ price, quantity: 1 }],
    allow_promotion_codes: true,
    metadata: { user_id: userId },
    subscription_data: { metadata: { user_id: userId } },
    success_url: `${baseUrl}/profile?billing=success#billing`,
    cancel_url: `${baseUrl}/pricing?checkout=cancelled`,
  };
}
