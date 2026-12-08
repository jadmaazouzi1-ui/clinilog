"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useDemo } from "@/components/demo/DemoProvider";
import DisabledAction, { DEMO_REASONS } from "@/components/demo/DisabledAction";
import { TYPE_LABELS } from "@/components/dashboard/DashboardView";
import { formatDate, formatDateRange, formatHoursLabel } from "@/lib/format";

export default function DemoExperiencePage() {
  const { id } = useParams<{ id: string }>();
  const { experiences } = useDemo();
  const e = experiences.find((x) => x.id === id);

  if (!e) {
    return (
      <main className="page">
        <Link href="/demo/experiences" className="link text-sm">Back to Experiences</Link>
        <h1 className="text-2xl" style={{ marginTop: "var(--sp-15)" }}>This sample entry is not here</h1>
        <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: "var(--sp-1)" }}>
          Entries you add in sample mode disappear when the page is refreshed.
        </p>
      </main>
    );
  }

  return (
    <main className="page">
      <Link href="/demo/experiences" className="link text-sm">Back to Experiences</Link>
      <div className="flex items-start justify-between gap-3 flex-wrap" style={{ margin: "var(--sp-15) 0 var(--sp-3)" }}>
        <div>
          <h1 className="text-2xl">{e.title} <span className="badge">Sample</span></h1>
          <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: "var(--sp-h)" }}>
            {e.organization}<span aria-hidden="true"> · </span>{TYPE_LABELS[e.type]}
          </p>
        </div>
        <div className="flex gap-2">
          <DisabledAction label="Edit" reason={DEMO_REASONS.edit} />
          <DisabledAction label="Delete" reason={DEMO_REASONS.delete} className="btn btn-sm btn-danger" />
          <DisabledAction label="Export PDF" reason={DEMO_REASONS.export} />
        </div>
      </div>

      <dl className="grid grid-cols-2 md:grid-cols-3" style={{ borderTop: "1px solid var(--border-strong)", borderBottom: "1px solid var(--border)", marginBottom: "var(--sp-4)" }}>
        <div style={{ padding: "var(--sp-2) var(--sp-2) var(--sp-2) 0" }}>
          <dt className="stat-label">Hours</dt>
          <dd className="stat-value">{formatHoursLabel(e.hours)}</dd>
        </div>
        <div style={{ padding: "var(--sp-2) var(--sp-2) var(--sp-2) 0" }}>
          <dt className="stat-label">Dates</dt>
          <dd className="text-base">{formatDateRange(e.start_date, e.end_date)}</dd>
        </div>
        <div style={{ padding: "var(--sp-2) var(--sp-2) var(--sp-2) 0" }}>
          <dt className="stat-label">Logged</dt>
          <dd className="text-base">{formatDate(e.created_at)}</dd>
        </div>
      </dl>

      <section style={{ maxWidth: "65ch" }}>
        <h2 className="section-title">Description</h2>
        <p className="text-sm" style={{ color: e.description ? "var(--text)" : "var(--text-muted)" }}>
          {e.description || "No description yet. In a real account, the Application check reminds you to write one while you remember the details."}
        </p>
        {e.reflection && (
          <>
            <h2 className="section-title" style={{ marginTop: "var(--sp-3)" }}>Reflection</h2>
            <p className="text-sm">{e.reflection}</p>
          </>
        )}
      </section>
    </main>
  );
}
