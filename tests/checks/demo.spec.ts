import { test, expect } from "@playwright/test";
import { buildDemoExperiences, buildDemoProfile, DEMO_TOTALS, DEMO_AI } from "../../src/lib/demo/fixtures";
import { demoDashboardData, demoFindingHref } from "../../src/lib/dashboard/data";

const NOW = new Date("2026-12-07T15:00:00Z");

test("fixtures match the documented totals and cover all five categories", () => {
  const list = buildDemoExperiences(NOW);
  expect(list).toHaveLength(DEMO_TOTALS.entries);
  expect(list.reduce((s, e) => s + e.hours, 0)).toBe(DEMO_TOTALS.hours);
  const by = (t: string) => list.filter((e) => e.type === t).reduce((s, e) => s + e.hours, 0);
  expect([by("clinical_work"), by("shadowing"), by("research"), by("volunteer"), by("other")]).toEqual([184, 32, 120, 67, 28]);
  expect(new Set(list.map((e) => e.id)).size).toBe(list.length);
});

test("dates span about 18 months, none in the future, ends after starts", () => {
  const list = buildDemoExperiences(NOW);
  const today = NOW.toISOString().slice(0, 10);
  const starts = list.map((e) => e.start_date).sort();
  const spanDays = (Date.parse(today) - Date.parse(starts[0])) / 86_400_000;
  expect(spanDays).toBeGreaterThan(500);
  expect(spanDays).toBeLessThan(600);
  for (const e of list) {
    expect(e.start_date <= today).toBe(true);
    if (e.end_date) expect(e.end_date >= e.start_date).toBe(true);
    expect(e.created_at <= NOW.toISOString()).toBe(true);
  }
});

test("sample data has no real names, school names or private details", () => {
  const text = JSON.stringify([buildDemoExperiences(NOW), DEMO_AI]);
  expect(text).not.toMatch(/wake forest|wfu|deacon|@/i);
});

test("demo dashboard shows the shadowing gap and keeps links inside /demo", () => {
  const d = demoDashboardData(buildDemoExperiences(NOW), buildDemoProfile(NOW), NOW);
  expect(d.findings.length).toBeGreaterThan(0);
  expect(d.findings.length).toBeLessThanOrEqual(3);
  for (const f of d.findings) if (f.href) expect(f.href.startsWith("/demo")).toBe(true);
  expect(d.offerReminders).toBe(false);
  expect(demoFindingHref("/dashboard/sample-03/edit")).toBe("/demo/experiences/sample-03");
  expect(demoFindingHref("/dashboard/new")).toBe("/demo/new");
  expect(demoFindingHref("/profile")).toBe("/demo");
});
