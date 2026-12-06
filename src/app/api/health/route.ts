import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Uptime check for UptimeRobot or similar: 200 when the app and database
// answer, 503 when the database does not. Public, read-only, and it returns
// no data: the query reads one row id under the anonymous key, which RLS
// limits to nothing, so it only proves the database responds.
export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  let database = "ok";
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await db.from("profiles").select("id").limit(1).abortSignal(AbortSignal.timeout(4000));
    if (error) database = "error";
  } catch {
    database = "error";
  }
  const ok = database === "ok";
  return NextResponse.json(
    { status: ok ? "ok" : "degraded", database, ms: Date.now() - started },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } }
  );
}
