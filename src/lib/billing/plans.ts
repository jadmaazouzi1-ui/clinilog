// Billing configuration: the one place tiers, limits and display prices live.
// Read by the server (entitlements, AI limits) and by the UI (pricing page,
// meters). Stripe holds the real prices; the env vars below point at them.
// Every value here is a placeholder the owner confirms before live mode.

export type PlanId = "free" | "pro";

export type GatedFeature =
  | "pdfExtras" // one-entry PDF, school list PDF, wallet card. The all-entries hours PDF stays free.
  | "schoolMatchFilters" // GPA and MCAT match filters on Schools
  | "applications" // includes secondary essays
  | "interviews"
  | "letters"
  | "feeAssistance" // fee tracker and fee waivers
  | "gapYearPlan";

export type AiFeature = "advisor" | "archetype" | "outline" | "mock_interview";

export interface PlanConfig {
  label: string;
  ai: { perMonth: number; perDay: number; maxInputChars: number };
  features: Record<GatedFeature, boolean>;
}

export const PLANS: Record<PlanId, PlanConfig> = {
  free: {
    label: "Free",
    ai: { perMonth: 5, perDay: 3, maxInputChars: 1000 },
    features: {
      pdfExtras: false,
      schoolMatchFilters: false,
      applications: false,
      interviews: false,
      letters: false,
      feeAssistance: false,
      gapYearPlan: false,
    },
  },
  pro: {
    label: "Pro",
    ai: { perMonth: 100, perDay: 20, maxInputChars: 2000 },
    features: {
      pdfExtras: true,
      schoolMatchFilters: true,
      applications: true,
      interviews: true,
      letters: true,
      feeAssistance: true,
      gapYearPlan: true,
    },
  },
};

/** Display prices only. Checkout uses the Stripe price ids in these env vars. */
export const PRICES = {
  monthly: { amountUsd: 6, label: "per month", envVar: "STRIPE_PRICE_PRO_MONTHLY" },
  annual: { amountUsd: 48, label: "per year", envVar: "STRIPE_PRICE_PRO_ANNUAL" },
} as const;
export type BillingInterval = keyof typeof PRICES;

/** Created by scripts/stripe-setup.ts as a coupon plus a promotion code. */
export const FOUNDING_COUPON = { code: "FOUNDING", percentOff: 50, durationInMonths: 12, maxRedemptions: 100 };

/** past_due keeps Pro this many days after the failed renewal, while Stripe retries the card. */
export const PAST_DUE_GRACE_DAYS = 7;

/**
 * Accounts created before signedUpBefore get Pro without paying until
 * proUntil. Placeholder dates: confirm both before launch.
 */
export const EARLY_ACCESS = { signedUpBefore: "2026-12-07T00:00:00Z", proUntil: "2027-03-01T00:00:00Z" };

/** Default cap on AI calls per UTC day across all users. AI_GLOBAL_DAILY_MAX overrides it. */
export const AI_GLOBAL_DAILY_MAX_DEFAULT = 200;

/** What each paid feature is called in upgrade panels. */
export const FEATURE_LABELS: Record<GatedFeature, string> = {
  pdfExtras: "PDF exports beyond the hours summary",
  schoolMatchFilters: "GPA and MCAT match filters",
  applications: "Applications and secondary essays",
  interviews: "Interview tracker",
  letters: "Letters of recommendation tracker",
  feeAssistance: "Fee tracker and fee waivers",
  gapYearPlan: "Gap year plan",
};

export const AI_FEATURE_LABELS: Record<AiFeature, string> = {
  advisor: "AI Advisor",
  archetype: "Archetype",
  outline: "Statement outline",
  mock_interview: "Mock interview",
};

/** First instant of the next UTC month: when monthly AI counts reset. */
export function nextMonthlyReset(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}
