"use client";

import PathVisualization from "@/app/dashboard/PathVisualization";
import SampleTag from "@/components/demo/SampleTag";
import { useDemo } from "@/components/demo/DemoProvider";

export default function DemoPathPage() {
  const { experiences } = useDemo();
  return (
    <main className="page">
      <h1 className="text-2xl">Your path</h1>
      <p className="text-sm measure" style={{ color: "var(--text-muted)", margin: "var(--sp-h) 0 var(--sp-4)" }}>
        Each branch is a category and each leaf an entry, sized by hours. Select a branch to see its entries.
      </p>
      <div className="demo-card">
        <SampleTag />
        <PathVisualization experiences={experiences} />
      </div>
    </main>
  );
}
