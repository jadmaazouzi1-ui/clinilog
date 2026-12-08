import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { appUrl, getStripe } from "@/lib/billing/stripe";
import { checkUserRateLimit } from "@/lib/rateLimit";
import { forbiddenOrigin, isSameOrigin, secondsUntilUtcMidnight, serverError, tooManyRequests } from "@/lib/http";

/** Opens the Stripe Customer Portal: cancel, switch plan, update card, invoices. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbiddenOrigin();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: "Billing is not available yet." }, { status: 503 });

  const limit = await checkUserRateLimit(supabase, "billing");
  if (!limit.allowed) return tooManyRequests("Too many attempts today. Please try again tomorrow.", secondsUntilUtcMidnight());

  // RLS: the user's own row only.
  const { data } = await supabase.from("subscriptions").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  if (!data?.stripe_customer_id) {
    return NextResponse.json({ error: "There is no billing account yet. Choose a plan on the Pricing page first." }, { status: 404 });
  }

  try {
    const customer = await stripe.customers.retrieve(data.stripe_customer_id).catch(() => null);
    if (!customer || customer.deleted) {
      return NextResponse.json({ error: "There is no billing account yet. Choose a plan on the Pricing page first." }, { status: 404 });
    }
    // STRIPE_PORTAL_CONFIGURATION comes from scripts/stripe-setup.ts. Without
    // it Stripe uses the default portal settings from the Dashboard.
    const configuration = process.env.STRIPE_PORTAL_CONFIGURATION || undefined;
    const session = await stripe.billingPortal.sessions.create({
      customer: data.stripe_customer_id,
      return_url: `${appUrl()}/profile#billing`,
      ...(configuration ? { configuration } : {}),
    });
    return NextResponse.json({ url: session.url });
  } catch (err) {
    return serverError("api/billing/portal", err);
  }
}
