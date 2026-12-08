import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson } from "@/lib/http";
import { sendEmail } from "@/lib/email/resend";
import { sampleDigest } from "@/lib/digest/sample";
import { mailingAddress } from "@/lib/digest/server";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

const Body = z.object({ to: z.email(), kind: z.enum(["digest", "paused"]).optional() }).strict();

/**
 * Sends one sample digest (built from the sample-mode fixtures, never a real
 * account) to the given address, to check layout and SPF/DKIM headers.
 *   POST Authorization: Bearer DIGEST_TEST_SECRET (or CRON_SECRET)
 *   { "to": "you@example.com", "kind": "digest" | "paused" }
 */
export async function POST(request: Request) {
  const secret = process.env.DIGEST_TEST_SECRET || process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: z.infer<typeof Body>;
  try {
    body = await readJson(request, Body, 1024);
  } catch {
    return NextResponse.json({ error: "Send { \"to\": \"address\" }." }, { status: 400 });
  }
  const { digest, paused } = sampleDigest(SITE_URL, new Date(), mailingAddress());
  const email = body.kind === "paused" ? paused : digest;
  const r = await sendEmail({
    to: body.to,
    subject: `[Test] ${email.subject}`,
    html: email.html,
    text: email.text,
    headers: { "List-Unsubscribe": `<${SITE_URL}/profile#emails>` },
  });
  if (!r.ok) return NextResponse.json({ ok: false, status: r.status }, { status: 502 });
  return NextResponse.json({ ok: true, id: r.id, mailingAddressSet: mailingAddress() !== null });
}
