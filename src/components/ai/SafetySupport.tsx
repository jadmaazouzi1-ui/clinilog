import Link from "next/link";
import { SUPPORT_RESPONSE } from "@/lib/ai/supportCopy";

/**
 * The static supportive response from the AI safety layer.
 * "block": generation stopped; the full message and every resource.
 * "note": shown beside an answer when the input might be about the student;
 * short, calm and non-blocking.
 * Static text only. Never pass model output in here.
 */
export default function SafetySupport({ variant }: { variant: "block" | "note" }) {
  if (variant === "note") {
    return (
      <aside className="notice" aria-label="Support resources" style={{ marginTop: "var(--sp-15)" }}>
        <p className="text-sm">
          If any of this is about you and you are struggling, support is free and open now: call or text{" "}
          <a href="tel:988" className="link">988</a>, or text HOME to <a href="sms:741741?&body=HOME" className="link">741741</a>.{" "}
          <Link href="/help/struggling" className="link">More help</Link>
        </p>
      </aside>
    );
  }
  return (
    <section className="notice" role="alert" aria-labelledby="safety-support-title" style={{ padding: "var(--sp-2)" }}>
      <h2 id="safety-support-title" className="text-lg font-semibold" style={{ marginBottom: "var(--sp-1)" }}>
        {SUPPORT_RESPONSE.title}
      </h2>
      {SUPPORT_RESPONSE.body.map((p) => (
        <p key={p} className="text-sm" style={{ marginBottom: "var(--sp-1)" }}>{p}</p>
      ))}
      <ul style={{ marginTop: "var(--sp-15)", display: "grid", gap: "var(--sp-1)" }}>
        {SUPPORT_RESPONSE.resources.map((r) => (
          <li key={r.label}>
            <a href={r.href} className="link font-semibold" {...(r.href.startsWith("http") ? { rel: "noopener noreferrer" } : {})}>
              {r.label}
            </a>
            <span className="text-sm" style={{ color: "var(--text-muted)" }}> {r.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
