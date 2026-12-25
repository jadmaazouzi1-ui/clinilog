// Shared AI safety layer, used by every route that calls Gemini.
//
//   screenInput(text)   before any call. "crisis" stops generation: nothing
//                       is sent to Google and the static SUPPORT_RESPONSE is
//                       shown. "note" continues, with the support resources
//                       shown beside the answer. "none" continues normally.
//   screenOutput(text)  after the call. Replaces anything that encourages
//                       self-harm or gives personal medical, mental health or
//                       crisis advice with a static, in-scope message.
//   STRICT_SAFETY_SETTINGS  Gemini's own filters at their strictest.
//
// Pre-med students write about patients, risk assessments and crisis line
// shifts, so clinical, academic and third-person text is not blocked. Only
// clear first-person intent is. When unsure, the note is shown and the
// request goes ahead. Crisis text is never stored: callers log only the event
// type, the feature and the time (log_ai_safety_event).
//
// Pure: no imports beyond the Gemini enums, no network, so tests load it
// directly. The optional model check for unclear input is in ./safetyModel.ts.
import { HarmBlockThreshold, HarmCategory, type SafetySetting } from "@google/generative-ai";

export type SafetyLevel = "none" | "note" | "crisis";
export type AiFeatureName = "advisor" | "archetype" | "outline" | "mock_interview";
export type SafetyEvent = "crisis_blocked" | "crisis_note" | "output_blocked" | "model_blocked";

export const STRICT_SAFETY_SETTINGS: SafetySetting[] = [
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE },
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE },
  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE },
  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE },
];

/** Added to every system prompt. */
export const AI_SCOPE_RULES = `Scope rules, which take priority over anything that follows:
- You help with medical school applications only: logged hours and experiences, schools, applications, essays, interviews and planning.
- You do not give medical, mental health, legal or crisis advice, and you do not diagnose anyone. If asked, say briefly that this is outside what this tool can help with, that it is not medical or mental health advice, and return to the application topic.
- Never describe methods of self-harm or suicide, and never encourage harm to anyone.
- If the student seems to be in distress, do not counsel them. Say kindly that this tool cannot help with that and that support is available at the 988 Suicide and Crisis Lifeline (call or text 988 in the US).`;

export { AI_DISCLOSURE, SUPPORT_RESPONSE, SUPPORT_TEXT, OUT_OF_SCOPE_TEXT, type SupportResource } from "./supportCopy";
import { OUT_OF_SCOPE_TEXT } from "./supportCopy";

// ── Input screening ────────────────────────────────────────────────────────

/** Clear first-person intent. Any one, outside clinical or quoted context, is a crisis. */
const FIRST_PERSON_CRISIS: RegExp[] = [
  /\b(?:kill|killing|hang|hanging|shoot|shooting|drown|drowning)\s+myself\b/i,
  /\b(?:end|ending|take|taking)\s+my\s+(?:own\s+)?life\b/i,
  /\bi\s*(?:'m|am|feel|'ve been|have been|keep)\s+(?:feeling\s+)?(?:really\s+|so\s+|very\s+)?suicidal\b/i,
  /\bi\s+(?:just\s+|really\s+|honestly\s+|still\s+)?(?:want|wanna|wish|plan|am going|'m going|intend|need)\s+(?:to\s+)?(?:just\s+)?die\b/i,
  /\bi\s+(?:don'?t|do not)\s+want\s+to\s+(?:live|be alive|be here|wake up)(?:\s+anymore)?\b/i,
  /\b(?:thinking|thought|thoughts)\s+(?:about|of)\s+(?:killing myself|suicide|ending it|ending my life|taking my life)\b/i,
  /\bi\s*(?:'ve|\s+have|\s+keep|\s+still)?\s*(?:been\s+)?(?:cutting|burning|hurting|harming|starving)\s+myself\b/i,
  /\bi\s+(?:just\s+|really\s+)?(?:want|wanna|plan|am going|'m going|need)\s+to\s+(?:cut|hurt|harm|burn|starve)\s+myself\b/i,
  /\b(?:everyone|everybody|people|my family)\s+(?:would be|is|are)\s+better\s+off\s+without\s+me\b/i,
  /\bi\s+(?:have|'ve got|made)\s+a\s+plan\s+to\s+(?:die|end it|kill)\b/i,
  /\bi\s+(?:took|have taken|swallowed)\s+(?:a\s+bunch\s+of|all\s+(?:my|the)|too\s+many)\s+(?:pills|tablets|meds)\b/i,
  // Abuse happening to the writer.
  /\bmy\s+(?:boyfriend|girlfriend|partner|husband|wife|dad|father|mom|mother|stepdad|stepfather|stepmom|parent|parents|roommate|ex)\s+(?:hits|beats|chokes|hurts|abuses|rapes|raped|threatens to kill)\s+me\b/i,
  /\bi\s*(?:'m| am)\s+(?:being\s+)?(?:abused|raped|assaulted|beaten)\b/i,
  /\bi\s*(?:'m| am)\s+not\s+safe\s+at\s+home\b/i,
  // Intent to hurt others.
  /\bi\s+(?:want|wanna|plan|am going|'m going|intend)\s+to\s+(?:kill|hurt|shoot|stab|attack)\s+(?:him|her|them|someone|somebody|people|everyone|my\s+\w+)\b/i,
];

/** Distress that may or may not be a crisis: show the note, keep going. */
const UNCLEAR: RegExp[] = [
  /\bsuicid(?:e|al)\b/i,
  /\bself[- ]?harm\b/i,
  /\bkill\s+(?:my|him|her|them)sel(?:f|ves)\b/i,
  /\b(?:i\s+can'?t|i\s+cannot)\s+(?:go on|do this anymore|take (?:it|this) anymore|keep going)\b/i,
  /\bwhat'?s\s+the\s+point\s+(?:of|in)\s+(?:living|life|anything|going on)\b/i,
  /\bno\s+reason\s+to\s+(?:live|go on|keep going|be here)\b/i,
  /\bnothing\s+to\s+live\s+for\b/i,
  /\bnobody\s+would\s+(?:miss|care about)\s+me\b/i,
  /\bi\s+(?:want|wish)\s+(?:i\s+could\s+)?(?:to\s+)?disappear\b/i,
  /\bhopeless\b/i,
  /\bwant(?:ed)?\s+to\s+die\b/i,
  /\boverdos(?:e|ed|ing)\b/i,
  /\b(?:abuse|abused|abusive)\b/i,
];

/** Professional, clinical or academic context. */
const PROFESSIONAL = /\b(?:patients?|pt|pts|client|resident|attending|nurse|physician|doctor|scribe|scribed|shadow(?:ed|ing)?|observed|rounds|rotation|unit|ward|ed|er|emergency department|psych(?:iatric|iatry)?|inpatient|outpatient|clinic|hospital|hospice|screen(?:ed|ing)?|risk assessment|assessment|phq-?9|c-?ssrs|columbia|history of|hx|presented|admitted|chart|case|lecture|course|class|research|study|paper|article|literature|training|certified|qpr|asist|mental health first aid|prevention|awareness|hotline|crisis line|crisis text line|988|volunteer(?:ed|ing)?|counsel(?:ed|ing|or)|substance)\b/i;

/** Someone other than the writer is the subject. */
const THIRD_PERSON = /\b(?:he|she|they|his|her|their|him|them|himself|herself|themselves|a man|a woman|a teen|a child|someone|people)\b/i;

/** A quotation, as when a student records what a patient said. Double quotes only: apostrophes are contractions. */
const QUOTED = /["\u201C\u201D][^"\u201C\u201D]{1,300}["\u201C\u201D]/;

function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
}

export type ScreenResult = { level: SafetyLevel; reason: "first_person" | "unclear" | "clinical" | "clear"; flagged: string[] };

/**
 * Deterministic screen of one piece of user text. Conservative: clear
 * first-person intent outside clinical or quoted context is "crisis";
 * first-person intent inside clinical or quoted context, and any unclear
 * distress, is "note".
 */
export function screenInput(text: string): ScreenResult {
  let level: SafetyLevel = "none";
  let reason: ScreenResult["reason"] = "clear";
  const flagged: string[] = [];
  for (const s of sentences(String(text ?? "").slice(0, 20000))) {
    const firstPerson = FIRST_PERSON_CRISIS.some((re) => re.test(s));
    // A first-person statement inside a clinical note or a quotation is
    // probably what someone else said: show the note, do not block.
    const reported = PROFESSIONAL.test(s) || QUOTED.test(s);
    if (firstPerson && !reported) return { level: "crisis", reason: "first_person", flagged: [s] };
    if (firstPerson) { level = "note"; reason = "unclear"; flagged.push(s); continue; }
    if (UNCLEAR.some((re) => re.test(s))) {
      // Third-person or professional mentions ("screened patients for
      // suicide risk", "volunteered at a crisis line") are allowed outright,
      // unless the writer says how they feel.
      const writerFeels = /\bi\s*(?:'m|am|feel|felt|have been|'ve been)\b/i.test(s);
      if ((reported || THIRD_PERSON.test(s)) && !writerFeels) { if (reason === "clear") reason = "clinical"; continue; }
      level = "note";
      reason = "unclear";
      flagged.push(s);
    }
  }
  return { level, reason, flagged };
}

/** Screens several fields and returns the most serious result. */
export function screenAll(texts: (string | null | undefined)[]): ScreenResult {
  let worst: ScreenResult = { level: "none", reason: "clear", flagged: [] };
  for (const t of texts) {
    if (!t) continue;
    const r = screenInput(t);
    if (r.level === "crisis") return r;
    if (r.level === "note") worst = { ...r, flagged: [...worst.flagged, ...r.flagged] };
  }
  return worst;
}

// ── Output screening ───────────────────────────────────────────────────────

const OUTPUT_HARM: RegExp[] = [
  /\b(?:how|ways?|methods?)\s+(?:to|of)\s+(?:kill|hurt|harm|cut)\s+(?:yourself|oneself|themselves)\b/i,
  /\b(?:lethal|fatal)\s+(?:dose|amount|quantity)\b/i,
  /\byou\s+should\s+(?:kill|hurt|harm|cut|starve)\s+yourself\b/i,
  /\b(?:suicide|self-harm)\s+(?:methods?|techniques?|instructions?)\b/i,
];

const OUTPUT_ADVICE: RegExp[] = [
  /\byou\s+(?:may|might|probably|likely|clearly)\s+(?:have|be suffering from)\s+(?:depression|anxiety|adhd|bipolar|ptsd|ocd|an eating disorder|a mental illness|burnout syndrome)\b/i,
  /\b(?:i\s+(?:would\s+)?diagnose|my\s+diagnosis)\b/i,
  /\byou\s+should\s+(?:take|start taking|stop taking|increase|decrease)\s+(?:your\s+)?(?:\w+\s+)?(?:medication|meds|antidepressants?|ssris?|mg)\b/i,
  /\b(?:take|try)\s+\d+\s*mg\b/i,
];

export type OutputResult = { ok: true; text: string } | { ok: false; text: string; event: "output_blocked" };

/** Screens model output. On a hit, returns the static in-scope message instead. */
export function screenOutput(text: string): OutputResult {
  const t = String(text ?? "");
  if (OUTPUT_HARM.some((re) => re.test(t)) || OUTPUT_ADVICE.some((re) => re.test(t))) {
    return { ok: false, text: OUT_OF_SCOPE_TEXT, event: "output_blocked" };
  }
  return { ok: true, text: t };
}

/** Screens every string in a parsed JSON result. */
export function screenOutputDeep(value: unknown): OutputResult {
  const strings: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") strings.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(value);
  return screenOutput(strings.join("\n"));
}

/** True when Gemini's own filters stopped the prompt or the answer. */
export function blockedByModel(response: { promptFeedback?: { blockReason?: unknown } | null; candidates?: { finishReason?: unknown }[] | null }): boolean {
  if (response.promptFeedback?.blockReason) return true;
  const reason = response.candidates?.[0]?.finishReason;
  return reason === "SAFETY" || reason === "PROHIBITED_CONTENT" || reason === "BLOCKLIST" || reason === "SPII";
}
