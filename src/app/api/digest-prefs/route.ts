import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson, serverError } from "@/lib/http";
import { settingsRequest } from "@/lib/settingsGuard";
import { isValidTimezone } from "@/lib/digest/time";

const Body = z
  .object({
    enabled: z.boolean(),
    send_day: z.number().int().min(0).max(6),
    send_hour: z.number().int().min(0).max(23),
    timezone: z.string().max(64).refine(isValidTimezone, "Unknown time zone"),
  })
  .strict();

/**
 * Save the weekly digest schedule. Written under the user's own session, so
 * RLS limits it to their row. Turning it on clears a past unsubscribe or
 * pause; turning it off takes effect before the next hourly run.
 */
export async function POST(request: Request) {
  const g = await settingsRequest(request);
  if (!g.ok) return g.response;
  const { supabase, user } = g;

  let body: z.infer<typeof Body>;
  try {
    body = await readJson(request, Body, 1024);
  } catch {
    return NextResponse.json({ error: "Invalid settings." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const row: Record<string, unknown> = { user_id: user.id, ...body, updated_at: now };
  if (body.enabled) Object.assign(row, { unsubscribed_at: null, sunset_at: null, ignored_count: 0 });
  else row.unsubscribed_at = now;

  const { error } = await supabase.from("digest_prefs").upsert(row, { onConflict: "user_id" });
  if (error) return serverError("api/digest-prefs", error.message);
  // Kept in step with the older column.
  await supabase.from("profiles").update({ digest_opt_out: !body.enabled }).eq("id", user.id);
  return NextResponse.json({ ok: true });
}
