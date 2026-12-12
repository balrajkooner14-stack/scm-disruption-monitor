// Pure parsing of model text for the AI routes. No I/O, no SDK: covered offline by
// scripts/verify-ai-parse.js, including fixtures captured from the live model.

/**
 * Parses a JSON answer from the model. Handles a bare body, a ```json fenced body
 * (what Gemini usually returns), and a body wrapped in a sentence of prose, by
 * falling back to the outermost {...} or [...] in the text. Throws if none parse.
 */
export function parseModelJson<T>(text: string): T {
  const cleaned = text
    .replace(/```json\n?/gi, "")
    .replace(/```\n?/g, "")
    .trim()

  try {
    return JSON.parse(cleaned) as T
  } catch (firstError) {
    const candidates: string[] = []
    for (const [open, close] of [["[", "]"], ["{", "}"]] as const) {
      const start = cleaned.indexOf(open)
      const end = cleaned.lastIndexOf(close)
      if (start !== -1 && end > start) candidates.push(cleaned.slice(start, end + 1))
    }
    // Whichever body starts first is the outer one.
    candidates.sort((a, b) => cleaned.indexOf(a) - cleaned.indexOf(b))
    for (const candidate of candidates) {
      try {
        return JSON.parse(candidate) as T
      } catch {
        // try the next candidate
      }
    }
    throw firstError
  }
}

/**
 * The daily brief's bullet points (/api/analyze). Accepts "•", "-", "*" and "1."
 * bullets, strips markdown bold, and falls back to the first sentences when the
 * model ignored the bullet instruction. At most `max` items.
 */
export function parseBulletSummary(text: string, max = 3): string[] {
  const bullets = text
    .split("\n")
    .map(line => line.trim())
    .filter(line => line.startsWith("•") || line.startsWith("-") || line.startsWith("* ") || /^\d+[.)]/.test(line))
    .map(line => line.replace(/^(?:[•\-*]|\d+[.)])\s*/, "").replace(/\*\*/g, "").trim())
    .filter(line => line.length > 0)
    .slice(0, max)

  if (bullets.length > 0) return bullets

  return text
    .replace(/\*\*/g, "")
    .split(".")
    .map(s => s.trim())
    .filter(s => s.length > 20)
    .slice(0, max)
}

export type RadarRiskType = "Chokepoint" | "Single-Source Material" | "Capacity Concentration"

export interface RadarFinding {
  name: string
  riskType: RadarRiskType
  description: string
  relevanceToProfile: string
}

const RADAR_RISK_TYPES: readonly RadarRiskType[] = ["Chokepoint", "Single-Source Material", "Capacity Concentration"]

/**
 * The structural risk radar's findings from parsed model JSON: only complete items with
 * a known risk type, at most `max`. Returns null when the value is not an array at all,
 * so the caller can tell "not JSON findings" from "an honest empty list".
 */
export function validRadarFindings(value: unknown, max = 4): RadarFinding[] | null {
  if (!Array.isArray(value)) return null
  return value
    .filter((f): f is RadarFinding => {
      if (typeof f !== "object" || f === null) return false
      const r = f as Record<string, unknown>
      return ["name", "description", "relevanceToProfile"].every(k => typeof r[k] === "string" && (r[k] as string).trim() !== "")
        && RADAR_RISK_TYPES.includes(r.riskType as RadarRiskType)
    })
    .slice(0, max)
}

/** Radar findings from model text, or null if the text holds no JSON array. Never throws. */
export function radarFindingsFromText(text: string): RadarFinding[] | null {
  try {
    return validRadarFindings(parseModelJson<unknown>(text))
  } catch {
    return null
  }
}
