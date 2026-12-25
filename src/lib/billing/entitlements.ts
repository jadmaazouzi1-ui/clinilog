import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { FEATURE_LABELS, type GatedFeature } from "./plans";
import { billingConfigured } from "./stripe";
import { resolveEntitlements, type Entitlements, type SubscriptionRow } from "./resolve";

export type { Entitlements } from "./resolve";

/**
 * The single source of truth for what a user may do. Every paid feature and
 * every AI route calls this on the server; client state is never trusted.
 * Uses the service role when it is configured, and otherwise the caller's own
 * session, which RLS limits to their own rows.
 */
export async function getEntitlements(userId: string): Promise<Entitlements> {
  const db = createAdminClient() ?? (await createClient());
  const [{ data: sub }, { data: profile }] = await Promise.all([
    db
      .from("subscriptions")
      .select("status, plan, current_period_start, current_period_end, cancel_at_period_end, stripe_customer_id, stripe_subscription_id")
      .eq("user_id", userId)
      .maybeSingle(),
    db.from("profiles").select("created_at").eq("id", userId).maybeSingle(),
  ]);
  return resolveEntitlements(
    (sub as SubscriptionRow | null) ?? null,
    (profile?.created_at as string | null) ?? null,
    new Date(),
    billingConfigured()
  );
}

/**
 * For server actions on Pro-only features. Returns an error message for a
 * Free user, or null when the action may go ahead.
 */
export async function requireFeature(userId: string, feature: GatedFeature): Promise<string | null> {
  const ent = await getEntitlements(userId);
  if (ent.features[feature]) return null;
  return `${FEATURE_LABELS[feature]} is part of Pro. What you already saved stays here and in your data download.`;
}
