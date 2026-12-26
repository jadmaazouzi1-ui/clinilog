import type { NextConfig } from "next";

// The Content-Security-Policy header is set per request in src/proxy.ts,
// because it carries a fresh script nonce each time.

const securityHeaders = [
  // preload: eligible for browsers' built-in HTTPS list (submit at hstspreload.org).
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  // Where browsers send CSP violation reports (the CSP names it in report-to).
  { key: "Reporting-Endpoints", value: 'csp-endpoint="/api/csp-report"' },
];

const nextConfig: NextConfig = {
  // Source maps would publish the original source of a site whose repo also
  // happens to be public; there is no reason to ship them to browsers.
  productionBrowserSourceMaps: false,
  // No "x-powered-by: Next.js": it only helps someone pick exploits.
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // API responses carry per-user data and must never be cached by a
      // browser or shared proxy.
      // The service worker must be rechecked on every visit so a new
      // version takes over promptly.
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, max-age=0" }],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },
    ];
  },
};

export default nextConfig;
