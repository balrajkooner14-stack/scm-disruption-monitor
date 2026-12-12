import { NextResponse } from "next/server"
import { CompanyProfile } from "@/lib/profile"
import { AI_UNAVAILABLE_MESSAGE, callGeminiWithRetry, geminiKeyMissing } from "@/lib/gemini"
import { parseBulletSummary } from "@/lib/aiParse"
import { aiLimitResponse, requireAiUser } from "@/lib/aiGuard"
import { userCacheKey } from "@/lib/aiCacheKeys"

export const maxDuration = 30

export async function POST(request: Request) {
  // Signed-in only, with per-user and global limits on real model calls (lib/aiGuard.ts).
  const gate = await requireAiUser("analyze")
  if (!gate.ok) return gate.response

  try {
    const body = await request.json()
    const headlines: string[] = body.headlines ?? []
    const profile: CompanyProfile | null = body.profile ?? null

    if (geminiKeyMissing("analyze")) {
      return NextResponse.json(
        { summary: [], error: AI_UNAVAILABLE_MESSAGE },
        { status: 503 }
      )
    }

    if (headlines.length === 0) {
      return NextResponse.json(
        { summary: [], error: "No headlines provided" },
        { status: 400 }
      )
    }

    // Per user (v5.3), including the no-profile summary: it is built from the
    // headlines this user's browser sent, so a shared entry could be poisoned.
    const cacheKey = userCacheKey(
      gate.userId,
      profile ? `analyze-${profile.companyName}-${profile.updatedAt}` : "analyze-generic",
    )

    let prompt: string

    if (profile) {
      const supplierRegions = Array.from(new Set(profile.suppliers.map(s => s.country))).join(", ")
      prompt = `You are a supply chain risk analyst generating a personalized daily brief for ${profile.companyName}, a ${profile.sector} company headquartered in ${profile.headquartersCountry || "an unspecified location"}.

Their supplier network spans: ${supplierRegions}
Their key concerns: ${profile.painPoints.join(", ")}

Based on today's ${headlines.length} disruption headlines, generate exactly 3 bullet points that are SPECIFIC to this company's situation.
Each bullet must directly relate to their supplier regions or pain points.
Start each bullet with a specific risk or opportunity, not a generic observation.
Keep each bullet to 1-2 sentences. Start each bullet with •. Plain text only, no markdown.

Headlines:
${headlines.join("\n")}`
    } else {
      prompt = `You are a concise supply chain risk analyst. Be direct and professional.

Based on these supply chain disruption headlines from the last 24 hours, provide exactly 3 bullet points summarizing the key risk themes. Start each bullet with •. Each bullet is one sentence only.

Headlines:
${headlines.join("\n")}`
    }

    const { result: responseText, isStale } = await callGeminiWithRetry({
      tier: "fast",
      cacheKey,
      cacheDurationMs: 15 * 60 * 1000,
      staleCacheDurationMs: 60 * 60 * 1000,
      prompt,
      usage: gate.usage,
    })

    const finalBullets = parseBulletSummary(responseText)

    return NextResponse.json({ summary: finalBullets, isStale })

  } catch (error) {
    const limited = aiLimitResponse(error)
    if (limited) return limited
    console.error("[API/analyze] Gemini error:", error)
    return NextResponse.json(
      { summary: [], error: "Analysis failed" },
      { status: 500 }
    )
  }
}
