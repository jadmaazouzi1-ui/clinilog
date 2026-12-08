import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAuthRateLimit, checkUserRateLimit, clientIpFrom } from "@/lib/rateLimit";
import { forbiddenOrigin, isSameOrigin, readJson, tooManyRequests } from "@/lib/http";
import { sanitizeText } from "@/lib/sanitize";
import { ContactSchema, buildConfirmationEmail, buildSupportEmail, firstError } from "@/lib/contact";
import { SUPPORT_EMAIL } from "@/lib/config/contact";
import { sendEmail } from "@/lib/email/resend";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

const fallback = `The form is not available right now. Please email ${SUPPORT_EMAIL} instead.`;

/**
 * Contact form. Works signed out. Order: origin, size, shape, honeypot, rate
 * limits, store, then email. The message is saved before any email is sent,
 * so a Resend failure never loses it. Logs carry statuses only, never
 * addresses or message text.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbiddenOrigin();

  let raw: Record<string, unknown>;
  try {
    raw = await readJson(request, z.record(z.string(), z.unknown()), 8_192);
  } catch {
    return NextResponse.json({ error: "Check the form and try again." }, { status: 400 });
  }
  const parsed = ContactSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: firstError(parsed.error) }, { status: 400 });
  const input = parsed.data;

  // Honeypot filled: answer exactly like a success, store and send nothing.
  if (input.website !== "") return NextResponse.json({ ok: true });

  const supabase = await createClient();
  const h = await headers();
  const ip = clientIpFrom(h);

  const perIp = await checkAuthRateLimit(supabase, `ip:${ip}`, "contact_ip", 5, 3600);
  if (!perIp.allowed) return tooManyRequests("You have sent several messages in the last hour. Please try again later.", 3600);
  // Also caps confirmation emails to any one address.
  const perEmail = await checkAuthRateLimit(supabase, `email:${input.email}`, "contact_email", 3, 3600);
  if (!perEmail.allowed) return tooManyRequests("You have sent several messages in the last hour. Please try again later.", 3600);

  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const perUser = await checkUserRateLimit(supabase, "contact");
    if (!perUser.allowed) return tooManyRequests("You have sent several messages today. Please try again tomorrow.", 3600);
  }

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: fallback }, { status: 503 });

  const name = sanitizeText(input.name, 100) || null;
  const message = sanitizeText(input.message, 2000);
  if (!message) return NextResponse.json({ error: "Write a message." }, { status: 400 });

  const { data: row, error } = await admin
    .from("support_messages")
    .insert({ user_id: user?.id ?? null, name, email: input.email, topic: input.topic, message })
    .select("id")
    .single();
  if (error || !row) {
    console.error("[api/contact] store failed", error?.code ?? "no row");
    return NextResponse.json({ error: fallback }, { status: 500 });
  }

  const toSupport = buildSupportEmail({ id: row.id, name, email: input.email, topic: input.topic, message, signedIn: !!user });
  const support = await sendEmail({ to: SUPPORT_EMAIL, replyTo: input.email, idempotencyKey: `support-${row.id}`, ...toSupport });
  if (!support.ok) console.error("[api/contact] support email failed", support.status);

  const confirm = buildConfirmationEmail({ id: row.id, topic: input.topic, siteUrl: SITE_URL });
  const confirmed = await sendEmail({ to: input.email, idempotencyKey: `confirm-${row.id}`, ...confirm });
  if (!confirmed.ok) console.error("[api/contact] confirmation email failed", confirmed.status);

  return NextResponse.json({ ok: true, confirmationSent: confirmed.ok });
}
