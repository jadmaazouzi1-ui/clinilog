import { NextResponse } from "next/server";
import { timingSafeEqual, createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkStripeKey } from "@/lib/billing/keys";
import { aiEnabled } from "@/lib/billing/aiQuota";

// Deep health check for a monitor that can send a header:
//   GET /api/health/deep   Authorization: Bearer <HEALTH_DEEP_SECRET>
// Answers only "ok" or "fail" per dependency: no versions, hosts, counts,
// keys or error text. Without the right secret it is a plain 404, so it does
// not reveal that it exists.
export const dynamic = "force-dynamic";

function authorized(req: Request): boolean {
  const secret = process.env.HEALTH_DEEP_SECRET;
  if (!secret || secret.length < 24) return false;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

async function database(): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  try {
    const { error } = await admin.from("processed_stripe_events").select("id", { head: true, count: "exact" }).limit(1).abortSignal(AbortSignal.timeout(4000));
    return !error;
  } catch {
    return false;
  }
}

export async function GET(req: Request) {
  if (!authorized(req)) return new NextResponse("Not found", { status: 404 });

  const checks = {
    database: await database(),
    billing: checkStripeKey(process.env.STRIPE_SECRET_KEY, process.env.ALLOW_LIVE_BILLING).ok && !!process.env.STRIPE_WEBHOOK_SECRET,
    email: !!process.env.RESEND_API_KEY,
    ai: aiEnabled() && !!process.env.GEMINI_API_KEY,
    rateLimits: !!process.env.RATE_LIMIT_SECRET,
    cron: !!process.env.CRON_SECRET,
  };
  const ok = Object.values(checks).every(Boolean);
  const body = Object.fromEntries(Object.entries(checks).map(([k, v]) => [k, v ? "ok" : "fail"]));
  return NextResponse.json({ status: ok ? "ok" : "degraded", ...body }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
