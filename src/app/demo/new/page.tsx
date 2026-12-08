"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import ExperienceForm from "@/app/dashboard/ExperienceForm";
import { Notice } from "@/components/ui";
import { useDemo } from "@/components/demo/DemoProvider";
import { parseDateAny, parseDateNotFuture, parseHours, sanitizeOptional, sanitizeText } from "@/lib/sanitize";
import type { ExperienceType } from "@/lib/types";

const TYPES: ExperienceType[] = ["clinical_work", "shadowing", "research", "volunteer", "other"];

/** The real Log hours form. Saving adds the entry to this tab only. */
export default function DemoNewPage() {
  const router = useRouter();
  const { addExperience } = useDemo();
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  function save(formData: FormData) {
    const title = sanitizeText(formData.get("title"), 200);
    const organization = sanitizeText(formData.get("organization"), 200);
    const rawType = String(formData.get("experience_type") ?? "");
    const type = (TYPES as string[]).includes(rawType) ? (rawType as ExperienceType) : "other";
    const start = parseDateNotFuture(formData.get("start_date"));
    const end = parseDateAny(formData.get("end_date"));
    const hours = parseHours(formData.get("hours"));
    if (!title || !organization) return setError("Add what you did and where.");
    if (!start) return setError("Add a start date that is not in the future.");
    if (end && end < start) return setError("The end date is before the start date.");
    if (hours === null) return setError("Enter hours between 0.1 and 1,000.");
    const now = new Date().toISOString();
    seq.current += 1;
    addExperience({
      id: `visitor-${seq.current}-${Date.now()}`,
      user_id: "sample-visitor",
      title,
      organization,
      type,
      start_date: start,
      end_date: end,
      hours,
      description: sanitizeOptional(formData.get("description"), 4000) ?? "",
      reflection: sanitizeOptional(formData.get("reflection"), 4000),
      created_at: now,
      updated_at: now,
    });
    router.push("/demo");
  }

  return (
    <main className="page">
      <Link href="/demo" className="link text-sm">Back to Overview</Link>
      <h1 className="text-2xl" style={{ margin: "var(--sp-15) 0 var(--sp-h)" }}>Log hours</h1>
      <p className="text-sm" style={{ color: "var(--text-muted)", marginBottom: "var(--sp-3)", maxWidth: "60ch" }}>
        Try the form. In sample mode the entry is added to the totals in this tab only, nothing is sent or saved, and it
        disappears when you refresh.
      </p>
      {error && (
        <div style={{ marginBottom: "var(--sp-3)" }}>
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      <ExperienceForm action={save} submitLabel="Add to sample" cancelHref="/demo" />
    </main>
  );
}
