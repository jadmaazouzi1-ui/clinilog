// Sender identity for every email the app sends through Resend. Kept free of
// server-only imports so tests can load it; values come from env.
//
//   EMAIL_FROM      full From header, default "ClinicLog MD <noreply@DOMAIN>"
//                   where DOMAIN is the SITE_URL host without "www."
//   EMAIL_REPLY_TO  where replies go, default SUPPORT_EMAIL

import { SUPPORT_EMAIL } from "../config/contact";

export function siteDomain(siteUrl: string): string {
  try {
    return new URL(siteUrl).hostname.replace(/^www\./, "");
  } catch {
    return "localhost";
  }
}

export function senderFrom(env: { EMAIL_FROM?: string; NEXT_PUBLIC_SITE_URL?: string }): string {
  const explicit = (env.EMAIL_FROM ?? "").trim();
  if (explicit) return explicit;
  const site = env.NEXT_PUBLIC_SITE_URL || "https://www.cliniclogmd.com";
  return `ClinicLog MD <noreply@${siteDomain(site)}>`;
}

export function senderReplyTo(env: { EMAIL_REPLY_TO?: string }): string {
  const explicit = (env.EMAIL_REPLY_TO ?? "").trim();
  return explicit || SUPPORT_EMAIL;
}
