import type { AiRestBody, AiRestCode } from "./aiLimits"

// Client side of the AI limits (v5.2). Every AI panel calls readAiRest() on a
// non-OK response: a 401 (signed out) or 429 (limit / global pause) becomes a
// calm "resting" note instead of an error, and the panel keeps whatever
// result it already has on screen.

export interface AiRest {
  code: AiRestCode
  retryAfterSeconds: number | null
}

export async function readAiRest(res: Response): Promise<AiRest | null> {
  if (res.status !== 401 && res.status !== 429) return null
  let body: Partial<AiRestBody> = {}
  try {
    body = (await res.clone().json()) as Partial<AiRestBody>
  } catch {}
  const header = Number(res.headers.get("Retry-After"))
  const retry =
    typeof body.retryAfterSeconds === "number"
      ? body.retryAfterSeconds
      : Number.isFinite(header) && header > 0
        ? header
        : null
  const code: AiRestCode =
    body.code ?? (res.status === 401 ? "ai_signed_out" : "ai_rate_limited")
  return { code, retryAfterSeconds: retry }
}

export function aiRestMessage(rest: AiRest): string {
  if (rest.code === "ai_signed_out") return "AI insights are resting. Sign in again to see them."
  if (rest.code === "ai_paused") return "AI insights are resting until tomorrow."
  if (rest.retryAfterSeconds === null) return "AI insights are resting. Try again in a few minutes."
  const minutes = Math.max(1, Math.ceil(rest.retryAfterSeconds / 60))
  if (minutes >= 90) {
    const hours = Math.round(minutes / 60)
    return `AI insights are resting. Try again in about ${hours} hours.`
  }
  return `AI insights are resting. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`
}
