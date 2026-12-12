import type { TradeLane, CompanyProfile } from "@/lib/profile"

export type StructuralRiskType = "Chokepoint" | "Single-Source Material" | "Capacity Concentration"
export type StructuralRiskSeverity = "Watch" | "Elevated" | "Critical"

export interface StructuralRisk {
  id: string
  name: string
  riskType: StructuralRiskType
  affectedCategories?: string[] // matched against Supplier.category by word-token overlap, e.g. "Semiconductors"
  affectedTradeLanes?: TradeLane[]
  description: string
  sourceUrl: string
  sourceLabel: string
  lastVerified: string // ISO date — when a human last checked this against the source
  severity: StructuralRiskSeverity
}

// Verified against primary/trade-press sources on 2026-08-09 — not estimated.
// These are standing structural exposures (chokepoints, single-source
// materials, capacity concentration), distinct from the reactive
// GDELT/GDACS/NOAA event feed. Revisit and re-verify periodically, same
// discipline as lib/laborCalendar.ts.
export const STRUCTURAL_RISKS: StructuralRisk[] = [
  {
    id: "strait-of-hormuz",
    name: "Strait of Hormuz",
    riskType: "Chokepoint",
    affectedTradeLanes: ["Middle East to Europe"],
    description:
      "About 20% of global petroleum liquids consumption and roughly 25% of all seaborne-traded oil transits this single strait, along with over 20% of global LNG trade (mostly from Qatar). No alternate maritime route exists for Persian Gulf exporters.",
    sourceUrl: "https://www.eia.gov/international/content/analysis/special_topics/World_Oil_Transit_Chokepoints/",
    sourceLabel: "U.S. Energy Information Administration",
    lastVerified: "2026-08-09",
    severity: "Elevated",
  },
  {
    id: "taiwan-semiconductor-concentration",
    name: "Taiwan / TSMC Advanced-Node Semiconductor Concentration",
    riskType: "Capacity Concentration",
    affectedCategories: ["Semiconductors", "Chips", "Electronics"],
    description:
      "TSMC alone produces over 90% of the world's most advanced logic chips (sub-7nm). Meaningful production capacity outside Taiwan isn't expected until 2028 or later, leaving no near-term alternate source for leading-edge chip supply.",
    sourceUrl: "https://simplywall.st/stocks/us/semiconductors/nyse-tsm/taiwan-semiconductor-manufacturing/news/tsmc-supply-chain-risks-and-valuation-tensions-draw-investor",
    sourceLabel: "Simply Wall St",
    lastVerified: "2026-08-09",
    severity: "Critical",
  },
  {
    id: "nitto-boseki-glass-fiber",
    name: "Nitto Boseki (Nittobo) Low-Loss Glass Fiber Cloth",
    riskType: "Single-Source Material",
    affectedCategories: ["Glass fiber", "Fiberglass", "PCB substrate", "Electronic cloth"],
    description:
      "Nittobo holds roughly 90% global share of T-glass and 60-70% of NER-glass (low-Dk) fiberglass cloth used in AI server PCB substrates. Production is already running at full capacity 24/7, with no meaningful relief expected before mid-2027 — Nvidia, Apple, AMD, and Google are all competing directly for allocation.",
    sourceUrl: "https://www.tomshardware.com/tech-industry/artificial-intelligence/glass-cloth-could-be-the-next-great-ai-shortage-as-major-manufacturers-scramble-to-secure-critical-material-japanese-manufacturer-courted-by-apple-nvidia-google-and-amazon",
    sourceLabel: "Tom's Hardware",
    lastVerified: "2026-08-09",
    severity: "Critical",
  },
  {
    id: "dram-memory-capacity-concentration",
    name: "DRAM / HBM Memory Capacity Concentration",
    riskType: "Capacity Concentration",
    affectedCategories: ["Memory", "DRAM", "Semiconductors", "Electronics components"],
    description:
      "Samsung, SK hynix, and Micron are reallocating DRAM/NAND capacity toward higher-margin HBM for AI accelerators. SK hynix reported its 2026 HBM/DRAM/NAND capacity as essentially sold out, and Samsung has warned of significant shortages persisting through at least 2027.",
    sourceUrl: "https://www.tomshardware.com/tech-industry/artificial-intelligence/samsung-and-sk-hynix-warn-ai-driven-memory-shortages-could-last-until-2027-and-beyond-as-hbm-demand-explodes-customers-already-reserving-supply-years-ahead-while-the-wider-dram-market-begins-to-tighten",
    sourceLabel: "Tom's Hardware",
    lastVerified: "2026-08-09",
    severity: "Critical",
  },
]

function tokenize(text: string): Set<string> {
  return new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter(t => t.length > 2))
}

function categoryTokensOverlap(supplierCategory: string, keyword: string): boolean {
  const a = tokenize(supplierCategory)
  const b = tokenize(keyword)
  return Array.from(a).some(t => b.has(t))
}

export function relevantStructuralRisks(profile: CompanyProfile): StructuralRisk[] {
  return STRUCTURAL_RISKS.filter(risk => {
    const tradeLaneMatch = risk.affectedTradeLanes?.some(l => profile.tradeLanes.includes(l)) ?? false
    const categoryMatch =
      risk.affectedCategories?.some(keyword =>
        profile.suppliers.some(s => categoryTokensOverlap(s.category, keyword))
      ) ?? false
    return tradeLaneMatch || categoryMatch
  })
}

// ---------------------------------------------------------------------------
// Merged "Structural risk" section (v5.5).
//
// relevantStructuralRisks() above is now only a FIRST FILTER: its keyword match
// produces candidates. The radar's structuring call judges each candidate against
// the profile's actual suppliers, and the code below keeps an item only when every
// "affects" line names a real supplier with that supplier's own category. The same
// check applies to the AI-sourced findings. Pure, no I/O, no SDK import (this module
// is also bundled client-side via lib/supplyChainGraph.ts).
// ---------------------------------------------------------------------------

export type RiskSeverity = StructuralRiskSeverity

export interface AffectsLine {
  supplier: string
  category: string
  reason: string
}

export interface StructuralRiskItem {
  kind: "verified" | "ai"
  key: string
  name: string
  riskType: StructuralRiskType
  description: string
  /** Relevance to THIS company, judged per item by the model. Not global importance. */
  severity: RiskSeverity
  severityReason: string
  affects: AffectsLine[]
  // Verified reference items only:
  sourceUrl?: string
  sourceLabel?: string
  lastVerified?: string
}

const RISK_TYPES: StructuralRiskType[] = ["Chokepoint", "Single-Source Material", "Capacity Concentration"]
const SEVERITIES: RiskSeverity[] = ["Critical", "Elevated", "Watch"]
const SEVERITY_ORDER: Record<RiskSeverity, number> = { Critical: 0, Elevated: 1, Watch: 2 }

/**
 * Response schema for the structuring call (plain Gemini schema object; the route
 * passes it as responseSchema). String type names match @google/genai's Type enum
 * values, so this module doesn't import the SDK.
 */
const AFFECTS_SCHEMA = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    required: ["supplier", "category", "reason"],
    properties: {
      supplier: { type: "STRING" },
      category: { type: "STRING" },
      reason: { type: "STRING" },
    },
  },
}
export const STRUCTURAL_RISK_SCHEMA = {
  type: "OBJECT",
  required: ["curated", "findings"],
  properties: {
    curated: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: ["id", "applies", "affects", "severity", "severityReason"],
        properties: {
          id: { type: "STRING" },
          applies: { type: "BOOLEAN" },
          affects: AFFECTS_SCHEMA,
          severity: { type: "STRING", enum: SEVERITIES },
          severityReason: { type: "STRING" },
        },
      },
    },
    findings: {
      type: "ARRAY",
      maxItems: "4",
      items: {
        type: "OBJECT",
        required: ["name", "riskType", "description", "affects", "severity", "severityReason"],
        properties: {
          name: { type: "STRING" },
          riskType: { type: "STRING", enum: RISK_TYPES },
          description: { type: "STRING" },
          affects: AFFECTS_SCHEMA,
          severity: { type: "STRING", enum: SEVERITIES },
          severityReason: { type: "STRING" },
        },
      },
    },
  },
}

/** The structuring prompt: judges curated candidates and structures the search notes in one call. */
export function buildStructuringPrompt(
  profile: CompanyProfile,
  candidates: StructuralRisk[],
  notes: string | null
): string {
  const supplierLines = profile.suppliers
    .map(s => `- ${s.name} | ${s.country || "country not set"} | ${s.category} | ${s.sharePercent}% of spend`)
    .join("\n")
  const byId = new Map(profile.suppliers.map(s => [s.id, s.name]))
  const productLines = profile.productLines.length
    ? profile.productLines
        .map(p => `- ${p.name} | main supplier: ${(p.primarySupplierId && byId.get(p.primarySupplierId)) || "not set"}`)
        .join("\n")
    : "- none entered"
  const candidateLines = candidates.length
    ? candidates.map(c => `[${c.id}] ${c.name} (${c.riskType}): ${c.description}`).join("\n")
    : "(none)"

  return `You are checking which structural supply chain risks apply to one specific company.

THE COMPANY'S SUPPLIERS (name | country | category | share of spend):
${supplierLines}

PRODUCTS (name | main supplier):
${productLines}

An "affects" line names ONE supplier from the list above, copying its name and its own
category exactly as written there, plus one sentence on why the risk applies to that
supplier. A risk affects a supplier only if what that supplier actually supplies, from
the country it is in, depends on the specific material, capacity or route the risk
describes. A shared word is not enough: a contract assembler is not exposed to a
specialist material unless the products it makes for this company need that material.
Never pair a supplier with another supplier's category.

PART A: CURATED REFERENCE RISKS. Return one "curated" entry per id below. Set applies
to true only if at least one supplier above is affected, and give an affects line for
each affected supplier. Otherwise set applies to false with an empty affects list.
${candidateLines}

PART B: FINDINGS FROM WEB RESEARCH. ${
    notes
      ? `Turn the research notes below into at most 4 findings. Use ONLY facts stated in the
notes. Skip generic or transient items (a single strike, weather event or tariff
announcement). Keep a finding only if it affects at least one supplier above, with an
affects line for each affected supplier. Do not repeat a curated risk from Part A.

RESEARCH NOTES:
${notes}`
      : `There are no research notes. Return an empty findings list.`
  }

SEVERITY: rate every curated entry and finding by how much it matters to THIS company,
not by how important it is globally: the affected suppliers' share of spend and the
products that depend on them. Critical, Elevated or Watch, with severityReason: one
short sentence.`
}

function norm(s: unknown): string {
  return typeof s === "string" ? s.trim().replace(/\s+/g, " ").toLowerCase() : ""
}

/**
 * The supplier check. Every line must name a supplier in the profile AND that
 * supplier's own category, with a reason. Returns the lines with the profile's
 * spelling, or null if there are none or ANY line fails (the item is then dropped).
 */
export function checkAffects(lines: unknown, suppliers: CompanyProfile["suppliers"]): AffectsLine[] | null {
  if (!Array.isArray(lines) || lines.length === 0) return null
  const out: AffectsLine[] = []
  for (const line of lines) {
    const l = (line ?? {}) as Record<string, unknown>
    const supplier = suppliers.find(s => norm(s.name) === norm(l.supplier))
    if (!supplier || !norm(l.category) || norm(supplier.category) !== norm(l.category)) return null
    const reason = typeof l.reason === "string" ? l.reason.trim() : ""
    if (!reason) return null
    if (!out.some(o => o.supplier === supplier.name)) {
      out.push({ supplier: supplier.name, category: supplier.category, reason })
    }
  }
  return out
}

export interface StructuralRiskCheckCounts {
  curatedKept: number
  curatedHidden: number
  aiKept: number
  aiDropped: number
}

/**
 * Turns the structuring call's parsed JSON into the section's items: verified
 * reference items first, then AI-sourced, each by severity. AI findings are kept
 * only when the search returned grounding sources.
 */
export function buildStructuralRiskItems(
  parsed: unknown,
  candidates: StructuralRisk[],
  suppliers: CompanyProfile["suppliers"],
  hasSources: boolean
): { items: StructuralRiskItem[]; counts: StructuralRiskCheckCounts } {
  const p = (parsed ?? {}) as { curated?: unknown; findings?: unknown }
  const counts: StructuralRiskCheckCounts = { curatedKept: 0, curatedHidden: 0, aiKept: 0, aiDropped: 0 }

  const verified: StructuralRiskItem[] = []
  const seen = new Set<string>()
  const curated = Array.isArray(p.curated) ? p.curated : []
  for (const candidate of candidates) {
    const entry = curated.find(c => (c as { id?: unknown })?.id === candidate.id) as Record<string, unknown> | undefined
    const affects = entry && entry.applies === true ? checkAffects(entry.affects, suppliers) : null
    const severity = entry?.severity as RiskSeverity
    if (!entry || seen.has(candidate.id) || !affects || !SEVERITIES.includes(severity)) {
      counts.curatedHidden++
      continue
    }
    seen.add(candidate.id)
    counts.curatedKept++
    verified.push({
      kind: "verified",
      key: candidate.id,
      name: candidate.name,
      riskType: candidate.riskType,
      description: candidate.description,
      severity,
      severityReason: typeof entry.severityReason === "string" ? entry.severityReason.trim() : "",
      affects,
      sourceUrl: candidate.sourceUrl,
      sourceLabel: candidate.sourceLabel,
      lastVerified: candidate.lastVerified,
    })
  }

  const ai: StructuralRiskItem[] = []
  const findings = Array.isArray(p.findings) ? p.findings.slice(0, 4) : []
  findings.forEach((raw, i) => {
    const f = (raw ?? {}) as Record<string, unknown>
    const affects = checkAffects(f.affects, suppliers)
    const ok =
      hasSources &&
      affects !== null &&
      typeof f.name === "string" && f.name.trim() !== "" &&
      typeof f.description === "string" && f.description.trim() !== "" &&
      RISK_TYPES.includes(f.riskType as StructuralRiskType) &&
      SEVERITIES.includes(f.severity as RiskSeverity)
    if (!ok) {
      counts.aiDropped++
      return
    }
    counts.aiKept++
    ai.push({
      kind: "ai",
      key: `ai-${i}`,
      name: (f.name as string).trim(),
      riskType: f.riskType as StructuralRiskType,
      description: (f.description as string).trim(),
      severity: f.severity as RiskSeverity,
      severityReason: typeof f.severityReason === "string" ? f.severityReason.trim() : "",
      affects: affects!,
    })
  })

  const bySeverity = (a: StructuralRiskItem, b: StructuralRiskItem) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
  return { items: [...verified.sort(bySeverity), ...ai.sort(bySeverity)], counts }
}
