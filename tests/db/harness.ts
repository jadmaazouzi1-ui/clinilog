// In-memory Postgres (PGlite) with the Supabase pieces RLS depends on: the
// anon, authenticated and service_role roles, auth.users, auth.uid() and
// auth.role(). Loads the live schema baseline, then every migration dated
// after it, so a new migration is tested the moment it is added.
//
// Nothing here connects to Supabase. No network, no real data.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
/** Migrations up to this date are already inside the baseline. */
export const BASELINE_DATE = "20261226000000";

const BOOTSTRAP = `
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key,
  email text,
  email_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  raw_user_meta_data jsonb default '{}'::jsonb
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
$$;
create function auth.role() returns text language sql stable as $$
  select coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', 'anon')
$$;
grant execute on function auth.uid(), auth.role() to anon, authenticated, service_role;
`;

export function pendingMigrations(): string[] {
  const dir = join(ROOT, "supabase", "migrations");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql") && f.slice(0, 14) > BASELINE_DATE)
    .sort();
}

export async function createDb(opts: { migrations?: boolean } = {}) {
  const db = new PGlite();
  await db.exec(BOOTSTRAP);
  await db.exec(readFileSync(join(ROOT, "supabase", "baseline", "live_schema.sql"), "utf8"));
  if (opts.migrations !== false) {
    for (const f of pendingMigrations()) {
      await db.exec(readFileSync(join(ROOT, "supabase", "migrations", f), "utf8"));
    }
  }
  // Billing enforced, as in production.
  await db.exec(`insert into private.app_config (key, value) values ('billing_enforced', 'true'), ('rate_limit_secret_sha256', encode(sha256('test-secret'::bytea), 'hex'));`);
  return db;
}

export type Db = Awaited<ReturnType<typeof createDb>>;
export type Who = { role: "anon" } | { role: "authenticated"; uid: string };

/**
 * Runs SQL as an API role inside a transaction that is always rolled back,
 * the way PostgREST runs a request. Returns rows, or the error message.
 */
export async function as(db: Db, who: Who, sql: string, params: unknown[] = []) {
  const claims = who.role === "anon" ? { role: "anon" } : { role: "authenticated", sub: who.uid };
  await db.exec("begin");
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    await db.exec(`set local role ${who.role}`);
    const res = await db.query(sql, params);
    return { rows: res.rows as Record<string, unknown>[], affected: res.affectedRows ?? 0, error: null as string | null };
  } catch (e) {
    return { rows: [], affected: 0, error: e instanceof Error ? e.message : String(e) };
  } finally {
    await db.exec("rollback");
  }
}

/** Creates a confirmed user (the signup trigger makes the profile). */
export async function addUser(db: Db, id: string, email: string, createdAt = "2027-01-15T00:00:00Z") {
  await db.query(`insert into auth.users (id, email, email_confirmed_at, created_at) values ($1, $2, now(), $3)`, [id, email, createdAt]);
  await db.query(`update public.profiles set created_at = $2 where id = $1`, [id, createdAt]);
}
