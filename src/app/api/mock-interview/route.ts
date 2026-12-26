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
    return NextResponse.json({ error: "The question generator is not configured." }, { status: 503 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Belt and braces: Supabase gives unconfirmed accounts no session, but AI
  // calls cost money, so an unverified email is refused here as well.
  if (!user.email_confirmed_at) return NextResponse.json({ error: "Confirm your email address to use AI features." }, { status: 403 });

  const limit = await checkUserRateLimit(supabase, "mock_interview");
  if (!limit.allowed) {
    return tooManyRequests("Daily limit reached (10/day). Come back tomorrow.", secondsUntilUtcMidnight());
  }
  const ipLimit = await checkIpRateLimit(supabase, req.headers, "ai");
  if (!ipLimit.allowed) {
    return tooManyRequests("Too many requests from this network today. Try again tomorrow.", secondsUntilUtcMidnight());
  }

  const { experiences, summary } = await buildAiProfile(supabase, user.id);
  if (experiences.length < 1) {
    return NextResponse.json(
      { error: "Log at least one experience first so the questions can be about your own record." },
      { status: 400 }
    );
  }

  // Safety first (src/lib/ai/safety.ts). A crisis in the entries stops here:
  // nothing goes to Google and no quota is used.
  const safety = await checkInput({
    supabase,
    feature: "mock_interview",
    primary: experiences.flatMap((e) => [e.title, e.description, e.reflection]),
    apiKey,
  });
  if (safety === "crisis") return crisisResponse();

  const prompt = `You are a medical school interviewer preparing questions for a specific applicant.

Use the applicant's real logged data below. Traditional questions should reference their actual experiences by name. MMI scenarios should be ethical or situational prompts of the kind used in a multiple mini interview, and should not reference their file directly.

${AI_SCOPE_RULES}

${UNTRUSTED_DATA_RULES}

${fence("student_record", summary, 8000)}

Return ONLY a valid JSON object (no markdown, no code fences) with this exact shape:
{
  "traditional": [ { "question": "<question text>", "why": "<one sentence on what the interviewer is really probing>" } ],
  "mmi": [ { "question": "<scenario text>", "why": "<one sentence on what is being assessed>" } ]
}

Rules:
- Exactly 5 traditional questions and exactly 5 MMI scenarios
- At least 3 traditional questions must name a specific logged experience
- Include at least one traditional question that probes a visible weakness or gap in their record, asked fairly

${HUMAN_STYLE_RULES}

Now produce the questions.`;

  const begin = await beginAi(user.id, "mock_interview");
  if (!begin.ok) return begin.response;
  const ticket = begin.ticket;

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash", safetySettings: STRICT_SAFETY_SETTINGS, generationConfig: { maxOutputTokens: AI_MAX_OUTPUT_TOKENS } }, AI_REQUEST_OPTIONS);
    const result = await model.generateContent(prompt);
    if (blockedByModel(result.response)) {
      await refundAi(ticket);
      await logSafetyEvent(supabase, "mock_interview", "model_blocked");
      return outOfScopeResponse();
    }
    let text = result.response.text().trim();
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
    const questions = cleanAiDeep(JSON.parse(text));
    if (!screenOutputDeep(questions).ok) {
      await refundAi(ticket);
      await logSafetyEvent(supabase, "mock_interview", "output_blocked");
      return outOfScopeResponse();
    }
    return NextResponse.json({ questions, safetyNote: safety === "note", disclosure: AI_DISCLOSURE, remaining: limit.remaining, usage: ticket.usage });
  } catch (err) {
    await refundAi(ticket);
    return serverError("api/mock-interview", err);
  }
}
