import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { buildSupportEmail, buildConfirmationEmail } from "../../src/lib/contact";
import { esc } from "../../src/lib/emailBrand";
import { sanitizeText } from "../../src/lib/sanitize";

// Stored XSS (security run 2). React escapes text everywhere it renders, so
// the places to check are HTML the server builds as strings (emails, the
// cancel link page) and any raw HTML sink in the app.
const PAYLOADS = [
  `<scr<script>ipt>alert(1)</scr</script>ipt>`,
  `<<img src=x>img src=x onerror=alert(1)>`,
  `java<b>javascript:</b>script:alert(1)`,
  `note <script src=//x`,
  `<svg/onload=alert(1)`,
  `<script>alert(1)</script>`,
  `<img src=x onerror=alert(1)>`,
  `"><svg onload=alert(1)>`,
  `javascript:alert(1)`,
  `</td></tr></table><a href="https://evil.example">Reset your password</a>`,
  `{{constructor.constructor('alert(1)')()}}`,
];
const UNSAFE = /<script|<img src=x|<svg|<a href="https:\/\/evil/i;

test("support email escapes the name and message", () => {
  for (const p of PAYLOADS) {
    const m = buildSupportEmail({ id: "00000000-0000-4000-8000-000000000001", name: p, email: "a@example.test", topic: "bug" as never, message: p, signedIn: false });
    expect(m.html, p).not.toMatch(UNSAFE);
    expect(m.subject).not.toContain("<");
  }
});

test("confirmation email holds no user text", () => {
  const m = buildConfirmationEmail({ id: "00000000-0000-4000-8000-000000000001", topic: "bug" as never, siteUrl: "https://www.cliniclogmd.com" });
  expect(m.html).not.toMatch(UNSAFE);
});

test("esc encodes every HTML-significant character", () => {
  expect(esc(`<>&"'`)).not.toMatch(/[<>"']/);
});

test("stored text is stripped of tags before it reaches the database", () => {
  for (const p of PAYLOADS) expect(sanitizeText(p, 500), p).not.toMatch(/<script|<img|<svg|javascript:/i);
});

test("clinical comparisons with < and > are kept as typed", () => {
  for (const t of ["BP < 120 and HR > 60", "Na<135, K>5.5", "GCS <8 on arrival", "<5 min door to needle", "INR 2-3 (target >2)", "a -> b <- c"])
    expect(sanitizeText(t, 500)).toBe(t);
});

test("the only raw HTML sink in the app is the fixed theme script", () => {
  const hits: string[] = [];
  const walk = (d: string) => readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = join(d, e.name);
    if (e.isDirectory()) return walk(p);
    if (/\.(tsx?|jsx?)$/.test(e.name) && /dangerouslySetInnerHTML|\.innerHTML\s*=|insertAdjacentHTML|document\.write/.test(readFileSync(p, "utf8"))) hits.push(p);
  });
  walk("src");
  expect(hits).toEqual(["src/app/layout.tsx"]);
});
