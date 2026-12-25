import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed one-click cancel links for billing emails (renewal reminder, trial
 * ending). An HMAC of "cancel:<userId>": the link opens a page with a single
 * Cancel button for that account only, and can do nothing else. Free of
 * server-only imports so tests can load it.
 */
function message(userId: string): string {
  return `cancel:${userId}`;
}

export function signCancel(secret: string, userId: string): string {
  return createHmac("sha256", secret).update(message(userId)).digest("base64url");
}

export function verifyCancel(secret: string | null, userId: string, token: string): boolean {
  if (!secret || !token) return false;
  const a = Buffer.from(signCancel(secret, userId));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
