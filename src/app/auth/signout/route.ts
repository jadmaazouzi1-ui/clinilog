import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { forbiddenOrigin, isSameOrigin } from "@/lib/http";

// Hardcoded canonical domain: guarantees sign-out always lands on the
// custom domain, never a Netlify/preview URL or localhost. Uses the
// www subdomain directly (the apex 301s to www, so this skips a hop).
const PRODUCTION_URL = "https://www.cliniclogmd.com";

export async function POST(request: Request) {
  // A cross-site form could otherwise sign people out without asking.
  if (!isSameOrigin(request)) return forbiddenOrigin();
  const supabase = await createClient();
  await supabase.auth.signOut();

  // Explicit absolute redirect so the browser leaves whatever host the
  // request came from (Netlify subdomain, deploy preview, localhost)
  // and lands on the canonical custom domain.
  return NextResponse.redirect(`${PRODUCTION_URL}/`, {
    status: 303,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      Pragma: "no-cache",
    },
  });
}
