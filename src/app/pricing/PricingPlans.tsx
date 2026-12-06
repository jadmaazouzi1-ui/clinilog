"use client";

import { useState } from "react";
import Link from "next/link";
import { PRICES, type BillingInterval } from "@/lib/billing/plans";
import { ManageBillingButton, UpgradeButton } from "@/components/billing/BillingButtons";

export type PricingViewer = "signed_out" | "free" | "pro_paid" | "pro_other";

const FREE_POINTS = [
  "Unlimited experience logging and CSV import",
  "Overview, hour totals and the AMCAS tracker",
  "School list with search, state and degree filters",
  "The full hours PDF for AMCAS",
  "Reminder and weekly summary emails",
  "5 AI generations a month",
];

const PRO_POINTS = [
  "Everything in Free",
  "Applications and secondary essays, interviews, letters, fees and fee waivers",
  "Gap year plan",
  "GPA and MCAT match filter on Schools",
  "PDFs of single entries, your school list and a wallet card",
  "100 AI generations a month",
];

function money(n: number) {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

export default function PricingPlans({ viewer, billingReady }: { viewer: PricingViewer; billingReady: boolean }) {
  const [period, setPeriod] = useState<BillingInterval>("monthly");
  const price = PRICES[period];
  const perMonthOnAnnual = PRICES.annual.amountUsd / 12;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Billing period" style={{ marginBottom: "var(--sp-3)" }}>
        {(["monthly", "annual"] as const).map((i) => (
          <button
            key={i}
            type="button"
            aria-pressed={period === i}
            onClick={() => setPeriod(i)}
            className={`btn btn-sm ${period === i ? "btn-primary" : "btn-secondary"}`}
          >
            {i === "monthly" ? "Monthly" : "Yearly"}
          </button>
        ))}
        {period === "annual" && (
          <span className="text-sm" style={{ color: "var(--text-muted)" }}>
            {money(perMonthOnAnnual)} a month, billed once a year
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: "var(--sp-3)" }}>
        <section className="card pricing-card" aria-labelledby="plan-free">
          <h2 id="plan-free" className="text-xl">Free</h2>
          <p className="pricing-price"><span className="tnum">$0</span></p>
          <ul className="pricing-list">
            {FREE_POINTS.map((p) => <li key={p}>{p}</li>)}
          </ul>
          {viewer === "signed_out" ? (
            <Link href="/auth/signup" className="btn btn-secondary">Create an account</Link>
          ) : viewer === "free" ? (
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>Your current plan</p>
          ) : null}
        </section>

        <section className="card pricing-card pricing-card-pro" aria-labelledby="plan-pro">
          <h2 id="plan-pro" className="text-xl">Pro</h2>
          <p className="pricing-price">
            <span className="tnum">{money(price.amountUsd)}</span> <span className="pricing-per">{price.label}</span>
          </p>
          <ul className="pricing-list">
            {PRO_POINTS.map((p) => <li key={p}>{p}</li>)}
          </ul>
          {viewer === "signed_out" ? (
            <Link href="/auth/signup" className="btn btn-primary">Create an account to upgrade</Link>
          ) : viewer === "pro_paid" ? (
            <ManageBillingButton />
          ) : !billingReady ? (
            <p className="pricing-note">Upgrading opens soon.</p>
          ) : (
            <UpgradeButton interval={period} label={period === "monthly" ? "Upgrade monthly" : "Upgrade yearly"} />
          )}
          {viewer === "pro_other" && billingReady && (
            <p className="pricing-note">You have Pro through early access. You can subscribe now or when it ends.</p>
          )}
        </section>
      </div>
    </>
  );
}
