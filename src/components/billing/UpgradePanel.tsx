import Link from "next/link";
import { FEATURE_LABELS, type GatedFeature } from "@/lib/billing/plans";

/**
 * A short, non-blocking note shown where a Free user meets a Pro feature.
 * It never hides what the user already saved.
 */
export default function UpgradePanel({ feature, hasData = false }: { feature: GatedFeature; hasData?: boolean }) {
  return (
    <aside className="notice upgrade-panel" aria-label="Part of Pro">
      <p className="notice-title">Part of Pro: {FEATURE_LABELS[feature]}</p>
      <p>
        {hasData
          ? "Everything you saved here is still yours: you can read it, delete it and download it from your Profile. Adding and editing need Pro."
          : "Pro adds this tracker, the GPA and MCAT match filters, more PDF exports and 100 AI generations a month. Logging hours is always free."}{" "}
        <Link href="/pricing" className="link">See plans</Link>
      </p>
    </aside>
  );
}
