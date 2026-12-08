// The data the Overview renders, from either source:
//   - live: loadLiveDashboard() in ./live.ts, the signed-in user's rows under RLS
//   - demo: demoDashboardData() below, from src/lib/demo/fixtures.ts
// The UI (src/components/dashboard/DashboardView.tsx) only ever sees this
// shape, so the real Overview and sample mode share one set of components.

import type { Experience } from "../types";
import { computeFindings, toCheckEntries, visibleFindings, type Finding } from "../checks";

export interface DashboardData {
  experiences: Experience[];
  graduationYear: number | null;
  amcasTarget: string | null;
  archetypeId: string | null;
  /** Already filtered for dismissals and capped, newest rules first. */
  findings: Finding[];
  /** Topics the Application check covers, so Insights does not repeat them. */
  panelTopics: string[];
  gapThreshold: number;
  bannerHidden: boolean;
  offerReminders: boolean;
}

export interface DashboardRoutes {
  newEntry: string;
  entry: (id: string) => string;
  edit: (id: string) => string;
  archetype: string;
}

export const LIVE_ROUTES: DashboardRoutes = {
  newEntry: "/dashboard/new",
  entry: (id) => `/dashboard/${id}`,
  edit: (id) => `/dashboard/${id}/edit`,
  archetype: "/archetype",
};

export const DEMO_ROUTES: DashboardRoutes = {
  newEntry: "/demo/new",
  entry: (id) => `/demo/experiences/${id}`,
  edit: (id) => `/demo/experiences/${id}`,
  archetype: "/demo#examples",
};

/** Point check links at sample pages instead of the signed-in app. */
export function demoFindingHref(href: string | undefined): string | undefined {
  if (!href) return href;
  if (href === "/dashboard/new") return DEMO_ROUTES.newEntry;
  const edit = /^\/dashboard\/([^/]+)\/edit$/.exec(href);
  if (edit) return DEMO_ROUTES.entry(edit[1]);
  if (href.startsWith("/dashboard#")) return "/demo/experiences";
  return "/demo";
}

export function demoDashboardData(
  experiences: Experience[],
  profile: { graduationYear: number; amcasTarget: string; archetypeId: string },
  now: Date = new Date(),
): DashboardData {
  const all = computeFindings({
    entries: toCheckEntries(experiences),
    graduationYear: profile.graduationYear,
    targetDate: profile.amcasTarget,
    breaks: [],
    now,
  });
  const findings = visibleFindings(all, [], now).map((f) => ({ ...f, href: demoFindingHref(f.href) }));
  return {
    experiences,
    graduationYear: profile.graduationYear,
    amcasTarget: profile.amcasTarget,
    archetypeId: profile.archetypeId,
    findings,
    panelTopics: findings.map((f) => f.topic).filter((t): t is string => !!t),
    gapThreshold: 14,
    bannerHidden: true,
    offerReminders: false,
  };
}
