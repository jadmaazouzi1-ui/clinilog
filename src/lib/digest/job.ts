// The hourly digest run, with its I/O passed in. The cron route wires it to
// Supabase and Resend; tests wire it to in-memory fakes.
//
// Idempotent: a send is claimed in digest_sends (unique per user and local
// ISO week) before anything goes out, so a rerun, an overlapping run or a
// retry never sends twice. A failed row can be retried a few times, then it
// stays failed for that week.

import { computeDigest, shouldSkip, shouldSunset, ignoredStreak, type DigestEntry } from "./content";
import { buildDigestEmail, buildPausedEmail, type DigestEmail, type DigestUrls } from "./email";
import { digestWeekKey, isDue } from "./time";

export interface DigestSchedule {
  userId: string;
  enabled: boolean;
  send_day: number;
  send_hour: number;
  timezone: string;
  sunset_at: string | null;
  unsubscribed_at: string | null;
}

export interface DigestCandidate {
  userId: string;
  email: string | null;
  emailConfirmed: boolean;
  accountCreatedAt: string;
  graduationYear: number | null;
  amcasTarget: string | null;
  entries: DigestEntry[];
  /** When earlier digests (not the paused email) were sent, any order. */
  sentDigestsAt: string[];
  /** Latest sign-in, page visit or new entry. */
  lastActivityAt: string | null;
}

export type SendOutcome = { ok: true; id: string | null } | { ok: false; status: number; retryable: boolean };

export interface DigestDeps {
  listSchedules(): Promise<DigestSchedule[]>;
  loadCandidate(userId: string): Promise<DigestCandidate | null>;
  /** Insert a pending row, or revive a failed one with attempts left. False if the week is taken. */
  claim(userId: string, weekKey: string, kind: "digest" | "paused"): Promise<boolean>;
  finish(userId: string, weekKey: string, r: { status: "sent" | "failed" | "skipped"; resendId?: string | null; error?: string }): Promise<void>;
  sunset(userId: string, now: Date): Promise<void>;
  setIgnored(userId: string, count: number): Promise<void>;
  send(to: string, email: DigestEmail, headers: Record<string, string>, idempotencyKey: string): Promise<SendOutcome>;
  urls(userId: string): DigestUrls | null;
  sleep(ms: number): Promise<void>;
  logError(message: string): void;
}

export interface DigestOptions {
  dryRun?: boolean;
  /** Cap per run so one invocation stays inside the function time limit. */
  maxSends?: number;
  mailingAddress: string | null;
  /** Gap between sends, to stay under Resend's rate limit. */
  throttleMs?: number;
}

export interface DryRunRow {
  user: string;
  action: "send" | "pause" | "skip";
  reason?: string;
  subject?: string;
  weekKey: string;
}

export interface DigestResult {
  checked: number;
  due: number;
  sent: number;
  paused: number;
  failed: number;
  skipped: Record<string, number>;
  deferred: number;
  dryRun?: DryRunRow[];
}

const BACKOFF_MS = [1000, 2000, 4000];

async function sendWithRetry(deps: DigestDeps, to: string, email: DigestEmail, headers: Record<string, string>, key: string): Promise<SendOutcome> {
  let last: SendOutcome = { ok: false, status: 0, retryable: true };
  for (let attempt = 0; attempt < BACKOFF_MS.length; attempt++) {
    last = await deps.send(to, email, headers, key);
    if (last.ok || !last.retryable) return last;
    await deps.sleep(BACKOFF_MS[attempt]);
  }
  return last;
}

export async function runDigestJob(deps: DigestDeps, now: Date, opts: DigestOptions): Promise<DigestResult> {
  const result: DigestResult = { checked: 0, due: 0, sent: 0, paused: 0, failed: 0, skipped: {}, deferred: 0 };
  const skip = (r: string) => (result.skipped[r] = (result.skipped[r] ?? 0) + 1);
  const dry: DryRunRow[] = [];
  const maxSends = opts.maxSends ?? 20;
  let attempted = 0;

  for (const s of await deps.listSchedules()) {
    result.checked++;
    if (!s.enabled || s.unsubscribed_at || s.sunset_at) {
      skip("off");
      continue;
    }
    if (!isDue(now, s)) {
      skip("not_due");
      continue;
    }
    result.due++;
    const weekKey = digestWeekKey(now, s.timezone);
    const short = s.userId.slice(0, 8);

    try {
      const u = await deps.loadCandidate(s.userId);
      if (!u || !u.email || !u.emailConfirmed) {
        skip("no_confirmed_email");
        continue;
      }
      const reason = shouldSkip({ entries: u.entries, accountCreatedAt: u.accountCreatedAt, graduationYear: u.graduationYear, amcasTarget: u.amcasTarget, now });
      if (reason) {
        skip(reason);
        if (opts.dryRun) dry.push({ user: short, action: "skip", reason, weekKey });
        continue;
      }
      const urls = deps.urls(s.userId);
      // No unsubscribe link means no email: never send one people cannot stop.
      if (!urls) {
        skip("no_unsubscribe_secret");
        continue;
      }

      const pause = shouldSunset(u.sentDigestsAt, u.lastActivityAt);
      const email = pause
        ? buildPausedEmail(urls, opts.mailingAddress)
        : buildDigestEmail(
            computeDigest({ entries: u.entries, accountCreatedAt: u.accountCreatedAt, graduationYear: u.graduationYear, amcasTarget: u.amcasTarget, now }),
            urls,
            { sendDay: s.send_day, sendHour: s.send_hour, mailingAddress: opts.mailingAddress },
          );

      if (opts.dryRun) {
        dry.push({ user: short, action: pause ? "pause" : "send", subject: email.subject, weekKey });
        continue;
      }
      if (attempted >= maxSends) {
        result.deferred++; // still inside the catch-up window: the next hourly run picks it up
        continue;
      }
      if (!(await deps.claim(s.userId, weekKey, pause ? "paused" : "digest"))) {
        skip("already_sent_this_week");
        continue;
      }

      if (attempted > 0 && opts.throttleMs) await deps.sleep(opts.throttleMs);
      attempted++;
      const headers: Record<string, string> = pause
        ? {}
        : { "List-Unsubscribe": `<${urls.unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
      const out = await sendWithRetry(deps, u.email, email, headers, `digest-${s.userId}-${weekKey}`);
      if (out.ok) {
        await deps.finish(s.userId, weekKey, { status: "sent", resendId: out.id });
        if (pause) {
          await deps.sunset(s.userId, now);
          result.paused++;
        } else {
          await deps.setIgnored(s.userId, ignoredStreak(u.sentDigestsAt, u.lastActivityAt) + 1);
          result.sent++;
        }
      } else {
        await deps.finish(s.userId, weekKey, { status: "failed", error: `resend_${out.status}` });
        deps.logError(`digest send failed for a user: status ${out.status}`);
        result.failed++;
      }
    } catch (err) {
      deps.logError(`digest failed for a user: ${err instanceof Error ? err.message.slice(0, 120) : "unknown"}`);
      result.failed++;
    }
  }

  if (opts.dryRun) result.dryRun = dry;
  return result;
}
