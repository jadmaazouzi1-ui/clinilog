import { test, expect } from "@playwright/test";
import { createDb, as, addUser, type Db } from "./harness";

// RLS red team (security run 1, part A). User B, signed in with only the
// public API role, and a signed-out client try to read and change user A's
// rows in every table, write server-managed tables, and call every RPC.
// Runs on an in-memory copy of the live schema plus pending migrations:
//   npm run test:db

const A = "aaaaaaaa-0000-4000-8000-00000000000a";
const B = "bbbbbbbb-0000-4000-8000-00000000000b";
const C = "cccccccc-0000-4000-8000-00000000000c";
const PRO = "dddddddd-0000-4000-8000-00000000000d";
const asA = { role: "authenticated" as const, uid: A };
const asB = { role: "authenticated" as const, uid: B };
const anon = { role: "anon" as const };

/** Every table that holds a user's rows, with the column that names the owner. */
const OWNED: { table: string; owner: string; cols: string; vals: string }[] = [
  { table: "experiences", owner: "user_id", cols: "title, organization, type, start_date, hours, description", vals: "'t', 'o', 'volunteer', '2026-01-01', 2, 'd'" },
  { table: "fee_waivers", owner: "user_id", cols: "name", vals: "'AAMC FAP'" },
  { table: "feedback", owner: "user_id", cols: "kind, message", vals: "'idea', 'm'" },
  { table: "finding_dismissals", owner: "user_id", cols: "finding_key, permanent", vals: "'k', true" },
  { table: "gap_year_data", owner: "user_id", cols: "target_cycle_year", vals: "2028" },
  { table: "interviews", owner: "user_id", cols: "school_name", vals: "'S'" },
  { table: "notification_log", owner: "user_id", cols: "kind", vals: "'gap_reminder'" },
  { table: "notification_prefs", owner: "user_id", cols: "gap_days", vals: "14" },
  { table: "page_visits", owner: "user_id", cols: "path", vals: "'/a'" },
  { table: "postbacc_courses", owner: "user_id", cols: "name, credits, grade", vals: "'Bio', 3, 'A'" },
  { table: "postbacc_profile", owner: "user_id", cols: "notes", vals: "'n'" },
  { table: "recommendations", owner: "user_id", cols: "recommender_name", vals: "'Dr R'" },
  { table: "referrals", owner: "referrer_id", cols: "referred_user_id", vals: `'${C}'` },
  { table: "school_applications", owner: "user_id", cols: "school_name", vals: "'S'" },
  { table: "subscriptions", owner: "user_id", cols: "plan, status, stripe_customer_id", vals: "'pro', 'active', 'cus_A'" },
  { table: "support_messages", owner: "user_id", cols: "email, topic, message", vals: "'a@example.test', 'bug', 'm'" },
  { table: "tour_progress", owner: "user_id", cols: "module_id, status", vals: "'intro', 'completed'" },
  { table: "user_breaks", owner: "user_id", cols: "start_date, end_date", vals: "'2026-06-01', '2026-06-10'" },
  { table: "user_rate_limits", owner: "user_id", cols: "action, reset_at", vals: "'advisor', now() + interval '1 day'" },
  { table: "waitlist_updates", owner: "user_id", cols: "interview_id", vals: "(select id from public.interviews where user_id = '" + A + "' limit 1)" },
  { table: "digest_prefs", owner: "user_id", cols: "send_day", vals: "1" },
  { table: "digest_sends", owner: "user_id", cols: "week_key", vals: "'2027-W02'" },
  { table: "ai_usage", owner: "user_id", cols: "period_start", vals: "'2027-01-01'" },
];

let db: Db;

test.beforeAll(async () => {
  db = await createDb({ migrations: process.env.DB_BASELINE_ONLY !== "1" });
  await addUser(db, A, "a@example.test");
  await addUser(db, B, "b@example.test");
  await addUser(db, C, "c@example.test");
  await addUser(db, PRO, "pro@example.test");
  await db.query(`update public.profiles set referral_code = 'AAAA1111', full_name = 'User A' where id = $1`, [A]);
  for (const t of OWNED) {
    await db.exec(`insert into public.${t.table} (${t.owner}, ${t.cols}) values ('${A}', ${t.vals})`);
  }
  await db.exec(`insert into public.subscriptions (user_id, plan, status) values ('${PRO}', 'pro', 'active')`);
});

const blocked = (r: { error: string | null; affected: number; rows: unknown[] }) => r.error !== null || (r.affected === 0 && r.rows.length === 0);

test.describe("user B and a signed-out client cannot touch user A's rows", () => {
  for (const t of [...OWNED, { table: "profiles", owner: "id", cols: "", vals: "" }]) {
    for (const [label, who] of [["user B", asB], ["signed out", anon]] as const) {
      test(`${t.table}: ${label} cannot select, update, delete or insert as A`, async () => {
        const sel = await as(db, who, `select * from public.${t.table} where ${t.owner} = $1`, [A]);
        expect(sel.rows, `select ${t.table}`).toHaveLength(0);
        const upd = await as(db, who, `update public.${t.table} set ${t.owner} = ${t.owner} where ${t.owner} = $1 returning 1`, [A]);
        expect(blocked(upd), `update ${t.table}: ${upd.error}`).toBe(true);
        const del = await as(db, who, `delete from public.${t.table} where ${t.owner} = $1 returning 1`, [A]);
        expect(blocked(del), `delete ${t.table}`).toBe(true);
        if (t.cols) {
          const ins = await as(db, who, `insert into public.${t.table} (${t.owner}, ${t.cols}) values ('${A}', ${t.vals}) returning 1`);
          expect(ins.error, `insert into ${t.table} as A`).not.toBeNull();
        }
      });
    }
  }

  test("user B can still read and change their own rows (sanity)", async () => {
    const own = await as(db, asB, `insert into public.experiences (user_id, title, organization, type, start_date, hours, description) values ($1, 't', 'o', 'research', '2026-02-01', 1, 'd') returning id`, [B]);
    expect(own.error).toBeNull();
    const prof = await as(db, asB, `select id from public.profiles where id = $1`, [B]);
    expect(prof.rows).toHaveLength(1);
  });
});

test.describe("server-managed tables", () => {
  const writes: [string, string][] = [
    ["subscriptions", `insert into public.subscriptions (user_id, plan, status) values ('${B}', 'pro', 'active')`],
    ["ai_usage", `insert into public.ai_usage (user_id, period_start, count) values ('${B}', '2027-01-01', -50)`],
    ["processed_stripe_events", `insert into public.processed_stripe_events (id, type) values ('evt_fake', 'checkout.session.completed')`],
    ["digest_sends", `insert into public.digest_sends (user_id, week_key) values ('${B}', '2027-W03')`],
    ["support_messages", `insert into public.support_messages (user_id, email, topic, message) values ('${B}', 'b@example.test', 'bug', 'x')`],
    ["ai_global_daily", `insert into public.ai_global_daily (day, count) values ('2027-01-01', 0)`],
    ["ai_safety_events", `insert into public.ai_safety_events (feature, event_type) values ('advisor', 'crisis_note')`],
    ["notification_log", `insert into public.notification_log (user_id, kind) values ('${B}', 'gap_reminder')`],
    ["referrals", `insert into public.referrals (referrer_id, referred_user_id) values ('${B}', '${C}')`],
    ["user_rate_limits", `insert into public.user_rate_limits (user_id, action, count, reset_at) values ('${B}', 'advisor', 0, now())`],
    ["auth_rate_limits", `insert into public.auth_rate_limits (key, action, count, reset_at) values ('ip:1', 'login', 0, now())`],
    ["story_submissions (self-approve)", `insert into public.story_submissions (name, undergrad_school, medical_school, background, quote, consent_at, reviewed) values ('n', 'u', 'm', 'b', 'q', now(), true)`],
    ["story_submissions (no consent)", `insert into public.story_submissions (name, undergrad_school, medical_school, background, quote) values ('n', 'u', 'm', 'b', 'q')`],
    ["profiles (forge legal acceptance)", `insert into public.profiles (id, legal_version, legal_accepted_at) values ('${B}', '2099-01-01', now()) on conflict (id) do update set legal_version = excluded.legal_version`],
    ["private.app_config", `update private.app_config set value = 'false' where key = 'billing_enforced'`],
  ];
  for (const [name, sql] of writes) {
    test(`user B cannot write ${name}`, async () => {
      const r = await as(db, asB, sql + " returning 1");
      expect(blocked(r), `${name}: ${r.error}`).toBe(true);
    });
  }

  test("user B cannot change their own plan or usage", async () => {
    await db.exec(`insert into public.subscriptions (user_id, plan, status) values ('${B}', 'free', null) on conflict do nothing`);
    await db.exec(`insert into public.ai_usage (user_id, period_start, count) values ('${B}', '2027-01-01', 5) on conflict do nothing`);
    for (const sql of [
      `update public.subscriptions set plan = 'pro', status = 'active' where user_id = '${B}' returning 1`,
      `update public.ai_usage set count = 0 where user_id = '${B}' returning 1`,
      `delete from public.ai_usage where user_id = '${B}' returning 1`,
      `delete from public.user_rate_limits where user_id = '${B}' returning 1`,
    ]) {
      const r = await as(db, asB, sql);
      expect(blocked(r), sql).toBe(true);
    }
    const plan = await db.query(`select plan from public.subscriptions where user_id = $1`, [B]);
    expect(plan.rows[0]).toEqual({ plan: "free" });
  });

  test("nobody can read another user's billing", async () => {
    for (const who of [asB, anon]) {
      const r = await as(db, who, `select stripe_customer_id from public.subscriptions where user_id <> $1`, [B]);
      expect(r.rows).toHaveLength(0);
    }
  });

  test("TRUNCATE (which skips RLS) is refused", async () => {
    for (const t of ["experiences", "profiles", "interviews", "feedback"]) {
      const r = await as(db, asB, `truncate public.${t}`);
      expect(r.error, t).not.toBeNull();
    }
  });
});

test.describe("RPCs", () => {
  test("admin_insights is refused for user B and signed out", async () => {
    for (const who of [asB, anon]) expect((await as(db, who, `select public.admin_insights()`)).error).not.toBeNull();
  });
  test("public_stats no longer exposes totals", async () => {
    for (const who of [asB, anon]) expect((await as(db, who, `select * from public.public_stats()`)).error).toMatch(/permission denied/);
  });
  test("check_auth_rate_limit needs the server secret", async () => {
    for (const secret of [null, "wrong"]) {
      const r = await as(db, anon, `select public.check_auth_rate_limit('ip:1', 'login', 5, 60, $1)`, [secret]);
      expect(r.error).toMatch(/forbidden/);
    }
    expect((await as(db, anon, `select public.check_auth_rate_limit('ip:1', 'login', 5, 60, 'test-secret')`)).error).toBeNull();
  });
  test("server-only functions cannot be called by API roles", async () => {
    const calls = [
      `select public.reserve_ai_generation('${A}', 'advisor', 999, 999, 999)`,
      `select public.refund_ai_generation('${A}', 'advisor', '2027-01-01', '2027-01-01')`,
      `select public.mark_billing_enforced()`,
      `select public.purge_expired_data()`,
    ];
    for (const sql of calls) for (const who of [asB, anon]) {
      expect((await as(db, who, sql)).error, sql).toMatch(/permission denied/);
    }
  });
  test("signed-out callers are refused by every signed-in RPC", async () => {
    for (const sql of [`select public.accept_legal('2026-12-25')`, `select public.delete_my_account()`, `select public.log_ai_safety_event('advisor', 'crisis_note')`, `select public.has_pro_access()`, `select public.claim_referral('AAAA1111')`]) {
      expect((await as(db, anon, sql)).error, sql).toMatch(/permission denied/);
    }
  });
  test("delete_my_account as B deletes only B", async () => {
    await db.exec("begin");
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ role: "authenticated", sub: B })]);
    await db.exec("set local role authenticated");
    await db.query(`select public.delete_my_account()`);
    await db.exec("reset role");
    const left = await db.query(`select id from auth.users order by id`);
    await db.exec("rollback");
    expect(left.rows.map((r) => (r as { id: string }).id)).toEqual([A, B, C, PRO].filter((x) => x !== B).sort());
  });
  test("check_user_rate_limit refuses signed-out callers", async () => {
    const r = await as(db, anon, `select public.check_user_rate_limit('advisor', 5, 60) as r`);
    expect(r.error ?? JSON.stringify(r.rows)).toMatch(/permission denied|unauthenticated/);
  });
});

test.describe("Pro gating holds in the database", () => {
  test("a Free user cannot create Pro rows", async () => {
    for (const sql of [
      `insert into public.interviews (user_id, school_name) values ('${B}', 'S')`,
      `insert into public.recommendations (user_id, recommender_name) values ('${B}', 'R')`,
      `insert into public.fee_waivers (user_id, name) values ('${B}', 'F')`,
      `insert into public.gap_year_data (user_id) values ('${B}')`,
      `insert into public.school_applications (user_id, school_name, secondary_prompt) values ('${B}', 'S2', 'p')`,
    ]) {
      expect((await as(db, asB, sql)).error, sql).not.toBeNull();
    }
  });
  test("a Pro user can", async () => {
    const r = await as(db, { role: "authenticated", uid: PRO }, `insert into public.interviews (user_id, school_name) values ($1, 'S') returning id`, [PRO]);
    expect(r.error).toBeNull();
  });
});

test.describe("the app's own paths still work after the fixes", () => {
  test("page views, profile upserts, stories, feedback and digest settings", async () => {
    expect((await as(db, anon, `insert into public.page_visits (path, user_id) values ('/pricing', null)`)).error).toBeNull();
    expect((await as(db, asA, `insert into public.page_visits (path, user_id) values ('/dashboard', $1)`, [A])).error).toBeNull();
    expect((await as(db, asA, `insert into public.profiles (id, full_name, theme, updated_at) values ($1, 'A', 'dark', now()) on conflict (id) do update set full_name = excluded.full_name, theme = excluded.theme, updated_at = excluded.updated_at`, [A])).error).toBeNull();
    expect((await as(db, asA, `update public.profiles set referral_code = 'AAAA2222' where id = $1`, [A])).error).toBeNull();
    expect((await as(db, asA, `insert into public.story_submissions (name, undergrad_school, medical_school, background, quote, consent_at) values ('n', 'u', 'm', 'b', 'q', now())`)).error).toBeNull();
    expect((await as(db, asA, `insert into public.feedback (user_id, kind, message, page) values ($1, 'cancel', 'm', '/profile')`, [A])).error).toBeNull();
    expect((await as(db, asA, `update public.digest_prefs set send_day = 3 where user_id = $1`, [A])).error).toBeNull();
    expect((await as(db, asA, `select plan from public.subscriptions where user_id = $1`, [A])).rows).toHaveLength(1);
    expect((await as(db, asA, `select public.accept_legal('2026-12-25')`)).error).toBeNull();
    expect((await as(db, asA, `select * from public.referrals where referrer_id = $1`, [A])).rows).toHaveLength(1);
    // /api/health reads profiles as anon and treats "permission denied" as the database answering.
    const health = await as(db, anon, `select id from public.profiles limit 1`);
    expect(health.error ?? "no error").toMatch(/permission denied|no error/);
  });
});

test.describe("catalog rules (fail the build on a new unsafe table or function)", () => {
  test("every table in public and private has RLS enabled", async () => {
    const r = await db.query(`select n.nspname || '.' || c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'private') and c.relkind in ('r', 'p') and not c.relrowsecurity`);
    expect(r.rows).toEqual([]);
  });
  test("no permissive policy is simply true", async () => {
    const r = await db.query(`select polrelid::regclass::text as t, polname from pg_policy where polpermissive and (pg_get_expr(polqual, polrelid) = 'true' or pg_get_expr(polwithcheck, polrelid) = 'true')`);
    expect(r.rows).toEqual([]);
  });
  test("signed-out users can run only the secret-gated rate limit function", async () => {
    const r = await db.query(`select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and has_function_privilege('anon', p.oid, 'execute') order by 1`);
    expect(r.rows.map((x) => (x as { proname: string }).proname)).toEqual(["check_auth_rate_limit"]);
  });
  test("policies call auth.uid() once per query, not once per row", async () => {
    const r = await db.query(`select polrelid::regclass::text as t, polname from pg_policy
      where regexp_replace(coalesce(pg_get_expr(polqual, polrelid), '') || ' ' || coalesce(pg_get_expr(polwithcheck, polrelid), ''), '\\( SELECT auth\\.uid\\(\\) AS uid\\)', '', 'g') like '%auth.uid()%'`);
    expect(r.rows).toEqual([]);
  });
  test("every SECURITY DEFINER function pins its search_path", async () => {
    const r = await db.query(`select proname from pg_proc where pronamespace = 'public'::regnamespace and prosecdef and not exists (select 1 from unnest(coalesce(proconfig, '{}')) c where c like 'search_path=%')`);
    expect(r.rows).toEqual([]);
  });
  test("signed-out users hold no table privilege except recording a page view", async () => {
    const r = await db.query(`select table_name, privilege_type from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' union select table_name, privilege_type || ' (column)' from information_schema.column_privileges where grantee = 'anon' and table_schema = 'public' group by 1, 2 order by 1, 2`);
    expect(r.rows).toEqual([{ table_name: "page_visits", privilege_type: "INSERT (column)" }]);
  });
  test("new tables and functions start closed (default privileges)", async () => {
    await db.exec("begin");
    await db.exec("create table public.zz_probe (id int primary key)");
    await db.exec("create function public.zz_probe_fn() returns int language sql security definer set search_path = '' as 'select 1'");
    const t = await db.query(`select has_table_privilege('anon', 'public.zz_probe', 'select') as anon_sel, has_function_privilege('anon', 'public.zz_probe_fn()', 'execute') as anon_exec, has_function_privilege('authenticated', 'public.zz_probe_fn()', 'execute') as auth_exec`);
    await db.exec("rollback");
    expect(t.rows[0]).toEqual({ anon_sel: false, anon_exec: false, auth_exec: false });
  });
});

test.describe("AI quota cannot be exceeded", () => {
  test("50 parallel requests from one Free user reserve exactly the limit", async () => {
    const U = "eeeeeeee-0000-4000-8000-00000000000e";
    await addUser(db, U, "quota@example.test");
    const results = await Promise.all(
      Array.from({ length: 50 }, () =>
        db.query<{ r: { ok: boolean } }>(`select public.reserve_ai_generation($1, 'advisor', 3, 3, 1000) as r`, [U]),
      ),
    );
    const ok = results.filter((x) => x.rows[0].r.ok).length;
    expect(ok).toBe(3);
    const row = await db.query<{ count: number; day_count: number }>(`select count, day_count from public.ai_usage where user_id = $1`, [U]);
    expect(row.rows[0]).toEqual({ count: 3, day_count: 3 });
  });
  test("the function locks the usage rows, so parallel connections queue instead of racing", async () => {
    const r = await db.query<{ src: string }>(`select prosrc as src from pg_proc where proname = 'reserve_ai_generation'`);
    expect(r.rows[0].src).toMatch(/from public\.ai_global_daily where day = v_today for update/);
    expect(r.rows[0].src).toMatch(/from public\.ai_usage where user_id = p_user and period_start = v_period for update/);
  });
});
