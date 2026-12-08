"use client";

import Link from "next/link";
import { useState } from "react";
import { useDemo } from "@/components/demo/DemoProvider";
import AddedNote from "@/components/demo/AddedNote";
import { TYPE_LABELS } from "@/components/dashboard/DashboardView";
import { formatDateRange, formatHoursLabel } from "@/lib/format";
import { formatHours, type ExperienceType } from "@/lib/types";

const FILTERS: (ExperienceType | "all")[] = ["all", "clinical_work", "shadowing", "research", "volunteer", "other"];

export default function DemoExperiencesPage() {
  const { experiences } = useDemo();
  const [filter, setFilter] = useState<ExperienceType | "all">("all");
  const shown = filter === "all" ? experiences : experiences.filter((e) => e.type === filter);
  const hours = shown.reduce((s, e) => s + e.hours, 0);

  return (
    <>
      <AddedNote />
      <main className="page">
        <div className="flex items-end justify-between gap-3 flex-wrap" style={{ marginBottom: "var(--sp-3)" }}>
          <div>
            <h1 className="text-2xl">Experiences</h1>
            <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: "var(--sp-h)" }}>
              {formatHoursLabel(hours)} across {shown.length} {shown.length === 1 ? "entry" : "entries"}.
            </p>
          </div>
          <Link href="/demo/new" className="btn btn-primary">Log hours</Link>
        </div>

        <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2" style={{ marginBottom: "var(--sp-3)" }}>
          {FILTERS.map((f) => {
            const count = f === "all" ? experiences.length : experiences.filter((e) => e.type === f).length;
            const active = filter === f;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f)}
                className={active ? "btn btn-sm btn-primary" : "btn btn-sm btn-secondary"}
              >
                {f === "all" ? "All" : TYPE_LABELS[f]} <span className="tnum">({count})</span>
              </button>
            );
          })}
        </div>

        <ul style={{ borderTop: "1px solid var(--border-strong)" }}>
          {shown.map((e) => (
            <li key={e.id} className="grid gap-x-6 gap-y-1 md:grid-cols-[minmax(0,1fr)_auto]" style={{ padding: "var(--sp-2) 0", borderBottom: "1px solid var(--border)" }}>
              <div className="min-w-0">
                <h2 className="text-base">
                  <Link href={`/demo/experiences/${e.id}`} className="hover:underline" style={{ color: "var(--text)" }}>{e.title}</Link>{" "}
                  <span className="badge">Sample</span>
                </h2>
                <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                  {e.organization}<span aria-hidden="true"> · </span>{TYPE_LABELS[e.type]}
                </p>
                <p className="meta" style={{ marginTop: 2 }}>
                  {formatDateRange(e.start_date, e.end_date)}
                  {!e.description && <> · No description yet</>}
                </p>
              </div>
              <p className="text-base font-semibold tnum md:text-right">{formatHours(e.hours)} hrs</p>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
