"use client";

import Link from "next/link";
import { Notice } from "@/components/ui";
import { useDemo } from "./DemoProvider";
import { trackDemoSignup } from "./DemoTrack";

/** Shown once the visitor has added an entry. */
export default function AddedNote() {
  const { added } = useDemo();
  if (!added) return null;
  return (
    <div role="status" style={{ padding: "var(--sp-3) var(--sp-3) 0" }}>
      <Notice tone="info">
        Sample mode. Create an account to save your own entries.{" "}
        <Link href="/auth/signup" className="link" onClick={trackDemoSignup}>Create account</Link>
      </Notice>
    </div>
  );
}
