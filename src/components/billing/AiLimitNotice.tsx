"use client";

import Link from "next/link";
import type { AiErrorPayload } from "./aiUsageEvents";

function day(iso?: string) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
}

/** Turns a limit response into a calm message, with an upgrade link for Free users. */
export default function AiLimitNotice({ payload }: { payload: AiErrorPayload }) {
  const resets = day(payload.usage?.resetsAt);
  const showUpgrade = payload.code === "ai_limit" && payload.usage?.plan === "free";
  return (
    <div className="notice notice-warning" role="status">
      <p className="notice-title">{payload.error ?? "AI is not available right now."}</p>
      <p>
        {payload.code === "ai_limit" && resets && <>Your AI generations reset on {resets}. </>}
        {showUpgrade && (
          <>
            Pro includes 100 a month.{" "}
            <Link href="/pricing" className="btn btn-sm btn-primary">See Pro</Link>
          </>
        )}
      </p>
    </div>
  );
}
