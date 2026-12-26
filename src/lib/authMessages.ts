import { SIGNUP_EMAIL_ERRORS } from "./signupEmail";

/**
 * The sign-in and sign-up pages show an error passed in the URL (?error=...).
 * Only these exact texts are shown. Anything else is dropped, so a crafted link
 * cannot put an attacker's words ("your account is locked, call ...") on a
 * ClinicLog MD page.
 */
const KNOWN = new Set<string>([
  "Incorrect email or password, or the email is not yet confirmed.",
  "Too many login attempts. Please try again in an hour.",
  "That link could not sign you in on this browser. If you just confirmed your email, it is confirmed: sign in below.",
  "Confirm you are 18 or older and agree to the Terms and Privacy Policy.",
  "That password is too weak or has appeared in a data breach. Choose a different one.",
  "Too many signup attempts. Please try again later.",
  "Use a password of at least 10 characters.",
  ...Object.values(SIGNUP_EMAIL_ERRORS),
]);

export function knownAuthMessage(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let text = raw;
  try { text = decodeURIComponent(raw); } catch { return null; }
  return KNOWN.has(text) ? text : null;
}

export const KNOWN_AUTH_MESSAGES: ReadonlySet<string> = KNOWN;
