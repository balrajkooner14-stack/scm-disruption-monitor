import { CompanyProfile, ProductLine, Supplier } from "@/lib/profile"
import { daysSinceLocalDate, localToday, parseLocalDate } from "@/lib/asOfDates"

export type RiskLevel = "critical" | "warning" | "safe" | "unknown"

export interface ProductRisk {
  productId: string
  productName: string
  inventoryDaysOnHand: number
  reorderPointDays: number
  daysRemaining: number
  primarySupplier: Supplier | null
  primaryLeadTimeDays: number
  backupSupplier: Supplier | null
  hsCode: string | null
  riskLevel: RiskLevel
  riskReason: string
  daysUntilStockout: number
  hasActiveDisruption: boolean
  progressPercent: number
  supplierAssigned: boolean
  /** false when the stock level was skipped (OnboardingExtras.inventoryUnknown). */
  stockKnown: boolean
  /** false when the primary supplier's lead time is 0, i.e. not entered. */
  leadTimeKnown: boolean
  /** YYYY-MM-DD the stock was counted, when recorded. */
  inventoryAsOf: string | null
}

/** v5.1 per-product stock dates. Omit it and the result is exactly as before. */
export interface InventoryRiskOptions {
  inventoryAsOf?: Record<string, string>
  inventoryUnknown?: string[]
  now?: Date
}

/**
 * What a client sends with an AI request (v5.2) so the server counts stock the
 * same way the Inventory cards do: OnboardingExtras' stock dates plus the
 * user's own calendar date. `today` matters because stock dates are LOCAL
 * calendar dates and the server runs in UTC: an evening request from the US
 * would otherwise count one extra day.
 */
export interface StockDates {
  inventoryAsOf?: Record<string, string>
  inventoryUnknown?: string[]
  /** The user's local date, YYYY-MM-DD (localToday() in lib/asOfDates.ts). */
  today?: string
}

/** StockDates for an AI request, from the user's OnboardingExtras (client side). */
export function stockDatesFor(
  extras?: { inventoryAsOf?: Record<string, string>; inventoryUnknown?: string[] } | null,
  now?: Date,
): StockDates {
  return {
    inventoryAsOf: extras?.inventoryAsOf,
    inventoryUnknown: extras?.inventoryUnknown,
    today: localToday(now),
  }
}

/**
 * The advisor prompt's "THEIR INVENTORY STATUS" lines (text unchanged since
 * v2.0; v5.2 only swapped the number for currentDaysOnHand). Kept here, not in
 * the route, so scripts/verify-inventory-cover.js can check it against the
 * reorder banner.
 */
export function advisorProductSummary(
  productLines: Pick<ProductLine, "id" | "name" | "inventoryDaysOnHand" | "reorderPointDays">[],
  ctx?: StockContext | null,
): string {
  return productLines
    .map(p =>
      `- ${p.name}: ${currentDaysOnHand(p, ctx)} days inventory on hand, ` +
      `reorder at ${p.reorderPointDays} days`
    )
    .join("\n")
}

/** Everything currentDaysOnHand() needs; build it with stockContext(). */
export interface StockContext extends StockDates {
  /** Fallback elapsed days for products with no stock date: days since profile.updatedAt. */
  daysSinceProfileUpdate: number
  now?: Date
}

export function stockContext(
  profile: Pick<CompanyProfile, "updatedAt">,
  dates?: StockDates | null,
  now?: Date,
): StockContext {
  return {
    inventoryAsOf: dates?.inventoryAsOf,
    inventoryUnknown: dates?.inventoryUnknown,
    today: dates?.today,
    daysSinceProfileUpdate: profile.updatedAt ? getDaysSinceDate(profile.updatedAt, now) : 0,
    now,
  }
}

function elapsedSince(asOf: string, ctx: StockContext): number | null {
  if (ctx.today) {
    const from = parseLocalDate(asOf)
    const to = parseLocalDate(ctx.today)
    if (from && to) return Math.max(0, Math.round((to.getTime() - from.getTime()) / 86_400_000))
  }
  return daysSinceLocalDate(asOf, ctx.now)
}

/**
 * Days of stock left TODAY: the stored figure counted down from the product's
 * own stock date (or from the profile's last update when it has none), never
 * below 0; 0 when the stock level was skipped. THE one place this is worked
 * out (v5.2): the Inventory cards and reorder banner (via
 * calculateInventoryRisk), the advisor / chat / scenario prompts, the
 * scorer's low-inventory check, the network simulation and the supplier
 * health lead-time alert all read it. The stored inventoryDaysOnHand is what
 * the user typed on the count date; only the profile editor, import and
 * onboarding (which edit that stored value) should read it directly.
 */
export function currentDaysOnHand(
  product: Pick<ProductLine, "id" | "inventoryDaysOnHand">,
  ctx?: StockContext | null,
): number {
  if (!ctx) return Math.max(0, product.inventoryDaysOnHand)
  if ((ctx.inventoryUnknown ?? []).includes(product.id)) return 0
  const asOf = ctx.inventoryAsOf?.[product.id]
  const elapsed = asOf ? elapsedSince(asOf, ctx) ?? ctx.daysSinceProfileUpdate : ctx.daysSinceProfileUpdate
  return Math.max(0, product.inventoryDaysOnHand - elapsed)
}

export interface InventorySnapshot {
  products: ProductRisk[]
  criticalCount: number
  warningCount: number
  safeCount: number
  lastCalculated: string
}

export function calculateInventoryRisk(
  profile: CompanyProfile,
  hasDisruptionByRegion: Record<string, boolean>,
  daysSinceProfileUpdate: number = 0,
  opts?: InventoryRiskOptions
): InventorySnapshot {
  const ctx: StockContext = {
    inventoryAsOf: opts?.inventoryAsOf,
    inventoryUnknown: opts?.inventoryUnknown,
    daysSinceProfileUpdate,
    now: opts?.now,
  }
  const products: ProductRisk[] = profile.productLines.map(product => {
    // Count down from this product's own stock date when one is recorded;
    // otherwise from the profile's last update (the pre-v5.1 behaviour).
    const asOf = opts?.inventoryAsOf?.[product.id] ?? null
    const stockKnown = !(opts?.inventoryUnknown ?? []).includes(product.id)
    const daysRemaining = currentDaysOnHand(product, ctx)

    const primarySupplier = (() => {
      if (product.primarySupplierId) {
        const assigned = profile.suppliers.find(
          s => s.id === product.primarySupplierId
        )
        if (assigned) return assigned
      }
      return profile.suppliers.length > 0
        ? profile.suppliers.reduce((a, b) =>
            a.sharePercent > b.sharePercent ? a : b
          )
        : null
    })()

    const primaryLeadTimeDays = primarySupplier?.leadTimeDays ?? 30

    // No sensible default for backup — unlike primary, which falls back to
    // the highest-share supplier, an unassigned backup should stay null
    // rather than guessing at one.
    const backupSupplier = product.backupSupplierId
      ? profile.suppliers.find(s => s.id === product.backupSupplierId) ?? null
      : null

    const hasActiveDisruption = primarySupplier
      ? (hasDisruptionByRegion[primarySupplier.region] ?? false)
      : false

    const daysUntilStockout = daysRemaining - product.reorderPointDays

    let riskLevel: RiskLevel = "safe"
    let riskReason = ""

    if (!stockKnown) {
      // No stock level: no risk level, no reorder recommendation, no banner.
      riskLevel = "unknown"
      riskReason = "Stock level not set"
    } else if (daysRemaining <= product.reorderPointDays) {
      riskLevel = "critical"
      riskReason = hasActiveDisruption
        ? `Reorder point reached — active disruption in ${primarySupplier?.region} extends lead time risk`
        : `Reorder point reached — order now to avoid stockout`
    } else if (daysRemaining <= product.reorderPointDays + primaryLeadTimeDays) {
      riskLevel = "warning"
      riskReason = hasActiveDisruption
        ? `Approaching reorder point with active disruption in ${primarySupplier?.region}`
        : `Within lead time window — monitor closely`
    } else if (hasActiveDisruption) {
      riskLevel = "warning"
      riskReason = `Active disruption in ${primarySupplier?.region} may extend lead times — consider ordering early`
    } else {
      riskLevel = "safe"
      riskReason = `Inventory adequate — ${daysRemaining} days on hand`
    }

    const maxDays = Math.max(
      product.inventoryDaysOnHand,
      product.reorderPointDays + primaryLeadTimeDays + 10
    )
    const progressPercent = Math.round(
      Math.min(100, (daysRemaining / maxDays) * 100)
    )

    return {
      productId: product.id,
      productName: product.name,
      inventoryDaysOnHand: product.inventoryDaysOnHand,
      reorderPointDays: product.reorderPointDays,
      daysRemaining,
      primarySupplier,
      primaryLeadTimeDays,
      backupSupplier,
      hsCode: product.hsCode ?? null,
      riskLevel,
      riskReason,
      daysUntilStockout,
      hasActiveDisruption,
      progressPercent,
      supplierAssigned: !!product.primarySupplierId,
      stockKnown,
      leadTimeKnown: !!primarySupplier && primarySupplier.leadTimeDays > 0,
      inventoryAsOf: asOf,
    }
  })

  return {
    products,
    criticalCount: products.filter(p => p.riskLevel === "critical").length,
    warningCount: products.filter(p => p.riskLevel === "warning").length,
    safeCount: products.filter(p => p.riskLevel === "safe").length,
    lastCalculated: new Date().toISOString(),
  }
}

export function getDaysSinceDate(isoDateString: string, now: Date = new Date()): number {
  const then = new Date(isoDateString)
  const diffMs = now.getTime() - then.getTime()
  return Math.floor(diffMs / (1000 * 60 * 60 * 24))
}

export function getInventoryBarColor(riskLevel: RiskLevel): string {
  switch (riskLevel) {
    case "critical": return "#B04A22"
    case "warning":  return "#C4973B"
    case "safe":     return "#3F6B4C"
    default:         return "#8A8272"
  }
}

export interface OrderRecommendation {
  recommendedOrderQty: number
  dailyConsumptionRate: number
  safetyStockDays: number
  coverageDays: number
  urgencyLabel: "Order Today" | "Order This Week" | "Plan Ahead"
  urgencyColor: string
  rationale: string
}

const SAFETY_STOCK_DAYS: Record<RiskLevel, number> = {
  critical: 30,
  warning: 21,
  safe: 14,
  unknown: 14,
}

/**
 * Days of stock cover left for a product: the as-of-adjusted figure
 * calculateInventoryRisk() computed (counted from the product's own stock
 * date when one is recorded). The single source for the big number on each
 * Inventory card AND the reorder banner, so the two can never disagree.
 * (v5.2: the banner used to print recommendedOrderQty, the days of supply to
 * ORDER, which read as cover: "57 d" next to a card showing 18.)
 */
export function daysOfCover(product: ProductRisk): number {
  return product.daysRemaining
}

/** The Overview reorder banner: critical products and their days of cover. */
export function reorderBanner(products: ProductRisk[]): {
  items: { productId: string; productName: string; daysOfCover: number }[]
  compoundingDisruption: boolean
} {
  const critical = products.filter(p => p.riskLevel === "critical")
  return {
    items: critical.map(p => ({ productId: p.productId, productName: p.productName, daysOfCover: daysOfCover(p) })),
    compoundingDisruption: critical.some(p => p.hasActiveDisruption),
  }
}

export function calculateOrderRecommendation(
  product: ProductRisk,
): OrderRecommendation | null {
  if (product.riskLevel === "safe" || product.riskLevel === "unknown") {
    return null
  }

  const leadTimeDays = product.primaryLeadTimeDays
  const currentInventoryDays = product.daysRemaining
  const safetyStockDays = SAFETY_STOCK_DAYS[product.riskLevel]

  const daysOfSupplyToOrder = Math.max(
    0,
    leadTimeDays + safetyStockDays - currentInventoryDays
  )

  const coverageDays = leadTimeDays + safetyStockDays

  let urgencyLabel: OrderRecommendation["urgencyLabel"]
  let urgencyColor: string

  if (currentInventoryDays <= product.reorderPointDays) {
    urgencyLabel = "Order Today"
    urgencyColor = "text-ember"
  } else if (currentInventoryDays <= product.reorderPointDays + 7) {
    urgencyLabel = "Order This Week"
    urgencyColor = "text-ochre"
  } else {
    urgencyLabel = "Plan Ahead"
    urgencyColor = "text-sea-deep"
  }

  const rationale =
    `Covers ${leadTimeDays}-day lead time from ` +
    `${product.primarySupplier?.name ?? "primary supplier"} ` +
    `plus ${safetyStockDays}-day safety stock buffer.`

  return {
    recommendedOrderQty: daysOfSupplyToOrder,
    dailyConsumptionRate: 0,
    safetyStockDays,
    coverageDays,
    urgencyLabel,
    urgencyColor,
    rationale,
  }
}
