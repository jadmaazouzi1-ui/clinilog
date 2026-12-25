// Pure plan logic, kept free of server imports so it can be unit tested.
import { EARLY_ACCESS, PAST_DUE_GRACE_DAYS, PLANS, type GatedFeature, type PlanConfig, type PlanId } from "./plans";

export interface SubscriptionRow {
  status: string | null;
  plan: string | null;
  current_period_start?: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean | null;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
}

export type PlanSource = "subscription" | "grace" | "early_access" | "billing_off" | "none";

export interface Entitlements {
  plan: PlanId;
  source: PlanSource;
  config: PlanConfig;
  features: Record<GatedFeature, boolean>;
  ai: PlanConfig["ai"];
  /** Set while a past_due subscription is still treated as Pro. */
  graceEndsAt: string | null;
  /** Set for early-access accounts without a paid subscription. */
  earlyAccessUntil: string | null;
  subscription: SubscriptionRow | null;
}

const DAY = 86_400_000;

/**
 * Plan rules:
 * - active and trialing are Pro.
 * - past_due stays Pro for PAST_DUE_GRACE_DAYS after the failed renewal,
 *   which is the start of the current period. Stripe moves the period
 *   forward when it bills the renewal, so by the time a payment fails the
 *   period end is a whole interval away and cannot be used here.
 * - anything else is Free, unless the account is early access and the
 *   early-access window is still open.
 * - while billing is not configured (no valid Stripe key), nobody can pay,
 *   so paid features stay open to everyone ("billing_off").
 * Data is never touched here: this only decides which features are on.
 */
export function resolveEntitlements(
  sub: SubscriptionRow | null,
  accountCreatedAt: string | null,
  now = new Date(),
  billingEnabled = true
): Entitlements {
  let plan: PlanId = "free";
  let source: PlanSource = "none";
  let graceEndsAt: string | null = null;
  let earlyAccessUntil: string | null = null;

  const status = sub?.status ?? null;
  if (status === "active" || status === "trialing") {
    plan = "pro";
    source = "subscription";
  } else if (status === "past_due" && (sub?.current_period_start || sub?.current_period_end)) {
    // Rows synced before current_period_start existed fall back to the period end.
    const from = sub.current_period_start ?? sub.current_period_end!;
    const ends = new Date(new Date(from).getTime() + PAST_DUE_GRACE_DAYS * DAY);
    if (now < ends) {
      plan = "pro";
      source = "grace";
      graceEndsAt = ends.toISOString();
    }
  }

  if (plan === "free" && accountCreatedAt) {
    const created = new Date(accountCreatedAt);
    const until = new Date(EARLY_ACCESS.proUntil);
    if (created < new Date(EARLY_ACCESS.signedUpBefore) && now < until) {
      plan = "pro";
      source = "early_access";
      earlyAccessUntil = until.toISOString();
    }
  }

  if (plan === "free" && !billingEnabled) {
    plan = "pro";
    source = "billing_off";
  }

  const config = PLANS[plan];
  return { plan, source, config, features: config.features, ai: config.ai, graceEndsAt, earlyAccessUntil, subscription: sub };
}

/** Maps a Stripe subscription status to the stored plan column. */
export function planForStatus(status: string): PlanId {
  return status === "active" || status === "trialing" || status === "past_due" ? "pro" : "free";
}
