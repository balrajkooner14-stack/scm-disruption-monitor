// Captures real model responses into scripts/fixtures/ai-responses/<model>/ for
// scripts/verify-ai-parse.js and scripts/verify-structural-risk.js. Not part of
// `npm run verify` (it needs the network and the key in .env.local, never printed).
//
//   npm run verify   # compiles lib/ to .verify/ first
//   node scripts/capture-ai-fixtures.mjs gemini-3.5-flash-lite gemini-3.8-flash
//
// Each prompt ends with the route's own output-format instructions; the context is the
// Northgate test profile. Uses the same thinking setting and temperature as the routes.
import fs from "fs"
import path from "path"
import { createRequire } from "module"
import { fileURLToPath } from "url"

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const require = createRequire(path.join(ROOT, "package.json"))
require(path.join(ROOT, "scripts/verify-alias.js"))
const { GoogleGenAI } = require("@google/genai")
const G = require(path.join(ROOT, ".verify/gemini.js"))
const SR = require(path.join(ROOT, ".verify/structuralRisk.js"))

const keyLine = fs.readFileSync(path.join(ROOT, ".env.local"), "utf8").split(/\r?\n/).find(l => l.startsWith("GEMINI_API_KEY="))
const ai = new GoogleGenAI({ apiKey: keyLine.slice("GEMINI_API_KEY=".length).trim().replace(/^["']|["']$/g, "") })
const profile = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/fixtures/profiles/northgate.json"), "utf8"))

const company = `COMPANY: ${profile.companyName} (${profile.sector}, HQ ${profile.headquartersCountry})
SUPPLIERS:
${profile.suppliers.map(s => `- ${s.name} | ${s.country} | ${s.category} | ${s.sharePercent}% | lead time ${s.leadTimeDays} days`).join("\n")}
PRODUCTS:
${profile.productLines.map(p => `- ${p.name}: ${p.inventoryDaysOnHand} days on hand, reorder point ${p.reorderPointDays} days`).join("\n")}`
const event = `TITLE: Typhoon forces closure of Kaohsiung port terminals for 48 hours
CATEGORY: Port
REGION: Asia Pacific
SEVERITY: CRITICAL`

const PROMPTS = {
  advisor: `You are a supply chain risk advisor.\n\n${company}\n\nCURRENT EVENTS:\n${event}\n
Generate 3 to 5 specific, actionable recommendations for this company.

Respond ONLY with a valid JSON array of recommendations.
No markdown, no backticks, no preamble. Just the raw JSON array.

Each recommendation must follow this exact structure:
[
  {
    "id": "rec_1",
    "priority": "CRITICAL" | "HIGH" | "MEDIUM",
    "title": "Short action title (max 8 words)",
    "problem": "Specific problem statement referencing their data (1-2 sentences)",
    "action": "Concrete recommended action (2-3 sentences, specific to their company)",
    "impact": "What happens if they act vs don't act (1-2 sentences)",
    "timeframe": "Time-sensitive guidance e.g. 'Act within 24 hours'",
    "affectedSuppliers": ["supplier name if applicable"],
    "confidenceLevel": "High" | "Medium" | "Low",
    "relatedEventTitles": ["event title that triggered this"]
  }
]`,
  "event-brief": `You are a supply chain risk analyst. A supply chain manager is reading this news event in their risk dashboard:\n\n${event}\n\nUSER CONTEXT:\n${company}\n
Generate a supply chain intelligence brief for this event.

Respond ONLY with valid JSON matching this exact structure:
{
  "brief": "2-3 sentences explaining what this event means for supply chains specifically.",
  "impact": "High" or "Medium" or "Low",
  "recommendation": "One specific action sentence starting with a verb"
}

No markdown. No backticks. Raw JSON only.`,
  "cost-estimate": `You are a supply chain financial analyst.\n\nAFFECTED SUPPLIER: Kaohsiung Precision Semiconductor, Taiwan, Microcontrollers, 30% share, 42 days lead time, annual revenue dependent $3,000,000\n\nDISRUPTION EVENT:\n${event}\n
Respond ONLY with valid JSON. No markdown, no backticks.

{
  "revenueAtRiskLow": <number in USD>,
  "revenueAtRiskHigh": <number in USD>,
  "mitigationCost": <number in USD>,
  "netRiskReduction": <number in USD>,
  "mitigationAction": "<specific action>",
  "estimatedDurationDays": <number>,
  "confidenceLevel": "<High|Medium|Low>",
  "assumptions": "<2-3 key assumptions as a single sentence>",
  "urgencyDays": <number of days before cost escalates>
}`,
  analyze: `You are a supply chain analyst.\n\n${company}\n\nHEADLINES:\n- Typhoon forces closure of Kaohsiung port terminals\n- Mexico truckers strike at Laredo crossing\n- Lithium prices climb on Korean cell demand\n
Based on today's 3 disruption headlines, generate exactly 3 bullet points that are SPECIFIC to this company's situation.
Each bullet must directly relate to their supplier regions or pain points.
Start each bullet with a specific risk or opportunity, not a generic observation.
Keep each bullet to 1-2 sentences. Start each bullet with •. Plain text only, no markdown.`,
  scenario: `You are a supply chain scenario analyst.\n\n${company}\n\nSCENARIO: Taiwan port closures for 3 weeks. Planned response: "expedite air freight".\n
YOUR ANALYSIS MUST COVER EXACTLY THESE 5 SECTIONS IN ORDER:

1. IMMEDIATE IMPACT (Week 1-2)
2. CASCADING EFFECTS (Week 3 onwards)
3. RESPONSE PLAN ASSESSMENT
4. ALTERNATIVE ACTIONS
5. RECOVERY OUTLOOK

Write in clear, direct prose. No bullet points in sections 1, 2, and 5.
Use bullet points only in sections 3 and 4.
Total response: 400-600 words.`,
}

async function call(model, contents, extra = {}) {
  const r = await ai.models.generateContent({
    model,
    contents,
    config: { thinkingConfig: G.geminiThinkingConfig(model), temperature: G.ANALYSIS_TEMPERATURE, ...extra },
  })
  return r
}

for (const model of process.argv.slice(2)) {
  const dir = path.join(ROOT, "scripts/fixtures/ai-responses", model)
  fs.mkdirSync(dir, { recursive: true })
  for (const [name, prompt] of Object.entries(PROMPTS)) {
    try {
      const r = await call(model, prompt)
      fs.writeFileSync(path.join(dir, `${name}.txt`), r.text ?? "")
      console.log(`${model} ${name}: 200`)
    } catch (e) {
      console.log(`${model} ${name}: ${e.status ?? "error"}`)
    }
  }
  // Structural risk: the route's real step-1 search prompt, then the real structuring prompt + schema.
  try {
    const src = fs.readFileSync(path.join(ROOT, "app/api/structural-risk-radar/route.ts"), "utf8")
    const step1T = src.match(/const prompt = `([\s\S]*?)`\n/)[1]
    const categories = Array.from(new Set(profile.suppliers.map(s => s.category)))
    const step1 = new Function("categories", "rawMaterialNames", "profile", "return `" + step1T + "`")(categories, [], profile)
    const r1 = await call(model, step1, { tools: [{ googleSearch: {} }] })
    const sources = (r1.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []).filter(c => c.web?.uri).length
    const candidates = SR.relevantStructuralRisks(profile)
    const r2 = await call(model, SR.buildStructuringPrompt(profile, candidates, sources ? r1.text : null), {
      responseMimeType: "application/json",
      responseSchema: SR.STRUCTURAL_RISK_SCHEMA,
    })
    fs.writeFileSync(path.join(dir, "structural-risk.json"), r2.text ?? "")
    console.log(`${model} structural-risk: 200 (search sources=${sources})`)
  } catch (e) {
    console.log(`${model} structural-risk: ${e.status ?? "error"}`)
  }
}
