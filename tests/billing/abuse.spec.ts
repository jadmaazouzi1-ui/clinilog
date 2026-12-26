import { test, expect } from "@playwright/test";
import Stripe from "stripe";
import { readFileSync } from "node:fs";
import { CheckoutBody, checkoutSessionParams } from "../../src/lib/billing/checkoutParams";
import { handleStripeEvent, type EventLike, type SubLike, type WebhookDeps } from "../../src/lib/billing/webhook";
import { checkStripeKey } from "../../src/lib/billing/keys";

// Billing abuse (security run 1, part C). Offline: no Stripe calls, fake keys.
const stripe = new Stripe("sk_test_offline_fake_key_for_signature_tests");
const SECRET = "whsec_offline_test_secret_value_1234";
const payload = JSON.stringify({ id: "evt_x", type: "customer.subscription.updated", data: { object: { id: "sub_1" } } });

test.describe("webhook signature", () => {
  test("a correctly signed event is accepted", () => {
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
    expect(stripe.webhooks.constructEvent(payload, header, SECRET).id).toBe("evt_x");
  });
  test("no signature, a wrong secret, or a changed body are refused", () => {
    expect(() => stripe.webhooks.constructEvent(payload, "", SECRET)).toThrow();
    const wrong = stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_attacker_guess_000000000000" });
    expect(() => stripe.webhooks.constructEvent(payload, wrong, SECRET)).toThrow();
    const good = stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
    const forged = payload.replace("sub_1", "sub_attacker");
    expect(() => stripe.webhooks.constructEvent(forged, good, SECRET)).toThrow();
  });
  test("a captured event replayed after 5 minutes is refused", () => {
    const old = Math.floor(Date.now() / 1000) - 600;
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET, timestamp: old });
    expect(() => stripe.webhooks.constructEvent(payload, header, SECRET)).toThrow(/tolerance/i);
  });
  test("the route checks the signature on the raw body before anything else", () => {
    const src = readFileSync("src/app/api/stripe/webhook/route.ts", "utf8");
    const raw = src.indexOf("await req.text()");
    const verify = src.indexOf("constructEvent(raw");
    const handle = src.indexOf("handleStripeEvent(");
    expect(raw).toBeGreaterThan(0);
    expect(verify).toBeGreaterThan(raw);
    expect(handle).toBeGreaterThan(verify);
    expect(src).not.toMatch(/req\.json\(\)/);
  });
});

function fakes(sub: SubLike, customers: Record<string, string>) {
  const upserts: unknown[] = [];
  const done = new Set<string>();
  const deps: WebhookDeps = {
    allowedPriceIds: () => ["price_m", "price_y"],
    async alreadyProcessed(id) { return done.has(id); },
    async markProcessed(id) { done.add(id); },
    async retrieveSubscription() { return sub; },
    async userIdForCustomer(c) { return customers[c] ?? null; },
    async currentRow() { return null; },
    async upsert(row) { upserts.push(row); },
  };
  return { deps, upserts };
}
const sub = (customer: string, user: string | null): SubLike => ({
  id: "sub_1", status: "active", customer, metadata: user ? { user_id: user } : {}, cancel_at_period_end: false, cancel_at: null,
  items: { data: [{ price: { id: "price_m" }, current_period_start: 1_797_408_000, current_period_end: 1_800_000_000 }] },
});
const ev = (id: string, type: string, object: Record<string, unknown>): EventLike => ({ id, type, data: { object } });

test.describe("webhook event for another user", () => {
  test("a checkout naming user B on user A's customer and subscription grants nothing", async () => {
    const f = fakes(sub("cus_A", "user-A"), { cus_A: "user-A" });
    const e = ev("evt_m1", "checkout.session.completed", { subscription: "sub_1", client_reference_id: "user-B", metadata: { user_id: "user-B" } });
    expect(await handleStripeEvent(e, f.deps)).toBe("user_mismatch");
    expect(f.upserts).toHaveLength(0);
  });
  test("a subscription whose customer belongs to someone else grants nothing", async () => {
    const f = fakes(sub("cus_A", "user-B"), { cus_A: "user-A" });
    expect(await handleStripeEvent(ev("evt_m2", "customer.subscription.updated", { id: "sub_1", metadata: { user_id: "user-B" } }), f.deps)).toBe("user_mismatch");
    expect(f.upserts).toHaveLength(0);
  });
  test("a matching event still syncs, including a first checkout before the customer row exists", async () => {
    const f = fakes(sub("cus_new", "user-A"), {});
    expect(await handleStripeEvent(ev("evt_m3", "checkout.session.completed", { subscription: "sub_1", client_reference_id: "user-A" }), f.deps)).toBe("synced");
  });
});

test.describe("checkout tampering", () => {
  test("only the interval and the Terms tick are accepted", () => {
    expect(CheckoutBody.safeParse({ interval: "monthly", acceptTerms: true }).success).toBe(true);
    for (const extra of [{ price: "price_cheap" }, { customer: "cus_someone" }, { success_url: "https://evil.example" }, { coupon: "FREE100" }, { trial_period_days: 30 }]) {
      expect(CheckoutBody.safeParse({ interval: "monthly", acceptTerms: true, ...extra }).success, JSON.stringify(extra)).toBe(false);
    }
    expect(CheckoutBody.safeParse({ interval: "lifetime", acceptTerms: true }).success).toBe(false);
    expect(CheckoutBody.safeParse({ interval: "monthly", acceptTerms: false }).success).toBe(false);
  });
  test("return URLs are built from the server's own base URL", () => {
    const p = checkoutSessionParams({ customerId: "cus_A", userId: "user-A", price: "price_m", baseUrl: "https://www.cliniclogmd.com", termsVersion: "v", termsAcceptedAt: "t" });
    expect(p.success_url).toBe("https://www.cliniclogmd.com/profile?billing=success#billing");
    expect(p.cancel_url).toBe("https://www.cliniclogmd.com/pricing?checkout=cancelled");
    expect(p.client_reference_id).toBe("user-A");
    expect(p.customer).toBe("cus_A");
  });
  test("the route takes the customer from the signed-in user's row and the price from the allowlist", () => {
    const src = readFileSync("src/app/api/billing/checkout/route.ts", "utf8");
    expect(src).toMatch(/priceIdFor\(body\.interval\)/);
    expect(src).toMatch(/allowedPriceIds\(\)\.includes\(price\)/);
    expect(src).toMatch(/ent\.subscription\?\.stripe_customer_id/);
    expect(src).toMatch(/isSameOrigin\(req\)/);
  });
});

test.describe("live mode guard", () => {
  test("a live key is refused without the explicit flag; test keys pass", () => {
    expect(checkStripeKey("sk_test_abc", undefined).ok).toBe(true);
    expect(checkStripeKey("sk_live_abc", undefined).ok).toBe(false);
  });
});
