import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { forbiddenOrigin, isSameOrigin, serverError, readJson } from "@/lib/http";
import { getStripe } from "@/lib/billing/stripe";

const Body = z.object({ confirm: z.literal("DELETE") });

/**
 * Delete My Account. Calls delete_my_account(), which deletes the caller's
 * auth.users row; every table with user data references auth.users with
 * ON DELETE CASCADE, so all of the user's rows go with it. Page visits are
 * kept but anonymised (SET NULL), since they hold no personal content.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbiddenOrigin();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    await readJson(request, Body);
  } catch {
    return NextResponse.json({ error: 'Type DELETE to confirm.' }, { status: 400 });
  }

  // Stop billing first. Deleting the Stripe customer cancels any
  // subscription at once, so nobody is charged after deleting the account.
  // If Stripe cannot be reached, the account is kept so the user can retry.
  const { data: billing } = await supabase.from("subscriptions").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  if (billing?.stripe_customer_id) {
    const stripe = getStripe();
    if (!stripe) {
      return NextResponse.json({ error: "We could not stop your subscription right now. Please try again later." }, { status: 503 });
    }
    try {
      await stripe.customers.del(billing.stripe_customer_id);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== "resource_missing") {
        return serverError("api/account/delete stripe", err, 502);
      }
    }
  }

  try {
    const { error } = await supabase.rpc("delete_my_account");
    if (error) throw new Error(error.message);
    await supabase.auth.signOut();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError("api/account/delete", err);
  }
}
