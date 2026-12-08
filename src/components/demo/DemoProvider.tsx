"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { Experience } from "@/lib/types";
import type { DemoProfile } from "@/lib/demo/fixtures";
import { demoDashboardData, type DashboardData } from "@/lib/dashboard/data";

interface DemoState {
  experiences: Experience[];
  profile: DemoProfile;
  dashboard: DashboardData;
  /** Adds an entry to this tab only. Nothing is sent anywhere. */
  addExperience: (e: Experience) => void;
  /** True once the visitor has added at least one entry. */
  added: boolean;
}

const DemoContext = createContext<DemoState | null>(null);

/**
 * Sample mode's data source. Starts from the fixtures the server built for
 * this request; entries the visitor adds live in React state and are gone on
 * refresh. Lives in the /demo layout, so it survives moving between sample
 * pages. It never calls fetch, Supabase or any API route.
 */
export default function DemoProvider({
  initialExperiences,
  profile,
  children,
}: {
  initialExperiences: Experience[];
  profile: DemoProfile;
  children: React.ReactNode;
}) {
  const [experiences, setExperiences] = useState(initialExperiences);
  const [added, setAdded] = useState(false);

  const addExperience = useCallback((e: Experience) => {
    setExperiences((list) => [e, ...list].sort((a, b) => b.start_date.localeCompare(a.start_date)));
    setAdded(true);
  }, []);

  const value = useMemo<DemoState>(
    () => ({ experiences, profile, dashboard: demoDashboardData(experiences, profile), addExperience, added }),
    [experiences, profile, addExperience, added],
  );

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo(): DemoState {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error("useDemo must be used inside DemoProvider");
  return ctx;
}
