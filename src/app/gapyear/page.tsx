import { getEntitlements } from "@/lib/billing/entitlements";
import UpgradePanel from "@/components/billing/UpgradePanel";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AppShell from "@/components/AppShell";
import GapYearView from "./GapYearView";
import { GapYearData } from "./actions";

export const metadata = {
  description: "Plan the time between college and medical school.",
};

export default async function GapYearPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");
  const readOnly = !(await getEntitlements(user.id)).features.gapYearPlan;

  const { data } = await supabase.from("gap_year_data").select("*").eq("user_id", user.id).maybeSingle();

  const initial: GapYearData = {
    user_id: user.id,
    target_cycle_year: data?.target_cycle_year ?? null,
    goals: data?.goals ?? [],
    monthly_log: data?.monthly_log ?? {},
    milestones: data?.milestones ?? {},
  };

  return (
    <AppShell userEmail={user.email ?? ""} activePath="/gapyear">
      <main className="page">
        <div className="mb-8">
          <h1 className="text-2xl mb-2">Gap year plan</h1>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Plan, track, and stay accountable through your gap year - all in one place.
          </p>
        </div>
        {readOnly && <UpgradePanel feature="gapYearPlan" hasData={!!data} />}
        <fieldset disabled={readOnly} className="readonly-fieldset">
          <GapYearView initial={initial} />
        </fieldset>
      </main>
    </AppShell>
  );
}
