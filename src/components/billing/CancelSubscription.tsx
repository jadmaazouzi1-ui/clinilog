"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * In-app Cancel subscription. Click 1 opens one confirmation that states the
 * exact date Pro stays on until. Click 2 cancels at the end of the paid
 * period. Nothing else stands before the cancel: no questions, offers or extra steps. An
 * optional "tell us why" box appears only after it is done.
 */
export default function CancelSubscription({ endsOn }: { endsOn: string | null }) {
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "confirm" | "done">("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [endsAt, setEndsAt] = useState<string | null>(endsOn);
  const [reason, setReason] = useState("");
  const [reasonSent, setReasonSent] = useState(false);
  const confirmRef = useRef<HTMLHeadingElement>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  // Focus goes back to the Cancel button after "Keep Pro", not on first render.
  const returnFocus = useRef(false);

  useEffect(() => {
    if (step === "confirm") confirmRef.current?.focus();
    if (step === "done") doneRef.current?.focus();
    if (step === "idle" && returnFocus.current) openRef.current?.focus();
  }, [step]);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json.error === "string" ? json.error : "Something went wrong. Please try again, or use Manage billing.");
        return;
      }
      if (typeof json.endsAt === "string") setEndsAt(formatDay(json.endsAt));
      setStep("done");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again, or use Manage billing.");
    } finally {
      setBusy(false);
    }
  }

  async function sendReason() {
    if (!reason.trim()) return;
    const res = await fetch("/api/billing/cancel-reason", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: reason.trim() }) });
    if (res.ok) setReasonSent(true);
  }

  if (step === "done") {
    return (
      <div className="notice" role="status" style={{ marginTop: "var(--sp-2)" }}>
        <p ref={doneRef} tabIndex={-1} className="notice-title" style={{ outline: "none" }}>Your subscription is cancelled</p>
        <p>
          You will not be charged again. Pro stays on until {endsAt ?? "the end of the period you paid for"}, then your account
          moves to Free. Nothing is deleted. A confirmation email is on its way.
        </p>
        {reasonSent ? (
          <p className="text-sm" style={{ marginTop: "var(--sp-1)" }}>Thank you for telling us.</p>
        ) : (
          <div style={{ marginTop: "var(--sp-15)" }}>
            <label htmlFor="cancel-reason" className="label">Tell us why (optional)</label>
            <textarea id="cancel-reason" className="field" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
            <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: "var(--sp-1)" }} disabled={!reason.trim()} onClick={sendReason}>
              Send
            </button>
          </div>
        )}
      </div>
    );
  }

  if (step === "confirm") {
    return (
      <section className="card" aria-labelledby="cancel-confirm-title" style={{ marginTop: "var(--sp-2)", padding: "var(--sp-2)" }}>
        <h3 id="cancel-confirm-title" ref={confirmRef} tabIndex={-1} className="text-base font-semibold" style={{ outline: "none" }}>
          Cancel Pro?
        </h3>
        <p className="text-sm" style={{ margin: "var(--sp-1) 0 var(--sp-2)" }}>
          Pro stays on until {endsOn ?? "the end of the period you paid for"}. You will not be charged again. After that your account
          moves to Free, and nothing you saved is deleted.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-danger" onClick={cancel} disabled={busy}>
            {busy ? "Cancelling" : "Cancel subscription"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => { returnFocus.current = true; setStep("idle"); }} disabled={busy}>
            Keep Pro
          </button>
        </div>
        {error && <p className="text-sm" role="alert" style={{ color: "var(--danger)", marginTop: "var(--sp-1)" }}>{error}</p>}
      </section>
    );
  }

  return (
    <button ref={openRef} type="button" className="btn btn-secondary" onClick={() => setStep("confirm")}>
      Cancel subscription
    </button>
  );
}

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}
