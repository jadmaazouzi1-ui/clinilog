import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/billing/stripe";
import { cancelAtPeriodEnd } from "@/lib/billing/cancel";
import { checkUserRateLimit } from "@/lib/rateLimit";
import { forbiddenOrigin, isSameOrigin, secondsUntilUtcMidnight, serverError, tooManyRequests } from "@/lib/http";

/**
 * In-app Cancel subscription. One POST after one confirmation step in the UI:
 * cancels at the end of the paid period, so Pro stays on until then. No
 * survey, offer or second step stands in the way.
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbiddenOrigin();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: "Billing is not available right now. Use Manage billing, or try again later." }, { status: 503 });

  const limit = await checkUserRateLimit(supabase, "billing");
  if (!limit.allowed) return tooManyRequests("Too many attempts today. Use Manage billing, or try again tomorrow.", secondsUntilUtcMidnight());

  const { data: row } = await supabase.from("subscriptions").select("stripe_subscription_id, status, cancel_at_period_end").eq("user_id", user.id).maybeSingle();
  if (!row?.stripe_subscription_id) return NextResponse.json({ error: "There is no subscription to cancel." }, { status: 404 });

  try {
    const { endsAt } = await cancelAtPeriodEnd({ stripe, admin: createAdminClient(), userId: user.id, email: user.email ?? null, subscriptionId: row.stripe_subscription_id });
    return NextResponse.json({ ok: true, endsAt });
  } catch (err) {
    return serverError("api/billing/cancel", err, 502);
  }
}
