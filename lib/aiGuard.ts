import { createServerSupabaseClient } from "@/lib/supabase-server"
import { createAdminClient } from "@/lib/supabase-admin"
import type { AiUsageHooks, AiUsageOutcome } from "@/lib/gemini"
import {
  AI_LIMITS,
  AiLimitError,
  SIGNED_OUT_BODY,
  createMemoryUsageStore,
  isAiLimitError,
  limitBody,
  reserveWithFallback,
  type ReserveRpc,
} from "@/lib/aiLimits"

// Server-side gate for every Gemini-backed route (v5.2, owner-authorized edit
// of app/api/**): 401 without a signed-in Supabase session, then per-user and
// global limits on real model calls (lib/aiLimits.ts). Counts live in the
// Supabase ai_usage table via ai_usage_reserve(p_user_id, ...). v5.3: the user
// still comes from the session client, but the reservation goes through the
// service-role client (lib/supabase-admin.ts) — only the service role may
// execute the function, so no user can call it with their own limits. If the
// key isn't set or the RPC fails (e.g. the 20261206 migration isn't applied),
// this instance falls back to in-memory counting and says so in the log line.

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

  const uid = userId
  let store: Store = "supabase"

  const reserve = async (): Promise<void> => {
    const admin = createAdminClient()
    const rpc: ReserveRpc | null = admin ? (fn, args) => admin.rpc(fn, args) : null
    const reserved = await reserveWithFallback({
      rpc,
      userId: uid,
      route,
      limits: AI_LIMITS,
      memory: fallback.store,
      onFallback: reason => {
        if (fallback.warned) return
        fallback.warned = true
        console.warn(`[AI] usage store=memory (per instance) — Supabase ai_usage_reserve failed: ${reason}`)
      },
    })
    store = reserved.store
    if (!reserved.result.ok) throw new AiLimitError(reserved.result)
  }

  const log = (outcome: AiUsageOutcome, model?: string) => {
    console.log(
      `[AI] route=${route} user=${uid} outcome=${outcome}${model ? ` model=${model}` : ""}` +
      `${outcome === "model_call" ? ` store=${store}` : ""}`
    )
  }

  return { ok: true, userId: uid, usage: { reserve, log } }
}

// For the two streaming routes (chat, scenario), which call the model
// directly: every request is a real model call, so reserve first.
export async function reserveStreamingCall(usage: AiUsageHooks, model: string): Promise<Response | null> {
  try {
    await usage.reserve()
  } catch (error) {
    usage.log("limited", model)
    const limited = aiLimitResponse(error)
    if (limited) return limited
    throw error
  }
  usage.log("model_call", model)
  return null
}
