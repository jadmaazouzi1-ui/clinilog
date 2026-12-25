import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { sanitizeText } from "@/lib/sanitize";
import { forbiddenOrigin, isSameOrigin, readJson, serverError } from "@/lib/http";

const Body = z.object({ reason: z.string().min(1).max(1000) });

/** The optional "tell us why" box, shown only after cancelling. Stored as feedback. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbiddenOrigin();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: z.infer<typeof Body>;
  try {
    body = await readJson(req, Body, 4096);
  } catch {
    return NextResponse.json({ error: "Write up to 1,000 characters." }, { status: 400 });
  }
  const message = sanitizeText(body.reason, 1000);
  if (!message) return NextResponse.json({ error: "Write up to 1,000 characters." }, { status: 400 });

  const { error } = await supabase.from("feedback").insert({ user_id: user.id, kind: "cancel", message, page: "/profile#billing" });
  if (error) return serverError("api/billing/cancel-reason", new Error(error.message));
  return NextResponse.json({ ok: true });
}
