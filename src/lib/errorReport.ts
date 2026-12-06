/**
 * Server error reporting without an SDK. When SENTRY_DSN is set (Sentry's
 * free tier is enough), each server error is sent to Sentry's envelope
 * endpoint. Nothing personal goes with it: no headers, no cookies, no query
 * string, no request body, only the route, the error message and its stack.
 * Without SENTRY_DSN this only writes one line to the server log.
 */
type Where = { path: string; method: string; routePath?: string; routeType?: string };

function parseDsn(dsn: string): { endpoint: string; key: string } | null {
  try {
    const u = new URL(dsn);
    const project = u.pathname.replace(/^\/+/, "");
    if (!u.username || !project) return null;
    return { endpoint: `${u.protocol}//${u.host}/api/${project}/envelope/`, key: u.username };
  } catch {
    return null;
  }
}

export async function reportServerError(err: unknown, where: Where): Promise<void> {
  const message = err instanceof Error ? err.message : String(err);
  const path = where.path.split("?")[0].slice(0, 200);
  console.error(`[server-error] ${where.method} ${path}: ${message.slice(0, 300)}`);

  const dsn = process.env.SENTRY_DSN;
  const target = dsn ? parseDsn(dsn) : null;
  if (!target) return;

  const eventId = crypto.randomUUID().replace(/-/g, "");
  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: "node",
    level: "error",
    environment: process.env.CONTEXT ?? process.env.NODE_ENV ?? "production",
    transaction: where.routePath ?? path,
    tags: { method: where.method, route_type: where.routeType ?? "unknown" },
    exception: {
      values: [
        {
          type: err instanceof Error ? err.name : "Error",
          value: message.slice(0, 1000),
          stacktrace: err instanceof Error && err.stack ? { frames: [{ function: err.stack.slice(0, 4000) }] } : undefined,
        },
      ],
    },
  };
  const body = [JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() }), JSON.stringify({ type: "event" }), JSON.stringify(event)].join("\n");
  try {
    await fetch(target.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${target.key}, sentry_client=cliniclog/1.0`,
      },
      body,
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Reporting must never turn one error into two.
  }
}
