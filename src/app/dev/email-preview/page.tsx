import { notFound } from "next/navigation";
import { sampleDigest } from "@/lib/digest/sample";

export const metadata = { description: "Development preview of ClinicLog MD emails.", robots: { index: false } };
export const dynamic = "force-dynamic";

/**
 * Local preview of the weekly digest and the paused email, in frames sized
 * like Gmail on the web (600px) and Apple Mail on an iPhone (375px), light
 * and dark. Sample data only. Not available in production.
 */
export default function EmailPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const { digest, paused } = sampleDigest("http://localhost:3000");
  const frames = [
    { label: "Gmail web, light", width: 640, scheme: "light", html: digest.html },
    { label: "Gmail web, dark", width: 640, scheme: "dark", html: digest.html },
    { label: "Apple Mail iPhone, light", width: 375, scheme: "light", html: digest.html },
    { label: "Apple Mail iPhone, dark", width: 375, scheme: "dark", html: digest.html },
    { label: "Paused email, light", width: 640, scheme: "light", html: paused.html },
    { label: "Paused email, Apple Mail dark", width: 375, scheme: "dark", html: paused.html },
  ];
  return (
    <main className="page">
      <h1 className="text-2xl">Email preview</h1>
      <p className="text-sm" style={{ color: "var(--text-muted)", margin: "var(--sp-h) 0 var(--sp-3)" }}>
        Subject: <strong>{digest.subject}</strong>. Preheader: {digest.preheader}
      </p>
      <div className="flex flex-wrap gap-4" style={{ alignItems: "flex-start" }}>
        {frames.map((f) => (
          <figure key={f.label} style={{ margin: 0 }}>
            <figcaption className="text-xs" style={{ color: "var(--text-muted)", marginBottom: 4 }}>{f.label}</figcaption>
            <iframe
              title={f.label}
              srcDoc={f.html}
              sandbox=""
              data-scheme={f.scheme}
              style={{ width: f.width, height: 1100, border: "1px solid var(--border)", colorScheme: f.scheme, background: "var(--surface)" }}
            />
          </figure>
        ))}
      </div>
      <h2 className="section-title" style={{ marginTop: "var(--sp-4)" }}>Plain text</h2>
      <pre className="text-xs" style={{ whiteSpace: "pre-wrap", border: "1px solid var(--border)", padding: "var(--sp-2)" }}>{digest.text}</pre>
    </main>
  );
}
