import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Experience } from "../types";
import { loadChecks } from "../checks/server";
import { isDismissed } from "../checks";
import type { DashboardData } from "./data";

/**
 * The signed-in user's Overview data, read under their own session (RLS).
 * The same queries the Overview page made before the data layer existed.
 */
export async function loadLiveDashboard(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ data: DashboardData; onboardingComplete: boolean }> {
  const { data: experiences } = await supabase
    .from("experiences")
    .select("*")
    .order("start_date", { ascending: false });
  const experienceList: Experience[] = experiences ?? [];

  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_complete, archetype_id, graduation_year, amcas_target_date")
    .eq("id", userId)
    .single();

  const checks = await loadChecks(supabase, userId, experienceList, profile ?? null);
  const now = new Date();

  return {
    onboardingComplete: !!profile?.onboarding_complete,
    data: {
      experiences: experienceList,
      graduationYear: profile?.graduation_year ?? null,
      amcasTarget: profile?.amcas_target_date ?? null,
      archetypeId: profile?.archetype_id ?? null,
      findings: checks.visible,
      panelTopics: checks.visible.map((f) => f.topic).filter((t): t is string => !!t),
      gapThreshold: checks.prefs?.gap_days ?? 14,
      bannerHidden: isDismissed("banner:gap", checks.dismissals, now),
      offerReminders: !checks.prefs?.reminders_enabled && !isDismissed("offer:reminders", checks.dismissals, now),
    },
  };
}
