import { test, expect } from "@playwright/test";
import { checkStripeKey } from "../../src/lib/billing/keys";
import { resolveEntitlements, planForStatus } from "../../src/lib/billing/resolve";
import { EARLY_ACCESS, PAST_DUE_GRACE_DAYS, PLANS, nextMonthlyReset } from "../../src/lib/billing/plans";
import { handleStripeEvent, isProSubscription, subscriptionRef, type EventLike, type SubLike, type SubscriptionUpsert, type WebhookDeps } from "../../src/lib/billing/webhook";
import { assertNoUnsafeTrial, checkoutSessionParams } from "../../src/lib/billing/checkoutParams";

// Pure billing logic: no Stripe, no database, no network.

const DAY = 86_400_000;
const NOW = new Date("2027-06-15T12:00:00Z"); // after early access ends
const NEW_ACCOUNT = "2027-01-10T00:00:00Z";

test.describe("live mode cannot be turned on by accident", () => {
  test("only test keys pass without the explicit flag", () => {
    expect(checkStripeKey("sk_test_abc", undefined)).toEqual({ ok: true, testMode: true });
    expect(checkStripeKey("rk_test_abc", undefined)).toEqual({ ok: true, testMode: true });
    expect(checkStripeKey("sk_live_abc", undefined).ok).toBe(false);
    expect(checkStripeKey("sk_live_abc", "1").ok).toBe(false);
    expect(checkStripeKey("sk_live_abc", "TRUE").ok).toBe(false);
    expect(checkStripeKey("sk_live_abc", "true")).toEqual({ ok: true, testMode: false });
    expect(checkStripeKey(undefined, "true").ok).toBe(false);
    expect(checkStripeKey("", undefined).ok).toBe(false);
  });
});

test.describe("entitlements", () => {
  const sub = (status: string, periodEnd: string | null = "2027-06-30T00:00:00Z") => ({
    status, plan: planForStatus(status), current_period_end: periodEnd, cancel_at_period_end: false,
  });

  test("active and trialing are Pro; everything else without grace is Free", () => {
    expect(resolveEntitlements(sub("active"), NEW_ACCOUNT, NOW).plan).toBe("pro");
    expect(resolveEntitlements(sub("trialing"), NEW_ACCOUNT, NOW).plan).toBe("pro");
    for (const s of ["canceled", "incomplete", "incomplete_expired", "unpaid", "paused", "something_new"]) {
      expect(resolveEntitlements(sub(s), NEW_ACCOUNT, NOW).plan, s).toBe("free");
    }
    expect(resolveEntitlements(null, NEW_ACCOUNT, NOW).plan).toBe("free");
  });

  test("past_due keeps Pro for the grace period after the period end, then Free", () => {
    const end = new Date(NOW.getTime() - 2 * DAY).toISOString();
    const inGrace = resolveEntitlements(sub("past_due", end), NEW_ACCOUNT, NOW);
    expect(inGrace.plan).toBe("pro");
    expect(inGrace.source).toBe("grace");
    expect(inGrace.graceEndsAt).toBe(new Date(new Date(end).getTime() + PAST_DUE_GRACE_DAYS * DAY).toISOString());

    const lastMoment = new Date(new Date(end).getTime() + PAST_DUE_GRACE_DAYS * DAY - 1);
    expect(resolveEntitlements(sub("past_due", end), NEW_ACCOUNT, lastMoment).plan).toBe("pro");
    const after = new Date(new Date(end).getTime() + PAST_DUE_GRACE_DAYS * DAY);
    expect(resolveEntitlements(sub("past_due", end), NEW_ACCOUNT, after).plan).toBe("free");
    expect(resolveEntitlements(sub("past_due", null), NEW_ACCOUNT, NOW).plan).toBe("free");
  });

  test("past_due grace counts from the failed renewal (period start), not the new period end", () => {
    // Renewal billed 2 days ago; Stripe already moved the period end a month ahead.
    const start = new Date(NOW.getTime() - 2 * DAY).toISOString();
    const end = new Date(NOW.getTime() + 28 * DAY).toISOString();
    const row = { ...sub("past_due", end), current_period_start: start };
    const e = resolveEntitlements(row, NEW_ACCOUNT, NOW);
    expect(e.plan).toBe("pro");
    expect(e.graceEndsAt).toBe(new Date(new Date(start).getTime() + PAST_DUE_GRACE_DAYS * DAY).toISOString());
    const after = new Date(new Date(start).getTime() + PAST_DUE_GRACE_DAYS * DAY);
    expect(resolveEntitlements(row, NEW_ACCOUNT, after).plan).toBe("free");
  });

  test("early access: accounts from before launch get Pro until the end date", () => {
    const old = "2026-11-01T00:00:00Z";
    const during = new Date(new Date(EARLY_ACCESS.proUntil).getTime() - DAY);
    const e = resolveEntitlements(null, old, during);
    expect(e.plan).toBe("pro");
    expect(e.source).toBe("early_access");
    expect(resolveEntitlements(null, old, new Date(EARLY_ACCESS.proUntil)).plan).toBe("free");
    expect(resolveEntitlements(null, EARLY_ACCESS.signedUpBefore, during).plan).toBe("free");
  });

  test("while billing is not configured, nobody is locked out of Pro features", () => {
    const e = resolveEntitlements(null, NEW_ACCOUNT, NOW, false);
    expect(e.plan).toBe("pro");
    expect(e.source).toBe("billing_off");
    expect(resolveEntitlements(sub("canceled"), NEW_ACCOUNT, NOW, true).plan).toBe("free");
  });

  test("features and AI limits come from the config", () => {
    const free = resolveEntitlements(null, NEW_ACCOUNT, NOW);
    expect(free.features).toEqual(PLANS.free.features);
    expect(free.ai).toEqual(PLANS.free.ai);
    expect(Object.values(free.features).every((v) => v === false)).toBe(true);
    const pro = resolveEntitlements(sub("active"), NEW_ACCOUNT, NOW);
    expect(Object.values(pro.features).every((v) => v === true)).toBe(true);
    expect(pro.ai.perMonth).toBeGreaterThan(free.ai.perMonth);
  });

  test("monthly AI counts reset on the first of the next UTC month", () => {
    expect(nextMonthlyReset(new Date("2027-01-31T23:59:59Z")).toISOString()).toBe("2027-02-01T00:00:00.000Z");
    expect(nextMonthlyReset(new Date("2027-12-05T00:00:00Z")).toISOString()).toBe("2028-01-01T00:00:00.000Z");
  });
});

// A fake Stripe plus database, recording every write.
function fakes(subs: Record<string, SubLike>, rows: Record<string, { stripe_subscription_id: string | null; status: string | null }> = {}) {
  const processed = new Set<string>();
  const upserts: SubscriptionUpsert[] = [];
  let failUpsert = false;
  const deps: WebhookDeps = {
    allowedPriceIds: () => ["price_m", "price_y"],
    async alreadyProcessed(id) { return processed.has(id); },
    async markProcessed(id) { processed.add(id); },
    async retrieveSubscription(id) { return subs[id]; },
    async userIdForCustomer(c) { return c === "cus_1" ? "user-1" : null; },
    async currentRow(u) { return rows[u] ?? null; },
    async upsert(row) {
      if (failUpsert) throw new Error("db down");
      upserts.push(row);
      rows[row.user_id] = { stripe_subscription_id: row.stripe_subscription_id, status: row.status };
    },
  };
  return { deps, processed, upserts, setFail: (v: boolean) => { failUpsert = v; } };
}

const subOf = (id: string, status: string, extra: Partial<SubLike> = {}): SubLike => ({
  id, status, customer: "cus_1", metadata: { user_id: "user-1" }, cancel_at_period_end: false, cancel_at: null,
  items: { data: [{ price: { id: "price_m" }, current_period_start: 1_797_408_000, current_period_end: 1_800_000_000 }] }, ...extra,
});

const ev = (id: string, type: string, object: Record<string, unknown>): EventLike => ({ id, type, data: { object } });

test.describe("webhook", () => {
  test("a replayed event does nothing", async () => {
    const f = fakes({ sub_1: subOf("sub_1", "active") });
    const e = ev("evt_1", "customer.subscription.updated", { id: "sub_1", metadata: { user_id: "user-1" } });
    expect(await handleStripeEvent(e, f.deps)).toBe("synced");
    expect(await handleStripeEvent(e, f.deps)).toBe("duplicate");
    expect(await handleStripeEvent(e, f.deps)).toBe("duplicate");
    expect(f.upserts).toHaveLength(1);
    expect(f.upserts[0]).toMatchObject({ user_id: "user-1", plan: "pro", status: "active", price_id: "price_m", stripe_customer_id: "cus_1" });
    expect(f.upserts[0].current_period_end).toBe(new Date(1_800_000_000 * 1000).toISOString());
    expect(f.upserts[0].current_period_start).toBe(new Date(1_797_408_000 * 1000).toISOString());
  });

  test("a failed write is not recorded, so Stripe's retry is processed", async () => {
    const f = fakes({ sub_1: subOf("sub_1", "active") });
    const e = ev("evt_2", "customer.subscription.created", { id: "sub_1", metadata: {} });
    f.setFail(true);
    await expect(handleStripeEvent(e, f.deps)).rejects.toThrow();
    expect(f.processed.has("evt_2")).toBe(false);
    f.setFail(false);
    expect(await handleStripeEvent(e, f.deps)).toBe("synced");
  });

  test("checkout, invoice and subscription events all find the subscription and user", () => {
    expect(subscriptionRef(ev("e", "checkout.session.completed", { subscription: "sub_9", client_reference_id: "u9", metadata: {} }))).toEqual({ subscriptionId: "sub_9", userId: "u9" });
    expect(subscriptionRef(ev("e", "invoice.payment_failed", { parent: { subscription_details: { subscription: "sub_8", metadata: { user_id: "u8" } } } }))).toEqual({ subscriptionId: "sub_8", userId: "u8" });
    expect(subscriptionRef(ev("e", "invoice.paid", { subscription: "sub_7" }))).toEqual({ subscriptionId: "sub_7", userId: null });
    expect(subscriptionRef(ev("e", "customer.subscription.deleted", { id: "sub_6", metadata: { user_id: "u6" } }))).toEqual({ subscriptionId: "sub_6", userId: "u6" });
  });

  test("a payment failure stores past_due from Stripe's current state", async () => {
    const f = fakes({ sub_1: subOf("sub_1", "past_due") });
    const e = ev("evt_3", "invoice.payment_failed", { parent: { subscription_details: { subscription: "sub_1" } } });
    expect(await handleStripeEvent(e, f.deps)).toBe("synced");
    expect(f.upserts[0]).toMatchObject({ status: "past_due", plan: "pro" });
  });

  test("cancel at period end is stored, whichever field Stripe uses", async () => {
    const a = fakes({ s: subOf("s", "active", { cancel_at_period_end: true }) });
    await handleStripeEvent(ev("e1", "customer.subscription.updated", { id: "s" }), a.deps);
    expect(a.upserts[0].cancel_at_period_end).toBe(true);
    const b = fakes({ s: subOf("s", "active", { cancel_at: 1_800_000_000 }) });
    await handleStripeEvent(ev("e2", "customer.subscription.updated", { id: "s" }), b.deps);
    expect(b.upserts[0].cancel_at_period_end).toBe(true);
  });

  test("an event about an old ended subscription never overwrites a newer live one", async () => {
    const f = fakes({ sub_old: subOf("sub_old", "canceled") }, { "user-1": { stripe_subscription_id: "sub_new", status: "active" } });
    expect(await handleStripeEvent(ev("evt_4", "customer.subscription.deleted", { id: "sub_old" }), f.deps)).toBe("skipped_stale");
    expect(f.upserts).toHaveLength(0);
  });

  test("the user is found by customer id when metadata is missing", async () => {
    const f = fakes({ s: subOf("s", "active", { metadata: {} }) });
    expect(await handleStripeEvent(ev("evt_5", "customer.subscription.updated", { id: "s", metadata: {} }), f.deps)).toBe("synced");
    expect(f.upserts[0].user_id).toBe("user-1");
  });

  test("only Pro subscriptions are synced: current prices or the Pro product on an older price", async () => {
    const other = subOf("o", "active", { items: { data: [{ price: { id: "price_other", product: { id: "prod_x", metadata: {} } }, current_period_end: 1_800_000_000 }] } });
    const f = fakes({ o: other });
    expect(await handleStripeEvent(ev("evt_8", "customer.subscription.updated", { id: "o", metadata: { user_id: "user-1" } }), f.deps)).toBe("not_pro_product");
    expect(f.upserts).toHaveLength(0);

    const oldPrice = { items: { data: [{ price: { id: "price_2025", product: { id: "prod_pro", metadata: { cliniclog_key: "pro" } } } }] } } as unknown as SubLike;
    expect(isProSubscription(oldPrice, ["price_m"])).toBe(true);
    expect(isProSubscription({ items: { data: [{ price: { id: "price_m", product: "prod_pro" } }] } } as unknown as SubLike, ["price_m"])).toBe(true);
    expect(isProSubscription({ items: { data: [{ price: { id: "price_z", product: "prod_pro" } }] } } as unknown as SubLike, ["price_m"])).toBe(false);
  });

  test("unrelated event types are recorded and ignored", async () => {
    const f = fakes({});
    expect(await handleStripeEvent(ev("evt_6", "charge.refunded", {}), f.deps)).toBe("ignored");
    expect(f.processed.has("evt_6")).toBe(true);
  });
});

test.describe("checkout uses dynamic payment methods", () => {
  test("no payment method types are hardcoded", () => {
    const p = checkoutSessionParams({ customerId: "cus_1", userId: "user-1", price: "price_1", baseUrl: "https://www.cliniclogmd.com", termsVersion: "2026-12-25", termsAcceptedAt: "2026-12-25T00:00:00.000Z" });
    expect(p).not.toHaveProperty("payment_method_types");
    expect(p).not.toHaveProperty("payment_method_configuration");
    expect(p.mode).toBe("subscription");
    expect(p.line_items).toEqual([{ price: "price_1", quantity: 1 }]);
  });
});

test.describe("checkout records consent and never starts a trial", () => {
  const input = { customerId: "cus_1", userId: "user-1", price: "price_1", baseUrl: "https://www.cliniclogmd.com", termsVersion: "2026-12-25", termsAcceptedAt: "2026-12-25T00:00:00.000Z" };

  test("the Terms version and time go on the session and the subscription", () => {
    const p = checkoutSessionParams(input);
    expect(p.metadata).toMatchObject({ terms_version: "2026-12-25", terms_accepted_at: "2026-12-25T00:00:00.000Z" });
    expect(p.subscription_data?.metadata).toMatchObject({ terms_version: "2026-12-25" });
    expect(p.subscription_data).not.toHaveProperty("trial_period_days");
  });

  test("a trial is refused unless TRIALS_ENABLED is true", () => {
    const withTrial = { ...checkoutSessionParams(input), subscription_data: { trial_period_days: 7 } };
    expect(() => assertNoUnsafeTrial(withTrial, {})).toThrow(/Trial configuration refused/);
    expect(() => assertNoUnsafeTrial(withTrial, { TRIALS_ENABLED: "false" })).toThrow();
    expect(assertNoUnsafeTrial(withTrial, { TRIALS_ENABLED: "true" })).toBe(withTrial);
    expect(() => assertNoUnsafeTrial({ ...withTrial, subscription_data: { trial_end: 1900000000 } }, {})).toThrow();
  });
});

