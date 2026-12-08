import Link from "next/link";
import type { ExperienceType } from "@/lib/types";
import { formatHours } from "@/lib/types";
import type { DashboardData, DashboardRoutes } from "@/lib/dashboard/data";
import ExportAllButton from "@/app/dashboard/ExportAllButton";
import HoursBreakdown from "@/app/dashboard/HoursBreakdown";
import AMCASTracker from "@/app/dashboard/AMCASTracker";
import PathVisualization from "@/app/dashboard/PathVisualization";
import ExperienceInsights from "@/components/ExperienceInsights";
import DashboardSignals from "@/components/DashboardSignals";
import ApplicationCheck from "@/components/checks/ApplicationCheck";
import DisabledAction, { DEMO_REASONS } from "@/components/demo/DisabledAction";
import SampleTag from "@/components/demo/SampleTag";
import { formatDate, formatDateRange, formatHoursLabel } from "@/lib/format";
import { Notice } from "@/components/ui";

export const TYPE_LABELS: Record<ExperienceType, string> = {
  shadowing: "Shadowing",
  volunteer: "Volunteering",
  clinical_work: "Clinical Work",
  research: "Research",
  other: "Other",
};

const CATEGORY_COUNT = 5;

/**
 * The Overview, for either data source (see src/lib/dashboard/data.ts).
 * "live" is the signed-in Overview, unchanged. "demo" is sample mode: the
 * same components, with saving, exporting and deleting replaced by disabled
 * controls that say why, and a Sample tag on each card. No server-only
 * imports, so sample mode can render it from client state.
 */
export default function DashboardView({
  data,
  mode,
  routes,
  deleteAction,
  pageError,
  aboveStats,
}: {
  data: DashboardData;
  mode: "live" | "demo";
  routes: DashboardRoutes;
  /** Live only: the bound server action that deletes one entry. */
  deleteAction?: (id: string) => (formData: FormData) => void | Promise<void>;
  pageError?: string;
  /** Live only: the tour offer, placed where it always was. */
  aboveStats?: React.ReactNode;
}) {
  const demo = mode === "demo";
  const experienceList = data.experiences;
  const showArchetypeBanner = experienceList.length >= 3;
  const archetypeReady = !!data.archetypeId;

  const totalHours = experienceList.reduce((sum, e) => sum + e.hours, 0);
  const totalOrgs = new Set(experienceList.map((e) => e.organization)).size;
  const categoriesCovered = new Set(experienceList.map((e) => e.type)).size;

  const lastEntry = experienceList.reduce<string | null>(
    (latest, e) => (!latest || e.created_at > latest ? e.created_at : latest),
    null,
  );

  const keyNumbers: { label: string; value: string; unit?: string }[] = [
    { label: "Total hours", value: formatHours(totalHours) },
    { label: "Entries", value: String(experienceList.length) },
    { label: "Organizations", value: String(totalOrgs) },
    { label: "Categories", value: String(categoriesCovered), unit: `of ${CATEGORY_COUNT}` },
  ];

  const card = (child: React.ReactNode) =>
    demo ? (
      <div className="demo-card">
        <SampleTag />
        {child}
      </div>
    ) : (
      child
    );

  return (
    <main className="page">
      {pageError && (
        <div style={{ marginBottom: "var(--sp-3)" }}>
          <Notice tone="danger">{decodeURIComponent(pageError)}</Notice>
        </div>
      )}

      <header
        className="flex flex-col md:flex-row md:items-end md:justify-between gap-4"
        style={{ marginBottom: "var(--sp-4)" }}
      >
        <div>
          <h1 className="text-2xl">Overview</h1>
          <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: "var(--sp-h)" }}>
            {experienceList.length === 0
              ? "Nothing logged yet. Your first entry starts the totals below."
              : `${formatHoursLabel(totalHours)} across ${experienceList.length} ${experienceList.length === 1 ? "entry" : "entries"}.${lastEntry ? ` Last added ${formatDate(lastEntry)}.` : ""}`}
          </p>
        </div>

        {experienceList.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <span data-tour="export-all" className="inline-flex">
              {demo ? (
                <DisabledAction label="Export all" reason={DEMO_REASONS.export} className="btn btn-secondary" />
              ) : (
                <ExportAllButton experiences={experienceList} />
              )}
            </span>
            <Link href={routes.newEntry} className="btn btn-primary" data-tour="log-new">
              Log hours
            </Link>
          </div>
        )}
      </header>

      {aboveStats}

      <DashboardSignals
        experiences={experienceList}
        amcasTarget={data.amcasTarget}
        archetype={data.archetypeId}
        gapThreshold={data.gapThreshold}
        bannerHidden={data.bannerHidden}
        offerReminders={data.offerReminders}
      />

      {/* The four numbers people check first, as one ruled line rather
          than four boxes. */}
      <dl
        className="grid grid-cols-2 md:grid-cols-4"
        style={{ borderTop: "1px solid var(--border-strong)", borderBottom: "1px solid var(--border)", marginBottom: "var(--sp-4)" }}
        data-tour="key-stats"
      >
        {keyNumbers.map((stat) => (
          <div key={stat.label} style={{ padding: "var(--sp-2) var(--sp-2) var(--sp-2) 0" }}>
            <dt className="stat-label">{stat.label}</dt>
            <dd className="stat-value">
              {stat.value}
              {stat.unit && <span className="stat-unit">{stat.unit}</span>}
            </dd>
          </div>
        ))}
      </dl>

      <div data-tour="path" style={{ marginBottom: "var(--sp-4)" }}>
        {card(<PathVisualization experiences={experienceList} />)}
      </div>

      {/* Benchmarks on the wide side, the category split beside them. */}
      <div className="grid grid-cols-1 lg:grid-cols-12" style={{ gap: "var(--sp-3)", marginBottom: "var(--sp-4)" }}>
        <div className="lg:col-span-7" data-tour="amcas-tracker">
          {card(<AMCASTracker experiences={experienceList} />)}
        </div>
        <div className="lg:col-span-5" data-tour="hours-breakdown">
          {card(<HoursBreakdown experiences={experienceList} />)}
        </div>
      </div>

      <div data-tour="insights">
        {card(
          <ExperienceInsights experiences={experienceList} gradYear={data.graduationYear} hideTopics={data.panelTopics} />,
        )}
      </div>

      {card(<ApplicationCheck findings={data.findings} readOnly={demo} />)}

      {showArchetypeBanner && (
        <p className="text-sm" style={{ margin: "var(--sp-3) 0 0", color: "var(--text-muted)" }}>
          {demo
            ? "The sample student has an archetype read. "
            : archetypeReady
              ? "Your archetype read is saved. "
              : "You have enough entries for an archetype read. "}
          <Link href={routes.archetype} className="link">
            {demo ? "See the example output" : archetypeReady ? "Open your archetype" : "Read your archetype"}
          </Link>
        </p>
      )}

      <hr className="rule" />

      {experienceList.length === 0 ? (
        <div className="empty">
          <p className="empty-title">No entries yet</p>
          <p className="empty-body">
            Add one experience you already have hours for: a shift, a shadowing day, a lab
            semester. Dates, hours and the organization are enough to start. You can write the
            description later.
          </p>
          <Link href={routes.newEntry} className="btn btn-primary" data-tour="log-new">
            Log hours
          </Link>
        </div>
      ) : (
        <section aria-labelledby="recent-experiences">
          <div className="flex items-baseline justify-between gap-3" style={{ marginBottom: "var(--sp-15)" }}>
            <h2 className="section-title" id="recent-experiences" style={{ margin: 0 }}>
              Entries
            </h2>
            <p className="meta">Newest first</p>
          </div>
          <ul data-tour="recent" style={{ borderTop: "1px solid var(--border-strong)" }}>
            {experienceList.map((experience, index) => (
              <li
                key={experience.id}
                className="grid gap-x-6 gap-y-1 md:grid-cols-[minmax(0,1fr)_auto_auto]"
                style={{ padding: "var(--sp-2) 0", borderBottom: "1px solid var(--border)" }}
              >
                <div className="min-w-0">
                  <h3 className="text-base">
                    <Link href={routes.entry(experience.id)} className="hover:underline" style={{ color: "var(--text)" }}>
                      {experience.title}
                    </Link>
                  </h3>
                  <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                    {experience.organization}
                    <span aria-hidden="true"> · </span>
                    {TYPE_LABELS[experience.type as ExperienceType]}
                  </p>
                  <p className="meta" style={{ marginTop: 2 }}>
                    {formatDateRange(experience.start_date, experience.end_date)}
                  </p>
                </div>

                <p className="text-base font-semibold tnum md:text-right" style={{ minWidth: "6ch" }}>
                  {formatHoursLabel(experience.hours)}
                </p>

                <div className="flex items-start gap-1" data-tour={index === 0 ? "entry-actions" : undefined}>
                  {demo || !deleteAction ? (
                    <>
                      <DisabledAction label="Edit" reason={DEMO_REASONS.edit} ariaLabel={`Edit ${experience.title}`} />
                      <DisabledAction label="Delete" reason={DEMO_REASONS.delete} ariaLabel={`Delete ${experience.title}`} className="btn btn-sm btn-danger" />
                    </>
                  ) : (
                    <>
                      <Link
                        href={routes.edit(experience.id)}
                        className="btn btn-sm btn-secondary"
                        aria-label={`Edit ${experience.title}`}
                      >
                        Edit
                      </Link>
                      <form action={deleteAction(experience.id)}>
                        <button type="submit" className="btn btn-sm btn-danger" aria-label={`Delete ${experience.title}`}>
                          Delete
                        </button>
                      </form>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
