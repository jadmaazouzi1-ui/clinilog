"use client";

import { useMemo } from "react";
import SchoolList from "@/app/schools/SchoolList";
import { useDemo } from "@/components/demo/DemoProvider";
import { MD_SCHOOLS, hasPublishedStats } from "@/lib/schools";
import { DEMO_SCHOOL_PICKS } from "@/lib/demo/fixtures";

export default function DemoSchoolsPage() {
  const { experiences } = useDemo();
  // A sample list drawn from the public school data, never from an account.
  const statuses = useMemo(() => {
    const picks = MD_SCHOOLS.filter((s) => hasPublishedStats(s) && !/wake forest/i.test(s.name));
    const out: Record<string, "Target" | "Applying"> = {};
    picks.slice(0, DEMO_SCHOOL_PICKS.applying).forEach((s) => (out[s.name] = "Applying"));
    picks.slice(DEMO_SCHOOL_PICKS.applying, DEMO_SCHOOL_PICKS.applying + DEMO_SCHOOL_PICKS.target).forEach((s) => (out[s.name] = "Target"));
    return out;
  }, []);
  const clinicalHours = experiences.reduce((s, e) => s + e.hours, 0);

  return (
    <main className="page">
      <h1 className="text-2xl">Schools</h1>
      <p className="text-sm measure" style={{ color: "var(--text-muted)", margin: "var(--sp-h) 0 var(--sp-3)" }}>
        Public school data with a sample list marked Applying and Target. Type a GPA and MCAT to try the filters. They
        stay in this tab.
      </p>
      <SchoolList userEmail="" statuses={statuses} clinicalHours={clinicalHours} userName="Sample Student" canMatch demo />
    </main>
  );
}
