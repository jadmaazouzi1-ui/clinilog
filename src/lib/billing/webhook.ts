// Stripe webhook handling, written against small interfaces so it can be unit
// tested without Stripe or a database. The route supplies the real ones.
import { planForStatus } from "./resolve";

export interface SubLike {
  id: string;
  status: string;
  customer: string | { id: string };
  metadata?: Record<string, string> | null;
  cancel_at_period_end: boolean;
  cancel_at?: number | null;
  trial_end?: number | null; // legal-check: allow (read only, for the trial reminder)
  items: {
    data: {
      price: {
        id: string;
        product?: string | { id: string; metadata?: Record<string, string> | null } | null;
        unit_amount?: number | null;
        currency?: string;
        recurring?: { interval: string } | null;
      };
      current_period_start?: number;
      current_period_end?: number;
    }[];
  };
}

export interface EventLike {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

export interface SubscriptionUpsert {
  user_id: string;
  stripe_customer_id: string;
  stripe_subscription_id: string;
  status: string;
  price_id: string | null;
  plan: "free" | "pro";
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  updated_at: string;
}

export interface WebhookDeps {
  alreadyProcessed(eventId: string): Promise<boolean>;
  markProcessed(eventId: string, type: string): Promise<void>;
  retrieveSubscription(id: string): Promise<SubLike>;
  userIdForCustomer(customerId: string): Promise<string | null>;
  currentRow(userId: string): Promise<{ stripe_subscription_id: string | null; status: string | null; cancel_at_period_end?: boolean | null } | null>;
  upsert(row: SubscriptionUpsert): Promise<void>;
  /** Price ids from env (STRIPE_PRICE_PRO_*). */
  allowedPriceIds(): string[];
  /** Sends a billing email. Throws only when Stripe should retry the event. */
  notify?(notice: BillingNotice, eventId: string): Promise<void>;
}

/** Emails the webhook triggers. See src/lib/billing/emails.ts. */
export type BillingNotice =
  | { kind: "cancelled"; userId: string; subscriptionId: string; endsAt: string }
  | { kind: "renewal"; userId: string; subscriptionId: string; amountCents: number; currency: string; renewsAt: string }
  | { kind: "trial_ending"; userId: string; subscriptionId: string; amountCents: number; currency: string; interval: string; firstChargeAt: string };

export const HANDLED_EVENTS = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
  // Notices: yearly renewal reminder (Stripe sends invoice.upcoming the
  // number of days before renewal set in Dashboard, Billing, Subscriptions)
  // and the trial ending warning, 3 days before a trial ends.
  "invoice.upcoming",
  "customer.subscription.trial_will_end",
]);

const LIVE_STATUSES = new Set(["active", "trialing", "past_due"]);

function idOf(v: unknown): string | null {
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && "id" in v && typeof (v as { id: unknown }).id === "string") return (v as { id: string }).id;
  return null;
}

/** Which subscription an event is about, and the user id when the event carries it. */
export function subscriptionRef(event: EventLike): { subscriptionId: string | null; userId: string | null } {
  const o = event.data.object;
  switch (event.type) {
    case "checkout.session.completed": {
      const meta = (o.metadata as Record<string, string> | null) ?? {};
      return { subscriptionId: idOf(o.subscription), userId: (o.client_reference_id as string | null) ?? meta.user_id ?? null };
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.trial_will_end": {
      const meta = (o.metadata as Record<string, string> | null) ?? {};
      return { subscriptionId: idOf(o.id), userId: meta.user_id ?? null };
    }
    case "invoice.paid":
    case "invoice.payment_failed":
    case "invoice.upcoming": {
      // Newer API versions move the link under parent.subscription_details.
      const parent = o.parent as { subscription_details?: { subscription?: unknown; metadata?: Record<string, string> } } | null;
      const viaParent = idOf(parent?.subscription_details?.subscription);
      return { subscriptionId: viaParent ?? idOf(o.subscription), userId: parent?.subscription_details?.metadata?.user_id ?? null };
    }
    default:
      return { subscriptionId: null, userId: null };
  }
}

/**
 * True when the subscription is for ClinicLog MD Pro: one of its prices is a
 * current Pro price from env, or its product carries metadata
 * cliniclog_key=pro (set by scripts/stripe-setup.ts). The product check keeps
 * subscribers on an older Pro price after a price change.
 */
export function isProSubscription(sub: SubLike, allowedPriceIds: string[]): boolean {
  return sub.items.data.some((item) => {
    if (allowedPriceIds.includes(item.price.id)) return true;
    const product = item.price.product;
    return !!product && typeof product === "object" && product.metadata?.cliniclog_key === "pro";
  });
}

export function toRow(sub: SubLike, userId: string, now = new Date()): SubscriptionUpsert {
  const ends = sub.items.data.map((i) => i.current_period_end ?? 0).filter(Boolean);
  const periodEnd = ends.length ? Math.max(...ends) : null;
  const starts = sub.items.data.map((i) => i.current_period_start ?? 0).filter(Boolean);
  const periodStart = starts.length ? Math.min(...starts) : null;
  return {
    user_id: userId,
    stripe_customer_id: idOf(sub.customer)!,
    stripe_subscription_id: sub.id,
    status: sub.status,
    price_id: sub.items.data[0]?.price.id ?? null,
    plan: planForStatus(sub.status),
    current_period_start: periodStart ? new Date(periodStart * 1000).toISOString() : null,
    current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    cancel_at_period_end: sub.cancel_at_period_end || !!sub.cancel_at,
    updated_at: now.toISOString(),
  };
}

export type WebhookOutcome = "duplicate" | "ignored" | "synced" | "skipped_stale" | "no_user" | "not_pro_product" | "user_mismatch";

function iso(seconds: unknown): string | null {
  return typeof seconds === "number" && seconds > 0 ? new Date(seconds * 1000).toISOString() : null;
}

/**
 * Which billing email, if any, an event should send. Pure, for tests.
 * - cancelled: the subscription just switched to cancel at period end, from
 *   the app, the cancel link or the Stripe portal. The app's cancel route
 *   sends the same email with the same idempotency key, so only one arrives.
 * - renewal: invoice.upcoming for a yearly plan that is still set to renew.
 * - trial_ending: Stripe's trial_will_end, sent 3 days before the trial ends.
 */
export function noticeFor(
  event: EventLike,
  sub: SubLike,
  row: SubscriptionUpsert,
  before: { cancel_at_period_end?: boolean | null } | null,
): BillingNotice | null {
  const price = sub.items.data[0]?.price;
  if (event.type === "customer.subscription.trial_will_end") {
    const firstChargeAt = iso(sub.trial_end); // legal-check: allow (trial reminder)
    if (!firstChargeAt || !price) return null;
    return { kind: "trial_ending", userId: row.user_id, subscriptionId: sub.id, amountCents: price.unit_amount ?? 0, currency: price.currency ?? "usd", interval: price.recurring?.interval ?? "month", firstChargeAt };
  }
  if (event.type === "invoice.upcoming") {
    if (row.cancel_at_period_end || price?.recurring?.interval !== "year" || sub.status !== "active") return null;
    const o = event.data.object;
    const renewsAt = iso(o.next_payment_attempt) ?? iso(o.period_end) ?? row.current_period_end;
    const amount = typeof o.amount_due === "number" ? o.amount_due : price.unit_amount ?? 0;
    if (!renewsAt) return null;
    return { kind: "renewal", userId: row.user_id, subscriptionId: sub.id, amountCents: amount, currency: (o.currency as string | undefined) ?? price.currency ?? "usd", renewsAt };
  }
  if (row.cancel_at_period_end && before && !before.cancel_at_period_end && row.current_period_end && sub.status !== "canceled") {
    return { kind: "cancelled", userId: row.user_id, subscriptionId: sub.id, endsAt: row.current_period_end };
  }
  return null;
}

/**
 * Handles one verified event. Replays of an event id do nothing. Every
 * handled event re-reads the subscription from Stripe and stores its current
 * state, so events arriving out of order still end at the right state. An
 * event about an old, ended subscription never overwrites a newer live one.
 * The event id is recorded only after success, so a failure is retried.
 */
export async function handleStripeEvent(event: EventLike, deps: WebhookDeps): Promise<WebhookOutcome> {
  if (await deps.alreadyProcessed(event.id)) return "duplicate";
  if (!HANDLED_EVENTS.has(event.type)) {
    await deps.markProcessed(event.id, event.type);
    return "ignored";
  }

  const ref = subscriptionRef(event);
  if (!ref.subscriptionId) {
    await deps.markProcessed(event.id, event.type);
    return "ignored";
  }

  const sub = await deps.retrieveSubscription(ref.subscriptionId);
  if (!isProSubscription(sub, deps.allowedPriceIds())) {
    // Some other product on the same Stripe account: never grants Pro.
    await deps.markProcessed(event.id, event.type);
    return "not_pro_product";
  }
  const customerId = idOf(sub.customer);
  const userId = ref.userId ?? sub.metadata?.user_id ?? (customerId ? await deps.userIdForCustomer(customerId) : null);
  if (!userId || !customerId) {
    await deps.markProcessed(event.id, event.type);
    return "no_user";
  }
  // Every source that names a user must agree. The server sets the user on
  // the checkout session, the subscription metadata and the customer row; a
  // disagreement means a mistake or tampering, and never moves Pro to someone.
  const owner = await deps.userIdForCustomer(customerId);
  if ((sub.metadata?.user_id && sub.metadata.user_id !== userId) || (owner && owner !== userId)) {
    await deps.markProcessed(event.id, event.type);
    return "user_mismatch";
  }

  const existing = await deps.currentRow(userId);
  if (
    existing?.stripe_subscription_id &&
    existing.stripe_subscription_id !== sub.id &&
    LIVE_STATUSES.has(existing.status ?? "") &&
    !LIVE_STATUSES.has(sub.status)
  ) {
    await deps.markProcessed(event.id, event.type);
    return "skipped_stale";
  }

  const row = toRow(sub, userId);
  await deps.upsert(row);
  const notice = noticeFor(event, sub, row, existing);
  if (notice && deps.notify) await deps.notify(notice, event.id);
  await deps.markProcessed(event.id, event.type);
  return "synced";
}
