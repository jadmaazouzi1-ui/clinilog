import { test, expect } from "@playwright/test";
import { noticeFor, toRow, type EventLike, type SubLike } from "../../src/lib/billing/webhook";
import { buildCancelConfirmation, buildRenewalReminder, buildTrialEnding } from "../../src/lib/billing/emails";
import { signCancel, verifyCancel } from "../../src/lib/billing/cancelToken";
import { SUBSCRIBE_CLICKS, CANCEL_CLICKS, CANCEL_REACH_CLICKS } from "../../src/lib/billing/clickPaths";
import { buildReminderEmail } from "../../src/lib/checks/reminder";

// Run by `npm run legal-check`. Billing notices, cancel links and email footers.

const END = 1_800_000_000; // 2027-01-15
function sub(over: Partial<SubLike> = {}, interval = "year"): SubLike {
  return {
    id: "sub_1",
    status: "active",
    customer: "cus_1",
    metadata: { user_id: "user-1" },
    cancel_at_period_end: false,
    items: { data: [{ price: { id: "price_y", unit_amount: 4800, currency: "usd", recurring: { interval } }, current_period_start: END - 31_536_000, current_period_end: END }] },
    ...over,
  };
}
const ev = (type: string, object: Record<string, unknown> = {}): EventLike => ({ id: "evt_1", type, data: { object } });

test.describe("billing notices", () => {
  test("switching to cancel at period end sends one cancellation notice", () => {
    const s = sub({ cancel_at_period_end: true });
    const n = noticeFor(ev("customer.subscription.updated"), s, toRow(s, "user-1"), { cancel_at_period_end: false });
    expect(n).toMatchObject({ kind: "cancelled", userId: "user-1", endsAt: new Date(END * 1000).toISOString() });
  });

  test("an already cancelled subscription does not send it again", () => {
    const s = sub({ cancel_at_period_end: true });
    expect(noticeFor(ev("customer.subscription.updated"), s, toRow(s, "user-1"), { cancel_at_period_end: true })).toBeNull();
  });

  test("yearly plans get a renewal reminder; monthly and cancelled plans do not", () => {
    const yearly = sub();
    const upcoming = ev("invoice.upcoming", { amount_due: 4800, currency: "usd", next_payment_attempt: END });
    expect(noticeFor(upcoming, yearly, toRow(yearly, "user-1"), null)).toMatchObject({ kind: "renewal", amountCents: 4800 });
    const monthly = sub({}, "month");
    expect(noticeFor(upcoming, monthly, toRow(monthly, "user-1"), null)).toBeNull();
    const cancelled = sub({ cancel_at_period_end: true });
    expect(noticeFor(upcoming, cancelled, toRow(cancelled, "user-1"), null)).toBeNull();
  });

  test("trial_will_end produces a warning with the price and first charge date", () => {
    const s = sub({ status: "trialing", trial_end: END }, "month");
    expect(noticeFor(ev("customer.subscription.trial_will_end"), s, toRow(s, "user-1"), null)).toMatchObject({
      kind: "trial_ending",
      amountCents: 4800,
      interval: "month",
      firstChargeAt: new Date(END * 1000).toISOString(),
    });
  });
});

test.describe("billing emails", () => {
  const at = new Date(END * 1000).toISOString();

  test("cancellation confirmation states the end date and that nothing is deleted", () => {
    const e = buildCancelConfirmation({ endsAt: at, billingUrl: "https://x/profile#billing", mailingAddress: "PO Box 1, Winston-Salem, NC" });
    expect(e.text).toContain("Pro stays on until January 15, 2027");
    expect(e.text).toContain("Nothing you saved is deleted");
    expect(e.html).toContain("PO Box 1");
  });

  test("renewal reminder has the amount, date and a one-click cancel link", () => {
    const e = buildRenewalReminder({ amountCents: 4800, currency: "usd", renewsAt: at, billingUrl: "https://x/b", cancelUrl: "https://x/cancel?t=1", mailingAddress: null });
    expect(e.subject).toContain("January 15, 2027");
    expect(e.text).toContain("$48");
    expect(e.text).toContain("https://x/cancel?t=1");
  });

  test("trial ending email has the price, first charge date and cancel link", () => {
    const e = buildTrialEnding({ amountCents: 600, currency: "usd", interval: "month", firstChargeAt: at, cancelUrl: "https://x/c", mailingAddress: null });
    expect(e.text).toContain("$6");
    expect(e.text).toContain("January 15, 2027");
    expect(e.html).toContain("https://x/c");
  });

  test("gap reminders carry the mailing address and an unsubscribe link", () => {
    const e = buildReminderEmail({ gapDays: 14, lastEntry: { title: "Shift", date: "2026-12-01" }, totalHours: 10, suggestion: null, logUrl: "https://x/l", unsubscribeUrl: "https://x/u", manageUrl: "https://x/m", mailingAddress: "PO Box 1" });
    expect(e.html).toContain("https://x/u");
    expect(e.text).toContain("PO Box 1");
  });

  test("no em dashes in any billing email", () => {
    for (const e of [
      buildCancelConfirmation({ endsAt: at, billingUrl: "b", mailingAddress: null }),
      buildRenewalReminder({ amountCents: 4800, currency: "usd", renewsAt: at, billingUrl: "b", cancelUrl: "c", mailingAddress: null }),
      buildTrialEnding({ amountCents: 600, currency: "usd", interval: "month", firstChargeAt: at, cancelUrl: "c", mailingAddress: null }),
    ]) {
      expect(e.text + e.html + e.subject).not.toMatch(/\u2014/);
    }
  });
});

test.describe("cancel links and click paths", () => {
  test("a cancel token works only for its own account", () => {
    const t = signCancel("secret", "user-1");
    expect(verifyCancel("secret", "user-1", t)).toBe(true);
    expect(verifyCancel("secret", "user-2", t)).toBe(false);
    expect(verifyCancel("other", "user-1", t)).toBe(false);
    expect(verifyCancel(null, "user-1", t)).toBe(false);
  });

  test("cancelling takes no more clicks than subscribing, and the button is 2 clicks away", () => {
    expect(CANCEL_CLICKS.length).toBeLessThanOrEqual(SUBSCRIBE_CLICKS.length);
    expect(CANCEL_REACH_CLICKS.length).toBeLessThanOrEqual(2);
  });
});
