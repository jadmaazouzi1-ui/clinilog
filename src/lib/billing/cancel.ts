import "server-only";
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_URL } from "@/lib/site";
import { sendEmail } from "@/lib/email/resend";
import { mailingAddress } from "@/lib/digest/server";
import { buildCancelConfirmation } from "./emails";
import { signCancel, verifyCancel } from "./cancelToken";

function secret(): string | null {
  return process.env.UNSUBSCRIBE_SECRET || process.env.CRON_SECRET || null;
}

export function cancelUrl(userId: string): string {
  const s = secret();
  // Without a secret the link falls back to the Billing page, where Cancel is one click.
  if (!s) return `${SITE_URL}/profile#billing`;
  return `${SITE_URL}/api/billing/cancel-link?u=${encodeURIComponent(userId)}&t=${encodeURIComponent(signCancel(s, userId))}`;
}

export function verifyCancelLink(userId: string, token: string): boolean {
  return verifyCancel(secret(), userId, token);
}

export const BILLING_URL = `${SITE_URL}/profile#billing`;

/** The latest period end across the subscription's items, as ISO. */
export function periodEndOf(sub: Stripe.Subscription): string | null {
  const ends = sub.items.data.map((i) => i.current_period_end ?? 0).filter(Boolean);
  return ends.length ? new Date(Math.max(...ends) * 1000).toISOString() : null;
}

/** Idempotency key shared by the cancel route and the webhook, so one cancellation sends one email. */
export function cancelEmailKey(subscriptionId: string, endsAt: string | null): string {
  return `cancel-${subscriptionId}-${endsAt ?? "none"}`;
}

export async function sendCancelConfirmation(to: string, subscriptionId: string, endsAt: string | null): Promise<void> {
  if (!endsAt) return;
  const email = buildCancelConfirmation({ endsAt, billingUrl: BILLING_URL, mailingAddress: mailingAddress() });
  const r = await sendEmail({ to, ...email, idempotencyKey: cancelEmailKey(subscriptionId, endsAt) });
  if (!r.ok) console.error(`[billing] cancel confirmation not sent: ${r.status}`);
}

/**
 * Cancels Pro at the end of the paid period (cancel_at_period_end: true),
 * mirrors that on the subscription row when the service role is available
 * (the webhook does the same), and emails a confirmation. Returns the date
 * Pro stays on until.
 */
export async function cancelAtPeriodEnd(opts: {
  stripe: Stripe;
  admin: SupabaseClient | null;
  userId: string;
  email: string | null;
  subscriptionId: string;
}): Promise<{ endsAt: string | null }> {
  const sub = await opts.stripe.subscriptions.update(opts.subscriptionId, { cancel_at_period_end: true });
  const endsAt = periodEndOf(sub);
  if (opts.admin) {
    const { error } = await opts.admin
      .from("subscriptions")
      .update({ cancel_at_period_end: true, current_period_end: endsAt, updated_at: new Date().toISOString() })
      .eq("user_id", opts.userId);
    if (error) console.error(`[billing] cancel row update failed: ${error.code}`);
  }
  if (opts.email) await sendCancelConfirmation(opts.email, sub.id, endsAt);
  return { endsAt };
}
