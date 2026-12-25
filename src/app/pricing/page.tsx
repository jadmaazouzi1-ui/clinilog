import Link from "next/link";
import PublicPage from "@/components/PublicPage";
import PricingPlans, { type PricingViewer } from "./PricingPlans";
import TestModeNote from "@/components/billing/TestModeNote";
import { createClient } from "@/lib/supabase/server";
import { getEntitlements } from "@/lib/billing/entitlements";
import { billingConfigured } from "@/lib/billing/stripe";
import { FOUNDING_COUPON, PLANS } from "@/lib/billing/plans";

export const metadata = {
  description: "ClinicLog MD plans: what Free includes, what Pro adds, and how billing and cancelling work.",
};

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: "Can I cancel at any time?",
    a: "Yes. Open Profile, press Cancel subscription under Plan and billing, and confirm once. No call, email or reason needed. Pro stays on until the end of the period you paid for, then your account moves to Free, and we email you a confirmation.",
  },
  {
    q: "Does Pro renew automatically?",
    a: "Yes, every month or every year until you cancel. For yearly plans we email you at least 7 days before each renewal with the amount and a one-click cancel link. Stripe emails a receipt after each payment. There is no trial period.",
  },
  {
    q: "What happens to my data if I cancel?",
    a: "Nothing is deleted. Your hours, entries and everything in the trackers stay. On Free you can still read, delete and download all of it; adding and editing in the Pro trackers needs Pro again.",
  },
  {
    q: "Do you give refunds?",
    a: (
      <>
        The refund policy is being finalised and will be set out in the <Link href="/terms#billing" className="link">Terms</Link>{" "}
        before any real charge.
      </>
    ),
  },
  {
    q: "Is there a student discount?",
    a: "The prices are already set for students. If cost is the reason you cannot use Pro, tell us through Help, then Report a problem.",
  },
  {
    q: "Who handles payment?",
    a: "Billing is processed by Stripe. ClinicLog MD never sees or stores your card number.",
  },
];

export default async function PricingPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  let viewer: PricingViewer = "signed_out";
  if (user) {
    const ent = await getEntitlements(user.id);
    viewer = ent.source === "subscription" || ent.source === "grace" ? "pro_paid" : ent.plan === "pro" ? "pro_other" : "free";
  }

  return (
    <PublicPage>
      <TestModeNote />
      <div style={{ maxWidth: 880 }}>
        <h1 className="text-3xl">Pricing</h1>
        <p className="text-lg measure" style={{ color: "var(--text-muted)", margin: "var(--sp-1) 0 var(--sp-4)" }}>
          Logging hours, your totals and the AMCAS tracker are free. Pro adds the application trackers, more PDF exports
          and more AI help: {PLANS.pro.ai.perMonth} generations a month instead of {PLANS.free.ai.perMonth}.
        </p>

        <PricingPlans viewer={viewer} billingReady={billingConfigured()} />

        <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: "var(--sp-3)" }}>
          Founding members: the code <strong>{FOUNDING_COUPON.code}</strong> takes {FOUNDING_COUPON.percentOff}% off Pro
          for the first {FOUNDING_COUPON.durationInMonths} months, for the first {FOUNDING_COUPON.maxRedemptions} people
          who use it. Prices are in US dollars. Billing is processed by Stripe.
        </p>

        <h2 className="text-xl" style={{ marginTop: "var(--sp-6)" }}>Questions</h2>
        <dl className="pricing-faq">
          {FAQ.map((f) => (
            <div key={f.q}>
              <dt>{f.q}</dt>
              <dd>{f.a}</dd>
            </div>
          ))}
        </dl>

        <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: "var(--sp-4)" }}>
          By upgrading you agree to the <Link href="/terms" className="link">Terms of Service</Link>, including{" "}
          <Link href="/terms#billing" className="link">Paid features, billing and cancellation</Link>. The{" "}
          <Link href="/privacy" className="link">Privacy Policy</Link> explains what Stripe receives.
        </p>
      </div>
    </PublicPage>
  );
}
