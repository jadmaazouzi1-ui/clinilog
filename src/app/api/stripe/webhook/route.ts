import { NextResponse } from "next/server";
import { logSecurityEvent } from "@/lib/log";
import type Stripe from "stripe";
import { allowedPriceIds, getStripe, isStripeTestMode } from "@/lib/billing/stripe";
import { markBillingEnforced } from "@/lib/billing/enforce";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleStripeEvent, type BillingNotice, type SubLike, type WebhookDeps } from "@/lib/billing/webhook";
import { buildRenewalReminder, buildTrialEnding } from "@/lib/billing/emails";
import { BILLING_URL, cancelUrl, sendCancelConfirmation } from "@/lib/billing/cancel";
import { sendEmail } from "@/lib/email/resend";
import { mailingAddress } from "@/lib/digest/server";

// Stripe calls this directly, so there is no session, no Origin check and no
// CSRF token. The signature over the raw body is the authentication.
export const dynamic = "force-dynamic";

const MAX_BODY = 512 * 1024;

export async function POST(req: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const admin = createAdminClient();
  if (!stripe || !secret || !admin) {
    console.error("[stripe-webhook] not configured");
    return NextResponse.json({ error: "Not configured." }, { status: 503 });
  }

  const signature = req.headers.get("stripe-signature");
  const length = Number(req.headers.get("content-length") ?? 0);
  if (!signature || length > MAX_BODY) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  const raw = await req.text();
  if (raw.length > MAX_BODY) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, signature, secret);
  } catch {
    // Never log the body or the header.
    logSecurityEvent("webhook.signature_failed", { route: "/api/stripe/webhook" });
    return NextResponse.json({ error: "Bad signature." }, { status: 400 });
  }

  // A test key must never act on a live event (or the reverse). This only
  // happens when the webhook secret and the API key come from different modes.
  if (event.livemode === isStripeTestMode()) {
    console.error(`[stripe-webhook] ${event.id}: mode mismatch, ignored`);
    return NextResponse.json({ received: true, outcome: "ignored" });
  }

  await markBillingEnforced(admin);

  const deps: WebhookDeps = {
    async alreadyProcessed(id) {
      const { data, error } = await admin.from("processed_stripe_events").select("id").eq("id", id).maybeSingle();
      if (error) throw new Error(`lookup ${error.code}`);
      return !!data;
    },
    async markProcessed(id, type) {
      const { error } = await admin.from("processed_stripe_events").upsert({ id, type }, { onConflict: "id", ignoreDuplicates: true });
      if (error) throw new Error(`mark ${error.code}`);
    },
    async retrieveSubscription(id) {
      // The product is expanded so the webhook can tell a Pro subscription from any other product.
      return (await stripe.subscriptions.retrieve(id, { expand: ["items.data.price.product"] })) as unknown as SubLike;
    },
    async userIdForCustomer(customerId) {
      const { data } = await admin.from("subscriptions").select("user_id").eq("stripe_customer_id", customerId).maybeSingle();
      return (data?.user_id as string | undefined) ?? null;
    },
    async currentRow(userId) {
      const { data } = await admin.from("subscriptions").select("stripe_subscription_id, status, cancel_at_period_end").eq("user_id", userId).maybeSingle();
      return data ?? null;
    },
    allowedPriceIds,
    async upsert(row) {
      const { error } = await admin.from("subscriptions").upsert(row, { onConflict: "user_id" });
      if (error) throw new Error(`upsert ${error.code}`);
    },
    async notify(notice: BillingNotice, eventId: string) {
      const { data } = await admin.auth.admin.getUserById(notice.userId);
      const to = data.user?.email;
      if (!to) return;
      if (notice.kind === "cancelled") {
        // Same key as the in-app cancel route, so one cancellation sends one email.
        await sendCancelConfirmation(to, notice.subscriptionId, notice.endsAt);
        return;
      }
      const email =
        notice.kind === "renewal"
          ? buildRenewalReminder({ amountCents: notice.amountCents, currency: notice.currency, renewsAt: notice.renewsAt, billingUrl: BILLING_URL, cancelUrl: cancelUrl(notice.userId), mailingAddress: mailingAddress() })
          : buildTrialEnding({ amountCents: notice.amountCents, currency: notice.currency, interval: notice.interval, firstChargeAt: notice.firstChargeAt, cancelUrl: cancelUrl(notice.userId), mailingAddress: mailingAddress() });
      const r = await sendEmail({ to, ...email, idempotencyKey: `${notice.kind}-${eventId}` });
      if (!r.ok) {
        console.error(`[stripe-webhook] ${notice.kind} email not sent: ${r.status}`);
        if (r.retryable) throw new Error(`email ${r.status}`);
      }
    },
  };

  try {
    const outcome = await handleStripeEvent(event as unknown as Parameters<typeof handleStripeEvent>[0], deps);
    if (outcome === "no_user") console.error(`[stripe-webhook] ${event.type} ${event.id}: no matching user`);
    if (outcome === "user_mismatch") logSecurityEvent("webhook.user_mismatch", { route: "/api/stripe/webhook", action: event.type, reason: event.id });
    return NextResponse.json({ received: true, outcome });
  } catch (err) {
    // Not recorded as processed, so Stripe retries it. Only the event id,
    // type and a short reason are logged: no payloads, no secrets.
    console.error(`[stripe-webhook] ${event.type} ${event.id} failed:`, err instanceof Error ? err.message.slice(0, 120) : "unknown");
    return NextResponse.json({ error: "Processing failed." }, { status: 500 });
  }
}
