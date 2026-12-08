import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

let marked = false;

/**
 * Turns on the database Pro checks (migration 20261208150000). Until this
 * runs, the database lets everyone write Pro tables, matching the app's
 * "billing_off" rule. Called once billing is configured: when a checkout
 * starts and when a verified webhook arrives. Idempotent and cheap after the
 * first success in each server instance. Failures are logged and ignored, so
 * billing never breaks because of it.
 */
export async function markBillingEnforced(admin: SupabaseClient): Promise<void> {
  if (marked) return;
  const { error } = await admin.rpc("mark_billing_enforced");
  if (error) {
    console.error(`[billing] mark_billing_enforced failed: ${error.code ?? "unknown"}`);
    return;
  }
  marked = true;
}
