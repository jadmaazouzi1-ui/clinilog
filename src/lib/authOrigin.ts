import { SITE_URL } from "@/lib/site";

// Hosts allowed in links that auth emails send people back to. The sign-up
// confirmation must land on the host the person signed up on, because the
// PKCE code verifier cookie lives there. Any other Host header, which a client
// controls, falls back to the canonical site. Each of these must also be in
// Supabase > Authentication > URL Configuration > Redirect URLs.
const AUTH_HOSTS = new Set([
  new URL(SITE_URL).host,
  "www.cliniclogmd.com",
  "cliniclogmd.com",
  "clinilogmd.netlify.app",
  "localhost:3000",
]);

export function authOrigin(headersList: Headers): string {
  const host = (headersList.get("x-forwarded-host") ?? headersList.get("host") ?? "").split(",")[0].trim().toLowerCase();
  if (!AUTH_HOSTS.has(host)) return SITE_URL;
  const proto = host.startsWith("localhost") ? "http" : "https";
  return `${proto}://${host}`;
}
