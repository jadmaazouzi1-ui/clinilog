import { test, expect } from "@playwright/test";
import { computeDigest, digestSubject, ignoredStreak, nextStep, shouldSkip, shouldSunset, type DigestEntry, type DigestInput } from "../../src/lib/digest/content";
import { digestWeekKey, isDue, isoWeekKey, localParts, safeTimezone } from "../../src/lib/digest/time";
import { runDigestJob, type DigestCandidate, type DigestDeps, type DigestSchedule } from "../../src/lib/digest/job";
import { buildDigestEmail, buildPausedEmail } from "../../src/lib/digest/email";
import { signUnsub, verifyUnsub } from "../../src/lib/unsubscribeToken";
import { runReminderJob, type CandidateUser } from "../../src/lib/checks/job";

const DAY = 86_400_000;
const NOW = new Date("2026-12-06T23:30:00Z"); // Sunday 6:30 PM in New York
const ago = (d: number) => new Date(NOW.getTime() - d * DAY).toISOString();
const day = (d: number) => ago(d).slice(0, 10);

function entry(p: Partial<DigestEntry> = {}): DigestEntry {
  return { type: "clinical_work", hours: 10, start_date: day(30), end_date: day(29), created_at: ago(2), hasDescription: true, ...p };
}
function input(entries: DigestEntry[], p: Partial<DigestInput> = {}): DigestInput {
  return { entries, accountCreatedAt: ago(400), graduationYear: null, amcasTarget: null, now: NOW, ...p };
}
const full = () => [
  entry({ type: "clinical_work", hours: 150 }),
  entry({ type: "shadowing", hours: 50 }),
  entry({ type: "research", hours: 30 }),
  entry({ type: "volunteer", hours: 60 }),
];
const step = (i: DigestInput) => nextStep(i, computeDigest(i).benchmarks);

test.describe("next step rules", () => {
  test("no entries asks for a first entry", () => {
    expect(step(input([])).kind).toBe("first_entry");
  });
  test("14 quiet days comes first (the merged gap reminder)", () => {
    const s = step(input([entry({ created_at: ago(20), hours: 1 })]));
    expect(s.kind).toBe("quiet");
    expect(s.text).toContain("20 days");
  });
  test("then the largest benchmark gap, phrased as a benchmark", () => {
    const list = full();
    list[1] = entry({ type: "shadowing", hours: 5 }); // 35 short
    list[2] = entry({ type: "research", hours: 10 }); // 10 short
    const s = step(input(list));
    expect(s.kind).toBe("gap");
    expect(s.text).toContain("shadowing");
    expect(s.text).toContain("not a requirement");
  });
  test("then missing descriptions", () => {
    const list = full();
    list[0] = entry({ type: "clinical_work", hours: 150, hasDescription: false });
    expect(step(input(list)).kind).toBe("descriptions");
  });
  test("then ongoing entries older than 120 days", () => {
    const list = full();
    list[0] = entry({ type: "clinical_work", hours: 150, start_date: day(200), end_date: null });
    expect(step(input(list)).kind).toBe("ongoing");
    list[0] = entry({ type: "clinical_work", hours: 150, start_date: day(100), end_date: null });
    expect(step(input(list)).kind).not.toBe("ongoing");
  });
  test("then the AMCAS countdown, only within 12 months", () => {
    expect(step(input(full(), { amcasTarget: "2027-05-01" })).kind).toBe("amcas");
    expect(step(input(full(), { amcasTarget: "2028-05-01" })).kind).toBe("keep_going");
  });
});

test.describe("content", () => {
  test("week totals count entries logged in the last 7 days", () => {
    const c = computeDigest(input([entry({ hours: 4.5, created_at: ago(1) }), entry({ hours: 3, created_at: ago(6) }), entry({ hours: 9, created_at: ago(8) })]));
    expect(c.weekHours).toBe(7.5);
    expect(c.weekEntries).toBe(2);
    expect(c.totalHours).toBe(16.5);
    expect(c.totalEntries).toBe(3);
    expect(digestSubject(c)).toBe("Your ClinicLog week: 7.5 hours logged");
  });
  test("subject with nothing new is plain", () => {
    expect(digestSubject(computeDigest(input([entry({ created_at: ago(9) })])))).toBe("Your ClinicLog week: no new hours logged");
  });
  test("streak counts consecutive weeks", () => {
    const c = computeDigest(input([entry({ created_at: ago(1) }), entry({ created_at: ago(8) }), entry({ created_at: ago(15) }), entry({ created_at: ago(40) })]));
    expect(c.streakWeeks).toBe(3);
  });
  test("a brand new account with nothing logged is skipped; an older one is not", () => {
    expect(shouldSkip(input([], { accountCreatedAt: ago(1) }))).toBe("new_account_nothing_logged");
    expect(shouldSkip(input([], { accountCreatedAt: ago(5) }))).toBeNull();
    expect(shouldSkip(input([entry()], { accountCreatedAt: ago(1) }))).toBeNull();
  });
  test("emails carry counts only: no free text, no em dash, plain text included", () => {
    const urls = { log: "https://x.test/log", preferences: "https://x.test/prefs", unsubscribe: "https://x.test/unsub" };
    const e = buildDigestEmail(computeDigest(input(full())), urls, { sendDay: 0, sendHour: 18, mailingAddress: "PO Box 1, Town, ST 00000" });
    for (const s of [e.html, e.text, e.subject, e.preheader]) expect(s).not.toContain(String.fromCharCode(0x2014));
    expect(e.text).toContain("Unsubscribe: https://x.test/unsub");
    expect(e.text).toContain("Email preferences: https://x.test/prefs");
    expect(e.text).toContain("PO Box 1");
    expect(e.html).toContain("Log hours");
    expect(e.html).toContain('name="color-scheme"');
    const p = buildPausedEmail(urls, null);
    expect(p.subject).toBe("We paused your ClinicLog weekly summary");
  });
});

test.describe("time zones and weeks", () => {
  test("local parts follow the zone", () => {
    expect(localParts(NOW, "America/New_York")).toMatchObject({ weekday: 0, hour: 18 });
    expect(localParts(NOW, "UTC")).toMatchObject({ weekday: 0, hour: 23 });
    expect(localParts(NOW, "Asia/Tokyo")).toMatchObject({ weekday: 1, hour: 8 });
  });
  test("ISO weeks across the year boundary", () => {
    expect(isoWeekKey(2026, 12, 31)).toBe("2026-W53");
    expect(isoWeekKey(2027, 1, 3)).toBe("2026-W53");
    expect(isoWeekKey(2027, 1, 4)).toBe("2027-W01");
    expect(isoWeekKey(2026, 1, 1)).toBe("2026-W01");
  });
  test("a Sunday evening send keys to the local week, not the UTC one", () => {
    // 2026-12-07 01:30 UTC is Monday in UTC but still Sunday in New York.
    const late = new Date("2026-12-07T01:30:00Z");
    expect(digestWeekKey(late, "America/New_York")).toBe("2026-W49");
    expect(digestWeekKey(late, "UTC")).toBe("2026-W50");
  });
  test("due only on the chosen day, from the chosen hour through the catch-up window", () => {
    const prefs = { timezone: "America/New_York", send_day: 0, send_hour: 18 };
    expect(isDue(NOW, prefs)).toBe(true);
    expect(isDue(new Date("2026-12-06T22:30:00Z"), prefs)).toBe(false); // 5:30 PM
    expect(isDue(new Date("2026-12-07T04:30:00Z"), prefs)).toBe(true); // 11:30 PM is the last hour of the window
    expect(isDue(new Date("2026-12-06T21:30:00Z"), { ...prefs, send_hour: 9 })).toBe(false); // 4:30 PM, 9 AM window closed at 3 PM
    expect(isDue(new Date("2026-12-07T05:30:00Z"), prefs)).toBe(false); // past midnight, now Monday
    expect(isDue(NOW, { ...prefs, send_day: 1 })).toBe(false);
    expect(isDue(NOW, { ...prefs, timezone: "Asia/Tokyo" })).toBe(false);
  });
  test("bad time zones fall back to the default", () => {
    expect(safeTimezone("Mars/Olympus")).toBe("America/New_York");
    expect(safeTimezone("Europe/London")).toBe("Europe/London");
  });
});

test.describe("sunset", () => {
  test("counts digests since the last activity", () => {
    const sent = [ago(28), ago(21), ago(14), ago(7)];
    expect(ignoredStreak(sent, ago(30))).toBe(4);
    expect(shouldSunset(sent, ago(30))).toBe(true);
    expect(ignoredStreak(sent, ago(10))).toBe(1);
    expect(shouldSunset(sent, ago(10))).toBe(false);
    expect(shouldSunset([ago(14), ago(7)], null)).toBe(false);
  });
});

test.describe("unsubscribe tokens", () => {
  const id = "11111111-2222-3333-4444-555555555555";
  test("valid only for the same user and purpose and secret", () => {
    const t = signUnsub("s3cret", "digest", id);
    expect(verifyUnsub("s3cret", "digest", id, t)).toBe(true);
    expect(verifyUnsub("s3cret", "reminders", id, t)).toBe(false);
    expect(verifyUnsub("other", "digest", id, t)).toBe(false);
    expect(verifyUnsub("s3cret", "digest", "11111111-2222-3333-4444-666666666666", t)).toBe(false);
    expect(verifyUnsub("s3cret", "digest", id, t.slice(0, -1) + (t.endsWith("A") ? "B" : "A"))).toBe(false);
    expect(verifyUnsub(null, "digest", id, t)).toBe(false);
    expect(verifyUnsub("s3cret", "digest", id, "")).toBe(false);
  });
});

/** In-memory Supabase and Resend for the job. */
function fakes(opts: { candidates: DigestCandidate[]; schedules?: Partial<DigestSchedule>[]; failFirst?: number; failStatus?: number }) {
  const rows = new Map<string, { status: string; attempts: number; kind: string }>();
  const sent: { to: string; subject: string; headers: Record<string, string>; key: string }[] = [];
  const sunsets: string[] = [];
  let failures = opts.failFirst ?? 0;
  const deps: DigestDeps = {
    async listSchedules() {
      return opts.candidates.map((c, i) => ({ userId: c.userId, enabled: true, send_day: 0, send_hour: 18, timezone: "America/New_York", sunset_at: null, unsubscribed_at: null, ...(opts.schedules?.[i] ?? {}) }));
    },
    async loadCandidate(id) {
      return opts.candidates.find((c) => c.userId === id) ?? null;
    },
    async claim(id, week, kind) {
      const k = `${id}|${week}`;
      const r = rows.get(k);
      if (!r) {
        rows.set(k, { status: "pending", attempts: 1, kind });
        return true;
      }
      if (r.status === "failed" && r.attempts < 3) {
        r.status = "pending";
        r.attempts++;
        return true;
      }
      return false;
    },
    async finish(id, week, r) {
      rows.get(`${id}|${week}`)!.status = r.status;
    },
    async sunset(id) {
      sunsets.push(id);
    },
    async setIgnored() {},
    async send(to, email, headers, key) {
      if (failures > 0) {
        failures--;
        return { ok: false, status: opts.failStatus ?? 500, retryable: (opts.failStatus ?? 500) >= 500 };
      }
      sent.push({ to, subject: email.subject, headers, key });
      return { ok: true, id: `re_${sent.length}` };
    },
    urls: (id) => ({ log: "https://x.test/log", preferences: "https://x.test/prefs", unsubscribe: `https://x.test/unsub?u=${id}` }),
    sleep: async () => {},
    logError: () => {},
  };
  return { deps, rows, sent, sunsets };
}

function candidate(id: string, p: Partial<DigestCandidate> = {}): DigestCandidate {
  return {
    userId: id,
    email: `${id}@example.com`,
    emailConfirmed: true,
    accountCreatedAt: ago(300),
    graduationYear: null,
    amcasTarget: null,
    entries: full(),
    sentDigestsAt: [],
    lastActivityAt: ago(1),
    ...p,
  };
}

test.describe("digest job", () => {
  test("sends once per user per week: a rerun sends nothing", async () => {
    const f = fakes({ candidates: [candidate("a"), candidate("b")] });
    const first = await runDigestJob(f.deps, NOW, { mailingAddress: null });
    expect(first.sent).toBe(2);
    expect(f.sent[0].headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(f.sent[0].headers["List-Unsubscribe"]).toContain("https://x.test/unsub");
    const second = await runDigestJob(f.deps, new Date(NOW.getTime() + 3_600_000), { mailingAddress: null });
    expect(second.sent).toBe(0);
    expect(second.skipped.already_sent_this_week).toBe(2);
    expect(f.sent).toHaveLength(2);
  });

  test("retries a server error with backoff, then succeeds", async () => {
    const f = fakes({ candidates: [candidate("a")], failFirst: 2 });
    const r = await runDigestJob(f.deps, NOW, { mailingAddress: null });
    expect(r.sent).toBe(1);
    expect(r.failed).toBe(0);
  });

  test("a hard failure is recorded and retried on a later run, at most 3 times", async () => {
    const f = fakes({ candidates: [candidate("a")], failFirst: 100, failStatus: 422 });
    for (let i = 0; i < 5; i++) await runDigestJob(f.deps, new Date(NOW.getTime() + i * 60_000), { mailingAddress: null });
    const row = [...f.rows.values()][0];
    expect(row.status).toBe("failed");
    expect(row.attempts).toBe(3);
  });

  test("skips people who are off, not due, unconfirmed or brand new with nothing logged", async () => {
    const f = fakes({
      candidates: [candidate("off"), candidate("later"), candidate("unconfirmed", { emailConfirmed: false }), candidate("new", { entries: [], accountCreatedAt: ago(1) })],
      schedules: [{ enabled: false }, { send_hour: 21 }],
    });
    const r = await runDigestJob(f.deps, NOW, { mailingAddress: null });
    expect(r.sent).toBe(0);
    expect(r.skipped).toMatchObject({ off: 1, not_due: 1, no_confirmed_email: 1, new_account_nothing_logged: 1 });
  });

  test("after 4 ignored digests it sends the paused email once and sunsets", async () => {
    const f = fakes({ candidates: [candidate("a", { sentDigestsAt: [ago(28), ago(21), ago(14), ago(7)], lastActivityAt: ago(35) })] });
    const r = await runDigestJob(f.deps, NOW, { mailingAddress: null });
    expect(r.paused).toBe(1);
    expect(f.sunsets).toEqual(["a"]);
    expect(f.sent[0].subject).toBe("We paused your ClinicLog weekly summary");
  });

  test("dry run reports and sends or writes nothing", async () => {
    const f = fakes({ candidates: [candidate("abcdefgh-1"), candidate("new", { entries: [], accountCreatedAt: ago(1) })] });
    const r = await runDigestJob(f.deps, NOW, { mailingAddress: null, dryRun: true });
    expect(f.sent).toHaveLength(0);
    expect(f.rows.size).toBe(0);
    expect(r.dryRun).toEqual([
      { user: "abcdefgh", action: "send", subject: "Your ClinicLog week: 290 hours logged", weekKey: "2026-W49" },
      { user: "new", action: "skip", reason: "new_account_nothing_logged", weekKey: "2026-W49" },
    ]);
  });

  test("caps sends per run and defers the rest", async () => {
    const f = fakes({ candidates: ["a", "b", "c"].map((id) => candidate(id)) });
    const r = await runDigestJob(f.deps, NOW, { mailingAddress: null, maxSends: 2 });
    expect(r.sent).toBe(2);
    expect(r.deferred).toBe(1);
  });
});

test("gap reminders are merged into the digest when it is on", async () => {
  const user: CandidateUser = {
    userId: "u",
    email: "u@example.com",
    emailConfirmed: true,
    prefs: { reminders_enabled: true, gap_days: 7, pause_in_breaks: true, unsubscribed_at: null },
    graduationYear: null,
    targetDate: null,
    entries: [],
    breaks: [],
    log: [],
    digestActive: true,
  };
  let sends = 0;
  const r = await runReminderJob(
    {
      loadBatch: async (offset) => (offset === 0 ? [user] : []),
      claim: async () => true,
      setStatus: async () => {},
      send: async () => {
        sends++;
      },
      urls: () => ({ log: "", manage: "", unsubscribe: "" }),
      logError: () => {},
    },
    NOW,
  );
  expect(sends).toBe(0);
  expect(r.skipped.merged_into_digest).toBe(1);
});
