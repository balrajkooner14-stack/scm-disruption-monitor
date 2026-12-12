import { GoogleGenAI, ThinkingLevel, type Schema, type ThinkingConfig } from "@google/genai"
import { isAiLimitError } from "@/lib/aiLimits"

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! })

/**
 * The one place Gemini models are chosen (v5.6): two tiers, set in Vercel without a code
 * change. FAST for routine summaries; SMART for the routes that need judgment.
 * GEMINI_MODEL (the v5.4 single setting) still works as a fallback for FAST.
 *
 *   SMART: advisor, chat, scenario, structural-risk-radar step 2 (structuring/relevance)
 *   FAST:  analyze (today's brief), event-brief (Why this matters), cost-estimate,
 *          import-profile, structural-risk-radar step 1 (grounded search)
 */
export const GEMINI_MODEL_FAST: string =
  process.env.GEMINI_MODEL_FAST?.trim() || process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite"
export const GEMINI_MODEL_SMART: string = process.env.GEMINI_MODEL_SMART?.trim() || "gemini-3.8-flash"

export type GeminiTier = "fast" | "smart"

export function geminiModel(tier: GeminiTier): string {
  return tier === "smart" ? GEMINI_MODEL_SMART : GEMINI_MODEL_FAST
}

/** Every analysis call runs at this temperature. Chat keeps the model default. */
export const ANALYSIS_TEMPERATURE = 0.2

/**
 * Thinking kept low on every call (latency; chat/scenario have a 30s budget). Checked
 * Dec 12, 2026 with real requests:
 *   Gemini 2.x: thinkingBudget 0 (Gemini 3+ answers that with 400 INVALID_ARGUMENT).
 *   gemini-3.5-flash-lite, gemini-3.5-flash: thinkingLevel MINIMAL.
 *   gemini-3.7-flash, gemini-3.8-flash: MINIMAL is a 400 ("not supported for this
 *   model"); LOW is the lowest level they take.
 * Rule: 2.x → budget 0; any "-lite" model or Gemini 3.0-3.5 Flash → MINIMAL; else LOW.
 */
export function geminiThinkingConfig(model: string): ThinkingConfig {
  if (/^gemini-2\./.test(model)) return { thinkingBudget: 0 }
  if (/-lite\b/.test(model) || /^gemini-3(\.[0-5])?-flash/.test(model)) return { thinkingLevel: ThinkingLevel.MINIMAL }
  return { thinkingLevel: ThinkingLevel.LOW }
}

/**
 * True when no usable GEMINI_API_KEY is set. Logs the real reason server-side; the
 * route then answers with customer-safe copy that never mentions keys or providers.
 */
export function geminiKeyMissing(route: string): boolean {
  const key = process.env.GEMINI_API_KEY
  if (key && key !== "your_gemini_api_key_here") return false
  console.error(`[AI] route=${route} GEMINI_API_KEY is not set, AI unavailable`)
  return true
}

/** Customer-safe error text for every AI route. No provider names, no keys. */
export const AI_UNAVAILABLE_MESSAGE = "AI analysis is temporarily unavailable."

/** One server log line with the provider's real reason (status + message). */
export function logGeminiError(where: string, model: string, error: unknown): void {
  const e = (typeof error === "object" && error !== null ? error : {}) as { status?: unknown; message?: unknown }
  const message = typeof e.message === "string" ? e.message : String(error)
  console.error(`[Gemini] ${where} model=${model} status=${e.status ?? "-"}: ${message.slice(0, 500)}`)
}

export interface GroundingSource {
  title: string
  uri: string
}

// In-flight request deduplication map
const inFlightRequests = new Map<string, Promise<{ result: string; sources: GroundingSource[] }>>()

// Persistent cache that survives across requests in the same serverless instance
const persistentCache = new Map<string, {
  result: string
  sources: GroundingSource[]
  timestamp: number
  isStale: boolean
}>()

// What happened to one AI request, for the per-call log line (lib/aiGuard.ts).
// Only "model_call" counts against the limits.
export type AiUsageOutcome = "cache_hit" | "joined_in_flight" | "model_call" | "stale_cache" | "limited"

// Usage accounting hooks (v5.2, lib/aiGuard.ts). reserve() runs only when a
// real model call is about to happen and throws AiLimitError past a limit.
export interface AiUsageHooks {
  reserve(): Promise<void>
  /** model: the model this request used (or would have used), for the [AI] log line. */
  log(outcome: AiUsageOutcome, model?: string): void
}

export interface GeminiCallOptions {
  /** Which model tier this call uses (see GEMINI_MODEL_FAST / GEMINI_MODEL_SMART). */
  tier: GeminiTier
  cacheKey: string
  cacheDurationMs: number
  staleCacheDurationMs?: number
  maxRetries?: number
  prompt: string
  /**
   * Enables Gemini's live Google Search grounding tool (tools: [{ googleSearch: {} }],
   * verified against the installed @google/genai SDK's Tool.googleSearch field — a
   * general web search on this turned up a newer, unrelated "Interactions API" with
   * different syntax that does NOT match what's installed here). The Gemini API
   * rejects combining search tools with other tool types in one request, which isn't
   * a problem for this app since every route gets structured JSON via prompt
   * instructions only, never a schema/function-calling tool.
   */
  enableGoogleSearch?: boolean
  /**
   * Forces a JSON answer in this shape (responseMimeType application/json + responseSchema).
   * Do not combine with enableGoogleSearch: on gemini-3.5-flash-lite a schema made the model
   * skip searching entirely (0 search queries in 3 of 3 runs, Dec 12, 2026), so the
   * structural risk radar searches first and applies the schema in a second call.
   */
  responseSchema?: Schema
  /** Per-user limits + logging. Cache hits and in-flight joins never call reserve(). */
  usage?: AiUsageHooks
}

export function isRateLimitError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false
  const e = error as { status?: unknown; message?: unknown }
  if (e.status === 429) return true
  if (typeof e.message !== "string") return false
  return (
    e.message.includes("429") ||
    e.message.includes("quota") ||
    e.message.includes("RESOURCE_EXHAUSTED") ||
    e.message.includes("rate")
  )
}

export async function callGeminiWithRetry(
  options: GeminiCallOptions
): Promise<{ result: string; sources: GroundingSource[]; fromCache: boolean; isStale: boolean }> {
  const {
    cacheKey,
    cacheDurationMs,
    staleCacheDurationMs = cacheDurationMs * 2,
    maxRetries = 3,
    prompt,
    enableGoogleSearch = false,
    responseSchema,
    usage,
  } = options
  const model = geminiModel(options.tier)

  const now = Date.now()

  // Return fresh cache immediately
  const cached = persistentCache.get(cacheKey)
  if (cached && now - cached.timestamp < cacheDurationMs) {
    usage?.log("cache_hit", model)
    return { result: cached.result, sources: cached.sources, fromCache: true, isStale: false }
  }

  // Deduplicate concurrent identical requests
  const existingRequest = inFlightRequests.get(cacheKey)
  if (existingRequest) {
    try {
      const { result, sources } = await existingRequest
      usage?.log("joined_in_flight", model)
      return { result, sources, fromCache: true, isStale: false }
    } catch {
      // If in-flight request failed, fall through to try ourselves
    }
  }

  // The reservation sits inside the in-flight promise so that concurrent
  // identical requests join one reserved call instead of each reserving.
  const requestPromise = (async () => {
    if (usage) {
      await usage.reserve()
      usage.log("model_call", model)
    }
    return modelCaller(ai, model, prompt, maxRetries, cacheKey, enableGoogleSearch, responseSchema, ANALYSIS_TEMPERATURE)
  })()

  inFlightRequests.set(cacheKey, requestPromise)

  try {
    const { result, sources } = await requestPromise

    persistentCache.set(cacheKey, {
      result,
      sources,
      timestamp: now,
      isStale: false,
    })

    inFlightRequests.delete(cacheKey)
    return { result, sources, fromCache: false, isStale: false }

  } catch (error) {
    inFlightRequests.delete(cacheKey)

    // Serve stale cache on failure — including a usage limit: a cached answer
    // costs nothing, so it stays available past the limit.
    if (cached && now - cached.timestamp < staleCacheDurationMs) {
      if (isAiLimitError(error)) usage?.log("stale_cache", model)
      console.log(`[Gemini] Rate limited — serving stale cache for ${cacheKey}`)
      return { result: cached.result, sources: cached.sources, fromCache: true, isStale: true }
    }

    if (isAiLimitError(error)) usage?.log("limited", model)
    throw error
  }
}

async function makeGeminiCallWithRetry(
  aiClient: GoogleGenAI,
  model: string,
  prompt: string,
  maxRetries: number,
  cacheKey: string,
  enableGoogleSearch: boolean,
  responseSchema?: Schema,
  temperature: number = ANALYSIS_TEMPERATURE
): Promise<{ result: string; sources: GroundingSource[] }> {
  let lastError: Error | null = null

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await aiClient.models.generateContent({
        model,
        contents: prompt,
        config: {
          thinkingConfig: geminiThinkingConfig(model),
          temperature,
          ...(enableGoogleSearch ? { tools: [{ googleSearch: {} }] } : {}),
          ...(responseSchema ? { responseMimeType: "application/json", responseSchema } : {}),
        },
      })

      const candidate = response.candidates?.[0]
      const chunks = candidate?.groundingMetadata?.groundingChunks ?? []
      const sources: GroundingSource[] = chunks
        .map(c => c.web)
        .filter((w): w is { title?: string; uri?: string } => !!w?.uri)
        .map(w => ({ title: w.title ?? w.uri!, uri: w.uri! }))

      if (enableGoogleSearch) {
        // Counts only: query text and titles can echo a customer's supplier categories.
        const gm = candidate?.groundingMetadata
        console.log(
          `[Gemini] grounding model=${model} queries=${gm?.webSearchQueries?.length ?? 0} ` +
          `chunks=${chunks.length} sources=${sources.length} metadata=${gm ? "yes" : "no"} ` +
          `finish=${candidate?.finishReason ?? "-"} textLen=${(response.text ?? "").length}`
        )
      }

      return { result: response.text ?? "", sources }

    } catch (error: unknown) {
      lastError = error as Error

      if (isRateLimitError(error) && attempt < maxRetries - 1) {
        const waitMs = Math.pow(2, attempt + 1) * 1000
        console.log(
          `[Gemini] Rate limited on ${cacheKey}. ` +
          `Attempt ${attempt + 1}/${maxRetries}. ` +
          `Waiting ${waitMs}ms...`
        )
        await new Promise(resolve => setTimeout(resolve, waitMs))
        continue
      }

      logGeminiError(`generateContent attempt ${attempt + 1}/${maxRetries}`, model, error)
      break
    }
  }

  throw lastError ?? new Error("Gemini call failed after retries")
}

type ModelCaller = typeof makeGeminiCallWithRetry
let modelCaller: ModelCaller = makeGeminiCallWithRetry

// Test seam for scripts/verify-ai-limits.js only: swaps the network call for a
// stub so cache-hit vs model-call counting can be checked offline.
export function __setModelCallerForVerify(fn: ModelCaller | null): void {
  modelCaller = fn ?? makeGeminiCallWithRetry
}

// Exported for streaming routes that cannot use the standard retry wrapper
export { ai as geminiClient }
