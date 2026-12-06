import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { forbiddenOrigin, isSameOrigin, readJson } from "@/lib/http";

const Body = z.object({ theme: z.enum(["light", "dark"]) }).strict();

/** Persist the viewer's theme preference so it follows them across devices. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbiddenOrigin();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  // Signed-out visitors keep the preference in localStorage only.
  if (!user) return NextResponse.json({ ok: true, persisted: false });

  let theme: "light" | "dark";
  try {
    ({ theme } = await readJson(request, Body, 1024));
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  await supabase.from("profiles").upsert({
    id: user.id,
    theme,
    updated_at: new Date().toISOString(),
  });

  return NextResponse.json({ ok: true, persisted: true });
}
