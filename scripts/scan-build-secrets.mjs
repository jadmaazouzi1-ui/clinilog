#!/usr/bin/env node
// Scans the Next.js build output for secrets. Run after `next build`:
//   node scripts/scan-build-secrets.mjs
//
// Client bundles (.next/static) must hold no secret pattern at all and no
// Supabase JWT other than the anon key. The whole build (server chunks too)
// must not contain the literal value of any secret environment variable that
// is set in this environment (server code reads them at runtime, so a literal
// copy means something inlined it). Values are never printed.
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const BUILD = join(ROOT, ".next");
if (!existsSync(BUILD)) {
  console.error("scan-build-secrets: no .next folder. Run `npm run build` first.");
  process.exit(1);
}

const PATTERNS = [
  ["Stripe live secret key", /\b(sk|rk)_live_[0-9a-zA-Z]{10,}/],
  ["Stripe test secret key", /\b(sk|rk)_test_[0-9a-zA-Z]{10,}/],
  ["Stripe webhook secret", /\bwhsec_[0-9a-zA-Z]{10,}/],
  ["Resend API key", /\bre_[0-9a-zA-Z]{6,}_[0-9a-zA-Z]{12,}/],
  ["Google API key (Gemini)", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Private key block", /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["Service role env name", /SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*["'][^"']+["']/],
];

// Names whose values must never appear anywhere in the build.
const SECRET_ENV = [
  "SUPABASE_SERVICE_ROLE_KEY", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "RESEND_API_KEY",
  "GEMINI_API_KEY", "CRON_SECRET", "UNSUBSCRIBE_SECRET", "RATE_LIMIT_SECRET", "DIGEST_TEST_SECRET",
  "SENTRY_AUTH_TOKEN", "HEALTH_DEEP_SECRET",
];
const secretValues = SECRET_ENV.map((n) => [n, process.env[n]]).filter(([, v]) => v && v.length >= 12);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (name === "cache" || name === "dev") continue; // local caches, never deployed
      yield* walk(p);
    } else if (/\.(js|mjs|cjs|json|html|rsc|map|txt|css)$/.test(name) && st.size < 20_000_000) {
      yield p;
    }
  }
}

function jwtRoles(text) {
  const roles = [];
  for (const m of text.matchAll(/eyJ[\w-]{10,}\.(eyJ[\w-]{10,})\.[\w-]{10,}/g)) {
    try {
      const pad = m[1] + "=".repeat((4 - (m[1].length % 4)) % 4);
      const claims = JSON.parse(Buffer.from(pad, "base64url").toString("utf8"));
      roles.push(claims.role ?? "unknown");
    } catch { roles.push("unparseable"); }
  }
  return roles;
}

const problems = [];
let files = 0;
for (const file of walk(BUILD)) {
  files++;
  const rel = file.slice(ROOT.length + 1);
  const text = readFileSync(file, "utf8");
  const isClient = rel.startsWith(".next/static/");
  if (isClient) {
    for (const [label, re] of PATTERNS) if (re.test(text)) problems.push(`${rel}: ${label}`);
    for (const role of jwtRoles(text)) if (role !== "anon") problems.push(`${rel}: JWT with role "${role}" in a client bundle`);
  } else {
    for (const role of jwtRoles(text)) if (role === "service_role") problems.push(`${rel}: service_role JWT in the build`);
  }
  for (const [name, value] of secretValues) if (text.includes(value)) problems.push(`${rel}: value of ${name}`);
}

console.log(`scan-build-secrets: ${files} files scanned, ${secretValues.length} secret values from the environment compared.`);
if (problems.length) {
  console.error("scan-build-secrets: secrets found in the build:\n  " + problems.join("\n  "));
  process.exit(1);
}
console.log("scan-build-secrets: ok (client bundles hold only the public anon key)");
