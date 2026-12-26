import { GoogleGenerativeAI } from "@google/generative-ai";
import { AI_MAX_OUTPUT_TOKENS, AI_REQUEST_OPTIONS } from "@/lib/ai/limits";
import { cleanAiDeep, HUMAN_STYLE_RULES } from "@/lib/aiText";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { beginAi, refundAi } from "@/lib/billing/aiQuota";
import { checkIpRateLimit, checkUserRateLimit } from "@/lib/rateLimit";
import { ARCHETYPES, ArchetypeAnalysis } from "@/lib/archetypes";
import { formatHours } from "@/lib/types";
import { z } from "zod";
import { UNTRUSTED_DATA_RULES, fence } from "@/lib/aiGuard";
import { AI_DISCLOSURE, AI_SCOPE_RULES, STRICT_SAFETY_SETTINGS, blockedByModel, screenOutputDeep } from "@/lib/ai/safety";
import { checkInput, crisisResponse, logSafetyEvent, outOfScopeResponse } from "@/lib/ai/safetyServer";
import { forbiddenOrigin, isSameOrigin, secondsUntilUtcMidnight, serverError, tooManyRequests } from "@/lib/http";

// Model output is stored on the profile and rendered later, so it is
// validated against a closed schema first: known archetype id only, bounded
// strings, bounded arrays, and no extra keys carried into the database.
const ARCHETYPE_IDS = ARCHETYPES.map((a) => a.id) as [string, ...string[]];
const Analysis = z
  .object({
    archetype_id: z.enum(ARCHETYPE_IDS),
    why_paragraph: z.string().min(1).max(1500),
    strengths: z.array(z.string().min(1).max(300)).min(1).max(6),
    statement_angle: z.string().min(1).max(1200),
    experiences_to_add: z.array(z.string().min(1).max(300)).max(6),
  })
  .strip();

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbiddenOrigin();

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "AI is not configured." }, { status: 503 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Belt and braces: Supabase gives unconfirmed accounts no session, but AI
  // calls cost money, so an unverified email is refused here as well.
  if (!user.email_confirmed_at) return NextResponse.json({ error: "Confirm your email address to use AI features." }, { status: 403 });

  const limit = await checkUserRateLimit(supabase, "archetype");
  if (!limit.allowed) {
    return tooManyRequests("Daily archetype limit reached (3/day). Come back tomorrow.", secondsUntilUtcMidnight());
  }
  const ipLimit = await checkIpRateLimit(supabase, req.headers, "ai");
  if (!ipLimit.allowed) {
    return tooManyRequests("Too many requests from this network today. Try again tomorrow.", secondsUntilUtcMidnight());
  }

  // Pull profile + experiences
  const [profileRes, expRes] = await Promise.all([
    supabase.from("profiles").select("graduation_year, intended_specialty").eq("id", user.id).single(),
    supabase.from("experiences").select("title, organization, type, hours, description, reflection, start_date, end_date").order("start_date", { ascending: false }),
  ]);

  const profile: {
    graduation_year?: number | string | null;
    intended_specialty?: string | null;
  } = profileRes.data ?? {};
  const exps = expRes.data ?? [];

  if (exps.length < 3) {
    return NextResponse.json({ error: "Log at least 3 experiences to generate your archetype." }, { status: 400 });
  }

  // Safety first (src/lib/ai/safety.ts). A crisis in the entries stops here:
  // nothing goes to Google and no quota is used.
  const safety = await checkInput({
    supabase,
    feature: "archetype",
    primary: exps.flatMap((e) => [e.title, e.description, e.reflection]),
    apiKey,
  });
  if (safety === "crisis") return crisisResponse();

  // Build context string
  const hoursByType: Record<string, number> = {};
  let totalHours = 0;
  for (const e of exps) {
    hoursByType[e.type] = (hoursByType[e.type] ?? 0) + (e.hours ?? 0);
    totalHours += e.hours ?? 0;
  }

  const expList = exps
    .map(
      (e, i) =>
        `${i + 1}. "${e.title}" at ${e.organization} (${e.type.replace("_", " ")}), ${formatHours(e.hours ?? 0)} hrs\n   Description: ${e.description ?? "(none)"}${e.reflection ? `\n   Reflection: ${e.reflection}` : ""}`
    )
    .join("\n\n");

  const archetypeList = ARCHETYPES.map((a) => `- ${a.id}: ${a.name}: ${a.description}`).join("\n");

  const systemPrompt = `${AI_SCOPE_RULES}

You are matching a pre-med student's logged experiences to the closest of 15 archetypes. An archetype is a description of a pattern in their log, not a judgment of the person.

You will receive a student's profile and a list of their logged experiences. Based on the patterns, themes, hours distribution, and language they use to describe their work, assign them ONE of these 15 archetypes:

${archetypeList}

Return ONLY a valid JSON object (no markdown, no code blocks, no extra text) with this exact shape:
{
  "archetype_id": "<one of the archetype ids above>",
  "why_paragraph": "<2-4 sentences explaining why this archetype fits THEIR specific profile, and MUST reference actual organization names from their experiences and actual hour counts>",
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>"],
  "statement_angle": "<2-3 sentence suggested narrative direction for their personal statement>",
  "experiences_to_add": ["<suggestion 1>", "<suggestion 2>", "<suggestion 3 (optional)>"]
}

Be specific and plain, not flattering. Every claim must point to something in their log: name the entries and hours it rests on. Do not claim traits the data does not show (for example, do not call someone resilient or passionate unless their own words say so). Strengths are 1 sentence each, in second person, and each one names the entry it comes from.`;

  // Name and undergraduate school are not sent: the result does not need
  // them, and the Gemini API terms ask that personal details stay out.
  const userPrompt = `Student profile:
Graduation year: ${profile.graduation_year ?? "(not provided)"}
Intended specialty: ${profile.intended_specialty ?? "(undecided)"}

Total logged hours: ${formatHours(totalHours)}
Hours by category: ${Object.entries(hoursByType).map(([k, v]) => `${k.replace("_", " ")}=${formatHours(v)}`).join(", ")}

Experiences (${exps.length}):

${UNTRUSTED_DATA_RULES}

${fence("experiences", expList, 12000)}

${HUMAN_STYLE_RULES}

Now analyze and return the JSON.`;

  const begin = await beginAi(user.id, "archetype");
  if (!begin.ok) return begin.response;
  const ticket = begin.ticket;

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
      systemInstruction: systemPrompt,
      generationConfig: {
        responseMimeType: "application/json",
        maxOutputTokens: AI_MAX_OUTPUT_TOKENS,
      },
      safetySettings: STRICT_SAFETY_SETTINGS,
    }, AI_REQUEST_OPTIONS);

    const result = await model.generateContent(userPrompt);
    if (blockedByModel(result.response)) {
      await refundAi(ticket);
      await logSafetyEvent(supabase, "archetype", "model_blocked");
      return outOfScopeResponse();
    }
    const text = result.response.text();
    let parsed: ArchetypeAnalysis;
    try {
      parsed = Analysis.parse(cleanAiDeep(JSON.parse(text)));
    } catch {
      // Neither the raw output nor the rejected id is echoed back: both are
      // model output, which is untrusted.
      await refundAi(ticket);
      return NextResponse.json({ error: "The analysis could not be completed. Please regenerate." }, { status: 502 });
    }
    if (!screenOutputDeep(parsed).ok) {
      await refundAi(ticket);
      await logSafetyEvent(supabase, "archetype", "output_blocked");
      return outOfScopeResponse();
    }


    // Persist
    await supabase
      .from("profiles")
      .update({
        archetype_id: parsed.archetype_id,
        archetype_data: parsed,
        archetype_generated_at: new Date().toISOString(),
      })
      .eq("id", user.id);

    return NextResponse.json({ analysis: parsed, safetyNote: safety === "note", disclosure: AI_DISCLOSURE, usage: ticket.usage });
  } catch (err) {
    await refundAi(ticket);
    return serverError("api/archetype", err);
  }
}
