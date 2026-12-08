import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { SITE_URL } from "../site";
import { unsubscribeUrl } from "../unsubscribe";
import { sendEmail } from "../email/resend";
import { DEFAULT_SEND_DAY, DEFAULT_SEND_HOUR, safeTimezone } from "./time";
import type { DigestCandidate, DigestDeps, DigestSchedule } from "./job";

export function digestUrls(userId: string) {
  const unsubscribe = unsubscribeUrl(userId, "digest");
  if (!unsubscribe) return null;
  return { log: `${SITE_URL}/dashboard/new`, preferences: `${SITE_URL}/profile#emails`, unsubscribe };
}

/** Optional. Shown in the digest footer; see EMAIL_SETUP.md. */
export function mailingAddress(): string | null {
  const v = (process.env.EMAIL_MAILING_ADDRESS ?? "").trim();
  return v ? v.slice(0, 200) : null;
}

async function allUsers(admin: SupabaseClient): Promise<User[]> {
  const out: User[] = [];
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`listUsers ${error.status ?? ""}`);
    out.push(...data.users);
    if (data.users.length < 1000) break;
  }
  return out;
}

const latest = (...xs: (string | null | undefined)[]) =>
  xs.filter((x): x is string => !!x).sort().at(-1) ?? null;

/** Supabase and Resend wiring for runDigestJob. Service role, server only. */
export function digestDeps(admin: SupabaseClient): DigestDeps {
  const users = new Map<string, User>();
  const schedules = new Map<string, DigestSchedule>();

  async function upsertPrefs(userId: string, patch: Record<string, unknown>) {
    const s = schedules.get(userId);
    const { error } = await admin.from("digest_prefs").upsert(
      { user_id: userId, send_day: s?.send_day, send_hour: s?.send_hour, timezone: s?.timezone, ...patch, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
    if (error) throw new Error(`digest_prefs ${error.code}`);
  }

  return {
    async listSchedules() {
      for (const u of await allUsers(admin)) users.set(u.id, u);
      const { data: prefs, error } = await admin
        .from("digest_prefs")
        .select("user_id, enabled, send_day, send_hour, timezone, sunset_at, unsubscribed_at");
      if (error) throw new Error(`digest_prefs ${error.code}`);
      const byUser = new Map((prefs ?? []).map((p) => [p.user_id as string, p]));
      for (const [id, u] of users) {
        const p = byUser.get(id);
        schedules.set(id, {
          userId: id,
          enabled: p ? !!p.enabled : true,
          send_day: p?.send_day ?? DEFAULT_SEND_DAY,
          send_hour: p?.send_hour ?? DEFAULT_SEND_HOUR,
          timezone: safeTimezone(p?.timezone ?? u.user_metadata?.timezone),
          sunset_at: p?.sunset_at ?? null,
          unsubscribed_at: p?.unsubscribed_at ?? null,
        });
      }
      return [...schedules.values()];
    },

    async loadCandidate(userId) {
      const u = users.get(userId);
      if (!u) return null;
      const [profile, entries, sends, visit] = await Promise.all([
        admin.from("profiles").select("graduation_year, amcas_target_date, created_at").eq("id", userId).maybeSingle(),
        admin.from("experiences").select("type, hours, start_date, end_date, created_at, description").eq("user_id", userId),
        admin.from("digest_sends").select("sent_at").eq("user_id", userId).eq("kind", "digest").eq("status", "sent").order("sent_at", { ascending: false }).limit(10),
        admin.from("page_visits").select("visited_at").eq("user_id", userId).order("visited_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (entries.error) throw new Error(`experiences ${entries.error.code}`);
      const list = (entries.data ?? []).map((e) => ({
        type: e.type,
        hours: Number(e.hours),
        start_date: e.start_date,
        end_date: e.end_date,
        created_at: e.created_at,
        // Reduced to yes/no here. Description text never reaches the email.
        hasDescription: !!e.description && String(e.description).trim().length > 0,
      }));
      const lastEntry = list.map((e) => e.created_at).sort().at(-1) ?? null;
      const c: DigestCandidate = {
        userId,
        email: u.email ?? null,
        emailConfirmed: !!u.email_confirmed_at,
        accountCreatedAt: u.created_at,
        graduationYear: profile.data?.graduation_year ?? null,
        amcasTarget: profile.data?.amcas_target_date ?? null,
        entries: list,
        sentDigestsAt: (sends.data ?? []).map((r) => r.sent_at as string).filter(Boolean),
        lastActivityAt: latest(u.last_sign_in_at, visit.data?.visited_at, lastEntry),
      };
      return c;
    },

    async claim(userId, weekKey, kind) {
      const { error } = await admin.from("digest_sends").insert({ user_id: userId, week_key: weekKey, kind, status: "pending", attempts: 1 });
      if (!error) return true;
      if (error.code !== "23505") throw new Error(`digest_sends ${error.code}`);
      // Taken. Only a failed attempt with retries left may be claimed again.
      const { data: row } = await admin.from("digest_sends").select("attempts, status").eq("user_id", userId).eq("week_key", weekKey).maybeSingle();
      if (!row || row.status !== "failed" || row.attempts >= 3) return false;
      const { data: revived } = await admin
        .from("digest_sends")
        .update({ status: "pending", kind, attempts: row.attempts + 1, error: null })
        .eq("user_id", userId)
        .eq("week_key", weekKey)
        .eq("status", "failed")
        .eq("attempts", row.attempts)
        .select("id");
      return (revived ?? []).length === 1;
    },

    async finish(userId, weekKey, r) {
      await admin
        .from("digest_sends")
        .update({ status: r.status, resend_id: r.resendId ?? null, error: r.error ?? null, sent_at: r.status === "sent" ? new Date().toISOString() : null })
        .eq("user_id", userId)
        .eq("week_key", weekKey);
    },

    async sunset(userId, now) {
      await upsertPrefs(userId, { enabled: false, sunset_at: now.toISOString() });
    },

    async setIgnored(userId, count) {
      await upsertPrefs(userId, { ignored_count: Math.min(count, 100) });
    },

    async send(to, email, headers, idempotencyKey) {
      const r = await sendEmail({ to, subject: email.subject, html: email.html, text: email.text, headers, idempotencyKey });
      return r.ok ? { ok: true, id: r.id } : { ok: false, status: r.status, retryable: r.retryable };
    },

    urls: digestUrls,
    sleep: (ms) => new Promise((res) => setTimeout(res, ms)),
    logError: (m) => console.error("[weekly-digest]", m),
  };
}
