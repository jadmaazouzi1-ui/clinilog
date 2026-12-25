import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getEntitlements } from "@/lib/billing/entitlements";
import { readAiUsage } from "@/lib/billing/aiQuota";
import { billingConfigured } from "@/lib/billing/stripe";
import { AI_FEATURE_LABELS, PLANS, type AiFeature } from "@/lib/billing/plans";
import { ManageBillingButton } from "@/components/billing/BillingButtons";
import TestModeNote from "@/components/billing/TestModeNote";
import CancelSubscription from "@/components/billing/CancelSubscription";

function date(iso: string | null | undefined) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** Plan, renewal or end date, Manage billing, and this month's AI usage. */
export default async function BillingSection({ supabase, userId, justUpgraded }: { supabase: SupabaseClient; userId: string; justUpgraded: boolean }) {
  const ent = await getEntitlements(userId);
  const usage = await readAiUsage(supabase, userId, ent.ai.perMonth, ent.plan);
  const { data: perFeature } = await supabase
    .from("ai_usage")
    .select("advisor_count, archetype_count, outline_count, mock_interview_count")
    .eq("user_id", userId)
    .eq("period_start", new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString().slice(0, 10))
    .maybeSingle();

  const sub = ent.subscription;
  const ready = billingConfigured();
  const pct = Math.min(100, Math.round((usage.used / Math.max(1, usage.limit)) * 100));

  let status: React.ReactNode;
  if (ent.source === "subscription") {
    status = sub?.cancel_at_period_end
      ? <>Pro, cancelled. Pro stays on until {date(sub.current_period_end)}, then your account moves to Free. Nothing is deleted.</>
      : <>Pro. Renews on {date(sub?.current_period_end)}.</>;
  } else if (ent.source === "grace") {
    status = <>Pro, but the last payment did not go through. Update your card in Manage billing before {date(ent.graceEndsAt)} to keep Pro.</>;
  } else if (ent.source === "early_access") {
    status = <>Pro through early access, until {date(ent.earlyAccessUntil)}. Thank you for being one of the first.</>;
  } else if (ent.source === "billing_off") {
    status = <>Every feature is on while paid plans are being set up.</>;
  } else {
    status = <>Free. Logging hours, totals and the AMCAS tracker are always included.</>;
  }

  return (
    <div id="billing">
      <TestModeNote />
      {justUpgraded && (
        <div className="notice notice-success" role="status" style={{ marginBottom: "var(--sp-2)" }}>
          <p className="notice-title">Thank you</p>
          <p>Your payment went through. Pro turns on as soon as Stripe confirms it, usually within a minute.</p>
        </div>
      )}
      <p className="text-sm" style={{ marginBottom: "var(--sp-2)" }}>
        <strong>Plan:</strong> {status}
      </p>

      <div style={{ marginBottom: "var(--sp-2)" }}>
        <p className="text-sm">
          <span className="tnum">{usage.used}</span> of <span className="tnum">{usage.limit}</span> AI generations used this
          month. They reset on {date(usage.resetsAt)}.
        </p>
        <div className="usage-bar" role="progressbar" aria-label="AI generations used this month" aria-valuemin={0} aria-valuemax={usage.limit} aria-valuenow={usage.used}>
          <span style={{ width: `${pct}%` }} />
        </div>
        {perFeature && (
          <p className="text-xs" style={{ color: "var(--text-muted)", marginTop: "var(--sp-1)" }}>
            {(Object.keys(AI_FEATURE_LABELS) as AiFeature[])
              .map((f) => `${AI_FEATURE_LABELS[f]} ${(perFeature as Record<string, number>)[`${f}_count`] ?? 0}`)
              .join(", ")}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-start gap-2">
        {sub?.stripe_customer_id && ready ? <ManageBillingButton /> : null}
        {ent.source === "subscription" && sub?.stripe_subscription_id && !sub.cancel_at_period_end && ready ? (
          <CancelSubscription endsOn={date(sub.current_period_end)} />
        ) : null}
        {ent.plan === "free" || ent.source === "early_access" ? (
          <Link href="/pricing" className="btn btn-primary">
            {ent.plan === "free" ? "See Pro" : "See plans"}
          </Link>
        ) : null}
      </div>
      {sub?.stripe_customer_id && ready ? (
        <p className="text-xs" style={{ color: "var(--text-muted)", marginTop: "var(--sp-1)" }}>
          Cancel subscription works right here: one confirmation, and Pro stays on until the end of the period you paid for.
          Manage billing opens Stripe, where you can also cancel, switch plans, update your card and download invoices.
        </p>
      ) : null}
      <p className="text-xs" style={{ color: "var(--text-muted)", marginTop: "var(--sp-1)" }}>
        Free includes {PLANS.free.ai.perMonth} AI generations a month; Pro includes {PLANS.pro.ai.perMonth}.
      </p>
    </div>
  );
}
