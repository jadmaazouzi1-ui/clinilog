import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { forbiddenOrigin, isSameOrigin, readJson } from "@/lib/http";
import { checkAuthRateLimit, clientIpFrom } from "@/lib/rateLimit";

const Body = z.object({ path: z.string().max(512) }).strict();

/** Record a page view for the owner-only analytics page. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbiddenOrigin();

  let path = "";
  try {
    ({ path } = await readJson(request, Body, 1024));
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  // Only same-origin app routes, and never a query string: those can carry
  // referral codes and other identifiers that have no place in analytics.
  if (!path.startsWith("/") || path.startsWith("//") || path.length > 120) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }
  path = path.split("?")[0].split("#")[0];

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Anyone can record a view, so cap each network to stop the table being
  // filled from a script. Over the cap the view is dropped quietly.
  const ip = await checkAuthRateLimit(supabase, `ip:${clientIpFrom(request.headers)}`, "pageview_ip", 2000, 86400);
  if (!ip.allowed) return NextResponse.json({ ok: true });

  // Sample mode views and events are counted without an account, even when
  // someone signed in opens the sample.
  const isDemo = path === "/demo" || path.startsWith("/demo/");
  await supabase.from("page_visits").insert({
    user_id: isDemo ? null : user?.id ?? null,
    path,
  });

  return NextResponse.json({ ok: true });
}
