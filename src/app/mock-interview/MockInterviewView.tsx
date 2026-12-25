"use client";

import { useState } from "react";
import AiUsageMeter from "@/components/billing/AiUsageMeter";
import AiLimitNotice from "@/components/billing/AiLimitNotice";
import { aiLimitFrom, publishAiUsage, type AiErrorPayload } from "@/components/billing/aiUsageEvents";
import { AiDisclosure, Loading } from "@/components/ui";
import SafetySupport from "@/components/ai/SafetySupport";

interface Q { question: string; why: string }
interface Questions { traditional: Q[]; mmi: Q[] }

function Block({ title, items }: { title: string; tab?: number; items: Q[] }) {
  if (!items?.length) return null;
  return (
    <>
      <p className="section-title flex items-center gap-2">{title}</p>
      <div style={{ marginBottom: "var(--sp-3)" }}>
        {items.map((q, i) => (
          <div
            key={i}
            style={{ padding: "10px 0 10px 10px", borderBottom: "1px solid var(--border)", borderLeft: "2px solid var(--border-strong)" }}
          >
            <p className="text-sm" style={{ color: "var(--text)", lineHeight: 1.6 }}>
              <span className="tnum" style={{ color: "var(--text-muted)", marginRight: 8 }}>
                {String(i + 1)}
              </span>
              {q.question}
            </p>
            {q.why && (
              <p className="text-xs" style={{ color: "var(--text-muted)", marginTop: 4, fontStyle: "italic" }}>
                {q.why}
              </p>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

export default function MockInterviewView({ ready }: { ready: boolean }) {
  const [questions, setQuestions] = useState<Questions | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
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
      const res = await fetch("/api/mock-interview", { method: "POST" });
      const data = await res.json();
      if (data.crisis) { setSafety({ kind: "block" }); return; }
      if (data.outOfScope) { setSafety({ kind: "note", message: data.message }); return; }
      publishAiUsage(data);
      const lim = aiLimitFrom(data);
      if (lim) {
        setLimit(lim);
      } else if (data.questions) {
        setQuestions(data.questions);
        if (data.safetyNote) setSafety({ kind: "note" });
        if (typeof data.remaining === "number") setRemaining(data.remaining);
      } else {
        setError(data.error ?? `Request failed (${res.status}).`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reach the question service.");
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
          {questions ? "Regenerate" : "Generate questions"}
        </button>
        <span className="meta">
          {remaining === null ? "10 sets a day" : `${remaining} ${remaining === 1 ? "set" : "sets"} left today`}
        </span>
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
        <div className="card" style={{ padding: "var(--sp-2)", marginBottom: "var(--sp-2)", borderLeft: "2px solid var(--danger)" }}>
          <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: 6 }}>{error}</p>
        </div>
      )}

      {questions && !loading && (
        <div className="card" style={{ padding: "var(--sp-4) var(--sp-3)" }}>
          <p className="meta" style={{ marginBottom: "var(--sp-2)" }}>Practice questions from a language model, built from your entries. Real interviews will differ.</p>
          <Block title="Traditional" tab={1} items={questions.traditional} />
          <hr className="rule" />
          <Block title="MMI scenarios" tab={2} items={questions.mmi} />
        </div>
      )}
    </>
  );
}
