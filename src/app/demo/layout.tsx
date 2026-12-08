import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { checkAuthRateLimit, clientIpFrom } from "@/lib/rateLimit";
import { buildDemoExperiences, buildDemoProfile } from "@/lib/demo/fixtures";
import DemoProvider from "@/components/demo/DemoProvider";
import DemoShell from "@/components/demo/DemoShell";
import PublicPage from "@/components/PublicPage";

// Built per request so the sample dates stay current. No user tables are
// read: the only database call is the per-IP request counter below.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  description: "A sample ClinicLog MD dashboard with invented data for a fictional pre-med student: hours, common benchmarks and the path view. No account needed.",
  alternates: { canonical: "/demo" },
};

const DEMO_IP_MAX = 300;
const DEMO_IP_WINDOW = 3600;

export default async function DemoLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const limit = await checkAuthRateLimit(supabase, `ip:${clientIpFrom(await headers())}`, "demo_ip", DEMO_IP_MAX, DEMO_IP_WINDOW);
  if (!limit.allowed) {
    return (
      <PublicPage>
        <h1 className="text-2xl">Too many requests</h1>
        <p style={{ color: "var(--text-muted)", marginTop: "var(--sp-2)" }}>
          This network has opened the sample many times in the last hour. Please try again later, or{" "}
          <Link href="/auth/signup" className="link">create an account</Link>.
        </p>
      </PublicPage>
    );
  }

  const now = new Date();
  return (
    <DemoProvider initialExperiences={buildDemoExperiences(now)} profile={buildDemoProfile(now)}>
      <DemoShell>{children}</DemoShell>
    </DemoProvider>
  );
}
