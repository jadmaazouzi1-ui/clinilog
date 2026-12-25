#!/usr/bin/env node
// Legal risk guard for ClinicLog MD. Runs before every build (prebuild) and as
// `npm run legal-check`. Fails with a list of problems when:
//
//   1. a table or column in supabase/schema.columns.json or in a migration is
//      not in src/lib/legal/dataMap.ts, the file the Privacy Policy renders;
//   2. the Privacy Policy stops reading that file;
//   3. a cookie or browser storage key in the code is not listed for the policy;
//   4. a storage bucket is public (snapshot, migrations, and the live project
//      when SUPABASE_SERVICE_ROLE_KEY is set);
//   5. testimonials, ratings, user counts or other proof show up in the code;
//   6. a free trial is configured, or "free trial" / "free forever" copy exists,
//      unless TRIALS_ENABLED=true and the trial reminder is implemented;
//   7. cancelling Pro takes more clicks than subscribing;
//   8. an AI route skips the shared safety layer, or the AI safety tests fail
//      (skipped with --static, which prebuild uses on hosts without Playwright).
//
// A line can opt out of checks 5 and 6 with the comment "legal-check: allow"
// and a reason. Keep those rare.

import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";

const ROOT = new URL("..", import.meta.url).pathname;
const STATIC_ONLY = process.argv.includes("--static");
const problems = [];
const notes = [];
const read = (p) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), "utf8") : (problems.push(`[files] missing ${p}`), ""));
const fail = (check, msg) => problems.push(`[${check}] ${msg}`);

function walk(dir, exts, out = []) {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return out;
  for (const name of readdirSync(abs)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const rel = join(dir, name);
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, exts, out);
    else if (exts.some((e) => name.endsWith(e))) out.push(rel);
  }
  return out;
}

const SRC = walk("src", [".ts", ".tsx", ".mts"]);
const SCRIPTS = walk("scripts", [".ts", ".mjs", ".mts"]).filter((f) => !f.endsWith("legal-check.mjs"));
const NETLIFY = walk("netlify", [".ts", ".mts"]);
const PUBLIC = walk("public", [".html", ".json", ".webmanifest"]);

// ── 1. Schema coverage ────────────────────────────────────────────────────
const mapSrc = read("src/lib/legal/dataMap.ts");
const mapBody = mapSrc.slice(mapSrc.indexOf("export const DATA_MAP"), mapSrc.indexOf("export const NOT_STORED"));
const mapped = new Map();
for (const m of mapBody.matchAll(/table:\s*"([a-z_]+)"[\s\S]*?columns:\s*\[([\s\S]*?)\]/g)) {
  mapped.set(m[1], new Set([...m[2].matchAll(/"([a-z_0-9]+)"/g)].map((x) => x[1])));
}
if (mapped.size === 0) fail("schema", "could not read DATA_MAP from src/lib/legal/dataMap.ts");

const snapshot = JSON.parse(read("supabase/schema.columns.json"));
const schema = new Map(Object.entries(snapshot.tables).map(([t, cols]) => [t, new Set(cols)]));

// Tables and columns created or added by migrations count too, so a new
// migration fails here even before the snapshot is refreshed.
const SKIP_WORDS = new Set(["constraint", "primary", "unique", "check", "foreign", "exclude", "like"]);
for (const file of walk("supabase/migrations", [".sql"])) {
  const sql = read(file).replace(/--.*$/gm, "");
  for (const m of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:(?:public|private)\.)?([a-z_]+)\s*\(([\s\S]*?)\n\s*\)\s*;/gi)) {
    const table = m[1].toLowerCase();
    const cols = schema.get(table) ?? new Set();
    for (const line of m[2].split(/,\s*\n/)) {
      const word = line.trim().split(/\s+/)[0]?.replace(/"/g, "").toLowerCase();
      if (word && /^[a-z_][a-z0-9_]*$/.test(word) && !SKIP_WORDS.has(word)) cols.add(word);
    }
    schema.set(table, cols);
  }
  for (const m of sql.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?(?:(?:public|private)\.)?([a-z_]+)([\s\S]*?);/gi)) {
    const table = m[1].toLowerCase();
    for (const c of m[2].matchAll(/add\s+column\s+(?:if\s+not\s+exists\s+)?([a-z_][a-z0-9_]*)/gi)) {
      const cols = schema.get(table) ?? new Set();
      cols.add(c[1].toLowerCase());
      schema.set(table, cols);
    }
  }
}
for (const [table, cols] of schema) {
  const m = mapped.get(table);
  if (!m) { fail("schema", `table "${table}" is not in src/lib/legal/dataMap.ts`); continue; }
  for (const c of cols) if (!m.has(c)) fail("schema", `column "${table}.${c}" is not in src/lib/legal/dataMap.ts`);
}
for (const t of mapped.keys()) if (!schema.has(t)) fail("schema", `dataMap lists "${t}", which is not in the schema snapshot or any migration (stale entry)`);

// ── 2. The policy renders the map ─────────────────────────────────────────
const privacy = read("src/app/privacy/page.tsx");
for (const name of ["DATA_MAP", "BROWSER_STORAGE", "POLICY_CATEGORIES"]) {
  if (!privacy.includes(name)) fail("policy", `src/app/privacy/page.tsx no longer renders ${name} from the data map`);
}
for (const phrase of ["Account", "Profile", "Experiences", "Application tracking", "AI inputs", "Billing", "Support messages", "Page views", "Server logs", "Cookies", "Stripe", "Resend", "Google", "Supabase", "Netlify", "How long we keep it", "Delete your account", "18 or older"]) {
  if (!privacy.includes(phrase)) fail("policy", `the Privacy Policy no longer mentions "${phrase}"`);
}

// ── 3. Cookies and browser storage ────────────────────────────────────────
const listed = new Set([...mapSrc.matchAll(/name:\s*"([^"]+)"/g)].map((m) => m[1]));
for (const file of SRC) {
  const text = read(file);
  if (!/localStorage|sessionStorage|cookies\(|document\.cookie|\.set\(\s*[A-Z_]*COOKIE/.test(text)) continue;
  for (const m of text.matchAll(/["'`](cliniclog[-_][a-z0-9-_]+)["'`]/g)) {
    if (!listed.has(m[1])) fail("cookies", `${file} uses "${m[1]}", which is not in BROWSER_STORAGE in dataMap.ts`);
  }
  if (/sessionStorage|indexedDB/.test(text)) fail("cookies", `${file} uses sessionStorage or indexedDB; list it in BROWSER_STORAGE and allow it here`);
}
const analytics = /googletagmanager|google-analytics|gtag\(|plausible\.io|posthog|mixpanel|segment\.com|hotjar|clarity\.ms|facebook\.net|fbq\(/i;
for (const file of [...SRC, ...PUBLIC]) {
  if (analytics.test(read(file))) fail("cookies", `${file} loads a third-party analytics or tracking script; that needs a consent banner first`);
}

// ── 4. Storage buckets ────────────────────────────────────────────────────
for (const b of snapshot.storage_buckets ?? []) {
  if (b.public) fail("buckets", `bucket "${b.id}" is public in the schema snapshot`);
}
for (const file of walk("supabase/migrations", [".sql"])) {
  const sql = read(file).replace(/--.*$/gm, "");
  if (/storage\.buckets[\s\S]{0,300}?\btrue\b/i.test(sql) || /public\s*=\s*true/i.test(sql)) {
    fail("buckets", `${file} appears to create or update a public storage bucket`);
  }
}
for (const file of SRC) {
  if (/getPublicUrl\(/.test(read(file))) fail("buckets", `${file} uses getPublicUrl; serve files with createSignedUrl (60 minutes or less)`);
  for (const m of read(file).matchAll(/createSignedUrl\([^,]+,\s*(\d+)/g)) {
    if (Number(m[1]) > 3600) fail("buckets", `${file} signs a URL for ${m[1]} seconds; the limit is 3600`);
  }
}
const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (sbUrl && sbKey) {
  try {
    const res = await fetch(`${sbUrl}/storage/v1/bucket`, { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } });
    if (res.ok) {
      const buckets = await res.json();
      for (const b of buckets) if (b.public) fail("buckets", `live bucket "${b.id}" is public`);
      notes.push(`live storage check: ${buckets.length} bucket(s), none public`);
    } else notes.push(`live storage check skipped: HTTP ${res.status}`);
  } catch {
    notes.push("live storage check skipped: network error");
  }
} else {
  notes.push("live storage check skipped: no service role key in this environment (snapshot and migrations checked)");
}

// ── 5. Invented proof ─────────────────────────────────────────────────────
const PROOF = [
  [/testimonial/i, "a testimonial"],
  [/aggregateRating|ratingValue|reviewCount/, "rating structured data"],
  [/\btrusted by\b|\bas seen in\b|\bfeatured in\b|\bloved by\b|\bjoin (?:thousands|hundreds|over)\b/i, "a social proof claim"],
  [/\b\d[\d,.]*\s*(?:k|\+)\s*(?:students|users|pre-?meds|members|applicants)\b/i, "a user count"],
  [/[★⭐]|\b[45](?:\.\d)?\s*(?:out of 5\s*)?stars?\b/i, "a star rating"],
  [/\baward[- ]winning\b|\bpress\b.*\bmentions?\b/i, "an award or press claim"],
];
for (const file of [...SRC, ...PUBLIC]) {
  if (file.endsWith("legal/dataMap.ts")) continue;
  read(file).split("\n").forEach((line, i) => {
    if (line.includes("legal-check: allow")) return;
    for (const [re, what] of PROOF) if (re.test(line)) fail("proof", `${file}:${i + 1} looks like ${what}: ${line.trim().slice(0, 100)}`);
  });
}

// ── 6. Trials ─────────────────────────────────────────────────────────────
const trialsEnabled = process.env.TRIALS_ENABLED === "true";
const TRIAL = /trial_period_days|trial_end\b|trial_settings|trial_from_plan|free[- ]trial|free forever|try (?:it )?free for/i;
for (const file of [...SRC, ...SCRIPTS, ...NETLIFY, ...PUBLIC]) {
  read(file).split("\n").forEach((line, i) => {
    if (line.includes("legal-check: allow")) return;
    if (/free forever/i.test(line)) fail("trials", `${file}:${i + 1} says "free forever"`);
    else if (TRIAL.test(line) && !trialsEnabled) fail("trials", `${file}:${i + 1} configures or mentions a trial while TRIALS_ENABLED is not true: ${line.trim().slice(0, 100)}`);
  });
}
const checkoutParams = read("src/lib/billing/checkoutParams.ts");
if (!checkoutParams.includes("assertNoUnsafeTrial")) fail("trials", "checkoutParams.ts no longer calls assertNoUnsafeTrial");
const webhookLib = read("src/lib/billing/webhook.ts");
if (!webhookLib.includes("customer.subscription.trial_will_end")) fail("trials", "the webhook no longer handles customer.subscription.trial_will_end");

// ── 7. Cancel is no harder than subscribing ───────────────────────────────
const paths = read("src/lib/billing/clickPaths.ts");
const count = (name) => {
  const m = paths.match(new RegExp(`${name}\\s*=\\s*\\[([\\s\\S]*?)\\]`));
  return m ? [...m[1].matchAll(/"[^"]+"/g)].length : NaN;
};
const sub = count("SUBSCRIBE_CLICKS"), cancel = count("CANCEL_CLICKS"), reach = count("CANCEL_REACH_CLICKS");
if (!(cancel <= sub)) fail("cancel", `cancelling takes ${cancel} clicks but subscribing takes ${sub}`);
if (!(reach <= 2)) fail("cancel", `the Cancel button is ${reach} clicks from the dashboard; the limit is 2`);
const billing = read("src/app/profile/BillingSection.tsx");
if (!billing.includes("CancelSubscription")) fail("cancel", "the Billing section no longer renders the in-app Cancel subscription button");
if (!billing.includes("ManageBillingButton")) fail("cancel", "the Billing section no longer links to the Stripe Customer Portal");
const cancelUi = read("src/components/billing/CancelSubscription.tsx");
if (/survey|discount|coupon|are you sure you want to lose|we.ll miss you/i.test(cancelUi)) fail("cancel", "CancelSubscription.tsx contains a survey, discount or guilt wording");

// ── 8. AI safety ──────────────────────────────────────────────────────────
for (const file of SRC.filter((f) => /GoogleGenerativeAI|@google\/generative-ai/.test(read(f)))) {
  if (file.startsWith("src/lib/ai/")) continue; // the safety layer itself
  const text = read(file);
  if (!text.includes("checkInput") || !/screenOutput(Deep)?\(/.test(text)) fail("ai", `${file} calls Gemini without checkInput (src/lib/ai/safetyServer.ts) and screenOutput (src/lib/ai/safety.ts)`);
  if (!text.includes("crisisResponse()")) fail("ai", `${file} never returns the static crisis response`);
  if (!text.includes("STRICT_SAFETY_SETTINGS")) fail("ai", `${file} calls Gemini without STRICT_SAFETY_SETTINGS`);
}
if (!STATIC_ONLY) {
  try {
    execSync("npx playwright test -c playwright.checks.config.ts tests/checks/ai-safety.spec.ts tests/checks/legal.spec.ts --reporter=line", { cwd: ROOT, stdio: "pipe" });
    notes.push("AI safety and legal unit tests passed");
  } catch (err) {
    fail("ai", `AI safety or legal unit tests failed:\n${String(err.stdout ?? "").split("\n").slice(-30).join("\n")}`);
  }
} else {
  notes.push("AI safety tests skipped (--static); `npm run legal-check` runs them");
}

// ── Report ────────────────────────────────────────────────────────────────
for (const n of notes) console.log(`legal-check: ${n}`);
if (problems.length) {
  console.error(`legal-check: ${problems.length} problem(s)`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`legal-check: ok (${mapped.size} tables mapped)`);
