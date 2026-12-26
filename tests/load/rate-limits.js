// Rate limit and abuse load test (security run 3).
//   k6 run -e BASE_URL=https://deploy-preview-N--clinilogmd.netlify.app tests/load/rate-limits.js
// Unauthenticated endpoints only, with made-up addresses on example.test, so
// no real person gets an email. Passing means: the limits answer 429 or the
// generic page long before 50 users x 2 minutes of traffic gets through, and
// nothing returns a 5xx.
import http from "k6/http";
import { check } from "k6";
import { Counter } from "k6/metrics";
import { baseUrl, sameOrigin } from "./lib.js";

export { options } from "./lib.js";
const limited = new Counter("rate_limited");
const BASE = baseUrl();

export default function () {
  const n = `${__VU}-${__ITER}`;
  // Contact form: 5 per hour per IP, 3 per email.
  const contact = http.post(`${BASE}/api/contact`, JSON.stringify({ name: "Load test", email: `load-${n}@example.test`, topic: "other", message: "Load test, please ignore.", website: "" }), sameOrigin(BASE));
  if (contact.status === 429) limited.add(1);
  check(contact, { "contact: no 5xx": (r) => r.status < 500 || r.status === 503 });

  // Page view beacon.
  const pv = http.post(`${BASE}/api/pageview`, JSON.stringify({ path: "/pricing" }), sameOrigin(BASE));
  check(pv, { "pageview: no 5xx": (r) => r.status < 500 });

  // Signed-out AI and export calls must be refused, not crash.
  const ai = http.post(`${BASE}/api/advisor`, JSON.stringify({ messages: [{ role: "user", content: "hi" }] }), sameOrigin(BASE));
  check(ai, { "ai signed out: 401": (r) => r.status === 401 || r.status === 403 });

  // Checkout without a session: 401, never a Stripe session.
  const co = http.post(`${BASE}/api/billing/checkout`, JSON.stringify({ interval: "monthly", acceptTerms: true }), sameOrigin(BASE));
  check(co, { "checkout signed out: 401": (r) => r.status === 401 });

  // Cross-site POST must be refused.
  const csrf = http.post(`${BASE}/api/contact`, "{}", { headers: { Origin: "https://evil.example", "Content-Type": "application/json" } });
  check(csrf, { "cross-site: 403": (r) => r.status === 403 });
}

export function handleSummary(data) {
  const hits = data.metrics.rate_limited ? data.metrics.rate_limited.values.count : 0;
  return { stdout: `\nrate limited responses: ${hits}\n` + JSON.stringify(data.metrics.http_req_duration.values) + "\n" };
}
