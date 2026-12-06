"use server";

import { createClient } from "@/lib/supabase/server";
import { checkUserRateLimit } from "@/lib/rateLimit";
import { requireFeature } from "@/lib/billing/entitlements";

export type PdfKind = "hours" | "entry" | "schools" | "wallet";

// Gate for client-side jsPDF generation: checks the plan, then counts an
// export against the user's daily quota (10/day) before the PDF is built in
// the browser. The all-entries hours PDF stays free on every plan.
export async function recordPdfExport(kind: PdfKind = "hours"): Promise<{ allowed: boolean; error?: string; upgrade?: boolean }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { allowed: false, error: "Not authenticated." };

  if (kind !== "hours") {
    const gated = await requireFeature(user.id, "pdfExtras");
    if (gated) return { allowed: false, upgrade: true, error: "This PDF is part of Pro. The full hours PDF on Overview stays free." };
  }

  const limit = await checkUserRateLimit(supabase, "pdf_export");
  if (!limit.allowed) {
    return { allowed: false, error: "Daily export limit reached (10/day). Come back tomorrow." };
  }
  return { allowed: true };
}
