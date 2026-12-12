import { NextRequest } from "next/server"
import { CompanyProfile } from "@/lib/profile"
import { ScoredEvent } from "@/lib/scoreEvents"
import { AI_UNAVAILABLE_MESSAGE, GEMINI_MODEL_SMART, geminiClient, geminiKeyMissing, geminiThinkingConfig, isRateLimitError, logGeminiError } from "@/lib/gemini"
import { requireAiUser, reserveStreamingCall } from "@/lib/aiGuard"
import { currentDaysOnHand, stockContext, type StockDates } from "@/lib/inventoryRisk"

export const maxDuration = 30

export async function POST(req: NextRequest) {
  // Signed-in only, with per-user and global limits (lib/aiGuard.ts). Every
  // request here is a real model call (no cache), so it is reserved up front.
  const gate = await requireAiUser("chat")
  if (!gate.ok) return gate.response

  try {
    const body = await req.json()
    const { messages, profile, events, stockDates } = body as {
      messages: { role: "user" | "assistant"; content: string }[]
      profile: CompanyProfile | null
      events: ScoredEvent[]
      stockDates?: StockDates // v5.2: so days on hand match the Inventory cards
    }
    const stock = profile ? stockContext(profile, stockDates) : null

    if (geminiKeyMissing("chat")) {
      return new Response(
        JSON.stringify({ error: AI_UNAVAILABLE_MESSAGE }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      )
    }

    const topEvents = events
      .slice(0, 20)
      .map(e =>
        `[${e.severity === 3 ? "CRITICAL" : e.severity === 2 ? "WARNING" : "MONITOR"}] ` +
        `${e.category} | ${e.region} | Relevance: ${e.relevanceScore}/100\n` +
        `${e.title}`
      )
      .join("\n")

    const profileContext = profile
      ? `
COMPANY PROFILE:
Company: ${profile.companyName}
Sector: ${profile.sector}
Suppliers: ${profile.suppliers.map(s => `${s.name} (${s.country}, ${s.sharePercent}% of supply)`).join(", ")}
Product Lines: ${profile.productLines.map(p => `${p.name} (${currentDaysOnHand(p, stock)} days inventory)`).join(", ")}
Pain Points: ${profile.painPoints.join(", ")}
Trade Lanes: ${profile.tradeLanes.join(", ")}
`
      : "No company profile configured — provide general supply chain analysis."

    const systemPrompt = `You are an expert supply chain risk analyst assistant embedded in a real-time
supply chain disruption monitoring dashboard. You have access to live disruption data
and the user's company profile.

${profileContext}

CURRENT LIVE DISRUPTION FEED (${events.length} events):
${topEvents}

YOUR ROLE:
- Answer questions about current disruptions and how they affect the user's specific supply chain
- Provide concrete, actionable recommendations — not generic advice
- Reference specific suppliers, inventory levels, and events by name when relevant
- Be concise but thorough — 2-4 paragraphs maximum per response
- If asked about something not in the feed, say so clearly
- Always ground your answers in the actual data shown above
- When making recommendations, calculate urgency from inventory days vs lead times

Respond in plain text. No markdown headers. No bullet lists unless
specifically helpful. Write like a knowledgeable colleague, not a report.`

    const history = messages.slice(0, -1).map(m => ({
      role: m.role === "assistant" ? ("model" as const) : ("user" as const),
      parts: [{ text: m.content }],
    }))

    const lastMessage = messages[messages.length - 1]

    const model = GEMINI_MODEL_SMART
    const limited = await reserveStreamingCall(gate.usage, model)
    if (limited) return limited

    // Retry loop with exponential backoff for rate limit errors
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let stream: any = null
    let lastError: unknown = null

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const chat = geminiClient.chats.create({
          model,
          history,
          config: {
            systemInstruction: systemPrompt,
            thinkingConfig: geminiThinkingConfig(model),
          },
        })
        stream = await chat.sendMessageStream({
          message: lastMessage.content,
        })
        break
      } catch (error: unknown) {
        lastError = error
        if (isRateLimitError(error) && attempt < 2) {
          const waitMs = Math.pow(2, attempt + 1) * 1000
          console.log(`[Chat] Rate limited. Waiting ${waitMs}ms...`)
          await new Promise(resolve => setTimeout(resolve, waitMs))
          continue
        }
        break
      }
    }

    if (!stream) {
      logGeminiError("chat stream", model, lastError)
      const encoder = new TextEncoder()
      const fallback = isRateLimitError(lastError)
        ? "I'm experiencing high demand right now. Please wait 15 seconds and try again."
        : "I couldn't process your request. Please try again."
      return new Response(encoder.encode(fallback), {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      })
    }

    const encoder = new TextEncoder()
    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            const text = chunk.text ?? ""
            if (text) {
              controller.enqueue(encoder.encode(text))
            }
          }
          controller.close()
        } catch (err) {
          controller.error(err)
        }
      },
    })

    return new Response(readable, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Transfer-Encoding": "chunked",
        "X-Accel-Buffering": "no",
      },
    })
  } catch (error) {
    console.error("Chat API error:", error)
    return new Response(
      JSON.stringify({ error: "Failed to process chat message" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    )
  }
}
