import type { SupabaseClient } from "@supabase/supabase-js";
import { logSecurityEvent } from "@/lib/log";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
}

// Per-user daily quotas. Counters live in Supabase (user_rate_limits) and are
// incremented atomically by a SECURITY DEFINER function, so clients cannot
// reset or spoof them. Window is seconds.
export const USER_LIMITS = {
  advisor:    { max: 20, window: 86400 },
  archetype:  { max: 3,  window: 86400 },
  csv_import: { max: 3,  window: 86400 },
  pdf_export: { max: 10, window: 86400 },
  outline:    { max: 10, window: 86400 },
  mock_interview: { max: 10, window: 86400 },
  data_export: { max: 5, window: 86400 },
  feedback:   { max: 3,  window: 86400 },
  settings:   { max: 60, window: 86400 },
  billing:    { max: 20, window: 86400 },
  contact:    { max: 10, window: 86400 },
} as const;

export type UserLimitAction = keyof typeof USER_LIMITS;

/**
 * Actions that cost real money per call. If the limiter itself fails these
 * deny rather than allow: an outage turning into unmetered paid API calls is
 * a worse failure than the feature being briefly unavailable.
 */
const FAIL_CLOSED: ReadonlySet<string> = new Set([
  "advisor",
  "archetype",
  "outline",
  "mock_interview",
]);

export async function checkUserRateLimit(
  supabase: SupabaseClient,
  action: UserLimitAction
): Promise<RateLimitResult> {
  const { max, window } = USER_LIMITS[action];
  const { data, error } = await supabase.rpc("check_user_rate_limit", {
    p_action: action,
    p_max: max,
    p_window_secs: window,
  });
  if (error || !data) {
    console.error(`[rateLimit] rpc failed for ${action}:`, error?.message);
    // Cheap actions fail open so an outage does not take them down; paid
    // ones fail closed so an outage cannot be used to bypass the quota.
    if (FAIL_CLOSED.has(action)) return { allowed: false, remaining: 0 };
    return { allowed: true, remaining: max };
  }
  if (!data.allowed) logSecurityEvent("rate_limit.hit", { action });
  // The key (an IP or email address) is never logged, only the action.
  if (!data.allowed) logSecurityEvent("rate_limit.hit", { action });
  return { allowed: !!data.allowed, remaining: Number(data.remaining ?? 0) };
}

// Pre-auth limits keyed by IP or email (signup / login / forgot-password /
// anonymous story submission).
export type AuthLimitAction =
  | "signup"
  | "signup_email"
  | "login"
  | "login_email"
  | "forgot_password"
  | "forgot_password_ip"
  | "story_submit"
  | "ai_ip"
  | "export_ip"
  | "pageview_ip"
  | "contact_ip"
  | "contact_email"
  | "demo_ip";

/**
 * The database function is callable with the public anon key, because these
 * checks run before anyone is signed in. Without a server-held secret, anyone
 * could call it directly with someone else's key ("email:victim@x.com") and
 * exhaust that person's password-reset quota, or an IP's login quota. The
 * secret proves the call came from this server.
 *
 * If the secret is missing or the function rejects it, the limiter fails open
 * so sign-in keeps working, and logs loudly so the misconfiguration is seen.
 */
export async function checkAuthRateLimit(
  supabase: SupabaseClient,
  key: string,
  action: AuthLimitAction,
  max: number,
  windowSecs: number
): Promise<RateLimitResult> {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret) {
    console.error("[rateLimit] RATE_LIMIT_SECRET is not set; auth rate limits are disabled");
    return { allowed: true, remaining: max };
  }
  const { data, error } = await supabase.rpc("check_auth_rate_limit", {
    p_key: key,
    p_action: action,
    p_max: max,
    p_window_secs: windowSecs,
    p_secret: secret,
  });
  if (error || !data) {
    console.error(`[rateLimit] auth rpc failed for ${action}:`, error?.message);
    return { allowed: true, remaining: max };
  }
  return { allowed: !!data.allowed, remaining: Number(data.remaining ?? 0) };
}

// Client IP for per-IP limits. Only headers the host sets itself can be
// trusted: Netlify sets x-nf-client-connection-ip and overwrites any value a
// client sends. x-vercel-forwarded-for is trusted only when running on
// Vercel; on Netlify a client could set it to anything and get a fresh limit
// with every request. x-forwarded-for is a last resort, last hop only.
export function clientIpFrom(headersList: Headers): string {
  const netlify = headersList.get("x-nf-client-connection-ip");
  if (netlify) return netlify.trim().slice(0, 64);
  if (process.env.VERCEL) {
    const vercel = headersList.get("x-vercel-forwarded-for");
    if (vercel) return vercel.split(",")[0].trim().slice(0, 64);
  }
  const fwd = headersList.get("x-forwarded-for");
  if (fwd) {
    const hops = fwd.split(",").map((h) => h.trim()).filter(Boolean);
    return (hops[hops.length - 1] ?? "unknown").slice(0, 64);
  }
  return "unknown";
}

// Per-IP ceilings on top of the per-user quotas, so one network cannot burn
// through the AI or export budget with many accounts. Set well above what a
// shared school or office network would reach in normal use.
const IP_LIMITS = {
  ai: { action: "ai_ip", max: 150, window: 86400 },
  export: { action: "export_ip", max: 40, window: 86400 },
} as const;

export async function checkIpRateLimit(
  supabase: SupabaseClient,
  headersList: Headers,
  kind: keyof typeof IP_LIMITS
): Promise<RateLimitResult> {
  const l = IP_LIMITS[kind];
  return checkAuthRateLimit(supabase, `ip:${clientIpFrom(headersList)}`, l.action, l.max, l.window);
}
