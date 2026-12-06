import { test, expect } from "@playwright/test";

// Billing surfaces anyone can reach, checked without an account.

test("pricing page compares the plans honestly and links the policies", async ({ page }) => {
  await page.goto("/pricing");
  await expect(page).toHaveTitle("ClinicLog MD");
  await expect(page.getByRole("heading", { level: 1, name: "Pricing" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Free", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pro", exact: true })).toBeVisible();
  const main = page.locator("main");
  await expect(main).toContainText("Billing is processed by Stripe");
  await expect(main).toContainText("Logging hours");
  await expect(main).not.toContainText(/free forever/i);
  await expect(main.locator('a[href="/terms"]').first()).toBeVisible();
  await expect(main.locator('a[href="/privacy"]').first()).toBeVisible();

  const monthly = page.getByRole("button", { name: "Monthly" });
  const yearly = page.getByRole("button", { name: "Yearly" });
  await expect(monthly).toHaveAttribute("aria-pressed", "true");
  await yearly.click();
  await expect(yearly).toHaveAttribute("aria-pressed", "true");
  await expect(main).toContainText("billed once a year");
  for (const q of ["Can I cancel at any time?", "What happens to my data if I cancel?", "Do you give refunds?", "Is there a student discount?"]) {
    await expect(main.getByText(q)).toBeVisible();
  }
});

test("the webhook refuses requests without a valid Stripe signature", async ({ request }) => {
  const unsigned = await request.post("/api/stripe/webhook", { data: { id: "evt_fake", type: "customer.subscription.updated" } });
  expect([400, 503]).toContain(unsigned.status());
  const forged = await request.post("/api/stripe/webhook", {
    headers: { "stripe-signature": "t=1,v1=deadbeef", "content-type": "application/json" },
    data: JSON.stringify({ id: "evt_fake", type: "customer.subscription.updated" }),
  });
  expect([400, 503]).toContain(forged.status());
  expect(await forged.text()).not.toContain("evt_fake");
});

test("billing endpoints need a signed-in user", async ({ request, baseURL }) => {
  const origin = { origin: new URL(baseURL!).origin };
  for (const path of ["/api/billing/checkout", "/api/billing/portal"]) {
    const res = await request.post(path, { headers: origin, data: { interval: "monthly" } });
    expect([401, 403], path).toContain(res.status());
  }
  const usage = await request.get("/api/billing/usage");
  expect(usage.status()).toBe(401);
});

test("the Privacy Policy names Stripe and the sitemap lists Pricing", async ({ page, request }) => {
  await page.goto("/privacy#sharing");
  await expect(page.locator("section#sharing")).toContainText("Stripe");
  const sitemap = await request.get("/sitemap.xml");
  expect(await sitemap.text()).toContain("/pricing");
});
