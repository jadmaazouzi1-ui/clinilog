// Billing emails: cancellation confirmation, yearly renewal reminder and trial
// ending notice. Pure functions (no env, no I/O) so tests can load them.
// Transactional: they go to subscribers about their own subscription, so no
// unsubscribe link, but they identify the sender and carry the mailing address.
import { button, emailShell, esc, para, supportLine } from "../emailBrand";

export type BillingEmail = { subject: string; html: string; text: string };

export function formatMoney(cents: number, currency = "usd"): string {
  const amount = cents / 100;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase(), minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 }).format(amount);
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function footer(mailingAddress: string | null): string {
  return `You get this email because you have a ClinicLog MD Pro subscription.${mailingAddress ? `<br>${esc(mailingAddress)}` : ""}`;
}

function textFooter(mailingAddress: string | null): string[] {
  return ["", "You get this email because you have a ClinicLog MD Pro subscription.", ...(mailingAddress ? [mailingAddress] : []), supportLine(), "ClinicLog MD, cliniclogmd.com"];
}

export function buildCancelConfirmation(i: { endsAt: string; billingUrl: string; mailingAddress: string | null }): BillingEmail {
  const end = formatDate(i.endsAt);
  const subject = "Your Pro subscription is cancelled";
  const lines = [
    `Your ClinicLog MD Pro subscription is cancelled. You will not be charged again.`,
    `Pro stays on until ${end}. After that your account moves to Free. Nothing you saved is deleted, and you can read, delete and download all of it on Free.`,
    `Changed your mind? You can turn renewal back on in Profile, Plan and billing, Manage billing, any time before ${end}.`,
  ];
  return {
    subject,
    text: [...lines, "", `Plan and billing: ${i.billingUrl}`, ...textFooter(i.mailingAddress)].join("\n"),
    html: emailShell({
      eyebrow: "Billing",
      title: subject,
      preheader: `Pro stays on until ${end}.`,
      body: [...lines.map((l) => para(esc(l))), button(i.billingUrl, "Plan and billing")].join("\n"),
      footer: footer(i.mailingAddress),
    }),
  };
}

export function buildRenewalReminder(i: { amountCents: number; currency: string; renewsAt: string; billingUrl: string; cancelUrl: string; mailingAddress: string | null }): BillingEmail {
  const amount = formatMoney(i.amountCents, i.currency);
  const date = formatDate(i.renewsAt);
  const subject = `Your yearly Pro plan renews on ${date}`;
  const lines = [
    `Your ClinicLog MD Pro plan renews automatically on ${date}, and ${amount} will be charged to your saved payment method, plus any tax shown at checkout.`,
    `If you want to keep Pro, you do not need to do anything. If you do not, cancel before ${date} and you will not be charged. Pro stays on until then either way.`,
  ];
  return {
    subject,
    text: [...lines, "", `Cancel in one click: ${i.cancelUrl}`, `Plan and billing: ${i.billingUrl}`, ...textFooter(i.mailingAddress)].join("\n"),
    html: emailShell({
      eyebrow: "Billing",
      title: subject,
      preheader: `${amount} on ${date} unless you cancel.`,
      body: [...lines.map((l) => para(esc(l))), button(i.cancelUrl, "Cancel renewal"), para(`<a href="${esc(i.billingUrl)}">Plan and billing</a>`)].join("\n"),
      footer: footer(i.mailingAddress),
    }),
  };
}

export function buildTrialEnding(i: { amountCents: number; currency: string; interval: string; firstChargeAt: string; cancelUrl: string; mailingAddress: string | null }): BillingEmail {
  const amount = formatMoney(i.amountCents, i.currency);
  const date = formatDate(i.firstChargeAt);
  const per = i.interval === "year" ? "a year" : "a month";
  const subject = `Your Pro trial ends on ${date}`;
  const lines = [
    `Your free trial of ClinicLog MD Pro ends on ${date}. On that day your saved payment method will be charged ${amount}, and then ${amount} ${per} until you cancel.`, // legal-check: allow (sent only if a trial exists)
    `To avoid any charge, cancel before ${date}. It takes one click and nothing you saved is deleted.`,
  ];
  return {
    subject,
    text: [...lines, "", `Cancel in one click: ${i.cancelUrl}`, ...textFooter(i.mailingAddress)].join("\n"),
    html: emailShell({
      eyebrow: "Billing",
      title: subject,
      preheader: `${amount} on ${date} unless you cancel.`,
      body: [...lines.map((l) => para(esc(l))), button(i.cancelUrl, "Cancel before I am charged")].join("\n"),
      footer: footer(i.mailingAddress),
    }),
  };
}
