"use client";

import AMCASTracker from "@/app/dashboard/AMCASTracker";
import HoursBreakdown from "@/app/dashboard/HoursBreakdown";
import ExperienceInsights from "@/components/ExperienceInsights";
import ApplicationCheck from "@/components/checks/ApplicationCheck";
import SampleTag from "@/components/demo/SampleTag";
import { useDemo } from "@/components/demo/DemoProvider";

export default function DemoTrackerPage() {
  const { dashboard } = useDemo();
  const card = (child: React.ReactNode) => (
    <div className="demo-card">
      <SampleTag />
      {child}
    </div>
  );
  return (
    <main className="page">
      <h1 className="text-2xl">Hours tracker</h1>
      <p className="text-sm measure" style={{ color: "var(--text-muted)", margin: "var(--sp-h) 0 var(--sp-4)" }}>
        Totals by AMCAS category against common benchmarks many applicants use. No school requires them.
      </p>
      <div className="grid grid-cols-1 lg:grid-cols-12" style={{ gap: "var(--sp-3)", marginBottom: "var(--sp-4)" }}>
        <div className="lg:col-span-7">{card(<AMCASTracker experiences={dashboard.experiences} />)}</div>
        <div className="lg:col-span-5">{card(<HoursBreakdown experiences={dashboard.experiences} />)}</div>
      </div>
      <div style={{ display: "grid", gap: "var(--sp-4)" }}>
        {card(<ExperienceInsights experiences={dashboard.experiences} gradYear={dashboard.graduationYear} hideTopics={dashboard.panelTopics} />)}
        {card(<ApplicationCheck findings={dashboard.findings} readOnly />)}
      </div>
    </main>
  );
}
