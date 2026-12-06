"use client";

import Link from "next/link";

/** Inline note under a PDF button when the export needs Pro or hit a limit. */
export default function PdfGateNote({ message, upgrade }: { message: string | null; upgrade?: boolean }) {
  if (!message) return null;
  return (
    <p className="text-xs" role="status" style={{ color: "var(--text-muted)", marginTop: "var(--sp-1)" }}>
      {message}
      {upgrade && (
        <>
          {" "}
          <Link href="/pricing" className="link">See plans</Link>
        </>
      )}
    </p>
  );
}
