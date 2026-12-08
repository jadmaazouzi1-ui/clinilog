import "server-only";
import { senderFrom, senderReplyTo } from "./sender";

export interface OutgoingEmail {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  /** Defaults to EMAIL_REPLY_TO, then SUPPORT_EMAIL. */
  replyTo?: string;
  headers?: Record<string, string>;
  /** Resend idempotency key: a retry with the same key never sends twice. */
  idempotencyKey?: string;
}

export type SendResult = { ok: true; id: string | null } | { ok: false; status: number; retryable: boolean };

export function resendConfigured(): boolean {
  return !!process.env.RESEND_API_KEY;
}

/**
 * The one place the app calls Resend. From and Reply-To come from env (see
 * sender.ts). Never logs addresses or content; callers log only the status.
 */
export async function sendEmail(email: OutgoingEmail): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, status: 503, retryable: false };
  const headers: Record<string, string> = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  if (email.idempotencyKey) headers["Idempotency-Key"] = email.idempotencyKey.slice(0, 256);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers,
      body: JSON.stringify({
        from: senderFrom({ EMAIL_FROM: process.env.EMAIL_FROM, NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL }),
        to: Array.isArray(email.to) ? email.to : [email.to],
        reply_to: email.replyTo ?? senderReplyTo({ EMAIL_REPLY_TO: process.env.EMAIL_REPLY_TO }),
        subject: email.subject,
        html: email.html,
        text: email.text,
        headers: email.headers,
      }),
    });
    if (!res.ok) return { ok: false, status: res.status, retryable: res.status === 429 || res.status >= 500 };
    const data = (await res.json().catch(() => null)) as { id?: string } | null;
    return { ok: true, id: data?.id ?? null };
  } catch {
    return { ok: false, status: 0, retryable: true };
  }
}
