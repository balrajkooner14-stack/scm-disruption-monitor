// AI cost limits (v5.2). Change the numbers here: they're the only copy the
// app uses (lib/aiGuard.ts passes them to the ai_usage_reserve() SQL function,
// and the in-memory fallback below reads them too). Only real model calls
// count — a cache hit, or joining an identical call already in flight, is free.
export const AI_LIMITS = {
  // Per signed-in user, rolling 60 minutes
  perUserPerHour: 60,
  // Per signed-in user, per UTC calendar day
  perUserPerDay: 300,
  // All users together, per UTC calendar day. Past it, AI routes answer
  // "AI features are paused until tomorrow"; nothing else is affected.
  globalPerDay: 1500,
}

export interface AiLimits {
  perUserPerHour: number
  perUserPerDay: number
  globalPerDay: number
}

export type LimitScope = "hour" | "day" | "global"

export type ReserveResult =
  | { ok: true }
  | { ok: false; scope: LimitScope; retryAfterSeconds: number }

// Thrown from a usage reservation when a limit is reached. Routes turn it
// into a 429 with aiLimitResponse() (lib/aiGuard.ts).
export class AiLimitError extends Error {
  readonly scope: LimitScope
  readonly retryAfterSeconds: number
  constructor(result: { scope: LimitScope; retryAfterSeconds: number }) {
    super(`AI limit reached (${result.scope})`)
    this.name = "AiLimitError"
    this.scope = result.scope
    this.retryAfterSeconds = result.retryAfterSeconds
  }
}

export function isAiLimitError(error: unknown): error is AiLimitError {
  return error instanceof AiLimitError || (error as { name?: unknown } | null)?.name === "AiLimitError"
}

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

export function startOfUtcDay(nowMs: number): number {
  return Math.floor(nowMs / DAY_MS) * DAY_MS
}

export function secondsUntilNextUtcDay(nowMs: number): number {
  return Math.max(1, Math.ceil((startOfUtcDay(nowMs) + DAY_MS - nowMs) / 1000))
}

// The same decision ai_usage_reserve() makes in SQL, for the in-memory store
// and the verify harness. Checked in order: global, then day, then hour.
export function decideLimit(
  input: { userCallTimesMs: number[]; userDayCount: number; globalDayCount: number },
  limits: AiLimits,
  nowMs: number,
): ReserveResult {
  if (input.globalDayCount >= limits.globalPerDay) {
    return { ok: false, scope: "global", retryAfterSeconds: secondsUntilNextUtcDay(nowMs) }
  }
  if (input.userDayCount >= limits.perUserPerDay) {
    return { ok: false, scope: "day", retryAfterSeconds: secondsUntilNextUtcDay(nowMs) }
  }
  const inHour = input.userCallTimesMs.filter(t => t > nowMs - HOUR_MS).sort((a, b) => a - b)
  if (inHour.length >= limits.perUserPerHour) {
    // A slot frees when enough of the oldest calls age out of the window.
    const freesAt = inHour[inHour.length - limits.perUserPerHour] + HOUR_MS
    return { ok: false, scope: "hour", retryAfterSeconds: Math.max(1, Math.ceil((freesAt - nowMs) / 1000)) }
  }
  return { ok: true }
}

// Per-instance fallback used when the Supabase ai_usage table can't be
// reached. Counts are lost on a cold start and not shared between instances.
export function createMemoryUsageStore() {
  const calls: { userId: string; atMs: number }[] = []
  return {
    reserve(userId: string, limits: AiLimits, nowMs: number = Date.now()): ReserveResult {
      // Keep only today's calls (and the last hour, which may cross midnight).
      const keepFrom = Math.min(startOfUtcDay(nowMs), nowMs - HOUR_MS)
      while (calls.length && calls[0].atMs < keepFrom) calls.shift()
      const dayStart = startOfUtcDay(nowMs)
      const mine = calls.filter(c => c.userId === userId)
      const result = decideLimit(
        {
          userCallTimesMs: mine.map(c => c.atMs),
          userDayCount: mine.filter(c => c.atMs >= dayStart).length,
          globalDayCount: calls.filter(c => c.atMs >= dayStart).length,
        },
        limits,
        nowMs,
      )
      if (result.ok) calls.push({ userId, atMs: nowMs })
      return result
    },
    count(userId?: string): number {
      return userId ? calls.filter(c => c.userId === userId).length : calls.length
    },
  }
}

// Body of a 401/429 from an AI route. The UI reads `code` and
// `retryAfterSeconds` (lib/aiRest.ts); `error` is the plain message.
export type AiRestCode = "ai_signed_out" | "ai_rate_limited" | "ai_paused"

export interface AiRestBody {
  error: string
  code: AiRestCode
  retryAfterSeconds: number | null
}

export function limitBody(scope: LimitScope, retryAfterSeconds: number): AiRestBody {
  if (scope === "global") {
    return { error: "AI features are paused until tomorrow.", code: "ai_paused", retryAfterSeconds }
  }
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60))
  return {
    error: `You've reached the AI limit for now. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    code: "ai_rate_limited",
    retryAfterSeconds,
  }
}

export const SIGNED_OUT_BODY: AiRestBody = {
  error: "Sign in to use AI features.",
  code: "ai_signed_out",
  retryAfterSeconds: null,
}

// ── Reserving a call (v5.3) ──────────────────────────────────────────────────
// lib/aiGuard.ts reserves through ai_usage_reserve(p_user_id, ...), which only
// the service role may execute (supabase/migrations/20261206_*.sql). When the
// admin client can't be made (no SUPABASE_SERVICE_ROLE_KEY) or the function
// isn't there yet (deployed before the migration), this instance counts in
// memory instead, so the AI routes keep working either way.

interface ReserveRpcRow {
  ok?: unknown
  scope?: unknown
  retry_after?: unknown
}

export function parseReserveRpc(data: unknown): ReserveResult | null {
  const r = data as ReserveRpcRow | null
  if (!r || typeof r.ok !== "boolean") return null
  if (r.ok) return { ok: true }
  if (r.scope === "hour" || r.scope === "day" || r.scope === "global") {
    const retry = typeof r.retry_after === "number" ? r.retry_after : 60
    return { ok: false, scope: r.scope, retryAfterSeconds: Math.max(1, Math.ceil(retry)) }
  }
  return null
}

export interface ReserveRpcArgs {
  p_user_id: string
  p_route: string
  p_per_hour: number
  p_per_day: number
  p_global_per_day: number
}

export type ReserveRpc = (
  fn: "ai_usage_reserve",
  args: ReserveRpcArgs,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>

export async function reserveWithFallback(opts: {
  rpc: ReserveRpc | null
  userId: string
  route: string
  limits: AiLimits
  memory: { reserve(userId: string, limits: AiLimits): ReserveResult }
  onFallback(reason: string): void
}): Promise<{ result: ReserveResult; store: "supabase" | "memory" }> {
  const { rpc, userId, route, limits, memory, onFallback } = opts
  let reason = "SUPABASE_SERVICE_ROLE_KEY not set"
  if (rpc) {
    try {
      const { data, error } = await rpc("ai_usage_reserve", {
        p_user_id: userId,
        p_route: route,
        p_per_hour: limits.perUserPerHour,
        p_per_day: limits.perUserPerDay,
        p_global_per_day: limits.globalPerDay,
      })
      if (error) throw new Error(error.message)
      const result = parseReserveRpc(data)
      if (result) return { result, store: "supabase" }
      reason = "unexpected ai_usage_reserve result"
    } catch (err) {
      reason = (err as Error).message
    }
  }
  onFallback(reason)
  return { result: memory.reserve(userId, limits), store: "memory" }
}
