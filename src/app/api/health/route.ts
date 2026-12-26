import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Uptime check for UptimeRobot or similar: 200 when the app and database
// answer, 503 when the database does not. Public, read-only, and it returns
// no data. The query runs under the anonymous key, which holds no read grant
// on profiles (security run 1), so the expected answer is "permission denied"
// (42501): that error comes from Postgres itself, so it proves the database
// responds. A timeout, network failure or any other error means it does not.
export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  let database = "ok";
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await db.from("profiles").select("id").limit(1).abortSignal(AbortSignal.timeout(4000));
    if (error && error.code !== "42501") database = "error";
  } catch {
    database = "error";
  }
  const ok = database === "ok";
  return NextResponse.json(
    { status: ok ? "ok" : "degraded", database, ms: Date.now() - started },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } }
  );
}
