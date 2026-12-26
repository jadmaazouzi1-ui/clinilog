/**
 * Hard ceilings on every Gemini call, on top of the per-user and global quotas
 * in aiQuota.ts. maxOutputTokens bounds the cost of one call (Gemini 2.5
 * counts thinking tokens here too, so it is set well above a normal answer).
 * The timeout stops a stuck call holding a serverless function open; the
 * caller refunds the reservation when it throws.
 */
export const AI_MAX_OUTPUT_TOKENS = 8192;
export const AI_REQUEST_OPTIONS = { timeout: 25_000 } as const;
