// Lets AI screens tell every usage meter on the page about a new count,
// without a shared store. Detail is the `usage` object the AI routes return.
export const AI_USAGE_EVENT = "cliniclog:ai-usage";

export interface AiUsageDetail {
  used: number;
  limit: number;
  plan: "free" | "pro";
  resetsAt: string;
}

export interface AiErrorPayload {
  error?: string;
  code?: string;
  reason?: "month" | "day";
  usage?: AiUsageDetail;
  upgradeUrl?: string | null;
}

export function publishAiUsage(json: unknown) {
  const usage = (json as { usage?: AiUsageDetail } | null)?.usage;
  if (usage && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<AiUsageDetail>(AI_USAGE_EVENT, { detail: usage }));
  }
}

/** The error body of a limit response, or null for any other error. */
export function aiLimitFrom(json: unknown): AiErrorPayload | null {
  const j = json as AiErrorPayload | null;
  if (!j || !j.code) return null;
  if (j.code === "ai_limit" || j.code === "ai_global_limit" || j.code === "ai_disabled") {
    publishAiUsage(j);
    return j;
  }
  return null;
}
