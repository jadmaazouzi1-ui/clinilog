import { createServerClient } from "@supabase/ssr";
import { LEGAL_VERSION } from "@/lib/legal";
import { NextResponse, type NextRequest } from "next/server";

const isDev = process.env.NODE_ENV !== "production";

// The only third-party origin the browser talks to is this project's Supabase
// instance. Gemini and Resend are called from server routes only. Pinned to
// the project host rather than *.supabase.co so an injected script cannot
// send data to an attacker-owned Supabase project.
const supabaseOrigins = (() => {
  try {
    const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").host;
    return host ? `https://${host} wss://${host}` : "https://*.supabase.co";
  } catch {
    return "https://*.supabase.co";
  }
})();

// Scripts run only with this request's nonce: an injected <script> or inline
// handler cannot guess it. Next.js reads the nonce from the request's CSP
// header and stamps it on its own scripts. Styles keep 'unsafe-inline'
// because the UI uses style attributes, which a nonce cannot cover.
function contentSecurityPolicy(nonce: string) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${supabaseOrigins}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    // The service worker (public/sw.js). worker-src is needed because
    // 'strict-dynamic' makes script-src ignore 'self'.
    "worker-src 'self'",
    "manifest-src 'self'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
    // Violations go to /api/csp-report: report-to for current browsers,
    // report-uri for older ones.
    "report-uri /api/csp-report",
    "report-to csp-endpoint",
  ].join("; ");
}

// Incident switch (INCIDENT_RESPONSE.md): MAINTENANCE_MODE=true answers every
// request with a plain 503 page before any session or database work. Stripe
// retries webhooks for days, so billing events are not lost. /api/health keeps
// answering so monitors show the site as deliberately down, not broken.
const MAINTENANCE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ClinicLog MD</title><meta name="robots" content="noindex"></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem;line-height:1.5"><h1>ClinicLog MD is down for maintenance</h1><p>Your data is safe. We expect to be back shortly. Please try again later.</p></body></html>`;

export async function proxy(request: NextRequest) {
  if (process.env.MAINTENANCE_MODE === "true" && request.nextUrl.pathname !== "/api/health") {
    return new NextResponse(MAINTENANCE_PAGE, {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": "3600", "Cache-Control": "no-store" },
    });
  }
  const nonce = btoa(crypto.randomUUID());
  const csp = contentSecurityPolicy(nonce);

  // Rebuilt from request.headers each time so cookies refreshed by Supabase
  // below still reach the page being rendered.
  const next = () => {
    const headers = new Headers(request.headers);
    headers.set("x-nonce", nonce);
    headers.set("Content-Security-Policy", csp);
    return NextResponse.next({ request: { headers } });
  };

  let supabaseResponse = next();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // Session cookies only over HTTPS in production (localhost dev is HTTP).
      cookieOptions: { secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = next();
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh session: do not remove this call
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Public allow-list. Everything else requires a verified session, so a route
  // added later is protected by default instead of depending on someone
  // remembering to add it here (the previous deny-list had already drifted:
  // six authenticated sections were missing from it).
  const path = request.nextUrl.pathname;
  const PUBLIC_EXACT = new Set(["/", "/about", "/changelog", "/badge", "/privacy", "/terms", "/data-sources", "/manifest.webmanifest", "/opengraph-image", "/sitemap.xml", "/robots.txt", "/sw.js", "/offline.html", "/pricing", "/contact", "/demo", "/help/struggling"]);
  const PUBLIC_PREFIXES = ["/auth/", "/demo/"];
  // API routes authenticate themselves and must answer 401 JSON, not an HTML
  // redirect, so the proxy leaves them alone.
  const isApi = path.startsWith("/api/");
  // The email preview exists only in development; the page itself 404s in production.
  const isDevOnly = isDev && path === "/dev/email-preview";
  const isPublic = isDevOnly || PUBLIC_EXACT.has(path) || PUBLIC_PREFIXES.some((p) => path.startsWith(p));
  const isProtected = !isPublic && !isApi;

  if (!user && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/login";
    url.search = "";
    return withCsp(NextResponse.redirect(url), csp);
  }

  // Email must be verified before using any authenticated page.
  if (user && isProtected && !user.email_confirmed_at) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/verify-email";
    url.search = "";
    return withCsp(NextResponse.redirect(url), csp);
  }

  // The Terms or Privacy Policy changed since this user last accepted them:
  // accept the current version before going anywhere else. The version is
  // mirrored into the user's metadata by accept_legal(), so no extra query.
  if (user && isProtected && path !== "/legal/accept" && user.user_metadata?.legal_version !== LEGAL_VERSION) {
    const url = request.nextUrl.clone();
    url.pathname = "/legal/accept";
    url.search = `?next=${encodeURIComponent(path)}`;
    return withCsp(NextResponse.redirect(url), csp);
  }

  // Authenticated pages hold personal data: never let a shared cache keep them.
  if (isProtected) {
    supabaseResponse.headers.set("Cache-Control", "private, no-store, max-age=0");
  }

  return withCsp(supabaseResponse, csp);
}

function withCsp(response: NextResponse, csp: string) {
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
