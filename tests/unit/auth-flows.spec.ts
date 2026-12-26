import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { KNOWN_AUTH_MESSAGES, knownAuthMessage } from "../../src/lib/authMessages";
import { safeNextPath } from "../../src/lib/safeRedirect";

// Auth flows (security run 1, part D). Static and pure checks, no server.
const read = (p: string) => readFileSync(p, "utf8");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

test("auth pages show only known error texts from the URL", () => {
  expect(knownAuthMessage("Your account is locked. Call 555-0100.")).toBeNull();
  expect(knownAuthMessage("<script>alert(1)</script>")).toBeNull();
  expect(knownAuthMessage("%E0%A4%A")).toBeNull();
  expect(knownAuthMessage(encodeURIComponent("Too many login attempts. Please try again in an hour."))).not.toBeNull();
});

test("every error text the auth code redirects with is on the known list", () => {
  for (const f of files("src/app/auth")) {
    for (const m of read(f).matchAll(/error=\$\{encodeURIComponent\("([^"]+)"\)/g)) {
      expect(KNOWN_AUTH_MESSAGES.has(m[1]), `${f}: ${m[1]}`).toBe(true);
    }
  }
});

test("login, signup and password reset are rate limited per IP and per email", () => {
  const login = read("src/app/auth/login/page.tsx");
  const signup = read("src/app/auth/signup/page.tsx");
  for (const action of ['"login"', '"login_email"', '"forgot_password_ip"', '"forgot_password"']) expect(login).toContain(action);
  for (const action of ['"signup"', '"signup_email"']) expect(signup).toContain(action);
});

test("no account enumeration: same answer whether or not the email exists", () => {
  const login = read("src/app/auth/login/page.tsx");
  const signup = read("src/app/auth/signup/page.tsx");
  // One message for wrong password, unknown email and unconfirmed email.
  expect(login.match(/redirect\(`\/auth\/login\?error=\$\{encodeURIComponent\("Incorrect email/g)).toHaveLength(1);
  // Reset always lands on the same "check your email" page, limit hit or not.
  expect(login).toMatch(/redirect\("\/auth\/login\?view=forgot&sent=1"\)/);
  // An existing account at signup takes the same path as a new one.
  expect(signup).toMatch(/redirect\("\/auth\/verify-email"\);\s*\}/);
});

test("open redirects: only same-site relative paths survive", () => {
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", ".evil.com", "@evil.com", "/\r\nSet-Cookie:x", "javascript:alert(1)", "/\tevil"]) {
    expect(safeNextPath(bad, "/dashboard"), bad).toBe("/dashboard");
  }
  expect(safeNextPath("/auth/reset-password")).toBe("/auth/reset-password");
  expect(read("src/app/auth/callback/route.ts")).toContain("safeNextPath(");
  expect(read("src/app/auth/login/page.tsx")).toMatch(/redirectTo: `\$\{SITE_URL\}\/auth\/callback/);
});

test("every mutating API route checks the origin, a signature or a secret", () => {
  const guards = /isSameOrigin|settingsRequest|constructEvent|CRON_SECRET|verifyCancelLink|verifyUnsubscribe|Bearer/;
  for (const f of [...files("src/app/api"), ...files("src/app/auth")].filter((p) => p.endsWith("route.ts"))) {
    const src = read(f);
    if (!/export (async )?function (POST|PUT|PATCH|DELETE)/.test(src)) continue;
    // Browsers post CSP reports without credentials; it only writes a log line.
    if (f.endsWith("api/csp-report/route.ts")) continue;
    expect(guards.test(src), f).toBe(true);
  }
});

test("session cookies are Secure in production and SameSite=Lax", () => {
  for (const f of ["src/lib/supabase/server.ts", "src/lib/supabase/client.ts", "src/proxy.ts"]) {
    expect(read(f), f).toMatch(/secure: process\.env\.NODE_ENV === "production", sameSite: "lax"/);
  }
});
