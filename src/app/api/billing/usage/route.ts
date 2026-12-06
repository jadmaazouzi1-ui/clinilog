import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getEntitlements } from "@/lib/billing/entitlements";
import { readAiUsage } from "@/lib/billing/aiQuota";

/** This month's AI usage for the signed-in user, for the meters. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const ent = await getEntitlements(user.id);
  const usage = await readAiUsage(supabase, user.id, ent.ai.perMonth, ent.plan);
  return NextResponse.json({ usage }, { headers: { "Cache-Control": "private, no-store" } });
}
