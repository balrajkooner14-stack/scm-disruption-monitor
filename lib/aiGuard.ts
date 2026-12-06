import { createServerSupabaseClient } from "@/lib/supabase-server"
import type { AiUsageHooks, AiUsageOutcome } from "@/lib/gemini"
import {
  AI_LIMITS,
  AiLimitError,
  SIGNED_OUT_BODY,
  createMemoryUsageStore,
  isAiLimitError,
  limitBody,
  type LimitScope,
  type ReserveResult,
} from "@/lib/aiLimits"

// Server-side gate for every Gemini-backed route (v5.2, owner-authorized edit
// of app/api/**): 401 without a signed-in Supabase session, then per-user and
// global limits on real model calls (lib/aiLimits.ts). Counts live in the
// Supabase ai_usage table via ai_usage_reserve(); if that RPC fails (e.g. the
// migration isn't applied) this instance falls back to in-memory counting and
// says so in the log line.

// Each route is bundled with its own copy of this module, so a plain
// module-level store would count per route. Keep one per process on
// globalThis so every AI route in the instance shares it. (Separate serverless
// instances still don't share — that is what the Supabase table is for.)
const shared = globalThis as typeof globalThis & {
  __foreglowAiUsage?: { store: ReturnType<typeof createMemoryUsageStore>; warned: boolean }
}
shared.__foreglowAiUsage ??= { store: createMemoryUsageStore(), warned: false }
const fallback = shared.__foreglowAiUsage

type Store = "supabase" | "memory"

function jsonResponse(body: unknown, status: number, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  })
}

export function aiLimitResponse(error: unknown): Response | null {
  if (!isAiLimitError(error)) return null
  return jsonResponse(limitBody(error.scope, error.retryAfterSeconds), 429, {
    "Retry-After": String(error.retryAfterSeconds),
  })
}

interface RpcResult {
  ok?: boolean
  scope?: string
  retry_after?: number
}

function parseRpc(data: unknown): ReserveResult | null {
  const r = data as RpcResult | null
  if (!r || typeof r.ok !== "boolean") return null
  if (r.ok) return { ok: true }
  if (r.scope === "hour" || r.scope === "day" || r.scope === "global") {
    return { ok: false, scope: r.scope as LimitScope, retryAfterSeconds: Math.max(1, Math.ceil(r.retry_after ?? 60)) }
  }
  return null
}

export type AiGate =
  | { ok: true; userId: string; usage: AiUsageHooks }
  | { ok: false; response: Response }

export async function requireAiUser(route: string): Promise<AiGate> {
  let userId: string | null = null
  let supabase: ReturnType<typeof createServerSupabaseClient> | null = null
  try {
    supabase = createServerSupabaseClient()
    const { data } = await supabase.auth.getUser()
    userId = data.user?.id ?? null
  } catch {
    userId = null
  }

  if (!userId || !supabase) {
    console.log(`[AI] route=${route} user=- outcome=unauthorized`)
    return { ok: false, response: jsonResponse(SIGNED_OUT_BODY, 401) }
  }

  const client = supabase
  const uid = userId
  let store: Store = "supabase"

  const reserve = async (): Promise<void> => {
    let result: ReserveResult | null = null
    try {
      const { data, error } = await client.rpc("ai_usage_reserve", {
        p_route: route,
        p_per_hour: AI_LIMITS.perUserPerHour,
        p_per_day: AI_LIMITS.perUserPerDay,
        p_global_per_day: AI_LIMITS.globalPerDay,
      })
      if (error) throw new Error(error.message)
      result = parseRpc(data)
      if (!result) throw new Error("unexpected ai_usage_reserve result")
    } catch (err) {
      store = "memory"
      if (!fallback.warned) {
        fallback.warned = true
        console.warn(`[AI] usage store=memory (per instance) — Supabase ai_usage_reserve failed: ${(err as Error).message}`)
      }
      result = fallback.store.reserve(uid, AI_LIMITS)
    }
    if (!result.ok) throw new AiLimitError(result)
  }

  const log = (outcome: AiUsageOutcome) => {
    console.log(`[AI] route=${route} user=${uid} outcome=${outcome}${outcome === "model_call" ? ` store=${store}` : ""}`)
  }

  return { ok: true, userId: uid, usage: { reserve, log } }
}

// For the two streaming routes (chat, scenario), which call the model
// directly: every request is a real model call, so reserve first.
export async function reserveStreamingCall(usage: AiUsageHooks): Promise<Response | null> {
  try {
    await usage.reserve()
  } catch (error) {
    usage.log("limited")
    const limited = aiLimitResponse(error)
    if (limited) return limited
    throw error
  }
  usage.log("model_call")
  return null
}
