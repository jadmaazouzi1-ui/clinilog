import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/billing/stripe";
import { cancelAtPeriodEnd, verifyCancelLink } from "@/lib/billing/cancel";
import { formatDate } from "@/lib/billing/emails";
import { EMAIL_STYLE, PAGE_BUTTON, brandPage, esc } from "@/lib/emailBrand";

// The one-click cancel link in renewal and trial emails. Works without
// signing in. GET only shows the page with one button, because mail scanners
// prefetch links; the button's POST cancels at the end of the paid period.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function page(body: string, status = 200) {
  return new NextResponse(brandPage(body), { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

function params(url: string) {
  const u = new URL(url);
  return { id: u.searchParams.get("u") ?? "", token: u.searchParams.get("t") ?? "" };
}

const INVALID = `<h1 style="font-size:21px;margin-top:0">Link not valid</h1><p>This cancel link is invalid or incomplete. Sign in and open Profile, Plan and billing to cancel.</p>`;
const UNAVAILABLE = `<h1 style="font-size:21px;margin-top:0">Temporarily unavailable</h1><p>Please try again later, or sign in and open Profile, Plan and billing.</p>`;

async function load(id: string) {
  const admin = createAdminClient();
  const stripe = getStripe();
  if (!admin || !stripe) return null;
  const { data } = await admin.from("subscriptions").select("stripe_subscription_id, cancel_at_period_end, current_period_end").eq("user_id", id).maybeSingle();
  return { admin, stripe, row: data };
}

export async function GET(request: Request) {
  const { id, token } = params(request.url);
  if (!UUID.test(id) || !verifyCancelLink(id, token)) return page(INVALID, 400);
  const ctx = await load(id);
  if (!ctx) return page(UNAVAILABLE, 503);
  const end = ctx.row?.current_period_end ? formatDate(ctx.row.current_period_end) : null;
  if (!ctx.row?.stripe_subscription_id) return page(`<h1 style="font-size:21px;margin-top:0">Nothing to cancel</h1><p>There is no Pro subscription on this account.</p>`);
  if (ctx.row.cancel_at_period_end) return page(`<h1 style="font-size:21px;margin-top:0">Already cancelled</h1><p style="${EMAIL_STYLE.muted}">You will not be charged again.${end ? ` Pro stays on until ${esc(end)}.` : ""}</p>`);
  const action = `/api/billing/cancel-link?u=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}`;
  return page(`<h1 style="font-size:21px;margin-top:0">Cancel ClinicLog MD Pro?</h1><p style="${EMAIL_STYLE.muted}">You will not be charged again.${end ? ` Pro stays on until ${esc(end)}, then your account moves to Free.` : ""} Nothing you saved is deleted.</p><form method="post" action="${action}"><button type="submit" style="${PAGE_BUTTON}">Cancel subscription</button></form>`);
}

export async function POST(request: Request) {
  const { id, token } = params(request.url);
  if (!UUID.test(id) || !verifyCancelLink(id, token)) return page(INVALID, 400);
  const ctx = await load(id);
  if (!ctx) return page(UNAVAILABLE, 503);
  if (!ctx.row?.stripe_subscription_id) return page(`<h1 style="font-size:21px;margin-top:0">Nothing to cancel</h1><p>There is no Pro subscription on this account.</p>`);
  try {
    const { data: user } = await ctx.admin.auth.admin.getUserById(id);
    const { endsAt } = await cancelAtPeriodEnd({ stripe: ctx.stripe, admin: ctx.admin, userId: id, email: user.user?.email ?? null, subscriptionId: ctx.row.stripe_subscription_id });
    return page(`<h1 style="font-size:21px;margin-top:0">Cancelled</h1><p style="${EMAIL_STYLE.muted}">You will not be charged again.${endsAt ? ` Pro stays on until ${esc(formatDate(endsAt))}, then your account moves to Free.` : ""} A confirmation email is on its way.</p><p><a href="https://www.cliniclogmd.com/profile#billing" style="${EMAIL_STYLE.link}">Plan and billing</a></p>`);
  } catch {
    console.error("[billing] cancel link failed");
    return page(`<h1 style="font-size:21px;margin-top:0">Something went wrong</h1><p>Please try again, or sign in and open Profile, Plan and billing.</p>`, 502);
  }
}
