"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AI_USAGE_EVENT, type AiUsageDetail } from "./aiUsageEvents";

/** "3 of 5 AI generations used this month", kept current as the user generates. */
export default function AiUsageMeter({ initial = null }: { initial?: AiUsageDetail | null }) {
  const [usage, setUsage] = useState<AiUsageDetail | null>(initial);

  useEffect(() => {
    const on = (e: Event) => setUsage((e as CustomEvent<AiUsageDetail>).detail);
    window.addEventListener(AI_USAGE_EVENT, on);
    let live = true;
    if (!initial) {
      fetch("/api/billing/usage")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (live && j?.usage) setUsage((u) => u ?? j.usage); })
        .catch(() => {});
    }
    return () => {
      live = false;
      window.removeEventListener(AI_USAGE_EVENT, on);
    };
  }, [initial]);

  if (!usage) return null;
  const used = Math.min(usage.used, usage.limit);
  return (
    <p className="text-xs ai-usage" style={{ color: "var(--text-muted)" }} aria-live="polite">
      <span className="tnum">{used}</span> of <span className="tnum">{usage.limit}</span> AI generations used this month
      {usage.plan === "free" && (
        <>
          {". "}
          <Link href="/pricing" className="link">Upgrade for more</Link>
        </>
      )}
    </p>
  );
}
