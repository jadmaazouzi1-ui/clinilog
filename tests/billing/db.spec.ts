import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { HAVE_USERS, NO_USERS_MSG, SUPABASE_URL, USER_A, USER_B, clientAs } from "../security/env";

// Database checks for billing. Two parts:
// 1. RLS, as two throwaway users: each reads only their own billing rows and
//    cannot write any of them. Needs the test accounts in .env.test.local.
// 2. Atomic AI limits under concurrency, through the service role. Needs
//    SUPABASE_SERVICE_ROLE_KEY in .env.test.local. Only touches User A's
//    rows for the current month and restores the counters afterwards.

test.describe("billing RLS", () => {
  test.skip(!HAVE_USERS, NO_USERS_MSG);

  test("users read only their own billing rows and cannot write any", async () => {
    const a = await clientAs(USER_A);
    const b = await clientAs(USER_B);

    const own = await a.db.from("subscriptions").select("user_id");
    expect((own.data ?? []).every((r) => r.user_id === a.id)).toBe(true);
    const other = await a.db.from("subscriptions").select("user_id").eq("user_id", b.id);
    expect(other.data ?? []).toHaveLength(0);
    const otherUsage = await a.db.from("ai_usage").select("user_id").eq("user_id", b.id);
    expect(otherUsage.data ?? []).toHaveLength(0);

    const ins = await a.db.from("subscriptions").insert({ user_id: a.id, plan: "pro", status: "active" });
    expect(ins.error).not.toBeNull();
    const upd = await a.db.from("subscriptions").update({ plan: "pro" }).eq("user_id", a.id).select();
    expect(upd.error !== null || (upd.data ?? []).length === 0).toBe(true);
    const usage = await a.db.from("ai_usage").insert({ user_id: a.id, period_start: "2020-01-01" });
    expect(usage.error).not.toBeNull();
    const del = await a.db.from("ai_usage").delete().eq("user_id", a.id).select();
    expect(del.error !== null || (del.data ?? []).length === 0).toBe(true);

    for (const table of ["processed_stripe_events", "ai_global_daily"]) {
      const r = await a.db.from(table).select("*").limit(1);
      expect(r.error !== null || (r.data ?? []).length === 0, table).toBe(true);
    }
    for (const fn of ["reserve_ai_generation", "refund_ai_generation"]) {
      const r = await a.db.rpc(fn, { p_user: a.id, p_feature: "advisor", p_month_max: 999, p_day_max: 999, p_global_max: 999, p_period: "2020-01-01", p_day: "2020-01-01" });
      expect(r.error, fn).not.toBeNull();
    }
  });
});

const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

test.describe("AI limit atomicity", () => {
  test.skip(!HAVE_USERS || !SERVICE_KEY, "Needs test accounts and SUPABASE_SERVICE_ROLE_KEY in .env.test.local");

  test("30 parallel reservations against a limit of 5 grant exactly 5", async () => {
    const a = await clientAs(USER_A);
    const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
    const now = new Date();
    const period = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);

    const before = await admin.from("ai_usage").select("count").eq("user_id", a.id).eq("period_start", period).maybeSingle();
    const start = (before.data?.count as number | undefined) ?? 0;
    const limit = start + 5;

    const results = await Promise.all(
      Array.from({ length: 30 }, () =>
        admin.rpc("reserve_ai_generation", { p_user: a.id, p_feature: "outline", p_month_max: limit, p_day_max: 1000, p_global_max: 1_000_000 })
      )
    );
    const granted = results.filter((r) => (r.data as { ok?: boolean } | null)?.ok === true);
    expect(results.every((r) => !r.error)).toBe(true);
    expect(granted).toHaveLength(5);

    const after = await admin.from("ai_usage").select("count").eq("user_id", a.id).eq("period_start", period).single();
    expect(after.data?.count).toBe(limit);

    // Give the 5 back so the test leaves the account as it found it.
    const today = now.toISOString().slice(0, 10);
    for (let i = 0; i < 5; i++) {
      await admin.rpc("refund_ai_generation", { p_user: a.id, p_feature: "outline", p_period: period, p_day: today });
    }
    const restored = await admin.from("ai_usage").select("count").eq("user_id", a.id).eq("period_start", period).single();
    expect(restored.data?.count).toBe(start);
  });
});
