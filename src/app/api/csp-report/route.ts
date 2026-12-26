import { NextResponse } from "next/server";
import { logEvent } from "@/lib/log";

// Receives Content-Security-Policy violation reports from browsers. Only the
// violated directive and whether the blocked source was inline, eval, the same
// site or another site is logged: never the page URL (it can hold query
// strings), the blocked URL or a code sample. Always answers 204.
const MAX = 8 * 1024;

type Report = { "effective-directive"?: string; effectiveDirective?: string; "violated-directive"?: string; "blocked-uri"?: string; blockedURL?: string };

function sourceKind(blocked: string | undefined): string {
  if (!blocked) return "unknown";
  if (blocked === "inline" || blocked === "eval" || blocked === "self" || blocked === "data" || blocked === "blob") return blocked;
  return /^https?:/.test(blocked) ? "external" : "other";
}

export async function POST(req: Request) {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > MAX) return new NextResponse(null, { status: 204 });
  try {
    const text = (await req.text()).slice(0, MAX);
    const parsed = JSON.parse(text) as unknown;
    const reports: Report[] = Array.isArray(parsed)
      ? parsed.slice(0, 10).map((r) => (r as { body?: Report }).body ?? {})
      : [((parsed as { "csp-report"?: Report })["csp-report"] ?? {})];
    for (const r of reports) {
      const directive = (r["effective-directive"] ?? r.effectiveDirective ?? r["violated-directive"] ?? "unknown").split(" ")[0];
      logEvent("warn", "csp.violation", { reason: directive, outcome: sourceKind(r["blocked-uri"] ?? r.blockedURL) });
    }
  } catch {
    // Malformed reports are ignored.
  }
  return new NextResponse(null, { status: 204 });
}
