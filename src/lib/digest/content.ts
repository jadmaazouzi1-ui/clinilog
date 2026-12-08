// What the weekly digest says, from counts and dates only. Pure, no I/O and
// no AI. Never reads descriptions or reflections: only whether one exists.

import { BENCHMARKS, BENCHMARK_LABEL } from "../benchmarks";
import { formatDay, targetFor } from "../checks";
import type { ExperienceType } from "../types";

const DAY = 86_400_000;
export const QUIET_DAYS = 14;
export const STALE_ONGOING_DAYS = 120;
export const NEW_ACCOUNT_GRACE_DAYS = 3;
/** Digests in a row with no sign-in, visit or new entry before the digest pauses. */
export const SUNSET_AFTER_IGNORED = 4;

export interface DigestEntry {
  type: ExperienceType;
  hours: number;
  start_date: string;
  end_date: string | null;
  created_at: string;
  hasDescription: boolean;
}

export interface DigestInput {
  entries: DigestEntry[];
  accountCreatedAt: string;
  graduationYear: number | null;
  amcasTarget: string | null;
  now: Date;
}

export interface BenchmarkRow {
  type: Exclude<ExperienceType, "other">;
  label: string;
  hours: number;
  benchmark: number;
  /** 0 to 1, capped. */
  share: number;
}

export type NextStepKind = "first_entry" | "quiet" | "gap" | "descriptions" | "ongoing" | "amcas" | "keep_going";

export interface DigestContent {
  weekHours: number;
  weekEntries: number;
  totalHours: number;
  totalEntries: number;
  benchmarks: BenchmarkRow[];
  nextStep: { kind: NextStepKind; text: string };
  /** Consecutive weeks, ending this week or last, with a new entry. 0 if none. */
  streakWeeks: number;
}

export type SkipReason = "new_account_nothing_logged";

const ROUND = (n: number) => Math.round(n * 10) / 10;

export function hoursText(n: number): string {
  const r = ROUND(n);
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

function ms(iso: string): number {
  return Date.parse(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
}

/** Never logged anything and created less than 3 days ago: nothing to show yet. */
export function shouldSkip(input: DigestInput): SkipReason | null {
  if (input.entries.length > 0) return null;
  const age = input.now.getTime() - ms(input.accountCreatedAt);
  return age < NEW_ACCOUNT_GRACE_DAYS * DAY ? "new_account_nothing_logged" : null;
}

/** Monday-start weeks counted back from now, by entry logged date (UTC). */
function weekStreak(createdAt: number[], now: Date): number {
  const weekIndex = (t: number) => Math.floor((t / DAY + 3) / 7); // epoch day 0 was a Thursday
  const weeks = new Set(createdAt.map(weekIndex));
  let cursor = weekIndex(now.getTime());
  if (!weeks.has(cursor)) cursor -= 1;
  let n = 0;
  while (weeks.has(cursor) && n < 260) {
    n++;
    cursor--;
  }
  return n;
}

/**
 * The single next step, by the first rule that applies:
 *  1. no entry logged in 14 days (this is the gap reminder, merged in)
 *  2. the category furthest below its common benchmark
 *  3. entries with no description
 *  4. ongoing entries with no end date that started over 120 days ago
 *  5. the AMCAS opening, if within 12 months
 *  6. otherwise, keep going
 */
export function nextStep(input: DigestInput, benchmarks: BenchmarkRow[]): { kind: NextStepKind; text: string } {
  const { entries, now } = input;
  const t = now.getTime();
  if (entries.length === 0) {
    return { kind: "first_entry", text: "Log your first experience. A shift, a shadowing day or a lab semester you already have hours for is enough to start." };
  }

  const lastLogged = Math.max(...entries.map((e) => ms(e.created_at)));
  const quiet = Math.floor((t - lastLogged) / DAY);
  if (quiet >= QUIET_DAYS) {
    return { kind: "quiet", text: `It has been ${quiet} days since your last entry. Hours are easiest to log while you still remember the details.` };
  }

  const gaps = benchmarks.filter((b) => b.hours < b.benchmark).sort((a, b) => b.benchmark - b.hours - (a.benchmark - a.hours));
  if (gaps.length > 0) {
    const g = gaps[0];
    return {
      kind: "gap",
      text: `Your ${g.label} hours are at ${hoursText(g.hours)} of the ${g.benchmark} many applicants aim for. That is a common benchmark, not a requirement.`,
    };
  }

  const missing = entries.filter((e) => !e.hasDescription).length;
  if (missing > 0) {
    return {
      kind: "descriptions",
      text: `${missing} ${missing === 1 ? "entry has" : "entries have"} no description yet. A few sentences now will make the AMCAS Work and Activities section easier later.`,
    };
  }

  const stale = entries.filter((e) => e.end_date === null && t - ms(e.start_date) > STALE_ONGOING_DAYS * DAY).length;
  if (stale > 0) {
    return {
      kind: "ongoing",
      text: `${stale} ongoing ${stale === 1 ? "entry" : "entries"} started more than 4 months ago. Update the hours, or add an end date if it has finished.`,
    };
  }

  const target = targetFor(input.graduationYear, input.amcasTarget);
  if (target !== null) {
    const days = Math.ceil((target - t) / DAY);
    if (days > 0 && days <= 366) {
      const when = days <= 60 ? `in ${days} days` : `in about ${Math.round(days / 30.44)} months`;
      return { kind: "amcas", text: `AMCAS opens ${formatDay(target)}, ${when}. Now is a good time to check every entry has dates and hours.` };
    }
  }

  return { kind: "keep_going", text: "Keep logging as you go. Entries written the same week are the easiest to describe later." };
}

export function computeDigest(input: DigestInput): DigestContent {
  const t = input.now.getTime();
  const weekAgo = t - 7 * DAY;
  const thisWeek = input.entries.filter((e) => ms(e.created_at) >= weekAgo && ms(e.created_at) <= t);
  const byType = new Map<ExperienceType, number>();
  for (const e of input.entries) byType.set(e.type, (byType.get(e.type) ?? 0) + e.hours);

  const benchmarks: BenchmarkRow[] = (Object.keys(BENCHMARKS) as BenchmarkRow["type"][]).map((type) => {
    const hours = ROUND(byType.get(type) ?? 0);
    const benchmark = BENCHMARKS[type];
    return { type, label: BENCHMARK_LABEL[type], hours, benchmark, share: Math.min(1, hours / benchmark) };
  });

  return {
    weekHours: ROUND(thisWeek.reduce((s, e) => s + e.hours, 0)),
    weekEntries: thisWeek.length,
    totalHours: ROUND(input.entries.reduce((s, e) => s + e.hours, 0)),
    totalEntries: input.entries.length,
    benchmarks,
    nextStep: nextStep(input, benchmarks),
    streakWeeks: weekStreak(input.entries.map((e) => ms(e.created_at)), input.now),
  };
}

/**
 * Digests sent in a row since the person last did anything (signed in,
 * opened a page, or logged an entry). Opens and clicks are not tracked, so
 * activity in the app is the signal.
 */
export function ignoredStreak(sentAt: string[], lastActivityAt: string | null): number {
  const since = lastActivityAt ? ms(lastActivityAt) : 0;
  return sentAt.filter((s) => ms(s) > since).length;
}

export function shouldSunset(sentAt: string[], lastActivityAt: string | null): boolean {
  return ignoredStreak(sentAt, lastActivityAt) >= SUNSET_AFTER_IGNORED;
}

export function digestSubject(c: DigestContent): string {
  if (c.weekHours > 0) return `Your ClinicLog week: ${hoursText(c.weekHours)} ${c.weekHours === 1 ? "hour" : "hours"} logged`;
  return "Your ClinicLog week: no new hours logged";
}
