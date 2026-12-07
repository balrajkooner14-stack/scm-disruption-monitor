import type { DisruptionEvent } from "./types"
import { bySeverityThenDate } from "./eventOrder"

// The login page's "Right now" panel (v5.3, components/auth/LiveEventsPanel.tsx).
// Shows at most a few English headlines that are plainly about supply chains
// (shipping, ports, weather and natural hazards, trade, factories, strikes),
// with place and time and without the publisher's name. The feed itself is
// unchanged; this only decides what the sign-in screen shows.
// Covered by scripts/verify-login-headlines.js.

export interface LoginHeadline {
  id: string
  headline: string
  place: string | null
  date: string
}

// Whole words, with simple inflections (s/es/ed/d/ing/er/ers) allowed.
const SUPPLY_CHAIN_TERMS = [
  "ship", "shipping", "shipment", "vessel", "tanker", "container", "cargo", "freight",
  "port", "terminal", "harbor", "harbour", "dock", "dockworker", "canal", "strait",
  "maritime", "seaborne", "trucking", "rail", "railway", "railroad", "intermodal",
  "logistics", "supply chain", "tariff", "trade", "export", "import", "sanction",
  "customs", "embargo", "factory", "factories", "plant", "manufacturing",
  "semiconductor", "walkout", "storm", "hurricane", "typhoon", "cyclone", "flood",
  "earthquake", "wildfire", "tornado", "blizzard", "drought", "volcano", "tsunami",
]

// "Strike" counts only as a labour strike: military strikes are common in
// world news and are not what this panel is about.
const STRIKE_CONTEXT = [
  "worker", "union", "labor", "labour", "staff", "driver", "pilot", "crew",
  "employee", "wage", "walkout",
]

// Sources whose items are hazards by definition (category Weather).
const HAZARD_SOURCES = new Set(["weather.gov", "gdacs.org"])

const FRESH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function termsRegExp(terms: string[]): RegExp {
  const alternatives = terms.map(t => escapeRegExp(t).replace(/ /g, "\\s+")).join("|")
  return new RegExp(`(?<![A-Za-z0-9])(?:${alternatives})(?:s|es|ed|d|ing|er|ers)?(?![A-Za-z0-9])`, "i")
}

const SUPPLY_CHAIN_RE = termsRegExp(SUPPLY_CHAIN_TERMS)
const STRIKE_RE = termsRegExp(["strike"])
const STRIKE_CONTEXT_RE = termsRegExp(STRIKE_CONTEXT)

/**
 * English headlines only. The feed carries no language field, so this is a
 * script check: no letters outside the Latin alphabet, and at most two
 * accented letters (and no more than 5% of letters), which lets "Zürich port"
 * through and stops French, Czech, Spanish and the like. The supply-chain
 * term check afterwards is in English, which filters further.
 */
// Built with RegExp() because the app's tsconfig targets ES5, which rejects
// the "u" flag in regex literals.
const LETTER_RE = new RegExp("\\p{L}", "gu")
const LATIN_RE = new RegExp("\\p{Script=Latin}", "u")

export function looksEnglish(title: string): boolean {
  const letters = title.match(LETTER_RE) ?? []
  if (letters.length === 0) return false
  let accented = 0
  for (const ch of letters) {
    if (/[A-Za-z]/.test(ch)) continue
    if (!LATIN_RE.test(ch)) return false
    accented++
  }
  return accented <= 2 && accented <= letters.length * 0.05
}

function isSupplyChain(headline: string): boolean {
  if (SUPPLY_CHAIN_RE.test(headline)) return true
  return STRIKE_RE.test(headline) && STRIKE_CONTEXT_RE.test(headline)
}

/** "peakoil.com" → "peakoil", "www.reuters.com" → "reuters", "news.ebc.com.br" → "ebc". */
function domainLabel(domain: string): string {
  const parts = domain.toLowerCase().split(".").filter(p => p && p !== "www")
  while (parts.length > 1 && parts[parts.length - 1].length <= 3) parts.pop()
  return parts[parts.length - 1] ?? ""
}

const lettersOnly = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "")

/** Drops the publisher's name and tidies GDELT's spaced punctuation. */
export function cleanHeadline(title: string, sourceDomain: string): string {
  let t = title.replace(/\s+/g, " ").trim()

  // "Headline | Site name" — a trailing pipe segment is always the site.
  const pipe = t.lastIndexOf(" | ")
  if (pipe > 0) t = t.slice(0, pipe).trim()

  // "Headline - Reuters": only when the tail names the source, so a dash
  // inside a headline ("Rubber - Rice Pact") stays.
  const dash = t.match(/^(.*\S)\s+[-–—]\s+([^-–—]+)$/)
  if (dash) {
    const tail = lettersOnly(dash[2])
    const label = lettersOnly(domainLabel(sourceDomain))
    if (tail && label && (tail.includes(label) || label.includes(tail))) t = dash[1]
  }

  return t
    .replace(/ ([,.:;!?%])/g, "$1") // "Hormuz , Iran" → "Hormuz, Iran"
    .replace(/(\d)\. (\d)/g, "$1.$2") // "2. 17" → "2.17"
    .replace(/\b([A-Z])\. (?=[A-Z]\.)/g, "$1.") // "U. S." → "U.S."
    .trim()
}

/** NOAA titles read "Tornado Warning issued ... by NWS Birmingham AL". */
function noaaParts(title: string): { headline: string; place: string | null } {
  const issued = title.indexOf(" issued ")
  const headline = issued > 0 ? title.slice(0, issued) : title
  const office = title.match(/\bby NWS (.+?) ([A-Z]{2})\s*$/)
  return { headline, place: office ? `${office[1]}, ${office[2]}` : null }
}

function dateMs(date: string): number {
  const t = new Date(date).getTime()
  return Number.isNaN(t) ? NaN : t
}

export function selectLoginHeadlines(events: DisruptionEvent[], max = 4): LoginHeadline[] {
  const times = events.map(e => dateMs(e.date)).filter(t => !Number.isNaN(t))
  // Freshness is measured against the newest item in the feed, not the clock,
  // so the server render and the browser always agree.
  const newest = times.length ? Math.max(...times) : NaN

  const candidates: (LoginHeadline & { event: DisruptionEvent })[] = []
  for (const e of events) {
    if (!looksEnglish(e.title)) continue
    const t = dateMs(e.date)
    if (!Number.isNaN(newest) && !Number.isNaN(t) && newest - t > FRESH_WINDOW_MS) continue

    let headline: string
    let place: string | null
    if (e.sourceDomain === "weather.gov") {
      ;({ headline, place } = noaaParts(e.title))
    } else {
      headline = cleanHeadline(e.title, e.sourceDomain)
      place = null
    }
    if (!place && e.region !== "Unknown") place = e.region

    const hazard = HAZARD_SOURCES.has(e.sourceDomain) && e.category === "Weather"
    if (!hazard && !isSupplyChain(headline)) continue
    candidates.push({ id: e.id, headline, place, date: e.date, event: e })
  }

  const ordered = bySeverityThenDate(candidates.map(c => ({ ...c.event, _c: c }))).map(o => o._c)
  // Two passes, like pickHeadlineEvents: one of each headline first (so a
  // storm with a warning per county can't fill the panel), then the rest,
  // never the same headline in the same place twice.
  const picked: LoginHeadline[] = []
  const pickedIds = new Set<string>()
  const seenHeadline = new Set<string>()
  const seenPlaced = new Set<string>()
  const take = (c: (typeof ordered)[number]) => {
    pickedIds.add(c.id)
    seenHeadline.add(c.headline.toLowerCase())
    seenPlaced.add(`${c.headline.toLowerCase()}|${c.place ?? ""}`)
    picked.push({ id: c.id, headline: c.headline, place: c.place, date: c.date })
  }
  for (const c of ordered) {
    if (picked.length >= max) break
    if (!seenHeadline.has(c.headline.toLowerCase())) take(c)
  }
  for (const c of ordered) {
    if (picked.length >= max) break
    if (!pickedIds.has(c.id) && !seenPlaced.has(`${c.headline.toLowerCase()}|${c.place ?? ""}`)) take(c)
  }
  return picked
}

/** "Just now", "45 min ago", "3 h ago", "2 d ago"; null if unknown or in the future. */
export function relativeTime(date: string, nowMs: number): string | null {
  const t = dateMs(date)
  if (Number.isNaN(t)) return null
  const diff = nowMs - t
  if (diff < -60 * 60 * 1000) return null
  const minutes = Math.floor(Math.max(0, diff) / 60000)
  if (minutes < 1) return "Just now"
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return `${Math.floor(hours / 24)} d ago`
}
