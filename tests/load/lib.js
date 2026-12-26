// Shared k6 helpers. BASE_URL must be a deploy preview or staging URL, never
// production: the scripts refuse cliniclogmd.com and its www host.
import { fail } from "k6";

export function baseUrl() {
  const url = (__ENV.BASE_URL || "").replace(/\/$/, "");
  if (!/^https:\/\//.test(url)) fail("Set BASE_URL to the https deploy preview or staging URL.");
  const host = url.replace(/^https:\/\//, "").split("/")[0].toLowerCase();
  if (host === "cliniclogmd.com" || host === "www.cliniclogmd.com" || host === "clinilogmd.netlify.app") {
    fail("Refusing to load test production. Use a deploy preview (deploy-preview-N--clinilogmd.netlify.app) or staging.");
  }
  return url;
}

// 50 virtual users for 2 minutes, as in the brief.
export const options = {
  scenarios: { load: { executor: "constant-vus", vus: 50, duration: "2m" } },
  thresholds: {
    // Nothing may crash under load: 5xx other than the intended 503s stays under 1%.
    "http_req_failed{expected_response:false}": ["rate<0.01"],
    http_req_duration: ["p(95)<3000"],
  },
};

export const sameOrigin = (base) => ({ headers: { Origin: base, "Content-Type": "application/json" } });
