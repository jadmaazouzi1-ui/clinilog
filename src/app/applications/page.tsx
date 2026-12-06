import { getEntitlements } from "@/lib/billing/entitlements";
import UpgradePanel from "@/components/billing/UpgradePanel";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AppShell from "@/components/AppShell";
import ApplicationsView from "./ApplicationsView";
import { SchoolApplication } from "@/lib/appTypes";

export const metadata = {
  description: "Secondary essays, deadlines and the running cost of every school you are applying to.",
};


export default async function ApplicationsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");
  const readOnly = !(await getEntitlements(user.id)).features.applications;

  const { data } = await supabase
    .from("school_applications")
    .select("*")
    .order("school_name", { ascending: true });

  const apps: SchoolApplication[] = (data ?? []) as SchoolApplication[];

  return (
    <AppShell userEmail={user.email ?? ""} activePath="/applications">
      <main className="page">
        <h1 className="text-2xl">
          Applications
        </h1>
        <p className="text-sm" style={{ color: "var(--text-muted)", marginBottom: "var(--sp-3)" }}>
          Secondary essays and running cost for every school you have marked Applying.
        </p>

        {readOnly && <UpgradePanel feature="applications" hasData={apps.some((a) => a.status === "Applying")} />}
        <ApplicationsView apps={apps} readOnly={readOnly} />
      </main>
    </AppShell>
  );
}
