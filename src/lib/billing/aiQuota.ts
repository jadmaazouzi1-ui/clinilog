import "server-only";
import { logSecurityEvent } from "@/lib/log";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEntitlements } from "./entitlements";
import { AI_GLOBAL_DAILY_MAX_DEFAULT, nextMonthlyReset, type AiFeature, type PlanId } from "./plans";
import { secondsUntilUtcMidnight } from "@/lib/http";

export interface AiUsage {
  used: number;
  limit: number;
  plan: PlanId;
  resetsAt: string;
}

export interface AiTicket {
  userId: string;
  feature: AiFeature;
  periodStart: string;
  day: string;
  usage: AiUsage;
}

type Begin = { ok: true; ticket: AiTicket } | { ok: false; response: NextResponse };

export function aiEnabled(): boolean {
  return process.env.AI_ENABLED !== "false";
}

function globalDailyMax(): number {
  const n = Number(process.env.AI_GLOBAL_DAILY_MAX);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : AI_GLOBAL_DAILY_MAX_DEFAULT;
}

const UNAVAILABLE = "AI features are paused for now. Your entries are safe, and everything else works as usual. Please try again later.";

/**
 * Call right before the Gemini request. Checks the kill switch, the plan's
 * input cap, and then reserves one generation in a single locked database
 * operation (reserve_ai_generation) that enforces the monthly, daily and
 * global limits together. Call refundAi(ticket) if the provider call fails.
 */
export async function beginAi(userId: string, feature: AiFeature, inputChars = 0): Promise<Begin> {
  if (!aiEnabled()) {
    return { ok: false, response: NextResponse.json({ error: UNAVAILABLE, code: "ai_disabled" }, { status: 503 }) };
  }

  const ent = await getEntitlements(userId);
  if (inputChars > ent.ai.maxInputChars) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Please keep each message under ${ent.ai.maxInputChars.toLocaleString("en-US")} characters.`, code: "ai_input_too_long" },
        { status: 413 }
      ),
    };
  }

  const admin = createAdminClient();
  if (!admin) {
    console.error("[ai-quota] SUPABASE_SERVICE_ROLE_KEY is not set; AI usage cannot be counted, so AI is off");
    return { ok: false, response: NextResponse.json({ error: UNAVAILABLE, code: "ai_disabled" }, { status: 503 }) };
  }

  const { data, error } = await admin.rpc("reserve_ai_generation", {
    p_user: userId,
    p_feature: feature,
    p_month_max: ent.ai.perMonth,
    p_day_max: ent.ai.perDay,
    p_global_max: globalDailyMax(),
  });
  if (error || !data) {
    console.error("[ai-quota] reserve failed:", error?.code ?? "no data");
    return { ok: false, response: NextResponse.json({ error: UNAVAILABLE, code: "ai_disabled" }, { status: 503 }) };
  }

  const r = data as { ok: boolean; reason?: "month" | "day" | "global"; used: number; period_start: string; day?: string };
  const monthReset = nextMonthlyReset();
  const usage: AiUsage = { used: r.used, limit: ent.ai.perMonth, plan: ent.plan, resetsAt: monthReset.toISOString() };

  if (!r.ok) {
    logSecurityEvent(r.reason === "global" ? "ai.global_cap_reached" : "ai.limit_reached", { userId, action: feature, reason: r.reason });
    if (r.reason === "global") {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "AI features have reached today's limit for everyone. They come back tomorrow.", code: "ai_global_limit", usage },
          { status: 503, headers: { "Retry-After": String(secondsUntilUtcMidnight()) } }
        ),
      };
    }
    const daily = r.reason === "day";
    const resetsAt = daily ? new Date(Date.now() + secondsUntilUtcMidnight() * 1000).toISOString() : usage.resetsAt;
    const retry = daily ? secondsUntilUtcMidnight() : Math.ceil((monthReset.getTime() - Date.now()) / 1000);
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: daily
            ? `You have used today's ${ent.ai.perDay} AI generations. More tomorrow.`
            : `You have used all ${ent.ai.perMonth} AI generations for this month.`,
          code: "ai_limit",
          reason: r.reason,
          usage: { ...usage, resetsAt },
          upgradeUrl: ent.plan === "free" ? "/pricing" : null,
        },
        { status: 429, headers: { "Retry-After": String(Math.max(1, retry)) } }
      ),
    };
  }

  return {
    ok: true,
    ticket: { userId, feature, periodStart: r.period_start, day: r.day ?? new Date().toISOString().slice(0, 10), usage },
  };
}

/** Gives the generation back after a provider error. Never throws. */
export async function refundAi(ticket: AiTicket): Promise<void> {
  try {
    const admin = createAdminClient();
    if (!admin) return;
    const { error } = await admin.rpc("refund_ai_generation", {
      p_user: ticket.userId,
      p_feature: ticket.feature,
      p_period: ticket.periodStart,
      p_day: ticket.day,
    });
    if (error) console.error("[ai-quota] refund failed:", error.code);
  } catch (err) {
    console.error("[ai-quota] refund failed:", err instanceof Error ? err.message : "unknown");
  }
}

/** Current month's usage for meters, read through the user's own session (RLS). */
export async function readAiUsage(
  db: SupabaseClient,
  userId: string,
  limit: number,
  plan: PlanId
): Promise<AiUsage> {
  const now = new Date();
  const period = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const { data } = await db.from("ai_usage").select("count").eq("user_id", userId).eq("period_start", period).maybeSingle();
  return { used: (data?.count as number | undefined) ?? 0, limit, plan, resetsAt: nextMonthlyReset(now).toISOString() };
}
