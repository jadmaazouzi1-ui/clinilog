import type { Metadata } from "next";
import Link from "next/link";
import PublicPage from "@/components/PublicPage";
import { SUPPORT_RESPONSE } from "@/lib/ai/supportCopy";

export const metadata: Metadata = {
  description: "Free, confidential support lines you can reach right now, in the United States and elsewhere.",
};

// Static on purpose: no sign-in, no tracking, nothing stored. The resources
// are the same ones the AI safety layer shows (src/lib/ai/supportCopy.ts).
export default function StrugglingPage() {
  return (
    <PublicPage>
      <article className="measure">
        <h1 className="text-3xl">If you are struggling</h1>
        <p style={{ color: "var(--text-muted)", marginTop: "var(--sp-2)" }}>
          Applying to medical school is a lot, and sometimes it is more than a lot. If you are thinking about hurting
          yourself, feel unsafe, or just need someone to talk to, a trained person can help right now, for free.
        </p>

        <h2 className="section-title" style={{ marginTop: "var(--sp-4)" }}>Reach someone now</h2>
        <ul style={{ marginTop: "var(--sp-15)", display: "grid", gap: "var(--sp-15)" }}>
          {SUPPORT_RESPONSE.resources.map((r) => (
            <li key={r.label} className="card" style={{ padding: "var(--sp-2)" }}>
              <a href={r.href} className="link text-lg font-semibold" {...(r.href.startsWith("http") ? { rel: "noopener noreferrer" } : {})}>
                {r.label}
              </a>
              <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: 4 }}>{r.detail}</p>
            </li>
          ))}
        </ul>

        <h2 className="section-title" style={{ marginTop: "var(--sp-4)" }}>What ClinicLog MD can and cannot do</h2>
        <p style={{ marginTop: "var(--sp-15)" }}>
          ClinicLog MD is a tool for tracking hours and planning applications. Its AI features are not a counselor
          and do not give medical or mental health advice. If something you type to them sounds like you may be in
          crisis, they stop and show these same resources instead of answering. We keep only a record that this
          happened and in which feature, never the words.
        </p>
        <p style={{ marginTop: "var(--sp-15)" }}>
          Your school likely has free counseling for students too. Look for &ldquo;counseling center&rdquo; or
          &ldquo;student health&rdquo; on its website.
        </p>
        <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: "var(--sp-3)" }}>
          <Link href="/" className="link">Back to ClinicLog MD</Link> whenever you are ready.
        </p>
      </article>
    </PublicPage>
  );
}
