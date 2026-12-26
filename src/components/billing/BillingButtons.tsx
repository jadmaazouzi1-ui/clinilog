"use client";

import { useState } from "react";

async function go(url: string, body?: unknown): Promise<string | null> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const json = await res.json().catch(() => ({}));
  // Only Stripe's own hosted pages: a tampered response cannot send people elsewhere.
  if (res.ok && typeof json.url === "string" && /^https:\/\/(checkout|billing)\.stripe\.com\//.test(json.url)) {
    window.location.assign(json.url);
    return null;
  }
  return typeof json.error === "string" ? json.error : "Something went wrong. Please try again.";
}

export function UpgradeButton({ interval, label = "Upgrade to Pro", className = "btn btn-primary", acceptedTerms, describedBy }: { interval: "monthly" | "annual"; label?: string; className?: string; acceptedTerms: boolean; describedBy?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        className={className}
        disabled={busy || !acceptedTerms}
        aria-describedby={describedBy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const err = await go("/api/billing/checkout", { interval, acceptTerms: acceptedTerms });
          if (err) {
            setError(err);
            setBusy(false);
          }
        }}
      >
        {busy ? "Opening checkout" : label}
      </button>
      {error && <p className="text-sm" role="alert" style={{ color: "var(--danger)", marginTop: "var(--sp-1)" }}>{error}</p>}
    </div>
  );
}

export function ManageBillingButton({ label = "Manage billing" }: { label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        className="btn btn-secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const err = await go("/api/billing/portal");
          if (err) {
            setError(err);
            setBusy(false);
          }
        }}
      >
        {busy ? "Opening" : label}
      </button>
      {error && <p className="text-sm" role="alert" style={{ color: "var(--danger)", marginTop: "var(--sp-1)" }}>{error}</p>}
    </div>
  );
}
