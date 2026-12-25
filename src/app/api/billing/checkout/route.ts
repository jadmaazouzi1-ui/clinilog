import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowedPriceIds, appUrl, getStripe, priceIdFor } from "@/lib/billing/stripe";
import { getEntitlements } from "@/lib/billing/entitlements";
import { checkoutSessionParams } from "@/lib/billing/checkoutParams";
import { markBillingEnforced } from "@/lib/billing/enforce";
import { LEGAL_VERSION } from "@/lib/legal";
import { checkUserRateLimit } from "@/lib/rateLimit";
import { forbiddenOrigin, isSameOrigin, readJson, secondsUntilUtcMidnight, serverError, tooManyRequests } from "@/lib/http";

// acceptTerms is the checkbox next to Subscribe: the price, renewal and how to
// cancel are shown beside it. Without it no checkout starts.
const Body = z.object({ interval: z.enum(["monthly", "annual"]), acceptTerms: z.literal(true) });

/** Starts Stripe Checkout for Pro. The browser only names the interval; the price id comes from env. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbiddenOrigin();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: z.infer<typeof Body>;
  try {
    body = await readJson(req, Body, 1024);
  } catch {
    return NextResponse.json({ error: "Tick the box to agree to the Terms, including automatic renewal, before subscribing." }, { status: 400 });
  }

  const stripe = getStripe();
  const admin = createAdminClient();
  const price = priceIdFor(body.interval);
  if (!stripe || !admin || !price) {
    return NextResponse.json({ error: "Upgrading is not available yet." }, { status: 503 });
  }
  if (!allowedPriceIds().includes(price)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  await markBillingEnforced(admin);

  const limit = await checkUserRateLimit(supabase, "billing");
  if (!limit.allowed) return tooManyRequests("Too many attempts today. Please try again tomorrow.", secondsUntilUtcMidnight());

  const ent = await getEntitlements(user.id);
  if (ent.source === "subscription" || ent.source === "grace") {
    return NextResponse.json({ error: "You already have Pro. Use Manage billing to change your plan.", code: "already_pro" }, { status: 409 });
  }

  try {
    let customerId = ent.subscription?.stripe_customer_id ?? null;
    if (customerId) {
      // A customer deleted in the Dashboard cannot be billed; start a new one.
      const existing = await stripe.customers.retrieve(customerId).catch(() => null);
      if (!existing || existing.deleted) customerId = null;
    }
    if (!customerId) {
      // The idempotency key makes a double click or a retry within 24 hours
      // return the same customer instead of creating a second one.
      const customer = await stripe.customers.create(
        { email: user.email ?? undefined, metadata: { user_id: user.id } },
        { idempotencyKey: `customer-${user.id}-${ent.subscription?.stripe_customer_id ?? "new"}` },
      );
      customerId = customer.id;
    }

    // Record the consent given next to the Subscribe button.
    const acceptedAt = new Date().toISOString();
    const { error: consentError } = await admin
      .from("subscriptions")
      .upsert({ user_id: user.id, stripe_customer_id: customerId, terms_version: LEGAL_VERSION, terms_accepted_at: acceptedAt, updated_at: acceptedAt }, { onConflict: "user_id" });
    if (consentError) throw new Error(`store customer ${consentError.code}`);

    const base = appUrl();
    const session = await stripe.checkout.sessions.create(
      checkoutSessionParams({ customerId, userId: user.id, price, baseUrl: base, termsVersion: LEGAL_VERSION, termsAcceptedAt: acceptedAt }),
    );
    if (!session.url) throw new Error("no checkout url");
    return NextResponse.json({ url: session.url });
  } catch (err) {
    return serverError("api/billing/checkout", err);
  }
}
