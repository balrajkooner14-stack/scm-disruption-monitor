import { NextRequest, NextResponse } from "next/server"
import { CompanyProfile } from "@/lib/profile"
import { AI_UNAVAILABLE_MESSAGE, callGeminiWithRetry, GroundingSource, geminiKeyMissing } from "@/lib/gemini"
import { Type, type Schema } from "@google/genai"
import { radarFindingsFromText, type RadarFinding } from "@/lib/aiParse"
import { aiLimitResponse, requireAiUser } from "@/lib/aiGuard"
import { contentHash, userCacheKey } from "@/lib/aiCacheKeys"

export type { RadarFinding }

// Step 2's output shape. Applied without search: with a schema the model stopped searching.
const RADAR_SCHEMA: Schema = {
  type: Type.ARRAY,
  maxItems: "4",
  items: {
    type: Type.OBJECT,
    required: ["name", "riskType", "description", "relevanceToProfile"],
    properties: {
      name: { type: Type.STRING },
      riskType: { type: Type.STRING, enum: ["Chokepoint", "Single-Source Material", "Capacity Concentration"] },
      description: { type: Type.STRING },
      relevanceToProfile: { type: Type.STRING },
    },
  },
}

export interface StructuralRiskRadarResponse {
  findings: RadarFinding[]
  sources: GroundingSource[]
  generatedAt: string
  isStale?: boolean
}

export async function POST(req: NextRequest) {
  // Signed-in only, with per-user and global limits on real model calls (lib/aiGuard.ts).
  const gate = await requireAiUser("structural-risk-radar")
  if (!gate.ok) return gate.response

  try {
    const body = await req.json()
    const { profile } = body as { profile: CompanyProfile }

    if (!profile) {
      return NextResponse.json({ error: "Missing profile" }, { status: 400 })
    }

    if (geminiKeyMissing("structural-risk-radar")) {
      return NextResponse.json({ error: AI_UNAVAILABLE_MESSAGE }, { status: 503 })
    }

    const categories = Array.from(
      new Set(profile.suppliers.map(s => s.category.trim()).filter(Boolean))
    )
    const rawMaterialNames = Array.from(
      new Set(
        profile.productLines
          .flatMap(p => (p.rawMaterials ?? []).map(m => m.name.trim()))
          .filter(Boolean)
      )
    )

    if (categories.length === 0) {
      const empty: StructuralRiskRadarResponse = {
        findings: [],
        sources: [],
        generatedAt: new Date().toISOString(),
      }
      return NextResponse.json(empty)
    }

    const cacheKey = userCacheKey(gate.userId, `radar-${profile.updatedAt}-${categories.slice().sort().join("|")}`)

    const prompt = `You are a supply chain risk analyst with live Google Search access.

A company sources the following categories of goods from suppliers, and may
depend on the raw materials listed below. Search for CURRENT, SPECIFIC
structural supply chain risks relevant to these inputs — chokepoints,
single-source material dependencies, or capacity concentration among a small
number of producers. Do NOT report generic, transient news (a single strike,
a weather event, a tariff announcement) — those are already tracked
separately by this platform's live news feed. Only report a standing
structural exposure you can attribute to a real source you found via search.

SUPPLIER CATEGORIES: ${categories.join(", ")}
${rawMaterialNames.length > 0 ? `RAW MATERIALS USED: ${rawMaterialNames.join(", ")}` : ""}
COMPANY SECTOR: ${profile.sector}
TRADE LANES: ${profile.tradeLanes.join(", ") || "Not specified"}

Respond with a JSON array of at most 4 findings. Each finding:
{
  "name": "Short name of the risk (e.g. a specific company, chokepoint, or material)",
  "riskType": "Chokepoint" | "Single-Source Material" | "Capacity Concentration",
  "description": "2-3 sentences with specific facts/figures from what you found via search",
  "relevanceToProfile": "One sentence on why this specifically matters to a company sourcing ${categories.join(", ")}"
}

If you cannot find anything current and well-sourced, respond with an empty
array: []. Do not invent findings — an empty array is a valid and expected
response when search doesn't turn up anything specific and current.

Respond ONLY with the raw JSON array. No markdown, no backticks, no preamble.`

    // Step 1: search. Gemini 3 models often answer a grounded request in prose even
    // when asked for JSON, so this call is only trusted for facts + citations.
    const { result: text, sources, isStale } = await callGeminiWithRetry({
      cacheKey,
      cacheDurationMs: 24 * 60 * 60 * 1000,
      staleCacheDurationMs: 7 * 24 * 60 * 60 * 1000,
      maxRetries: 3,
      enableGoogleSearch: true,
      prompt,
      usage: gate.usage,
    })

    let findings: RadarFinding[] = []
    let structuringStale = false
    if (sources.length === 0) {
      // No grounding citations: nothing here is attributable to a source, so show nothing.
      console.log(`[AI] route=structural-risk-radar no grounding sources, returning no findings`)
    } else {
      const direct = radarFindingsFromText(text)
      if (direct !== null) {
        findings = direct
      } else {
        // Step 2: turn the grounded notes into the card's shape. No search here, so the
        // schema holds; the prompt limits it to what the notes already say.
        const structured = await callGeminiWithRetry({
          cacheKey: userCacheKey(gate.userId, `radar-structured-${contentHash(text)}`),
          cacheDurationMs: 24 * 60 * 60 * 1000,
          staleCacheDurationMs: 7 * 24 * 60 * 60 * 1000,
          maxRetries: 3,
          responseSchema: RADAR_SCHEMA,
          prompt: `Convert the research notes below into a JSON array of at most 4 structural supply chain
risk findings for a company sourcing ${categories.join(", ")}.

Use ONLY facts stated in the notes. Do not add findings, facts or figures that are not in
the notes. Skip generic or transient items (a single strike, weather event or tariff
announcement). If the notes hold no specific structural finding, return [].

For each finding: name (short: a company, chokepoint or material), riskType (Chokepoint,
Single-Source Material or Capacity Concentration), description (2-3 sentences with the
notes' specific facts and figures), relevanceToProfile (one sentence on why it matters to
a company sourcing ${categories.join(", ")}).

RESEARCH NOTES:
${text}`,
          usage: gate.usage,
        })
        structuringStale = structured.isStale
        findings = radarFindingsFromText(structured.result) ?? []
        if (findings.length === 0) {
          console.log(`[AI] route=structural-risk-radar structuring returned no usable findings`)
        }
      }
    }

    const response: StructuralRiskRadarResponse = {
      findings: findings.slice(0, 4),
      sources: sources.slice(0, 6),
      generatedAt: new Date().toISOString(),
      isStale: isStale || structuringStale,
    }

    return NextResponse.json(response)
  } catch (error) {
    const limited = aiLimitResponse(error)
    if (limited) return limited
    console.error("Structural risk radar API error:", error)
    return NextResponse.json(
      { error: "Failed to generate structural risk radar" },
      { status: 500 }
    )
  }
}
