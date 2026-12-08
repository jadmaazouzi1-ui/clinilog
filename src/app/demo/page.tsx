"use client";

import DashboardView from "@/components/dashboard/DashboardView";
import DemoAiExamples from "@/components/demo/DemoAiExamples";
import AddedNote from "@/components/demo/AddedNote";
import { useDemo } from "@/components/demo/DemoProvider";
import { DEMO_ROUTES } from "@/lib/dashboard/data";

export default function DemoOverviewPage() {
  const { dashboard } = useDemo();
  return (
    <>
      <AddedNote />
      <DashboardView data={dashboard} mode="demo" routes={DEMO_ROUTES} />
      <div className="page" style={{ paddingTop: 0 }}>
        <DemoAiExamples />
      </div>
    </>
  );
}
