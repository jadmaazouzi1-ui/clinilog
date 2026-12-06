import { isStripeTestMode } from "@/lib/billing/stripe";

/** In-page reminder on billing screens that test mode moves no real money. */
export default function TestModeNote() {
  if (!isStripeTestMode()) return null;
  return (
    <div className="notice notice-warning" role="note" style={{ marginBottom: "var(--sp-3)" }}>
      <p className="notice-title">Test mode</p>
      <p>
        Checkout runs in Stripe test mode and no real card is charged. To try it, use the test card 4242 4242 4242 4242
        with any future date and any three-digit code.
      </p>
    </div>
  );
}
