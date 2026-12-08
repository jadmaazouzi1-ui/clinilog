import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { deleteExperience } from "./actions";
import AppShell from "@/components/AppShell";
import OnboardingModal from "./OnboardingModal";
import TourOffer from "@/components/tour/TourOffer";
import DashboardView from "@/components/dashboard/DashboardView";
import { loadLiveDashboard } from "@/lib/dashboard/live";
import { LIVE_ROUTES } from "@/lib/dashboard/data";
import { claimPendingReferral } from "@/lib/referral";

export const metadata = {
  description: "Your logged hours, entries and progress toward common AMCAS benchmarks.",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error: pageError } = await searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  // A referral can only be recorded once the referred account has a session.
  await claimPendingReferral(user.id);

  const { data, onboardingComplete } = await loadLiveDashboard(supabase, user.id);
  const showOnboarding = !onboardingComplete;

  return (
    <AppShell userEmail={user.email ?? ""} activePath="/dashboard">
      {showOnboarding && <OnboardingModal />}
      <DashboardView
        data={data}
        mode="live"
        routes={LIVE_ROUTES}
        deleteAction={(id) => deleteExperience.bind(null, id)}
        pageError={pageError}
        aboveStats={!showOnboarding ? <TourOffer onboardingComplete={onboardingComplete} /> : null}
      />
    </AppShell>
  );
}
