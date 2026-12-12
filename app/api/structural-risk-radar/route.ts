import { NextRequest, NextResponse } from "next/server"
import { CompanyProfile } from "@/lib/profile"
import { AI_UNAVAILABLE_MESSAGE, callGeminiWithRetry, GroundingSource, geminiKeyMissing } from "@/lib/gemini"
import type { Schema } from "@google/genai"
import { parseModelJson } from "@/lib/aiParse"
import { aiLimitResponse, requireAiUser } from "@/lib/aiGuard"
import { contentHash, userCacheKey } from "@/lib/aiCacheKeys"
import {
  STRUCTURAL_RISK_SCHEMA,
  buildStructuralRiskItems,
  buildStructuringPrompt,
  relevantStructuralRisks,
  type StructuralRiskItem,
} from "@/lib/structuralRisk"

export type { StructuralRiskItem }

export interface StructuralRiskRadarResponse {
  /** Verified reference items first, then AI-sourced, each by relevance to this company. */
  items: StructuralRiskItem[]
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
        items: [],
        sources: [],
        generatedAt: new Date().toISOString(),
      }
      return NextResponse.json(empty)
    }

    const cacheKey = userCacheKey(gate.userId, `radar-${profile.updatedAt}-${categories.slice().sort().join("|")}`)

    // Step 1 asks for research notes, not JSON. On gemini-3.5-flash-lite a request for a
    // raw JSON array made the model skip Google Search and answer from memory: grounded in
    // 4 of 15 runs across 5 sample profiles, vs 30 of 30 with this notes prompt (Dec 12,
    // 2026, same key, local machine). Step 2 below turns the notes into the card's shape.
    const prompt = `You are a supply chain risk analyst. Use Google Search to research CURRENT, SPECIFIC
structural supply chain risks for a company with this profile. Search before answering;
do not answer from memory.

SUPPLIER CATEGORIES: ${categories.join(", ")}
${rawMaterialNames.length > 0 ? `RAW MATERIALS USED: ${rawMaterialNames.join(", ")}` : ""}
COMPANY SECTOR: ${profile.sector}
TRADE LANES: ${profile.tradeLanes.join(", ") || "Not specified"}

Look for standing structural exposures: chokepoints, single-source material dependencies,
or capacity concentration among a small number of producers. Ignore generic, transient
news (a single strike, a weather event, a tariff announcement); the platform's live news
feed already tracks those. Only include a risk you can attribute to a real source you
found via search.

Write concise research notes: up to 4 risks, each with its name (a specific company,
chokepoint or material), which kind of risk it is (Chokepoint, Single-Source Material or
Capacity Concentration), the specific facts and figures you found, and why it matters to
a company sourcing ${categories.join(", ")}. If search turns up nothing specific and
current, say so plainly. Do not invent risks.`

    // Step 1: search. Only trusted for facts + citations.
    const { result: text, sources, isStale } = await callGeminiWithRetry({
      tier: "fast",
      cacheKey,
      cacheDurationMs: 24 * 60 * 60 * 1000,
      staleCacheDurationMs: 7 * 24 * 60 * 60 * 1000,
      maxRetries: 3,
      enableGoogleSearch: true,
      prompt,
      usage: gate.usage,
    })

    // Curated reference risks: the keyword match is only a first filter. The
    // structuring call below judges each candidate against the actual suppliers.
    const candidates = relevantStructuralRisks(profile)
    const hasSources = sources.length > 0
    if (!hasSources) {
      // No grounding citations: the notes aren't attributable to a source, so no AI findings.
      console.log(`[AI] route=structural-risk-radar no grounding sources, returning no AI findings`)
    }

    let items: StructuralRiskItem[] = []
    let structuringStale = false
    if (hasSources || candidates.length > 0) {
      // Step 2 (the one structuring call, no search, so the schema holds): judges the
      // curated candidates and structures the notes, each tied to named suppliers.
      const structuringPrompt = buildStructuringPrompt(profile, candidates, hasSources ? text : null)
      const structured = await callGeminiWithRetry({
        tier: "smart",
        cacheKey: userCacheKey(gate.userId, `radar-structured-${contentHash(structuringPrompt)}`),
        cacheDurationMs: 24 * 60 * 60 * 1000,
        staleCacheDurationMs: 7 * 24 * 60 * 60 * 1000,
        maxRetries: 3,
        responseSchema: STRUCTURAL_RISK_SCHEMA as unknown as Schema,
        prompt: structuringPrompt,
        usage: gate.usage,
      })
      structuringStale = structured.isStale
      let parsed: unknown = null
      try {
        parsed = parseModelJson<unknown>(structured.result)
      } catch {
        console.log(`[AI] route=structural-risk-radar structuring returned no JSON`)
      }
      const built = buildStructuralRiskItems(parsed, candidates, profile.suppliers, hasSources)
      items = built.items
      const c = built.counts
      // Counts only: names would echo the customer's suppliers.
      console.log(
        `[AI] route=structural-risk-radar supplier check: curated kept=${c.curatedKept} hidden=${c.curatedHidden}, ` +
        `ai kept=${c.aiKept} dropped=${c.aiDropped}`
      )
    }

    const response: StructuralRiskRadarResponse = {
      items,
      sources: items.some(i => i.kind === "ai") ? sources.slice(0, 6) : [],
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
