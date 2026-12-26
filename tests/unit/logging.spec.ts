import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { logEvent } from "../../src/lib/log";

// Logging (security run 4): structured, ids only, never content.
function capture(fn: () => void): string[] {
  const lines: string[] = [];
  const orig = { info: console.info, warn: console.warn, error: console.error };
  console.info = console.warn = console.error = (l: string) => { lines.push(String(l)); };
  try { fn(); } finally { Object.assign(console, orig); }
  return lines;
}

test("log lines are JSON with only allowlisted, well-formed fields", () => {
  const [line] = capture(() => logEvent("warn", "auth.login_failed", {
    userId: "not-a-uuid@example.com",
    reason: "invalid_credentials",
    route: "/auth/login",
    // Extra fields a caller might pass by mistake are dropped by the type and at runtime.
    ...({ email: "pat@example.com", message: "my patient John" } as object),
  }));
  const parsed = JSON.parse(line);
  expect(parsed).toMatchObject({ level: "warn", event: "auth.login_failed", reason: "invalid_credentials", route: "/auth/login" });
  expect(line).not.toContain("example.com");
  expect(line).not.toContain("John");
});

test("free text cannot ride in a string field", () => {
  const [line] = capture(() => logEvent("info", "x", { reason: "I feel hopeless and want to stop", action: "a b c" }));
  expect(JSON.parse(line).reason).toBeUndefined();
  expect(JSON.parse(line).action).toBeUndefined();
});

test("no log statement prints a request body, form value, email or AI text", () => {
  const bad = /console\.(log|info|warn|error)\([^)]*(?:[,(]\s*|\$\{)(?:body|formData|input\.email|user\.email|email|password|message\.content|prompt|responseText|result\.response\.text)\b/;
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
  const hits = walk("src").flatMap((f) => readFileSync(f, "utf8").split("\n").map((l, i) => [f, i + 1, l] as const)).filter(([, , l]) => bad.test(l));
  expect(hits.map(([f, n, l]) => `${f}:${n} ${l.trim()}`)).toEqual([]);
});
