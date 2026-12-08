import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { runDigestJob } from "@/lib/digest/job";
import { digestDeps, mailingAddress } from "@/lib/digest/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Weekly digest, run every hour by the Netlify scheduled function
 * netlify/functions/digest-hourly.mts. Each run sends to users whose chosen
 * local day and time (default Sunday 6 PM) fall in this hour or the catch-up
 * hours after it. See src/lib/digest for the rules.
 *
 *   GET  Authorization: Bearer CRON_SECRET          run and send
 *   GET  ...?dry=1                                   report what would happen; sends and writes nothing
 *
 * Needs SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY and UNSUBSCRIBE_SECRET (or
 * CRON_SECRET). Answers 503 naming what is missing rather than half-sending.
 * Logs carry counts and statuses only, never addresses or content.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const dryRun = new URL(request.url).searchParams.get("dry") === "1";
  const missing = ["SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SUPABASE_URL", ...(dryRun ? [] : ["RESEND_API_KEY"])].filter((k) => !process.env[k]);
  if (missing.length > 0) return NextResponse.json({ skipped: true, reason: "Not configured", missing }, { status: 503 });

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ skipped: true, reason: "Not configured" }, { status: 503 });

  try {
    const result = await runDigestJob(digestDeps(admin), new Date(), {
      dryRun,
      maxSends: Number(process.env.DIGEST_MAX_PER_RUN) || 20,
      throttleMs: 600,
      mailingAddress: mailingAddress(),
    });
    return NextResponse.json({ ok: true, dryRun, mailingAddressSet: mailingAddress() !== null, ...result });
  } catch (err) {
    console.error("[weekly-digest] run failed:", err instanceof Error ? err.message.slice(0, 120) : "unknown");
    return NextResponse.json({ error: "Digest run failed" }, { status: 500 });
  }
}
