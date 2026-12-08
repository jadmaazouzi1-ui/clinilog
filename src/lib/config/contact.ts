// Single source of truth for how people reach ClinicLog MD. Safe to import
// from client and server code: it reads only a NEXT_PUBLIC_ variable.
//
// The mailbox is cliniclogmd@gmail.com for now. Once forwarding for
// support@cliniclogmd.com is set up (see EMAIL_SETUP.md), set
// NEXT_PUBLIC_SUPPORT_EMAIL=support@cliniclogmd.com in Netlify and redeploy.
// Nothing else needs to change.

const DEFAULT_SUPPORT_EMAIL = "cliniclogmd@gmail.com";

function clean(value: string | undefined): string | null {
  const v = (value ?? "").trim();
  // A plain address only: no display name, spaces or angle brackets.
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v) ? v : null;
}

export const SUPPORT_EMAIL: string = clean(process.env.NEXT_PUBLIC_SUPPORT_EMAIL) ?? DEFAULT_SUPPORT_EMAIL;
export const SUPPORT_NAME = "ClinicLog MD Support";

/** The contact form, optionally with a topic preselected. */
export const CONTACT_PATH = "/contact";
export const DATA_REQUEST_PATH = "/contact?topic=data";

/** A mailto: link to the support address, with an optional subject and body. */
export function supportMailto(opts: { subject?: string; body?: string } = {}): string {
  const params = new URLSearchParams();
  if (opts.subject) params.set("subject", opts.subject);
  if (opts.body) params.set("body", opts.body);
  // URLSearchParams encodes spaces as "+", which some mail apps show literally.
  const q = params.toString().replace(/\+/g, "%20");
  return `mailto:${SUPPORT_EMAIL}${q ? `?${q}` : ""}`;
}
