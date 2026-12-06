import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowedPriceIds, appUrl, getStripe, priceIdFor } from "@/lib/billing/stripe";
import { getEntitlements } from "@/lib/billing/entitlements";
import { checkUserRateLimit } from "@/lib/rateLimit";
import { forbiddenOrigin, isSameOrigin, readJson, secondsUntilUtcMidnight, serverError, tooManyRequests } from "@/lib/http";

const Body = z.object({ interval: z.enum(["monthly", "annual"]) });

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
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const stripe = getStripe();
  const admin = createAdminClient();
  const price = priceIdFor(body.interval);
  if (!stripe || !admin || !price) {
    return NextResponse.json({ error: "Upgrading is not available yet." }, { status: 503 });
  }
  if (!allowedPriceIds().includes(price)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const limit = await checkUserRateLimit(supabase, "billing");
  if (!limit.allowed) return tooManyRequests("Too many attempts today. Please try again tomorrow.", secondsUntilUtcMidnight());

  const ent = await getEntitlements(user.id);
  if (ent.source === "subscription" || ent.source === "grace") {
    return NextResponse.json({ error: "You already have Pro. Use Manage billing to change your plan.", code: "already_pro" }, { status: 409 });
  }

  try {
    let customerId = ent.subscription?.stripe_customer_id ?? null;
    if (!customerId) {
      const customer = await stripe.customers.create({ email: user.email ?? undefined, metadata: { user_id: user.id } });
      customerId = customer.id;
      const { error } = await admin.from("subscriptions").upsert({ user_id: user.id, stripe_customer_id: customerId, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (error) throw new Error(`store customer ${error.code}`);
    }

    const base = appUrl();
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      client_reference_id: user.id,
      line_items: [{ price, quantity: 1 }],
      allow_promotion_codes: true,
      metadata: { user_id: user.id },
      subscription_data: { metadata: { user_id: user.id } },
      success_url: `${base}/profile?billing=success#billing`,
      cancel_url: `${base}/pricing?checkout=cancelled`,
    });
    if (!session.url) throw new Error("no checkout url");
    return NextResponse.json({ url: session.url });
  } catch (err) {
    return serverError("api/billing/checkout", err);
  }
}
