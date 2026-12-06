// Creates the ClinicLog MD Pro product, its monthly and yearly prices, and the
// founding member coupon with its promotion code, in Stripe TEST MODE only.
// Safe to run more than once: it finds what already exists by lookup key or
// id and only creates what is missing. Prints the env vars to set.
//
//   node --env-file=.env.local scripts/stripe-setup.ts
//
// Refuses to run with anything but a test key. There is no override.
import Stripe from "stripe";

const key = process.env.STRIPE_SECRET_KEY ?? "";
if (!key.startsWith("sk_test_")) {
  console.error("Refusing to run: STRIPE_SECRET_KEY must be a test key (sk_test_...). This script never touches live mode.");
  process.exit(1);
}

// Loaded at runtime so the values come from the same config the app uses.
const plans = await import(new URL("../src/lib/billing/plans.ts", import.meta.url).href);
const PRICES = plans.PRICES as Record<"monthly" | "annual", { amountUsd: number; envVar: string }>;
const COUPON = plans.FOUNDING_COUPON as { code: string; percentOff: number; durationInMonths: number; maxRedemptions: number };

const stripe = new Stripe(key, { appInfo: { name: "ClinicLog MD setup" } });

async function findOrCreateProduct(): Promise<Stripe.Product> {
  const existing = await stripe.products.search({ query: "metadata['cliniclog_key']:'pro'" });
  if (existing.data[0]) return existing.data[0];
  return stripe.products.create({
    name: "ClinicLog MD Pro",
    description: "Application trackers, more PDF exports and 100 AI generations a month.",
    metadata: { cliniclog_key: "pro" },
  });
}

async function findOrCreatePrice(product: string, lookup: string, cents: number, interval: "month" | "year"): Promise<Stripe.Price> {
  const found = await stripe.prices.list({ lookup_keys: [lookup], active: true, limit: 1 });
  const p = found.data[0];
  if (p && p.unit_amount === cents && p.recurring?.interval === interval && p.product === product) return p;
  // Prices cannot be edited, so a changed amount makes a new price and moves the lookup key to it.
  return stripe.prices.create({
    product,
    currency: "usd",
    unit_amount: cents,
    recurring: { interval },
    lookup_key: lookup,
    transfer_lookup_key: true,
  });
}

async function findOrCreateCoupon(): Promise<Stripe.Coupon> {
  const id = "cliniclog-founding";
  try {
    return await stripe.coupons.retrieve(id);
  } catch {
    return stripe.coupons.create({
      id,
      name: "Founding member",
      percent_off: COUPON.percentOff,
      duration: "repeating",
      duration_in_months: COUPON.durationInMonths,
      max_redemptions: COUPON.maxRedemptions,
    });
  }
}

async function findOrCreatePromotionCode(coupon: string): Promise<Stripe.PromotionCode> {
  const found = await stripe.promotionCodes.list({ code: COUPON.code, active: true, limit: 1 });
  if (found.data[0]) return found.data[0];
  return stripe.promotionCodes.create({ code: COUPON.code, promotion: { type: "coupon", coupon } });
}

const product = await findOrCreateProduct();
const monthly = await findOrCreatePrice(product.id, "cliniclog_pro_monthly", Math.round(PRICES.monthly.amountUsd * 100), "month");
const annual = await findOrCreatePrice(product.id, "cliniclog_pro_annual", Math.round(PRICES.annual.amountUsd * 100), "year");
const coupon = await findOrCreateCoupon();
const promo = await findOrCreatePromotionCode(coupon.id);

console.log("Stripe test mode is set up.\n");
console.log(`Product:        ${product.id}`);
console.log(`Coupon:         ${coupon.id} (${coupon.percent_off}% off for ${coupon.duration_in_months} months, ${coupon.max_redemptions} uses)`);
console.log(`Promotion code: ${promo.code}\n`);
console.log("Add these to .env.local and to the hosting provider's environment settings:\n");
console.log(`${PRICES.monthly.envVar}=${monthly.id}`);
console.log(`${PRICES.annual.envVar}=${annual.id}`);
