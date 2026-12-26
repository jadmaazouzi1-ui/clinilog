import { GoogleGenerativeAI } from "@google/generative-ai";
import { AI_MAX_OUTPUT_TOKENS, AI_REQUEST_OPTIONS } from "@/lib/ai/limits";
import { cleanAiDeep, HUMAN_STYLE_RULES } from "@/lib/aiText";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { beginAi, refundAi } from "@/lib/billing/aiQuota";
import { checkIpRateLimit, checkUserRateLimit } from "@/lib/rateLimit";
import { buildAiProfile } from "@/lib/aiProfile";
import { forbiddenOrigin, isSameOrigin, secondsUntilUtcMidnight, serverError, tooManyRequests } from "@/lib/http";
import { UNTRUSTED_DATA_RULES, fence } from "@/lib/aiGuard";
import { AI_DISCLOSURE, AI_SCOPE_RULES, STRICT_SAFETY_SETTINGS, blockedByModel, screenOutputDeep } from "@/lib/ai/safety";
import { checkInput, crisisResponse, logSafetyEvent, outOfScopeResponse } from "@/lib/ai/safetyServer";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbiddenOrigin();

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "The outline generator is not configured." }, { status: 503 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Belt and braces: Supabase gives unconfirmed accounts no session, but AI
  // calls cost money, so an unverified email is refused here as well.
  if (!user.email_confirmed_at) return NextResponse.json({ error: "Confirm your email address to use AI features." }, { status: 403 });

  const limit = await checkUserRateLimit(supabase, "outline");
  if (!limit.allowed) {
    return tooManyRequests("Daily outline limit reached (10/day). Come back tomorrow.", secondsUntilUtcMidnight());
  }
  const ipLimit = await checkIpRateLimit(supabase, req.headers, "ai");
  if (!ipLimit.allowed) {
    return tooManyRequests("Too many requests from this network today. Try again tomorrow.", secondsUntilUtcMidnight());
  }

  const { profileRow, experiences, summary } = await buildAiProfile(supabase, user.id);

  if (experiences.length < 3) {
    return NextResponse.json(
      { error: "Log at least three experiences first. An outline built on less than that would be generic." },
      { status: 400 }
    );
  }
  if (!profileRow?.archetype_id) {
    return NextResponse.json(
      { error: "Generate your archetype first. The outline builds on it." },
      { status: 400 }
    );
  }

  // Safety first (src/lib/ai/safety.ts). A crisis in the entries stops here:
  // nothing goes to Google and no quota is used.
  const safety = await checkInput({
    supabase,
    feature: "outline",
    primary: experiences.flatMap((e) => [e.title, e.description, e.reflection]),
    apiKey,
  });
  if (safety === "crisis") return crisisResponse();

  const prompt = `You are helping a pre-med student outline their AMCAS personal statement. The outline is a starting point the student will rewrite in their own voice.

Use ONLY the student's real logged data below. Never invent an experience, an organisation, or an hour count. If the data is thin in a place, say so plainly in the outline rather than padding it.

${AI_SCOPE_RULES}

${UNTRUSTED_DATA_RULES}

${fence("student_record", summary, 8000)}

Return ONLY a valid JSON object (no markdown, no code fences, no extra text) with this exact shape:
{
  "hook": "<2-3 sentences describing a specific opening moment drawn from one of their actual logged experiences, named explicitly>",
  "themes": [
    { "title": "<short theme name>", "evidence": "<which of their specific experiences supports this, named>", "development": "<2-3 sentences on how to develop this theme>" }
  ],
  "closing": "<2-3 sentences on how to close, tying back to the hook>",
  "watch_out": "<one honest caution specific to this profile, e.g. an over-represented category or a gap a reader will notice>"
}

Rules:
- Provide 2 or 3 themes, no more
- Every theme must cite a real logged experience by name
- Write in second person, addressed to the student
- Do not script lines for them, and never suggest openers like "Since I was young" or "I am passionate about"

${HUMAN_STYLE_RULES}

Now produce the outline.`;

  const begin = await beginAi(user.id, "outline");
  if (!begin.ok) return begin.response;
  const ticket = begin.ticket;

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash", safetySettings: STRICT_SAFETY_SETTINGS, generationConfig: { maxOutputTokens: AI_MAX_OUTPUT_TOKENS } }, AI_REQUEST_OPTIONS);
    const result = await model.generateContent(prompt);
    if (blockedByModel(result.response)) {
      await refundAi(ticket);
      await logSafetyEvent(supabase, "outline", "model_blocked");
      return outOfScopeResponse();
    }
    let text = result.response.text().trim();
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
    const outline = cleanAiDeep(JSON.parse(text));
    if (!screenOutputDeep(outline).ok) {
      await refundAi(ticket);
      await logSafetyEvent(supabase, "outline", "output_blocked");
      return outOfScopeResponse();
    }
    return NextResponse.json({ outline, safetyNote: safety === "note", disclosure: AI_DISCLOSURE, usage: ticket.usage });
  } catch (err) {
    await refundAi(ticket);
    return serverError("api/outline", err);
  }
}
