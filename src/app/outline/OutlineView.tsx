"use client";

import { useState } from "react";
import AiUsageMeter from "@/components/billing/AiUsageMeter";
import AiLimitNotice from "@/components/billing/AiLimitNotice";
import { aiLimitFrom, publishAiUsage, type AiErrorPayload } from "@/components/billing/aiUsageEvents";
import { AiDisclosure, Loading } from "@/components/ui";
import SafetySupport from "@/components/ai/SafetySupport";

interface Outline {
  hook: string;
  themes: { title: string; evidence: string; development: string }[];
  closing: string;
  watch_out: string;
}

export default function OutlineView({ ready }: { ready: boolean }) {
  const [outline, setOutline] = useState<Outline | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState<AiErrorPayload | null>(null);
  const [safety, setSafety] = useState<{ kind: "block" | "note"; message?: string } | null>(null);

  async function generate() {
    setLoading(true);
    setError(null);
    setLimit(null);
    setSafety(null);
    try {
      const res = await fetch("/api/outline", { method: "POST" });
      const data = await res.json();
      if (data.crisis) { setSafety({ kind: "block" }); return; }
      if (data.outOfScope) { setSafety({ kind: "note", message: data.message }); return; }
      publishAiUsage(data);
      const lim = aiLimitFrom(data);
      if (lim) setLimit(lim);
      else if (data.outline) { setOutline(data.outline); if (data.safetyNote) setSafety({ kind: "note" }); }
      else setError(data.error ?? `Request failed (${res.status}).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reach the outline service.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="flex items-center gap-3 flex-wrap" style={{ marginBottom: "var(--sp-3)" }}>
        <button
          onClick={generate}
          disabled={loading || !ready}
          className="btn btn-primary"
        >
          {outline ? "Regenerate outline" : "Generate outline"}
        </button>
        <span className="meta">10 outlines a day</span>
      </div>
      <AiUsageMeter />
      <div style={{ marginTop: "calc(var(--sp-3) * -1 + var(--sp-1))", marginBottom: "var(--sp-3)" }}>
        <AiDisclosure what="your archetype and up to 12 entries, with the start of each description and reflection," />
      </div>

      {loading && (
        <div className="card" style={{ padding: "var(--sp-3)", marginBottom: "var(--sp-2)" }}>
          <Loading label="Reading your record" />
        </div>
      )}

      {limit && <div style={{ marginBottom: "var(--sp-2)" }}><AiLimitNotice payload={limit} /></div>}

      {safety && (
        <div style={{ marginBottom: "var(--sp-2)" }}>
          {safety.kind === "block" ? (
            <SafetySupport variant="block" />
          ) : (
            <div className="card" style={{ padding: "var(--sp-2)" }}>
              <p className="text-sm">{safety.message}</p>
              <SafetySupport variant="note" />
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          className="card"
          style={{ padding: "var(--sp-2)", marginBottom: "var(--sp-2)", borderLeft: "2px solid var(--danger)" }}
        >
          <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: 6 }}>{error}</p>
        </div>
      )}

      {outline && !loading && (
        <div className="card" style={{ padding: "var(--sp-4) var(--sp-3)" }}>
          <p className="meta" style={{ marginBottom: "var(--sp-2)" }}>A draft from a language model, built from your entries. It can be wrong. Use it to plan, then write the statement yourself.</p>
          <p className="section-title flex items-center gap-2">Opening hook</p>
          <p className="text-sm" style={{ color: "var(--text)", lineHeight: 1.7, marginBottom: "var(--sp-3)" }}>
            {outline.hook}
          </p>

          <hr className="rule" />

          <p className="section-title flex items-center gap-2">Body themes</p>
          {outline.themes?.map((t, i) => (
            <div key={i} style={{ marginBottom: "var(--sp-3)", paddingLeft: 10, borderLeft: "2px solid var(--border-strong)" }}>
              <p className="text-sm font-bold" style={{ color: "var(--text)" }}>
                {String(i + 1)}. {t.title}
              </p>
              <p className="meta" style={{ margin: "3px 0 5px" }}>EVIDENCE: {t.evidence}</p>
              <p className="text-sm" style={{ color: "var(--text-muted)", lineHeight: 1.7 }}>{t.development}</p>
            </div>
          ))}

          <hr className="rule" />

          <p className="section-title flex items-center gap-2">Closing</p>
          <p className="text-sm" style={{ color: "var(--text)", lineHeight: 1.7, marginBottom: "var(--sp-3)" }}>
            {outline.closing}
          </p>

          {outline.watch_out && (
            <div
              style={{
                padding: "10px var(--sp-2)",
                border: "1px solid var(--border-strong)",
                borderRadius: "var(--radius)",
              }}
            >
              <p className="meta" style={{ marginBottom: 4 }}>Watch for</p>
              <p className="text-sm" style={{ color: "var(--text-muted)", lineHeight: 1.6 }}>{outline.watch_out}</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}
