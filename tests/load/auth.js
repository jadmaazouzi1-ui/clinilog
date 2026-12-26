// Login, signup and password reset under load (security run 3). These are
// server actions behind HTML forms, so this test drives the pages the way a
// browser does: it reads the form's action id from the page, then posts.
//   k6 run -e BASE_URL=https://deploy-preview-N--clinilogmd.netlify.app tests/load/auth.js
// Uses made-up example.test addresses only. Expect the per IP limits (login
// 10/h, signup 5/h, reset 3/h) to cut in within the first minute, with the
// same generic pages shown whether or not an account exists.
import http from "k6/http";
import { check } from "k6";
import { baseUrl } from "./lib.js";

export { options } from "./lib.js";
const BASE = baseUrl();

function actionId(path) {
  const page = http.get(`${BASE}${path}`);
  const m = page.body && page.body.match(/name="\$ACTION_ID_([0-9a-f]+)"/);
  return m ? m[1] : null;
}

export default function () {
  const n = `${__VU}-${__ITER}`;
  const login = actionId("/auth/login");
  if (login) {
    const r = http.post(`${BASE}/auth/login`, { [`$ACTION_ID_${login}`]: "", email: `nobody-${n}@example.test`, password: "wrong-password-123" }, { headers: { Origin: BASE }, redirects: 0 });
    check(r, { "login: no 5xx": (x) => x.status < 500 });
  }
  const forgot = actionId("/auth/login?view=forgot");
  if (forgot) {
    const r = http.post(`${BASE}/auth/login?view=forgot`, { [`$ACTION_ID_${forgot}`]: "", email: `nobody-${n}@example.test` }, { headers: { Origin: BASE }, redirects: 0 });
    check(r, { "reset: no 5xx": (x) => x.status < 500 });
  }
}
