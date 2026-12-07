import { z } from "zod";
import { DISPOSABLE_EMAIL_DOMAINS } from "@/config/disposableEmailDomains";

// Anyone with a working email address can create an account. The only checks
// are a valid format and not a throwaway inbox service.
//
// If optional .edu verification is ever wanted (a badge, not a gate), add it
// as a separate profile step after sign-up. Do not reintroduce a domain check
// here or in the database.

const EmailSchema = z.email().max(320);

/** Trimmed and lowercased, so the same address always maps to one account and one rate-limit key. */
export function normalizeEmail(raw: unknown): string {
  return String(raw ?? "").trim().toLowerCase().slice(0, 320);
}

export function isDisposableEmail(email: string): boolean {
  const domain = email.slice(email.lastIndexOf("@") + 1);
  return DISPOSABLE_EMAIL_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
}

export type SignupEmailCheck = { ok: true; email: string } | { ok: false; error: string };

export function checkSignupEmail(raw: unknown): SignupEmailCheck {
  const email = normalizeEmail(raw);
  if (!EmailSchema.safeParse(email).success) {
    return { ok: false, error: "Enter a valid email address." };
  }
  if (isDisposableEmail(email)) {
    return { ok: false, error: "Temporary inbox addresses can't be used. Please sign up with an email you'll keep, so you can reset your password later." };
  }
  return { ok: true, email };
}
