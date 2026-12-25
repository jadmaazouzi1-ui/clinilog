import { test, expect, type Page } from "@playwright/test";
import { uiLogin, USER_A } from "../security/env";
import { SUBSCRIBE_CLICKS, CANCEL_CLICKS } from "../../src/lib/billing/clickPaths";

// Counts real clicks on the real pages. Fails if cancelling takes more clicks
// than subscribing, or if the UI drifts from src/lib/billing/clickPaths.ts.
//
// Needs two throwaway test accounts in .env.test.local, in Stripe TEST mode:
//   TEST_USER_A_EMAIL / PASSWORD   a Free account (subscribe path)
//   TEST_PRO_EMAIL / TEST_PRO_PASSWORD   an account with a test Pro subscription (cancel path)
// The final cancel request is intercepted, so the test subscription is never
// actually cancelled and the suite can run again. Nothing is ever charged.
const PRO = { email: process.env.TEST_PRO_EMAIL ?? "", password: process.env.TEST_PRO_PASSWORD ?? "" };

function counter(page: Page) {
  let n = 0;
  return {
    async click(locator: ReturnType<Page["locator"]>) {
      await locator.click();
      n++;
    },
    get count() { return n; },
  };
}

test("subscribing takes the clicks listed in clickPaths.ts", async ({ page }) => {
  test.skip(!USER_A.email || !USER_A.password, "Set TEST_USER_A_EMAIL and TEST_USER_A_PASSWORD (a Free account)");
  await uiLogin(page, USER_A);
  await page.goto("/dashboard");
  const c = counter(page);
  await c.click(page.getByRole("link", { name: /^Profile/ }).first());
  await c.click(page.getByRole("link", { name: /See Pro|See plans/ }));
  await c.click(page.getByLabel(/I agree to the Terms of Service/));
  await page.route("**/api/billing/checkout", (r) => r.fulfill({ json: { url: "/pricing?checkout=intercepted" } }));
  await c.click(page.getByRole("button", { name: /^Subscribe for/ }));
  // The last click happens on Stripe Checkout after entering a card; it is not automated.
  expect(c.count + 1).toBe(SUBSCRIBE_CLICKS.length);
});

test("cancelling takes no more clicks than subscribing", async ({ page }) => {
  test.skip(!PRO.email || !PRO.password, "Set TEST_PRO_EMAIL and TEST_PRO_PASSWORD (an account with a test Pro subscription)");
  await uiLogin(page, PRO);
  await page.goto("/dashboard");
  const c = counter(page);
  await c.click(page.getByRole("link", { name: /^Profile/ }).first());
  await c.click(page.getByRole("button", { name: "Cancel subscription" }));
  await expect(page.getByText(/Pro stays on until/)).toBeVisible();
  await page.route("**/api/billing/cancel", (r) => r.fulfill({ json: { ok: true, endsAt: "2027-01-15T00:00:00.000Z" } }));
  await c.click(page.getByRole("button", { name: "Cancel subscription" }));
  await expect(page.getByText("Your subscription is cancelled")).toBeVisible();
  expect(c.count).toBe(CANCEL_CLICKS.length);
  expect(c.count).toBeLessThanOrEqual(SUBSCRIBE_CLICKS.length);
});
