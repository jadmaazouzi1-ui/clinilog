import { reportServerError } from "@/lib/errorReport";

/**
 * Structured logs. One JSON line per event, built only from the fields below:
 * ids, names, counts and codes. There is deliberately no free-text field, so
 * an email address, IP address, password, entry text or AI content cannot end
 * up in a log by accident. Netlify keeps function logs for its own retention
 * period (see MONITORING.md); nothing here is stored by the app.
 */
export type LogFields = {
  requestId?: string | null;
  userId?: string | null;
  route?: string;
  action?: string;
  outcome?: string;
  reason?: string;
  status?: number;
  count?: number;
};

export type SecurityEvent =
  | "auth.login_failed"
  | "auth.password_reset_requested"
  | "auth.signup_rejected"
  | "rate_limit.hit"
  | "csrf.origin_rejected"
  | "webhook.signature_failed"
  | "webhook.user_mismatch"
  | "ai.limit_reached"
  | "ai.global_cap_reached"
  | "ai.safety_blocked";

/** Events worth a person's attention right away: also sent to Sentry when SENTRY_DSN is set. */
const ALERT: ReadonlySet<SecurityEvent> = new Set(["webhook.signature_failed", "webhook.user_mismatch", "ai.global_cap_reached"]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[\w.:/-]{1,80}$/;

function clean(fields: LogFields): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (fields.requestId && TOKEN.test(fields.requestId)) out.requestId = fields.requestId;
  if (fields.userId && UUID.test(fields.userId)) out.userId = fields.userId;
  for (const k of ["route", "action", "outcome", "reason"] as const) {
    const v = fields[k];
    if (typeof v === "string" && TOKEN.test(v)) out[k] = v;
  }
  for (const k of ["status", "count"] as const) {
    const v = fields[k];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

export function logEvent(level: "info" | "warn" | "error", event: string, fields: LogFields = {}): void {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event: TOKEN.test(event) ? event : "invalid_event", ...clean(fields) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export function logSecurityEvent(event: SecurityEvent, fields: LogFields = {}): void {
  const alert = ALERT.has(event);
  logEvent(alert ? "error" : "warn", event, fields);
  if (alert) void reportServerError(new Error(`security event: ${event}`), { path: fields.route ?? "/", method: "EVENT", routeType: "security" });
}

/** Netlify's per-request id, for joining log lines from one request. */
export function requestIdFrom(headers: Headers): string | null {
  return headers.get("x-nf-request-id") ?? headers.get("x-request-id");
}
