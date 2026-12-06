import { isStripeTestMode } from "@/lib/billing/stripe";

/** Shown whenever billing runs on a Stripe test key, so nobody thinks a real charge happens. */
export default function TestModeBanner() {
  if (!isStripeTestMode()) return null;
  return (
    <aside className="test-mode-banner no-print" aria-label="Test mode">
      Test mode: payments use Stripe test cards and no real money is charged.
    </aside>
  );
}
