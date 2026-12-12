# Foreglow (formerly SCM Disruption Monitor) — Project Memory

## What this project is
Full-stack Next.js 14 (App Router, TypeScript) supply chain risk monitoring dashboard.
Product name: **Foreglow** (working name, not yet legally cleared — every user-visible
occurrence comes from lib/brand.ts so a rename is a one-file change). The repo name,
npm package name, Vercel URL, Supabase tables and scm_* localStorage keys all keep
their original "scm" names on purpose. Aimed at operations and procurement leads at
mid-sized importers; built by a Supply Chain Management master's student with a
systematic trading and financial markets background.

## Live project
- GitHub: https://github.com/balrajkooner14-stack/scm-disruption-monitor
- Live URL: https://scm-disruption-monitor.vercel.app
- Status: v5.2 (invite-only access + AI limits) merged and live — PR #2 merged to main (00a9ba2), deployed
  to production via GitHub (Dec 6, 2026).
- v5.3 (AI usage hardening) merged and live — PR #3 merged to main (ac477a7), production deploy READY (Dec 6, 2026).
- v5.4 (Gemini model setting) merged as PR #4 (Dec 12, 2026) after the owner tested the Preview. See "Gemini model
  setting (v5.4)".
  See "AI usage hardening (v5.3)".
- v5.1 live (onboarding + sign-in), deployed Oct 18, 2026 — PR #1 fast-forwarded to main
  (5bfac84), Vercel production deploy Ready. See "Onboarding and auth (v5.1)".
  OPEN: production email-code sign-up not yet confirmed — owner reported a successful test on Oct 18, but
  Supabase showed no new user, sign-in or OTP request that day. Re-test with a fresh email and confirm in
  auth.users / auth_logs before calling sign-up verified.

## Tech stack
- Framework: Next.js 14, App Router, TypeScript
- Styling: Tailwind CSS with First Light design tokens (see "Design system (First Light)")
- Fonts: Newsreader (serif headings/numbers) + Public Sans (UI) via next/font/google
- Map: react-simple-maps (world heatmap)
- News API: GDELT DOC 2.0 — https://api.gdeltproject.org/api/v2/doc/doc (FREE, no key)
- AI summary: Google Gemini API — two model tiers (v5.6, lib/gemini.ts, the only place a model is chosen):
  GEMINI_MODEL_FAST (default gemini-3.5-flash-lite) and GEMINI_MODEL_SMART (default gemini-3.8-flash); see
  "Model per route (v5.6)" — key env var: GEMINI_API_KEY
- AI SDK: @google/genai (NOT the deprecated @google/generative-ai)
- Commodity data: Yahoo Finance futures API (FREE, no key) — CL=F, NG=F, HG=F, ZW=F
- PDF export: jsPDF v4 (client-side, browser-only)
- Auth & Database: Supabase (@supabase/ssr) — profiles, supplier health, history, alerts
- Hosting: Vercel Hobby (free tier)

## Environment variables
- GEMINI_API_KEY — Google Gemini AI. Replaced Dec 12, 2026 with a key on a new Google project, which cannot use
  gemini-2.5-flash (404 "no longer available to new users")
- GEMINI_MODEL_FAST — optional, default gemini-3.5-flash-lite (v5.6). GEMINI_MODEL (v5.4) still works as its fallback
- GEMINI_MODEL_SMART — optional, default gemini-3.8-flash (v5.6)
- NEXT_PUBLIC_SUPABASE_URL — https://zekhnneilcploogfudsp.supabase.co
- NEXT_PUBLIC_SUPABASE_ANON_KEY — anon public key (safe for client-side)

## Supabase project
- Project URL: https://zekhnneilcploogfudsp.supabase.co
- Tables (all with Row Level Security — users only see their own data):
  - profiles — company profile (JSONB columns for arrays; headquarters_country text column added v3.8;
    onboarding jsonb not null default '{}' added v5.1 = OnboardingExtras, applied to live Oct 8, 2026,
    recorded in supabase/migrations/20261008_profiles_onboarding.sql)
  - supplier_health — supplier performance entries per user
  - lead_time_history — lead time snapshots per supplier per user
  - disruption_history — 90-day event log per user
  - performance_alerts — OTD/quality/lead time alerts per user

## Folder structure
/app
  page.tsx                        → Home: fetches events, renders Navbar + DashboardClient
  /about/page.tsx                 → Static about page
  /login/page.tsx                 → Server page (ISR 1800) → AuthScreen mode="login": email code, password
                                    fallback with reset, provider buttons when flagged (v5.1)
  /signup/page.tsx                → Server page (ISR 1800) → AuthScreen mode="signup": Google/Microsoft
                                    (flagged) or 6-digit email code. No password sign-up since v5.1
  /onboarding/page.tsx            → Server page (ISR 1800) fetching events → OnboardingFlow (v5.1)
  /auth/callback/route.ts         → OAuth / recovery PKCE code exchange, then next= or profile-based routing (v5.1)
  /auth/error/page.tsx            → "That sign-in link didn't work" card (v5.1)
  /reset-password/page.tsx        → Set a new password after a recovery email (v5.1)
  /profile/page.tsx               → 5-step company profile form (force-dynamic). v5.1: ?step=N, "Counted on"
                                    date per product, Ports and role block on step 5, Save changes on
                                    steps 1-4 for existing profiles, saves OnboardingExtras after the profile
  /scenarios/page.tsx             → Standalone scenario planner page
  icon.svg                        → Favicon/app icon: small Foreglow mark (paper square, half sun, horizon) (v5.0)
  layout.tsx                      → Root layout: Newsreader + Public Sans fonts, BRAND metadata, light-only
                                    viewport colorScheme (v5.0)
  /api/analyze/route.ts           → Gemini AI summary (profile-aware, 10min cache)
  /api/advisor/route.ts           → Proactive AI recommendations (profile + events, 10min cache). Prompt now
                                    includes a computed MULTI-TIER DEPENDENCY IMPACT section (buildGraph +
                                    summarizeDownstreamImpact) so CRITICAL calls can cite an actual tier-2/raw-
                                    material path, not just first-tier supplier reasoning (v4.3)
  /api/chat/route.ts              → Streaming multi-turn chat (profile + events context)
  /api/scenario/route.ts          → Streaming what-if analysis (5-section structured output). Prompt now
                                    includes a COMPUTED DOWNSTREAM IMPACT section traced through the same
                                    dependency graph, replacing the old flat first-tier supplier-region
                                    substring match (v4.3)
  /api/market-data/route.ts       → Yahoo Finance futures commodity prices + static freight rates (24hr cache)
  /api/event-brief/route.ts       → Per-event Gemini brief (profile-aware, structured JSON: brief/impact/recommendation)
  /api/cost-estimate/route.ts     → Financial impact estimate per supplier+event (30min cache)
  /api/import-profile/route.ts    → Gemini interprets uploaded file data, maps columns to profile schema (5min cache)
  /api/sanctions-check/route.ts   → OFAC SDN CSV screening against supplier names, 24hr cache (v4.0)
  /api/tariff-lookup/route.ts     → USITC HTS REST API duty rate lookup by HS code, 24hr per-code cache (v4.0)
  /api/structural-risk-radar/route.ts → Feeds the merged Structural risk section (v5.5, see below). Gemini + Google Search grounding (v4.4), scoped to the profile's actual
                                    supplier categories/raw materials/trade lanes. 24hr fresh / 7-day stale cache
                                    keyed by profile.updatedAt + sorted category list. Returns findings (name,
                                    riskType, description, relevanceToProfile) + real grounding source citations
                                    (title/uri pulled from the API response's groundingMetadata, not model-
                                    generated). Empty array is a valid, expected response — never fabricates a
                                    finding when search turns up nothing specific.

/components
  ui/Logo.tsx                     → Foreglow logo: half-sun mark + Newsreader wordmark (v5.0)
  SiteFooter.tsx                  → Shared footer with GDELT attribution (licence requirement) (v5.0)
  MarketRow.tsx                   → Shared commodity/currency row + formatSignedPercent/changeClass (v5.0)
  Navbar.tsx                      → Sticky header: Logo, company/profile link, static AI-status dot, date+time
                                    (30s tick, set after mount), auth state. No dark toggle (light-only, v5.0)
  AIInsightPanel.tsx              → "Today's brief": computed headline (relevant/critical counts) + AI summary
                                    points split client-side into title + body. onSummaryLoaded still gets the
                                    original unsplit strings (the PDF uses them) (v5.0)
  DashboardClient.tsx             → 5-tab hub: Overview / Advisor / Scenarios / Analytics / History. Order:
                                    notice → brief → KPI row → underline tab bar (with event count + Export daily
                                    brief on the right) → tab content. Advisor is a 12-col grid (8 + 4 sidebar) (v5.0).
                                    switchTab custom event listener. DisruptionUpdatePrompt + PerformanceAlertBanner on Overview.
  KPIBar.tsx                      → KPI cards (profile-aware: events affecting you, risk region). Card 4 priority
                                    chain (v4.3): inventory critical > concentration risk > single points of
                                    failure > inventory warning > network HHI > data window.
  WorldMap.tsx                    → Choropleth heatmap on the First Light heat ramp (COLOR.heat0-3). Supplier
                                    countries ink, tier-2 countries a diagonal hatch pattern (url(#tier2Hatch)),
                                    "indirect exposure via X" hover text. Selecting a region dims the others to
                                    40% opacity instead of recolouring it (v5.0)
  DisruptionFeed.tsx              → Event cards with relevance scores, search, sort toggle, click-to-expand brief
  EventBriefPanel.tsx             → Expandable per-event AI brief: impact badge, explanation, recommendation
  DailyBriefButton.tsx            → PDF export trigger: loading state, success flash, foreglow-brief-{company}-{date}.pdf
  AIAdvisor.tsx                   → Proactive AI recommendations panel (collapsible cards)
  AIChatPanel.tsx                 → Floating "Ask the analyst" launcher (kept floating on purpose in v5.0), streaming
                                    multi-turn AI chat, "/" shortcut
  ScenarioPlanner.tsx             → What-if scenario form + streaming analysis output
  SupplyChainNetworkGraph.tsx     → SVG dependency-graph diagram (v4.3): tier-2 suppliers -> suppliers -> raw
                                    materials -> product lines -> demand. Click a supplier/tier-2 node to
                                    highlight its downstream cascade (traverseDownstream). Includes a "Simulated
                                    Disruption Risk" section (Monte Carlo network-exposure %, not a stockout-date
                                    forecast). Rendered on the Scenarios tab above ScenarioPlanner. Returns two
                                    cards (network, simulated risk); simulation rows sorted by exposure (v5.0).
  ScenarioPageClient.tsx          → Client wrapper for /scenarios page
  ProfilePromptModal.tsx          → First-visit modal: "Set up in 4 minutes" → /onboarding, "Look around a
                                    sample company" → demo mode. Reads the profile from useCompanyProfile
                                    (v5.1; it used to read the guest localStorage key and showed for signed-in users)
  SetupChecklist.tsx              → "Sharpen your alerts" checklist at the top of Overview (v5.1)
  DemoBanner.tsx                  → Sample-company banner (Set up my company / Exit sample) (v5.1)
  GuestCarryOverPrompt.tsx        → One-time "Bring over the setup you started for X?" on /onboarding and / (v5.1)
  auth/AuthScreen.tsx             → Two-column sign-in layout shared by /signup and /login (v5.1)
  auth/AuthPanel.tsx              → Provider buttons, 6-digit email code, login-only password fallback (v5.1)
  auth/LiveEventsPanel.tsx        → Dark live-events panel: count, heat map, up to 4 English supply-chain tiles
                                    (headline, place · time, no source; lib/loginHeadlines.ts) (v5.1, v5.3)
  onboarding/OnboardingFlow.tsx   → Owns the draft (400ms autosave, resume), step routing, save-and-finish-later,
                                    "already set up" notice decided once at load (v5.1)
  onboarding/OnboardingHeader.tsx → Logo · HorizonProgress · time left · Save and finish later (v5.1)
  onboarding/HorizonProgress.tsx  → Sun-on-horizon progress SVG; labels mode or fractional sunX (checklist) (v5.1)
  onboarding/StepLayout.tsx       → Form column + live right panel; keeps the primary action above 1280×800 (v5.1)
  onboarding/StepChoosePath.tsx   → Upload / type in / sample company cards (v5.1)
  onboarding/StepCompany.tsx      → Company basics + morning brief preview (v5.1)
  onboarding/StepSuppliers.tsx    → Editable supplier table (edit in place, Enter commits, paste rows) + Now watching (v5.1)
  onboarding/StepPorts.tsx        → Port tiles, custom ports, transport chips + Port watch (v5.1)
  onboarding/StepProducts.tsx     → Product table (made by, days of stock, as-of / Add later) + MiniNetwork + insight (v5.1)
  onboarding/StepImport.tsx       → Spreadsheet import review (ImportProfileFlow in onResult mode) (v5.1)
  onboarding/StepFirstLight.tsx   → Saves profile → extras → deletes draft; "First light, {company}." cards (v5.1)
  onboarding/OnboardingMap.tsx    → Read-only map: "heat" (regions by event count) or "suppliers" mode (v5.1)
  onboarding/MiniNetwork.tsx      → SVG supplier → product diagram (v5.1)
  onboarding/CountryCombobox.tsx  → ARIA combobox over lib/countries.ts (v5.1)
  onboarding/display.tsx          → SeverityChip, formatEventDate, eventMeta, FadeNumber (150ms crossfade) (v5.1)
  AnalyticsTab.tsx                → Analytics tab: "Events by category" strip (today's counts + 7-day trend
                                    sparklines, merged from the old bar chart + trend cards; CategoryChart.tsx
                                    deleted in v5.0), CommodityChart + CurrencyExposureCard side by side,
                                    FreightRateCard, "How to read these indicators" <details>
  CommodityChart.tsx              → Yahoo Finance commodity sparklines (sector-relevant highlights)
  FreightRateCard.tsx             → Container freight rates by trade lane
  InventoryRiskPanel.tsx          → Product risk cards: progress bars, reorder alerts, disruption indicators.
                                    Ochre note on cards still defaulting to highest-share supplier.
                                    Raw materials list (name, vendor, lead time) shown per card when present (v4.1).
                                    Single-point-of-failure shown as a plain text line when
                                    findSinglePointsOfFailure() flags the product (v4.3; boxed badge removed v5.0).
                                    One ember "N products need a reorder today" banner — the only tinted-ember
                                    surface in the app (v5.0).
  SupplierHealthScorecard.tsx     → Supplier score cards with grade badges, 2×2 metrics grid in the Advisor sidebar (OTD/quality/delay/lead time trend),
                                    inline edit forms, OTD+quality alert triggering, lead time recording on save
  CostImpactPanel.tsx             → Financial impact panel: 3-metric display, urgency bar, lazy-fetch on first open
  ConcentrationRiskCard.tsx       → HHI score card with scale bar, country/region breakdown, recommendation panel
  DisruptionHistoryTab.tsx        → History tab: one table per month (date/severity/category/region/event, expandable rows), filter pills, Export CSV, two-step Clear
  PerformanceAlertBanner.tsx      → Dismissible alert banner (warning chip) on Overview tab for OTD/quality/lead time crossings.
                                    Listens for "performanceAlertCreated" window event to refresh.
  DisruptionUpdatePrompt.tsx      → Banner on Overview: detects new critical events in supplier regions since
                                    last visit. Once-per-day dismissal. "Review AI recommendations" fires switchTab event.
  ImportProfileFlow.tsx           → 4-step import flow: drag-and-drop upload → AI processing → editable review
                                    with confidence indicators → confirm and save to Supabase or localStorage
  CurrencyExposureCard.tsx        → Yahoo Finance FX sparklines (v4.0), filtered to currencies of profile's
                                    actual supplier countries via lib/currencyMapping.ts
  SanctionsScreeningCard.tsx      → Self-fetching OFAC screening card (v4.0), per-supplier badge: green "No match
                                    found" or amber "⚠ Possible match — verify manually". DISABLED as of v4.7 —
                                    still rendered on the Advisor tab but gated behind
                                    ENABLE_SANCTIONS_SCREENING in lib/featureFlags.ts (currently false).
                                    Component, lib and API route all kept intact; flip the flag to re-enable.
  LaborCalendarCard.tsx           → Labor/union contract expiration alert (v4.0), hidden unless imminent (v4.7):
                                    renders only when a contract whose tradeLanesAffected overlaps
                                    profile.tradeLanes expires within 0-180 days, else returns null. The 0-180
                                    filtering happens in the component (contractsWithinWindow alone also matches
                                    already-expired contracts). Dormant until ~Jan 2028 given current data.
                                    Rendered last on the Overview tab.
  StructuralRiskCard.tsx          → "Structural risk" (v5.5): ONE section merging the curated list and the AI risk radar
                                    (AIRiskRadarCard.tsx deleted). Self-fetches /api/structural-risk-radar; renders
                                    verified reference items first ("Verified reference · checked <date>" + source link),
                                    then AI-sourced ("AI-SOURCED" chip, "AI-sourced · unverified" footer with grounding
                                    citations). Each card: severity (relevance to this company) + reason, "Affects
                                    <supplier> (<category>): why" lines. Nothing qualifies → renders nothing. Rendered on
                                    Overview below the map + feed grid.
  TariffRateBadge.tsx             → Self-fetching HTS duty rate badge (v4.0) shown on product cards with hsCode set

/lib
  brand.ts                        → BRAND (name, descriptor, tagline, description) + COLOR (raw hex for SVG,
                                    Recharts, jsPDF). Single source of truth for the product name (v5.0)
  ui.ts                           → First Light class recipes (card, h1-h3, buttons, inputs, chips, pills,
                                    skeleton, errorBox). tailwind.config.ts scans lib/ so these aren't purged (v5.0)
  types.ts                        → DisruptionEvent, DisruptionCategory
  fetchDisruptions.ts             → GDELT fetcher (3 queries, OR clauses parenthesized — GDELT rejects
                                    unparenthesized OR syntax outright) run sequentially with a 6s gap
                                    (v4.8, matching GDELT's published "one request every 5 seconds"; v4.6's
                                    2s gap was under their own stated limit) and a 20s per-request timeout.
                                    Two GDELT failure modes are handled: HTTP 429, and a soft throttle that
                                    answers HTTP 200 with a bare `{}` and no articles key — the latter threw
                                    off diagnostics until v4.8 because it was counted as a success.
                                    lastGoodByQuery keeps a last-known-good cache PER QUERY INDEX (v4.8), so
                                    a failing query falls back to its own previous results; failures are not
                                    uniform (query 0 often succeeds while 1 and 2 — the Port/Labor/Tariff/
                                    Geopolitical producers — 429), so a single merged cache would let a lucky
                                    query 0 mask their loss. Cache is only ever overwritten on a genuine
                                    non-empty success. disruptionsPromise is a TTL'd (5min) module-level memo
                                    (v4.8) — it was permanent in v4.6, which is correct for a build process
                                    but would pin stale data forever under ISR. Merged with GDACS
                                    (fetchGlobalDisasters) + NOAA (fetchWeatherAlerts) via Promise.all,
                                    deduplication, fallback (v4.0).
                                    v5.1 (owner-authorized, "fix: contain GDELT timeouts"): the GDELT request uses
                                    Next's unpatched fetch (fetch._nextOriginalFetch, falling back to fetch) so its
                                    responses never enter Next's Data Cache. Before, a stale cached GDELT entry was
                                    re-fetched in the background outside fetchQuery's try/catch and added to the
                                    response's waitUntil; a connect timeout there became "failed to pipe response"
                                    (500). Now every GDELT failure is caught, logged as [GDELT] Query N failed, and
                                    falls back per query. Do NOT switch this to cache: "no-store" — that makes the
                                    ISR pages dynamic.
  fetchGlobalDisasters.ts         → GDACS API (earthquakes/cyclones/floods/volcanoes/droughts/wildfires),
                                    global coverage, country-NAME-keyed region map — deliberately NOT the
                                    same lookup as GDELT's FIPS-style codes (collision risk, e.g. "CH") (v4.0)
  fetchWeatherAlerts.ts           → api.weather.gov/alerts/active, US-only supplement, category: "Weather" (v4.0).
                                    Filtered to a DISRUPTIVE_EVENT_TYPES allowlist (Warnings only — Hurricane,
                                    Tornado, Flash Flood/Flood, Blizzard, Ice Storm, Winter Storm, etc. — no
                                    Watches, no routine/localized types like Heat Warning or Red Flag Warning)
                                    and capped at MAX_ALERTS=15, sorted by severity+date (v4.5). NWS's own
                                    "Severe/Extreme" query param is much broader than "supply-chain disruptive" —
                                    unfiltered, it was returning 30+ alerts most days, dominating the merged feed
                                    over GDELT and GDACS combined.
  tradeFeeds.ts                   → Trade-press RSS registry (6 publications, each sourced +
                                    dated with lastVerified), two-gate admission filter
                                    (DISRUPTION_TERMS AND SUPPLY_CHAIN_TERMS), and
                                    HEADLINE_REGION_HINTS + inferRegionFromHeadline() since RSS
                                    carries no country field (v4.9). Pure, no I/O.
  fetchTradeNews.ts               → Fetches the 6 feeds in parallel (10s timeout each),
                                    normalises RSS 2.0 and Atom into one shape via
                                    fast-xml-parser, filters, caps at 30 round-robin across
                                    feeds, per-feed last-good cache using the v4.8 write rule
                                    (v4.9). Calls assignCategory with the TITLE ONLY — passing
                                    the URL lets a publisher's domain decide the category.
  scoreEvents.ts                  → ScoredEvent type, scoreEventsForProfile()
  profile.ts                      → CompanyProfile type + all sub-types, PROFILE_STORAGE_KEY.
                                    ProductLine has optional primarySupplierId, backupSupplierId (v4.0), hsCode
                                    (v4.0), rawMaterials (v4.1, RawMaterial[], cap 5). Supplier has optional
                                    tier2Suppliers (v4.0, manual entry, visibility only). RawMaterial has optional
                                    primaryVendorId/secondaryVendorId (references Supplier.id), leadTimeDays,
                                    reorderPointDays — manual entry, visibility only, same trust level as
                                    tier2Suppliers (v4.1).
  currencyMapping.ts              → COUNTRY_TO_CURRENCY record + currencyCodesForCountries() (v4.0)
  onboarding.ts                   → OnboardingExtras type, draft shape, chip options, onboardingToProfile() (the ONLY
                                    place onboarding answers become a profile), draftToExtras(), deriveTradeLanes(),
                                    importResultToDraft(), extrasAfterProfileSave(), shortCompanyName(), helpers (v5.1)
  countries.ts                    → Country list + aliases (lookupAliases = typing only, never headline matching),
                                    countryToSupplyRegion() (never guesses), searchCountries(), textMentionsCountry() (v5.1)
  ports.ts                        → PORTS (8 US entry points), custom:<name> ports, matchEventsToPorts() (v5.1)
  onboardingInsights.ts           → Pure functions for every onboarding panel: pickHeadlineEvents, supplierEventMatch,
                                    supplierTeaser, portWatchHeadline, stockDaysRemaining, productInsight rules 1-3,
                                    firstLightCards (v5.1). supplierEventMatch is COUNTRY-ONLY: severity ≥2 and the
                                    supplier's country (or alias) named in the headline. No same-region fallback
                                    (owner decision, Oct 18 2026) — do not reintroduce one.
  setupChecklist.ts               → computeChecklist(), setupPercent(), checklistProgress() (v5.1)
  sampleProfile.ts                → Meridian Electronics sample; dates built at runtime so stock never decays (v5.1)
  demoMode.ts                     → sessionStorage["foreglow_demo"] flag: isDemoMode/enterDemoMode/exitDemoMode (v5.1)
  guestCarryOver.ts               → decideCarryOver(): when to offer a guest setup to a new account (v5.1)
  authProviders.ts                → AUTH flags (NEXT_PUBLIC_AUTH_GOOGLE / _MICROSOFT) + SETUP_CALL_URL (v5.1)
  authRouting.ts                  → safeNextPath() (open-redirect guard) + postAuthPath() (profile row → /, else /onboarding) (v5.1)
  textMatch.ts                    → containsTerm(): whole-term match; ≤3-letter all-caps terms are case-sensitive (v5.1)
  eventOrder.ts                   → bySeverityThenDate(), compareDateDesc() (v5.1)
  asOfDates.ts                    → YYYY-MM-DD stock dates parsed as LOCAL dates; daysSinceLocalDate() (v5.1)
  uncachedFetch.ts                → fetch() via Next's unpatched fetch (fetch._nextOriginalFetch, resolved per call,
                                    falling back to fetch) for GDELT, trade news, GDACS and NOAA, so their responses
                                    never enter Next's Data Cache. Background refreshes of stale entries ran outside
                                    the sources' try/catch and could 500 the page. Never replace with cache:
                                    "no-store" — that makes the ISR pages dynamic (v5.1)
  mapGeo.ts                       → world-atlas name → region table + GEO_URL, moved out of WorldMap.tsx (v5.1;
                                    "Czechia" and "Dominican Rep." fixed to the atlas names — never shaded before)
  featureFlags.ts                 → Build-time feature toggles (v4.7). ENABLE_SANCTIONS_SCREENING = false —
                                    sanctions screening is name-only matching with no alias/country cross-check,
                                    so it must not read as a compliance clearance. Code kept, not deleted.
                                    v5.1: ENABLE_EMAIL_BRIEF = false (morning-email UI), ENABLE_TEAMS = false (invites).
  sanctionsScreening.ts           → Pure token-overlap name matching: screenSupplierNames(). "high"/"medium"
                                    match strength only — never a definitive sanctions claim (v4.0)
  laborCalendar.ts                → Static LABOR_CONTRACTS[] (ILWU/PMA, ILA/USMX), each entry sourced +
                                    dated with lastVerified; contractsWithinWindow() (v4.0)
  structuralRisk.ts               → Static STRUCTURAL_RISKS[] (Strait of Hormuz, Taiwan/TSMC semiconductor
                                    concentration, Nitto Boseki glass fiber, DRAM/HBM memory concentration),
                                    each sourced + dated with lastVerified, same discipline as laborCalendar.ts.
                                    relevantStructuralRisks(profile) matches on tradeLanes overlap OR word-token
                                    overlap between Supplier.category and each entry's affectedCategories keywords
                                    (v4.2)
  supplyChainGraph.ts             → Multi-tier dependency graph engine (v4.3). buildGraph(profile) builds nodes
                                    (tier2-supplier/supplier/raw-material/product-line/demand) + edges from data
                                    the profile already collects. traverseDownstream() is a BFS that returns
                                    reached nodes + reconstructed paths to each affected product line.
                                    findNodesByRegionOrCountry(), describePaths(), summarizeDownstreamImpact()
                                    bridge a free-text region/country query to graph nodes and readable "A → B → C"
                                    strings — used by both /api/scenario and /api/advisor. findSinglePointsOfFailure()
                                    operates directly on the profile (no backupSupplierId, or a raw material with a
                                    primary but no secondary vendor). simulateDisruptionRisk() is the Monte Carlo
                                    "Supply Chain VaR" — 1,000-trial simulation using active-region disruption +
                                    structuralRisk.ts severity as per-node probability inputs, reporting network-
                                    exposure frequency per product line (deliberately not a stockout-date forecast
                                    — no per-product consumption-rate data exists to compute that honestly).
                                    Verified against a fixture script (matching the roadmap notes' Nittobo -> SuppB
                                    -> ProdA sketch) before being wired into any UI or API route.
  generateBrief.ts                → jsPDF layout engine: BriefData interface, generateDailyBrief(). First Light
                                    palette (PDF constant), ink header band with vector logo mark, Times headings,
                                    signed percentages instead of arrows (built-in fonts can't encode them) (v5.0)
  inventoryRisk.ts                → Risk calculation engine: calculateInventoryRisk(), getDaysSinceDate(), getInventoryBarColor().
                                    Uses product.primarySupplierId for lead time; falls back to highest-share supplier.
                                    ProductRisk now includes supplierAssigned boolean, backupSupplier (v4.0,
                                    resolved via backupSupplierId, no fallback), hsCode (v4.0, echoed from product).
                                    v5.1: optional 4th arg { inventoryAsOf, inventoryUnknown, now } — per-product
                                    countdown from its stock date; unknown stock → riskLevel "unknown", excluded from
                                    counts/recommendations/banner. stockKnown, leadTimeKnown, inventoryAsOf on
                                    ProductRisk. Without the arg, numbers are identical to v5.0.
  supplierHealth.ts               → Pure types + calc: calculateCompositeScore(), getGrade().
                                    Storage I/O lives in /hooks/useSupplierHealth.ts
  concentrationRisk.ts            → HHI engine: calculateConcentrationRisk(), buildBreakdown().
                                    4 levels: diversified (<1500), moderate (1500-2500), concentrated (2500-5000), critical (>5000)
  disruptionHistory.ts            → Pure types + exportHistoryAsCSV(), groupEntriesByMonth().
                                    Storage I/O lives in /hooks/useDisruptionHistory.ts. 90-day retention, 500 cap, dedup by URL+date
  performanceAlerts.ts            → Pure PerformanceAlert type only.
                                    Storage I/O + threshold logic lives in /hooks/usePerformanceAlerts.ts. Defaults: 85% OTD, 75% quality
  leadTimeHistory.ts              → Pure types + calculateLeadTimeDrift().
                                    Storage I/O lives in /hooks/useLeadTimeHistory.ts. Max 12 entries/supplier. 20% drift = significant
  supabase.ts                     → createClient() — browser Supabase client (createBrowserClient, safe fallback during build)
  supabase-admin.ts               → createAdminClient(): server-only service-role client for ai_usage_reserve (v5.3)
  aiCacheKeys.ts                  → userCacheKey(userId, key), contentHash(text) for Gemini cache keys (v5.3)
  aiParse.ts                      → parseModelJson() (fences, prose-wrapped JSON), parseBulletSummary(), RadarFinding +
                                    validRadarFindings()/radarFindingsFromText(). Every AI route parses through it (v5.4)
  loginHeadlines.ts               → selectLoginHeadlines(), cleanHeadline(), relativeTime() for the login panel (v5.3)
  supabase-server.ts              → createServerSupabaseClient() — server component client (createServerClient + CookieOptions)
  parseImportFile.ts              → Client-side file parser: parseFile() for CSV (papaparse) and Excel (xlsx),
                                    prepareForAI() trims to 20 rows for token efficiency. 50-row cap.
  importCalculations.ts           → Deterministic post-processing for imports: computeDaysOnHand(onHandValue,
                                    usageValue, usageWindowDays), matchSupplierByName(), and (v5.1, replacing
                                    distributeShareEvenly which gave 33.33 each) largestRemainderShares(weights) /
                                    wholeNumberShares(count): whole percents summing to exactly 100, largest
                                    remainder first, earlier entries win ties (3 → 34/33/33). Used by
                                    onboardingToProfile and ImportProfileFlow. Gemini extracts raw numbers/structure
                                    only — this file does the arithmetic, never the AI.
  gemini.ts                       → Shared 4-layer Gemini utility (retry/cache/dedup/degrade, v2.8) used by
                                    analyze, advisor, event-brief, cost-estimate, import-profile, structural-
                                    risk-radar. callGeminiWithRetry() accepts enableGoogleSearch?: boolean (v4.4)
                                    — passes tools: [{ googleSearch: {} }] to generateContent when set (verified
                                    against the installed @google/genai v1.49.0 SDK types, not just docs — a
                                    general web search on this turned up an unrelated newer "Interactions API"
                                    with different syntax that does NOT match what's installed). Extracts real
                                    grounding source citations (GroundingSource[]: title/uri) from
                                    response.candidates[0].groundingMetadata.groundingChunks and threads them
                                    through the cache alongside the text result — additive change, does not touch
                                    the existing retry/cache/dedup logic, and every other caller is unaffected
                                    (enableGoogleSearch defaults to false, sources defaults to []).

/hooks
  useCompanyProfile.ts            → Supabase-first with localStorage fallback for guests.
                                    saveProfile() and clearProfile() are async. Demo mode (v5.1): returns
                                    SAMPLE_PROFILE, saveProfile → false, clearProfile no-op. v5.1: a signed-in
                                    account with no row no longer DELETES the guest scm_company_profile (it still
                                    never loads it) — GuestCarryOverPrompt offers it on an explicit yes.
  useAuth.ts                      → useAuth() hook: user, session, isLoading, signOut. Uses onAuthStateChange listener.
                                    v5.1: sign-out also clears scm_onboarding + scm_onboarding_draft and exits demo mode.
  useOnboardingExtras.ts          → OnboardingExtras: profiles.onboarding when signed in (row must exist first),
                                    scm_onboarding for guests; one-time guarded migration; demo → SAMPLE_EXTRAS (v5.1)
  useSupplierHealth.ts            → Supabase-first + localStorage fallback for guests. useSupplierHealth(suppliers) →
                                    { scores, entries, saveEntry(), isLoaded }. One-time migration of existing guest
                                    localStorage data into Supabase on first login (per-hook, guarded, idempotent).
  useLeadTimeHistory.ts           → Same Supabase-first pattern. recordEntry() returns the updated per-supplier
                                    array directly (avoids stale-closure reads after await). Caps at 12 entries/supplier.
  useDisruptionHistory.ts         → Same Supabase-first pattern. saveEvents() diffs against already-loaded entries
                                    to insert only genuinely new rows. 90-day window, 500-row cap.
  usePerformanceAlerts.ts         → Same Supabase-first pattern. Internally listens for the "performanceAlertCreated"
                                    window event to stay in sync across component instances (e.g. SupplierHealthScorecard
                                    creating an alert → PerformanceAlertBanner picking it up). checkAndCreate() mirrors
                                    the original threshold-crossing logic; persistAlerts() for one-off alerts.
  (v5.1) useSupplierHealth / useLeadTimeHistory / useDisruptionHistory / usePerformanceAlerts: in demo mode
                                    state is memory-only, starts empty, and every Supabase/localStorage write is
                                    skipped (alerts share a module-level list so the event-based sync still works).

/middleware.ts                    → v5.2: session refresh (getUser) + invite-only access rules from lib/accessRouting.ts.
                                    Signed-out visitors to app pages → /login?next=. /api/* passes straight through.

/supabase/migrations
  20261008_profiles_onboarding.sql → profiles.onboarding column (applied to live Oct 8, 2026) (v5.1)
  20261205_ai_usage.sql           → ai_usage table + 4-arg ai_usage_reserve (applied Dec 6, 2026) (v5.2)
  20261206_ai_usage_service_role.sql → 5-arg service-role-only ai_usage_reserve (v5.3; applied Dec 7, 2026 00:51 UTC as 20261207005121)

/scripts (test suite, `npm run verify`)
  tsconfig.verify.json            → compiles the pure lib/ modules to .verify/ with the "@/" alias (v5.1)
  verify-alias.js                 → maps emitted "@/lib/x" requires to .verify/x at run time (v5.1)
  verify-auth-routing.js          → safeNextPath open-redirect cases (v5.1)
  verify-onboarding.js            → 168 checks across onboarding, countries, ports, insights, checklist, sample,
                                    carry-over, port scoring, inventory as-of, /profile save bookkeeping,
                                    country-only supplier matching, whole-number shares (v5.1)

/data
  fallback.json                   → Fallback events if GDELT is down

## API routes
- /api/analyze    — Gemini AI summary (profile-aware, 10min cache, key: profile.updatedAt or "generic")
- /api/advisor    — Proactive recommendations JSON array (profile + top 15 events, 10min Map cache)
- /api/chat       — Streaming chat via ai.chats.create() + sendMessageStream (ReadableStream)
- /api/scenario   — Streaming what-if analysis via generateContentStream (ReadableStream)
- /api/market-data — Yahoo Finance futures (CL=F/NG=F/HG=F/ZW=F) + FX currency pairs ({CODE}=X, 8 currencies,
                     v4.0), 13 months, unit-scaled, static freight rates for 4 lanes with lastVerified date
                     (relabeled "reference · not live" in v4.0 — no free live freight index exists),
                     24hr module-level cache (CACHE_VERSION="v4")
- /api/sanctions-check — POST {suppliers}. Fetches OFAC SDN CSV (treasury.gov, free, 24hr cache), token-overlap
                        name matching, returns {matches, listSize, checkedAt}. Never asserts a match as fact —
                        always "possible match, verify manually" (v4.0)
- /api/tariff-lookup — GET ?hsCode=X. Queries USITC HTS REST API (free, no auth), 24hr per-code cache,
                      returns general/special/other duty rates, filters non-dutiable entries (v4.0)
- /api/event-brief — Per-event Gemini brief, profile-aware context, returns {brief, impact, recommendation},
                     graceful 200 fallback on error, client-side cached in DisruptionFeed state
- /api/cost-estimate — Financial impact estimate per supplier+event: revenue at risk range, mitigation cost,
                       net risk reduction, urgency days. 30min server cache keyed by supplier.id+event.url
- /api/import-profile — Accepts POST {extractedData, fileName}. Gemini maps columns to ImportResult schema
                        (suppliers, productLines, unmappedData, missingFields, ambiguities, rawColumnNames).
                        5min cache. Gemini does structure/column recognition only — all arithmetic (day-supply
                        computation, share % distribution) happens in lib/importCalculations.ts, not the prompt.
                        DIMENSION CLASSIFICATION rule (v3.9): the row-identifying column's header — not the
                        presence of $-value metrics — decides supplier vs. product vs. unmappedData, so a
                        "Factory"/"Customer"-labeled sheet with dollar inventory metrics doesn't get force-fit
                        into product lines just because it has On Hand $/Usage $ columns.

## Invite-only access (v5.2)
Branch feat/invite-only-access. Customers get an account only when invited (Supabase dashboard → Authentication →
Users → "Invite user"; later an admin page). Demo requests go through the marketing website. Public self-serve is
kept in the code behind flags so it can return.
- Flags: lib/featureFlags.ts PUBLIC_SIGNUP = false (true restores /signup and its links), GUEST_MODE = false (true
  restores using the app without an account). lib/authProviders.ts AUTH.emailCode = false (6-digit code path kept,
  hidden). WEBSITE_URL = NEXT_PUBLIC_WEBSITE_URL || "https://foreglowai.com".
- Routing (middleware.ts, rules in lib/accessRouting.ts, covered by scripts/verify-access-routing.js): signed-out
  visitors to any app page → /login?next=<path> (relative only; "/" → plain /login). Signed in: /login (and /signup)
  → next= or profile-based landing; / with no profile → /onboarding unless the foreglow_demo cookie is set (sample
  mode). /signup → /login while PUBLIC_SIGNUP is false. Always reachable: /login, /auth/*, /reset-password, /terms,
  /privacy, /api/*, robots.txt, static files. /about now requires sign-in too. Middleware uses getAll/setAll +
  getUser and only queries profiles for /, /login, /signup. /api/* returns early (no auth call).
- Sample mode sets a session cookie foreglow_demo=1 alongside the sessionStorage flag (lib/demoMode.ts) purely so
  middleware can see it. It holds no data and is cleared by exitDemoMode (also on sign-out).
- /login: email + password by default, Show/Hide (components/auth/PasswordInput.tsx), Forgot password (reset email),
  plain errors ("That email and password don't match."), "Don't have access? Request a demo" → WEBSITE_URL in the
  SAME tab (deliberate exception to the target="_blank" rule). Live events panel kept.
- Accept invite: /auth/confirm (route handler, Supabase SSR token-hash pattern): token_hash + type (allowlisted by
  parseEmailLinkType) + next → verifyOtp({ type, token_hash }) → next (safeNextPath) or postAuthPath; failure →
  /auth/error. /auth/set-password: "Welcome to Foreglow. Set a password to finish setting up your account.",
  password + confirm (min 8, show/hide), updateUser({ password }), then a full navigation to / (middleware sends a
  user with no profile on to /onboarding).
- SUPABASE EMAIL TEMPLATES THE OWNER MUST SET (Authentication → Emails):
  - "Invite user":
      <h2>You're invited to Foreglow</h2><p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/auth/set-password">Accept your invite</a></p>
  - "Reset password": same route, type=recovery&next=/reset-password, e.g.
      <h2>Reset your Foreglow password</h2><p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">Choose a new password</a></p>
  - {{ .SiteURL }} is Authentication → URL Configuration → Site URL. It must be the production URL (still open
    under 3.2 below), otherwise invite links point at the default localhost:3000.
  - /auth/callback stays for OAuth and for any reset email still on the default (PKCE) template.
- AI routes locked + capped (owner-authorized edit of app/api/** and lib/gemini.ts, this item only; prompts,
  models and response shapes unchanged): advisor, analyze, chat, scenario, cost-estimate, event-brief,
  import-profile, structural-risk-radar call requireAiUser(route) (lib/aiGuard.ts) first → 401 {code:
  "ai_signed_out"} without a Supabase session (getUser via the server client). market-data, tariff-lookup and
  sanctions-check are untouched.
  - Limits: AI_LIMITS in lib/aiLimits.ts (60/user/rolling hour, 300/user/UTC day, 1,500/UTC day across all users).
    429 + Retry-After with {error, code: "ai_rate_limited" | "ai_paused", retryAfterSeconds}; global cap →
    "AI features are paused until tomorrow."
  - Only real model calls count. callGeminiWithRetry takes usage hooks: a fresh cache hit or joining an identical
    in-flight call never reserves; the reservation sits inside the in-flight promise so concurrent identical
    requests make one call; past a limit a stale cached answer is still served. chat/scenario (no cache) reserve
    before streaming (reserveStreamingCall). Covered offline by scripts/verify-ai-limits.js (stubbed model via
    __setModelCallerForVerify).
  - Shared counts: Supabase table ai_usage (RLS, select-own only) written only by the SECURITY DEFINER function
    ai_usage_reserve(p_route, p_per_hour, p_per_day, p_global_per_day), which checks and records under an advisory
    lock. supabase/migrations/20261205_ai_usage.sql. The function clamps passed limits to hard ceilings (120/h,
    500/day per user, 10,000 global) because any signed-in user could call it directly; raise them there if
    AI_LIMITS ever goes higher. A real fix would be a service-role key so only the server can call it.
  - Fallback: if the RPC fails (e.g. migration not applied), that instance counts in memory and logs
    "[AI] usage store=memory (per instance)" once. The store lives on globalThis (__foreglowAiUsage): each route
    bundles its own copy of lib/aiGuard.ts, and a module-level store counted per ROUTE (found in browser testing:
    analyze and radar each counted 1, so a limit of 2 never tripped). In-memory counts are still per serverless
    instance and reset on a cold start.
  - Dev-server note: `next dev` recompiles API routes on demand, which wipes that route's Gemini cache
    (lib/gemini.ts is module-level), so a remounted card can make a real (counted) call in dev where a warm
    production instance would get a cache hit.
  - Logs: one line per AI request: [AI] route=<r> user=<uuid|-> outcome=cache_hit|joined_in_flight|model_call
    (store=supabase|memory)|stale_cache|limited|unauthorized.
  - UI: every AI panel (AIInsightPanel, AIRiskRadarCard, AIAdvisor, EventBriefPanel, AIChatPanel, ScenarioPlanner,
    CostImpactPanel, ImportProfileFlow) reads 401/429 with readAiRest() (lib/aiRest.ts) and shows AiRestingNote
    ("AI insights are resting. Try again in N minutes.") on paper-sunk, keeping anything already loaded. Not
    ui.errorBox: nothing is broken.
- OWNER STEPS before merging / right after deploy (none of these can be done from code):
  [x] Apply supabase/migrations/20261205_ai_usage.sql — live by Dec 6 (advisor log line showed store=supabase).
  [ ] Supabase → Authentication → Sign In / Providers: turn OFF "Allow new users to sign up". The app hides
      sign-up, but with it on anyone can still create an account through the public Supabase API with the anon
      key and then use the AI routes up to the per-user limits. Invites keep working with sign-ups off.
  [ ] Set the "Invite user" and "Reset password" email templates above, and Site URL (3.2).
  [ ] Vercel env (Production + Preview): NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_WEBSITE_URL (optional; fallback
      https://foreglowai.com).
- Search engines: root layout metadata robots { index: false, follow: false } plus app/robots.ts (Disallow: /).
  This stays on the app PERMANENTLY, not just until launch: the marketing website is what gets indexed.
- Site URL: lib/siteUrl.ts siteUrl() = NEXT_PUBLIC_SITE_URL (no trailing slash), else window.location.origin on the
  client, else https://$VERCEL_PROJECT_PRODUCTION_URL on the server, else "". No code hard-codes a hostname (the
  only one was the trade-news User-Agent). New env vars (Vercel, Production + Preview): NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_WEBSITE_URL.

## AI usage hardening (v5.3)
Merged as PR #3 (ac477a7) and live in production (Dec 6, 2026). Owner-authorized edits: lib/aiGuard.ts, lib/aiLimits.ts, the AI routes
in app/api/** (cache keys only), components/auth/LiveEventsPanel.tsx. lib/gemini.ts untouched.
Plan: docs/superpowers/plans/2026-12-06-ai-usage-hardening.md.
- ai_usage_reserve is service-role only: supabase/migrations/20261206_ai_usage_service_role.sql drops the 4-arg
  version and creates ai_usage_reserve(p_user_id uuid, p_route, p_per_hour, p_per_day, p_global_per_day), SECURITY
  DEFINER, search_path '', same advisory lock and ceilings (120/h, 500/day, 10,000 global); execute revoked from
  public/anon/authenticated, granted to service_role.
- lib/supabase-admin.ts: createAdminClient() — import "server-only", NEXT_PUBLIC_SUPABASE_URL +
  SUPABASE_SERVICE_ROLE_KEY, no session; null when the key is missing. Only lib/aiGuard.ts may import it
  (scripts/verify-server-only.js). requireAiUser still gets the user from the session client (401 unchanged), then
  reserveWithFallback() (lib/aiLimits.ts) calls the RPC through the admin client with p_user_id. No key, an RPC
  error, or the function not existing yet → in-memory count + the same "[AI] usage store=memory" log line. So the
  code works before and after the migration, and before the env var is set.
- Applied to live Supabase (owner-approved): only postgres + service_role can execute; authenticated/anon get
  42501; the "authenticated can execute SECURITY DEFINER function" advisor warning is gone. Only the pre-existing
  "leaked password protection disabled" Auth warning remains.
- SUPABASE_SERVICE_ROLE_KEY is set in Vercel (Production + Preview, since v5.2; intentionally not in .env.local).
  Never NEXT_PUBLIC_.
  Without it every instance counts in memory (logged once per instance).
- Per-user AI caches: every Gemini cacheKey in app/api is userCacheKey(gate.userId, ...) (lib/aiCacheKeys.ts), which
  also scopes lib/gemini.ts's in-flight dedup. cost-estimate keys on contentHash(full URL) (the 30-char prefix
  collided across one publisher's articles), import-profile on contentHash(whole file). analyze's no-profile
  "generic" summary is per user too (built from client-sent headlines). Shared on purpose (public data):
  market-data, tariff-lookup, sanctions-check, the GDELT/trade-news last-good caches, textMatch/countries.
  scripts/verify-ai-cache-scope.js proves two users don't share and statically checks every route.
- Login "Right now" panel: lib/loginHeadlines.ts selectLoginHeadlines(events, 4): English only (script check: no
  non-Latin letters, at most 2 accented), supply-chain terms (strike only with labour context), hazards from
  weather.gov/gdacs.org, within 7 days of the newest item, one of each headline first. Headline cleaned of " | Site"
  and " - Source" suffixes and GDELT spacing; NOAA → "Tornado Warning" + "City, ST". Tiles: headline, place · time
  (time after mount). None qualify → no tiles and no closing line. Copy: "Which of these touch your suppliers?
  Foreglow tells you." Known borderline: sanctions headlines about politics pass as "trade".

## Gemini model setting (v5.4)
Merged as PR #4 (Dec 12, 2026). Owner-authorized edits: lib/gemini.ts and app/api/** for this batch.
- Owner tested the Preview: brief, Advisor, chat, scenario and Why-this-matters all work; logs show model_call and
  no [Gemini] errors. The radar did NOT show findings there (see the follow-up under Known issues).
- Owner decision: the "Google Gemini" mentions in the footer, PDF footer and About page stay as they are.
- GEMINI_MODEL (lib/gemini.ts) = process.env.GEMINI_MODEL or "gemini-3.5-flash-lite". No other file names a model;
  chat and scenario import it for their streaming calls.
- geminiThinkingConfig(model): Gemini 2.x → { thinkingBudget: 0 }; anything else → { thinkingLevel: MINIMAL }.
  Gemini 3.5 Flash-Lite answers thinkingBudget: 0 with 400 INVALID_ARGUMENT (checked Dec 12, 2026).
- Customer-facing errors: AI_UNAVAILABLE_MESSAGE ("AI analysis is temporarily unavailable.") from every route;
  the brief banner reads "AI analysis is temporarily unavailable. Your events and numbers are still up to date."
  No UI copy mentions keys or the provider's console. Real reasons are logged: geminiKeyMissing(route) →
  "[AI] route=… GEMINI_API_KEY is not set", logGeminiError → "[Gemini] … model=… status=…: message".
- Panel captions say "AI-generated · verify before acting" (they said "Google Gemini 2.5 Flash"). The footer, PDF
  footer, About page and radar card still say Google Gemini, without a version.
- Structural risk radar is now TWO calls when needed. On 3.5 Flash-Lite, a grounded request asked for JSON came back
  as markdown prose (2 of 2); JSON mode without a schema used its own keys; JSON mode + responseSchema never searched
  (0 queries, 3 of 3) and invented unsourced findings. So: step 1 = the unchanged search prompt (facts + citations);
  if its text is already a valid findings array, use it; else step 2 = no search, responseSchema RADAR_SCHEMA,
  "use only facts in the notes", cache key userCacheKey(user, radar-structured-<hash of notes>). Step 1 with zero
  grounding sources → no findings (never unsourced ones). Both steps count against the AI limits.
- callGeminiWithRetry: options model and thinkingBudget removed; responseSchema added (never combine with search).
  (v5.6 superseded the single GEMINI_MODEL with FAST/SMART tiers; see "Model per route (v5.6)".)
- Tests: scripts/verify-ai-parse.js runs real 3.5 Flash-Lite responses (scripts/fixtures/ai-responses/
  gemini-3.5-flash-lite/, captured Dec 12, 2026 with each route's own format instructions and a sample company)
  through the routes' parsers, plus edge cases and the model/thinking settings. If GEMINI_MODEL changes, capture
  new fixtures the same way.

## Structural risk section (v5.5)
Branch feat/structural-risk-section. Owner-authorized edits: lib/structuralRisk.ts, components/StructuralRiskCard.tsx,
the radar component (AIRiskRadarCard.tsx, deleted), lib/gemini.ts (unchanged in the end), app/api/structural-risk-radar.
Also: two lines in components/DashboardClient.tsx (stop rendering the deleted card).
- Curated STRUCTURAL_RISKS are CANDIDATES: relevantStructuralRisks() (keyword/trade-lane match) is only a first filter.
  The radar's existing structuring call (step 2) judges each candidate against the suppliers (name, country, category,
  share) and products; a curated item is shown only if the model says it applies AND names a real supplier with a
  one-sentence reason. Its severity is the model's relevance rating; the curated severity field still drives
  simulateDisruptionRisk in lib/supplyChainGraph.ts.
- Supplier check (lib/structuralRisk.ts checkAffects, in code after parsing): every "affects" line must name a supplier
  in the profile AND that supplier's own category; one bad line drops the whole item. Route logs counts only:
  "[AI] route=structural-risk-radar supplier check: curated kept=N hidden=N, ai kept=N dropped=N".
- Severity everywhere in the section = relevance to this company (share of spend, dependent products), with a reason.
- Calls: unchanged two-step (search notes → one structuring call with STRUCTURAL_RISK_SCHEMA), 24h per-user caches.
  Step 2 now also runs with no grounding sources when there are curated candidates (AI findings are then forced empty).
- Response shape: { items: StructuralRiskItem[], sources, generatedAt, isStale } (was findings[]).
- Tests: scripts/verify-structural-risk.js (offline) + scripts/fixtures/profiles/northgate.json (the Northgate test
  account's profile). Real runs Dec 12, 2026 on Northgate: Nittobo hidden 4/4, no supplier/category pair outside the
  profile shown; positive control (Taiwan semis / Japan glass cloth / Korea DRAM profile): all 3 curated kept 2/2.

## Model per route (v5.6)
Branch fix/model-per-route. Owner-authorized edits: lib/gemini.ts, app/api/**. Also lib/aiGuard.ts (the [AI] log
line lives there: optional model argument on usage.log and reserveStreamingCall).
| Route | Tier | Default model |
| --- | --- | --- |
| advisor | SMART | gemini-3.8-flash |
| chat (stream) | SMART | gemini-3.8-flash |
| scenario (stream) | SMART | gemini-3.8-flash |
| structural-risk-radar step 2 (structuring/relevance) | SMART | gemini-3.8-flash |
| analyze (today's brief) | FAST | gemini-3.5-flash-lite |
| event-brief (Why this matters) | FAST | gemini-3.5-flash-lite |
| cost-estimate | FAST | gemini-3.5-flash-lite |
| import-profile | FAST | gemini-3.5-flash-lite |
| structural-risk-radar step 1 (grounded search) | FAST | gemini-3.5-flash-lite |
- callGeminiWithRetry takes a required tier: "fast" | "smart"; streaming routes use GEMINI_MODEL_SMART directly.
- Thinking (geminiThinkingConfig(model), real requests Dec 12, 2026): 2.x → thinkingBudget 0; "-lite" models and
  Gemini 3.0-3.5 Flash → MINIMAL; anything else → LOW. gemini-3.7-flash and gemini-3.8-flash answer MINIMAL with 400
  "Thinking level MINIMAL is not supported for this model" on every call type; LOW/MEDIUM/HIGH are 200.
- Temperature: ANALYSIS_TEMPERATURE = 0.2 on every analysis call (all callGeminiWithRetry calls + scenario). Chat
  sets none (model default), as before.
- Logs: "[AI] route=<r> user=<id> outcome=<o> model=<model> [store=…]" — the model is on every outcome line.
  logGeminiError lines carry the model of the failing call.
- Owner tested the Preview (Dec 12, 2026): logs show gemini-3.8-flash on advisor, chat and structural risk step 2,
  flash-lite elsewhere, no [Gemini] errors; structural risk severity graded Critical/Elevated/Watch with the correct
  suppliers. Owner decision: keep gemini-3.8-flash at thinking LOW.
- LATENCY NOTE: Advisor takes ~10s+ on first load with SMART at LOW thinking. If that is too slow, set
  GEMINI_MODEL_SMART=gemini-3.5-flash in Vercel (accepts MINIMAL thinking; no code change).
- Fixtures: scripts/capture-ai-fixtures.mjs <model…> (not part of verify; needs .env.local) writes
  scripts/fixtures/ai-responses/<model>/ using each route's output format + the Northgate profile, and the real radar
  search + structuring steps (structural-risk.json). verify-ai-parse.js and verify-structural-risk.js run both models'
  fixtures. Re-capture when a default model changes.

## Onboarding and auth (v5.1)
Spec: docs/superpowers/specs/2026-10-08-onboarding-and-sign-in.md (mockups in onboarding-reference/).
- Routes: /signup and /login (AuthScreen: Google + Microsoft behind env flags, 6-digit email code via
  signInWithOtp/verifyOtp type "email"; login adds the password fallback + reset), /auth/callback (PKCE code
  exchange; next= only if it starts with "/" and not "//" or "/\"), /auth/error, /reset-password, /onboarding.
- Post-auth routing (callback AND client code verify, lib/authRouting.ts): next= wins; else a profiles row →
  /, no row → /onboarding. A row only exists once a profile has been saved (no sign-up trigger; verified).
- Onboarding paths: manual (Company → Suppliers → Ports → Products → First light), import (Company → Import →
  Ports → First light), sample (demo mode → /). Guests can onboard ("Try it without an account").
- OnboardingExtras (lib/onboarding.ts) lives in profiles.onboarding (signed in) or scm_onboarding (guest):
  role, entryPorts, inventoryAsOf (YYYY-MM-DD per product), inventoryUnknown, reorderPointDefaulted,
  leadTimeUnknown, primaryMarketsDerived, path, startedAt, completedAt, checklistInitial,
  checklistDismissedAt, morningEmail. CompanyProfile is unchanged; unknown numbers are stored as 0 in the
  profile and recorded in extras so nothing mistakes a skipped answer for a real zero.
- Draft: scm_onboarding_draft, 400ms debounced autosave, resume on the saved step; "Save and finish later" saves
  profile + extras (no completedAt) when ≥1 valid supplier exists and leaves the checklist's "Finish setting up".
- Every right-hand panel is computed from the user's answers + today's real events (lib/onboardingInsights.ts).
  Nothing is fabricated; empty states say ALL QUIET / CLEAR / "Nothing urgent for your network today".
- An event touches a supplier only if it is severity ≥2 AND its headline names the supplier's country
  (countrySeen). Spec 7 also counted any Port/Labor/Weather event in the supplier's region; the owner removed
  that on Oct 18, 2026 after a Japan vessel-sanctions story read as "TSMC is in the affected region".
  Copy follows: "…while {country} has active disruptions", "{supplier} is in the affected country".
- Even supplier splits are whole numbers summing to 100 (34/33/33), so the scorer says "67%", not "66.66%".
- Mexico is North America (matches GDELT/GDACS); deriveTradeLanes counts a Mexico supplier toward the
  Latin America → US lane (Laredo/Houston). "America" is not a US alias; "Korea" is a lookup-only alias.
- Import path: ImportProfileFlow's optional onResult prop = parse + post-process only, never save, skip its own
  review. Imported share % and reorder points are kept; less-sure rows keep lead time editable (Gemini misread
  25 → 21 in testing).
- Demo mode: sessionStorage flag; useCompanyProfile/useOnboardingExtras return the Meridian sample and never
  write; data hooks are memory-only; no scm_* writes at all. Verified: zero localStorage and zero Supabase
  changes across a demo session (signed in and guest).
- Guest carry-over: when a signed-in account has NO profile and this browser holds a guest profile (not a copy
  matching any scm_profile_<id> cache), GuestCarryOverPrompt asks once. Bring it over = save profile + extras to
  the account, clear the guest copies. Start fresh = remember per account, guest data untouched. Never automatic,
  never onto an account that has a profile (lib/guestCarryOver.ts, verify-onboarding.js covers the cases).
- Entry-port scoring (Phase 9): scoreEventsForProfile(events, profile, entryPorts?) adds +15 before the 100 cap
  when the title names one of the user's ports, and puts "Affects your {port} entry point" first. Nothing else in
  the scorer changed. Callers: DashboardClient, ScenarioPageClient, firstLightCards. AI API routes still score
  without ports (known limitation).
- Env flags (Vercel, Production + Preview; unset = hidden): NEXT_PUBLIC_AUTH_GOOGLE=1, NEXT_PUBLIC_AUTH_MICROSOFT=1,
  NEXT_PUBLIC_SETUP_CALL_URL (Calendly/Cal.com link).
- Manual setup (spec 3.2-3.7), status as of Oct 18, 2026:
  [ ] 3.1 Product domain (until then https://scm-disruption-monitor.vercel.app)
  [~] 3.2 Supabase URL configuration — owner added http://localhost:3000/**; Site URL, production, Vercel
          preview pattern and the new domain still to add
  [~] 3.3 Custom SMTP via Resend — owner configured Oct 18 (auth config reloads seen 19:48/19:49 UTC);
          end-to-end send not yet confirmed in logs
  [~] 3.4 Email templates with {{ .Token }} + OTP expiry 3600s — owner configured Oct 18; same caveat.
          The app expects a 6-digit code: "Email OTP Length" must be 6
  [ ] 3.5 Google (Google Auth Platform) and Microsoft (Entra, Supabase "Azure" provider) apps
  [x] 3.6 profiles.onboarding column — applied to the live project Oct 8, 2026
  [ ] 3.7 Vercel env vars above

## Severity scoring rules (DO NOT CHANGE without asking)
Score 3 CRITICAL: strike, closure, sanctions, blocked, halt, shutdown, ban
Score 2 WARNING: delay, shortage, disruption, tariff, congestion, reduced
Score 1 MONITOR: everything else

Matching is WORD-BOUNDARY as of v4.9, not substring. The keyword lists and the
3/2/1 tiers are unchanged. Before v4.9, "ban" matched inside Albania / urban /
abandoned / Lebanon and "halt" matched inside asphalt, so unrelated headlines
scored CRITICAL. assignCategory got the same fix: "port" was matching inside
imported / export / transport / reporter.

## GDELT queries (all with timespan=24H, maxrecords=25, format=json, mode=artlist)
Query 1: "supply chain disruption" → category: General
Query 2: "(port strike OR port closure OR freight delay)" → category: Port or Labor
Query 3: "(tariff OR sanctions OR trade war)" → category: Tariff or Geopolitical
OR clauses MUST be parenthesized — GDELT rejects unparenthesized OR syntax outright
(HTTP 200 with a plain-text error body, not JSON). Fetched sequentially with a 6s gap
(v4.8) and a 20s timeout each, not Promise.all — GDELT publishes "one request every 5
seconds" and responds slowly (11-13s+) to datacenter-origin IPs.
GDELT has TWO failure modes, both treated as failures since v4.8:
  - HTTP 429 with a plain-text throttle page
  - HTTP 200 with a bare `{}` (no articles key) — a soft throttle, NOT an empty
    result. Verified: the bare word "tariff" over 24H returns `{}` the same way.
Throttling is driven by Vercel's SHARED egress IPs, not by our own request volume —
a single isolated request from a quiet IP after 90s of silence still returns 429.
Retries and backoff do not fix this; the per-query cache and ISR do.

## Caching rules (DO NOT CHANGE)
- /api/analyze: 10min module-level variable, key: profile ? `profile:${companyName}:${updatedAt}` : "generic"
- /api/advisor: 10min Map<string, {data, timestamp}>, key: profile.updatedAt + events[0].title
- /api/market-data: 24hr module-level variable, CACHE_VERSION="v4", serves stale on Yahoo Finance failure
- /api/sanctions-check: 24hr module-level cache of the parsed OFAC SDN CSV
- /api/tariff-lookup: 24hr per-HS-code cache (Map<hsCode, {data, timestamp}>)

## localStorage keys
- scm_company_profile — company profile data (CompanyProfile type). Supabase is primary when logged in; localStorage is backup/guest.
- scm_supplier_health — supplier performance scores (Record<supplierId, SupplierHealthEntry>). Supabase is primary when logged in;
  localStorage is guest-only fallback (Phase B, v3.7). One-time migration to Supabase on first login if present.
- scm_inventory_log — inventory risk alert log
- scm_disruption_history — 90-day event history (HistoryEntry[], max 500 entries). Supabase is primary when logged in;
  localStorage is guest-only fallback (Phase B, v3.7). One-time migration to Supabase on first login if present.
- scm_active_tab — last active tab ("overview"|"advisor"|"scenarios"|"analytics"|"history")
- scm_performance_alerts — OTD and quality threshold alerts (PerformanceAlert[]). Supabase is primary when logged in;
  localStorage is guest-only fallback (Phase B, v3.7). One-time migration to Supabase on first login if present.
- scm_lead_time_history — lead time history per supplier (LeadTimeHistory record). Supabase is primary when logged in;
  localStorage is guest-only fallback (Phase B, v3.7). One-time migration to Supabase on first login if present.
- scm_last_visit — ISO timestamp of last dashboard visit (for disruption-triggered prompts)
- scm_prompt_dismissed — once-per-day dismissal key (scm_prompt_dismissed-YYYY-MM-DD)
- scm_onboarding — OnboardingExtras for guests (signed in: profiles.onboarding) (v5.1). Cleared on sign-out.
- scm_onboarding_draft — in-progress onboarding draft, everyone; written only once a path is chosen, deleted
  at the finish (v5.1). Cleared on sign-out.
- scm_carryover_dismissed_<userId> — "Start fresh" chosen for that account (v5.1). Deliberately NOT cleared on sign-out.
- sessionStorage foreglow_demo — "1" while exploring the sample company (v5.1). Ends with the tab; cleared on sign-out.
- Demo mode writes NO scm_* key at all: the 4 data hooks plus scm_inventory_log, scm_active_tab, scm_last_visit,
  scm_prompt_dismissed-* and scm_category_trends are all guarded (v5.1).

## Key type notes
- ScoredEvent extends DisruptionEvent — structural subtyping, passes wherever DisruptionEvent[] expected
- import type {...} used in client components importing from API route files (prevents server code in client bundle)
- Array.from(new Set(...)) required instead of [...new Set()] (TypeScript target compatibility)
- useCompanyProfile() is now Supabase-first: saveProfile/clearProfile return Promise<boolean>/Promise<void>
- ProductLine.primarySupplierId is optional — if absent, inventoryRisk.ts falls back to highest-share supplier
- ProductRisk.supplierAssigned boolean indicates whether lead time came from explicit assignment or fallback
- useAuth() provides user (User | null), session, isLoading, signOut — consumed by useCompanyProfile and Navbar
- CompanyProfile.headquartersCountry is a required free-text field (v3.8) — same pattern as Supplier.country
  (plain string, not an enum). Collected in Step 1 of the profile form. Fed into /api/advisor and /api/analyze
  prompts. Existing profiles saved before v3.8 read back as "" via ?? "" fallbacks in useCompanyProfile.ts.
- ProductLine.backupSupplierId, ProductLine.hsCode, Supplier.tier2Suppliers are all optional (v4.0) — no
  migration needed, existing profiles read back as undefined and every consumer treats absence as "not set."
- GDACS/NOAA events use a country-NAME-keyed region map in fetchGlobalDisasters.ts, separate from GDELT's
  FIPS-style country codes used elsewhere — do not reuse GDELT's mapCountryToRegion() for these sources,
  the same 2-letter code can mean different countries between the two schemes (v4.0).
- Sanctions/tariff/labor-calendar cards self-fetch via useCompanyProfile() and are NOT routed through the
  DisruptionEvent/ScoredEvent pipeline — they're profile-attribute checks, not news events (v4.0).

## Coding rules
- TypeScript strict — no implicit any
- Tailwind only for styling
- All external links: target="_blank" rel="noopener noreferrer"
- Every component must handle: loading state, error state, empty state
- App must work with fallback data if all APIs fail
- Never commit .env.local
- Always run: npm run build before declaring any change done
- Commit format: git commit -m "feat: [description]"
- Do NOT modify /lib/profile.ts, /lib/scoreEvents.ts, /lib/gemini.ts, or any API routes without explicit instruction
  (v5.1: lib/scoreEvents.ts was edited once, under explicit authorization, for entry-port scoring — see below)
  (v5.2: middleware.ts, the eight Gemini routes in app/api/** and lib/gemini.ts were edited under explicit
  authorization for invite-only access and AI limits — see "Invite-only access (v5.2)")

## Design system (First Light)
Light-only, warm paper ground, dark ink text, editorial serif headings, one signal colour.
Full spec: docs/superpowers/specs/2026-10-06-first-light-redesign.md (reference mockups beside it).

| Token (Tailwind) | Hex | Use |
| --- | --- | --- |
| paper / paper-raised / paper-sunk | #F4EFE6 / #FBF8F2 / #EFE7D9 | Page / cards, header, footer / tracks, skeletons |
| surface | #FFFFFF | Inner cards, inputs, the most important card in a group |
| ink / ink-2 / ink-3 | #1B2330 / #3E4955 / #5A6470 | Primary text / body / captions (never lighter than ink-3 for text) |
| line / line-soft / line-strong / line-control | #DDD5C6 / #E6DFD2 / #C9C0AF / #8A8272 | Card borders / dividers / button borders / form-field borders |
| ember / ember-deep / ember-tint / ember-line | #B04A22 / #8A3A1A / #F6E1D6 / #E8B9A2 | The signal colour: critical chips, key numbers, primary CTA, active tab |
| dawn | #E0A077 | Decorative only (logo arc, thin rules). Never text on paper. Exception (v5.1, per the onboarding spec): eyebrows/category labels on bg-ink panels (sign-in tiles, first-light band) |
| on-ink / on-ink-muted | #F4EFE6 / #C9C2B5 | Text on bg-ink panels (v5.1; COLOR.onInk / onInkMuted) |
| ochre / ochre-tint | #6E4B0C / #F3E6C8 | Warning |
| sea / sea-deep / sea-tint | #4F6B78 / #33505C / #E3EAEC | Monitor, "falling" trends |
| moss / moss-deep / moss-tint | #3F6B4C / #2F5A3C / #DCE5DE | Positive |
| ai / ai-tint | #7A4A1A / #F7EBDD | "AI-sourced" chip |
| heat-0..3 | #E6DFD2 #F0CFB6 #E3A27E #C8704A | Map and intensity ramps only |

Rules:
- Styling goes through lib/ui.ts recipes and the tokens above only. Raw hex (SVG attributes,
  Recharts props, jsPDF) comes from COLOR in lib/brand.ts. Do not invent colours.
- Never use Tailwind palette classes (slate/gray/zinc/neutral/blue/sky/indigo/cyan/red/rose/
  amber/orange/yellow/green/emerald/purple/violet), dark: variants, bg-black or bg-white.
  text-white only on bg-ember chips/buttons.
- Severity is always a word in a chip: Critical = ui.chipCritical (ember), Warning =
  ui.chipWarning (ochre), Monitor = ui.chipMonitor (sea), Positive = ui.chipPositive (moss).
  Advisor MEDIUM is labelled "MONITOR"; HIGH is "HIGH".
- Ember discipline: ember marks what needs a decision. The only tinted-ember surface is the
  Overview reorder banner (plus ui.errorBox).
- No emoji or pictographs in UI or PDF. Allowed glyphs: → ↑ ↓ · — ✓ (and none of the arrows in
  the PDF — jsPDF's built-in fonts can't encode them). Icons are inline stroke SVGs with
  aria-label on icon-only buttons. Signed numbers use U+2212 for minus in the UI.
- No coloured side/top accent borders (border-l-4, border-t-2). border-b-2 only on the active tab.
- No animate-ping; animate-pulse only on skeleton blocks (ui.skeleton); no hover:scale.
  Reduced-motion users get no animation (globals.css).
- Sentence-case headings, buttons and labels; all-caps only for eyebrows and severity chips.
  Minimum text size 12px. Newsreader for headings and big numbers, Public Sans for the rest.
- Light-only: darkMode "class" in tailwind.config.ts (never toggled), viewport colorScheme "light".
- Keep every honesty caveat (AI-sourced · unverified, Reference · not live, verify manually,
  sourced footers) — restyle, never remove or soften.

## Version history
v0.1 — Scaffold and config files
v1.0 — Full working dashboard: GDELT feed, Gemini AI summary, world map, KPI bar
v1.1 — Fixed map choropleth coloring, category assignment, region mapping,
        premium UI redesign, category bar chart, cross-filtering between
        map and feed, critical event pulse animation, connected GitHub
        to Vercel for auto-deploy (Apr 14, 2026)
v1.2 — Interactivity overhaul: staggered card animations, clickable KPI
        filters, live search bar, refresh button with spinner, improved
        card hover states, live real-time clock, micro-animations on all
        interactive elements (Apr 15, 2026)
v2.0 — Major platform rebuild across 7 phases (Apr 24–25, 2026):
        Phase 1: Company profile system (/lib/profile.ts, /hooks/useCompanyProfile.ts,
                 /app/profile/page.tsx, ProfilePromptModal)
        Phase 2: Profile-aware map + relevance scoring (/lib/scoreEvents.ts,
                 ScoredEvent type, personalized KPIs, supplier country map highlights)
        Phase 3: AI Advisor panel (/app/api/advisor/route.ts, /components/AIAdvisor.tsx,
                 proactive CRITICAL/HIGH/MEDIUM recommendations)
        Phase 4: AI Chat Panel + personalized summary (/app/api/chat/route.ts,
                 /components/AIChatPanel.tsx, streaming multi-turn chat, profile-aware
                 AIInsightPanel)
        Phase 5: Scenario Planner (/app/api/scenario/route.ts,
                 /components/ScenarioPlanner.tsx, /app/scenarios/page.tsx,
                 inventory risk calculation per product line)
        Phase 6: Tabbed layout — Overview/Advisor/Scenarios/Analytics tabs,
                 tab persistence in localStorage, critical event badge on Overview tab,
                 profile match badge on Advisor tab, simplified Navbar
        Phase 7: External data feeds (/app/api/market-data/route.ts,
                 /components/CommodityChart.tsx, /components/FreightRateCard.tsx,
                 /components/AnalyticsTab.tsx, World Bank commodity API,
                 sector-relevant commodity highlighting, 24hr server cache)
v2.1 — Post-launch fixes and new features (Apr 26, 2026):
        Fix: Commodity prices switched from broken World Bank API to Yahoo Finance
             futures (CL=F, NG=F, HG=F, ZW=F) with unit-scale conversions
        Fix: Supplier country map color changed to cyan #22d3ee for clear visual
             distinction from heat map amber/orange/red colors
        Feature: Per-event AI brief — clicking any event card expands a "Why This
                 Matters" panel with impact rating (High/Medium/Low), supply chain
                 explanation, and recommendation. Client-side cache (briefCache keyed
                 by event.url) prevents repeat API calls.
        Feature: PDF Daily Brief export — jsPDF-powered one-click download with dark
                 header, KPI boxes, AI recommendations (up to 4), top events (up to 8),
                 commodity snapshot, page numbers. Auto-named scm-brief-[company]-[date].pdf.
                 AIInsightPanel moved inside DashboardClient to enable state lifting.
v2.2 — Chat streaming fix (Apr 26, 2026): [commit: 2c54817]
        Fix: AI Chat Panel streaming timeout resolved for Vercel Hobby tier.
             Added export const maxDuration = 30 to /app/api/chat/route.ts and
             /app/api/scenario/route.ts to extend serverless function timeout
             from 10s to 30s. Added thinkingBudget: 0 to Gemini config to reduce
             time-to-first-token from ~10s to ~2-3s. Chat panel now fully
             functional in production.
v2.3 — Inventory Risk Calculator (Apr 28, 2026):
        Feature: Inventory Risk Calculator with live reorder alerts.
                 Pure calculation engine in /lib/inventoryRisk.ts compares
                 inventory days on hand against supplier lead times and active
                 disruptions. InventoryRiskPanel shows product risk cards with
                 progress bars, color-coded risk levels, and a critical alert
                 banner. KPI bar card 4 updates to show inventory status when
                 profile exists. Profile page Step 3 shows amber reminder banner
                 when editing existing inventory levels. localStorage log stored
                 under scm_inventory_log key.
v2.4 — Supplier Health Scorecard (Apr 28, 2026):
        Feature: Supplier Health Scorecard with performance logging and AI integration.
                 Score calculation engine in /lib/supplierHealth.ts — composite score
                 weighted: on-time delivery 50%, quality 35%, delay penalty 15%.
                 Grade thresholds: Excellent (85+), Good (70+), Fair (55+), Poor (40+),
                 Critical (<40). SupplierHealthScorecard component shows score circles,
                 grade badges, metrics row, inline edit form with live score preview,
                 and compound warning when low-score supplier is in disrupted region.
                 Wired into Advisor tab below AIAdvisor. AIAdvisor passes health summary
                 to /api/advisor — Gemini flags low-scoring suppliers in disrupted regions
                 as CRITICAL compounding risk. Cache key includes health summary slice.
v2.5 — Cost Impact Estimator (Apr 28, 2026):
        Feature: Financial framing for disruption recommendations.
                 /app/api/cost-estimate/route.ts — Gemini calculates revenue at risk
                 (low/high range), mitigation cost, net risk reduction, urgency days,
                 confidence level, and assumptions. 30min server cache per supplier+event.
                 CostImpactPanel — lazy-fetch on first open, 3-metric display, urgency
                 progress bar. Wired into AIAdvisor expanded cards with "View cost
                 estimate" toggle button. BriefData.recommendations extended with
                 optional affectedSuppliers and costEstimates fields; PDF brief shows
                 amber financial impact line per recommendation when cost data available.
v2.6 — Supplier Concentration Risk Score (Apr 28, 2026):
        Feature: HHI-based concentration risk scoring.
                 Pure calculation engine in /lib/concentrationRisk.ts —
                 HHI = sum of squared supplier share percentages. Thresholds:
                 <1500 diversified, 1500-2500 moderate, 2500-5000 concentrated,
                 >5000 critical. ConcentrationRiskCard shows HHI score, scale bar
                 with white position marker, country/region breakdown bars, and
                 recommendation panel. KPI bar card 4 updated with 5-level priority
                 logic (inventory critical > concentration risk > inventory warning >
                 network HHI > data window). Wired into Advisor tab between AIAdvisor
                 and SupplierHealthScorecard. concentrationRisk line added to PDF.
v2.7 — Disruption History Log + All 5 Operational Features Complete (Apr 28, 2026):
        Feature 1: Inventory Risk Calculator — /lib/inventoryRisk.ts,
          /components/InventoryRiskPanel.tsx, live reorder alerts,
          disruption-aware risk levels, KPI bar integration
        Feature 2: Supplier Health Scorecard — /lib/supplierHealth.ts,
          /components/SupplierHealthScorecard.tsx, composite scoring,
          inline edit forms, compound disruption warnings, AI Advisor
          integration
        Feature 3: Cost Impact Estimator — /app/api/cost-estimate/route.ts,
          /components/CostImpactPanel.tsx, financial framing on advisor
          cards, revenue at risk vs mitigation cost, urgency bar
        Feature 4: Concentration Risk Score — /lib/concentrationRisk.ts,
          /components/ConcentrationRiskCard.tsx, HHI calculation,
          country/region breakdown, KPI bar priority logic
        Feature 5: Disruption History Log — /lib/disruptionHistory.ts,
          /components/DisruptionHistoryTab.tsx, 90-day rolling log,
          CSV export, 5th History tab, PDF historical context section
v2.8 — Gemini Rate Limit Fix (Apr 30, 2026):
        Fix: Comprehensive Gemini API rate limit handling built
             into /lib/gemini.ts — shared utility used by all 5 routes.
        Layer 1: Exponential backoff retry (2s/4s/8s) on 429 errors.
        Layer 2: Persistent in-memory cache with stale fallback —
                 serves last successful response during rate limit windows.
                 Caches: analyze 15min/60min, advisor 30min/90min,
                 event-brief 20min/60min, cost-estimate 60min/4hr.
        Layer 3: Request deduplication — concurrent identical calls
                 join the in-flight promise instead of each hitting the API.
        Layer 4: Graceful degradation — stale cache served with amber
                 "AI Cached" notice instead of error state.
        All 6 routes updated: analyze, advisor, event-brief, cost-estimate,
        chat (retry loop), scenario (retry loop).
        Navbar: AI Live / AI Cached / AI Recovering status dot.
        AIInsightPanel + AIAdvisor: stale data notice when serving cache.
v2.9 — Session 1 fixes (May 8, 2026):
        Fix: Supplier-to-product mapping — added primarySupplierId field to
             ProductLine type in /lib/profile.ts. Step 3 of profile form now
             has a supplier assignment dropdown per product. inventoryRisk.ts
             uses the assigned supplier's lead time instead of defaulting to
             highest-share supplier. Amber warning shown on cards still using
             the default. ProductRisk.supplierAssigned boolean added.
        Fix: History badge count — now reads actual localStorage count after
             each auto-save instead of incrementing with +1. No more
             discrepancy between badge and content count.
v3.0 — Session 2 professor feedback features (May 8, 2026):
        Feature: On-Time Delivery Threshold Alerts —
          /lib/performanceAlerts.ts stores and checks OTD and quality
          thresholds (default 85% OTD, 75% quality). When a supplier score
          drops below threshold for the first time, a dismissible amber alert
          banner appears on the Overview tab via PerformanceAlertBanner.tsx.
          Stored in scm_performance_alerts localStorage key.
        Feature: Lead Time Drift Tracking — /lib/leadTimeHistory.ts logs lead
          time history per supplier on every health score save.
          SupplierHealthScorecard shows a 4th column with lead time trend
          (↑↓→ with % drift). If lead time exceeds inventory days on hand for
          any assigned product, triggers a CRITICAL alert.
          Stored in scm_lead_time_history key.
        Feature: Disruption-Triggered Supplier Update Prompts —
          DisruptionUpdatePrompt.tsx detects new critical events in supplier
          regions since last visit (tracked via scm_last_visit). Shows a blue
          notification banner on Overview tab with links to update supplier
          data or review AI recommendations. Dismissed once per day.
v3.1 — Session 3 Supabase auth + database (May 8, 2026):
        Feature: Supabase authentication — email + password login via
          @supabase/ssr. New pages: /app/login/page.tsx and
          /app/signup/page.tsx with email confirmation flow.
        Feature: Database migration — useCompanyProfile hook is now
          Supabase-first with localStorage fallback for guests.
          Profile saves to Supabase when logged in, auto-migrates
          localStorage data on first login.
        Feature: Cross-device persistence — profile persists across all
          devices and browsers when signed in.
        New files: /lib/supabase.ts, /lib/supabase-server.ts,
          /hooks/useAuth.ts, /middleware.ts
        New pages: /app/login/page.tsx, /app/signup/page.tsx
        5 Supabase tables with Row Level Security:
          profiles, supplier_health, lead_time_history,
          disruption_history, performance_alerts
        Fix: Supabase client safe fallback during Vercel build time
          (placeholder values when env vars absent) + force-dynamic
          on auth pages to prevent prerender failures.
        Navbar updated: Sign in/Sign up for guests, email + Sign out
          for authenticated users.
        Guest mode preserved: app works fully without login using
          localStorage exactly as before.
v3.2 — Session 4: File Import with AI Interpretation (May 9, 2026):
        Feature: File upload dropzone on /profile page above the manual form —
          accepts Excel (.xlsx, .xls) and CSV files
        Feature: Client-side file parsing using xlsx and papaparse libraries —
          files never leave the browser
        Feature: /api/import-profile route — Gemini interprets extracted table
          data, maps columns to profile schema regardless of column naming
          conventions (abbreviations, non-English, company-specific)
        Feature: 4-step import flow (upload → processing → review → success)
          with editable supplier and product line fields, confidence indicators
          per field, ambiguity warnings
        Feature: Auto-saves to Supabase if logged in, localStorage if guest —
          consistent with rest of profile system
        New packages: xlsx, papaparse, @types/papaparse
        New files: /app/api/import-profile/route.ts,
          /lib/parseImportFile.ts, /components/ImportProfileFlow.tsx
v3.3 — Profile isolation + multi-sheet import fixes (May 9, 2026):
        Fix: Profile isolation — sign out now clears all SCM localStorage
          keys (scm_company_profile, scm_supplier_health, scm_inventory_log,
          scm_disruption_history, scm_active_tab, scm_performance_alerts,
          scm_lead_time_history, scm_last_visit, scm_prompt_dismissed) so
          next visitor starts with a clean slate.
        Fix: New sign-ins no longer inherit localStorage profile from a
          previous guest or different account. Each Supabase account starts
          with an empty profile, loaded from the database only.
        Fix: User-scoped localStorage cache key (scm_profile_{user.id})
          added for performance caching of logged-in user profiles.
        Fix: File import now reads ALL sheets from Excel files, not just
          the first sheet. Rows tagged with __sheet__ metadata field so AI
          knows which sheet each row came from.
        Fix: Gemini prompt updated to handle multi-sheet files — explicitly
          processes supplier sheets, inventory sheets, and PO history sheets.
          Calculates on-time delivery rates per supplier from PO history.
        Fix: ImportedProductLine now includes primarySupplierName field.
          Gemini extracts the primary supplier column per product.
          ImportProfileFlow fuzzy-matches supplier names to generated IDs
          after import. Review screen shows cyan ✓ or amber ⚠ per product.
        Changed files: /hooks/useAuth.ts, /hooks/useCompanyProfile.ts,
          /lib/parseImportFile.ts, /app/api/import-profile/route.ts,
          /components/ImportProfileFlow.tsx
v3.4 — Order Quantity Recommendation Engine (May 9, 2026):
        Feature: calculateOrderRecommendation() added to /lib/inventoryRisk.ts.
          Formula: lead time days + safety stock target − current inventory
          days remaining. Safety stock targets: Critical=30d, Warning=21d.
          Three urgency levels: Order Today (at/below reorder point),
          Order This Week (within 7 days of reorder), Plan Ahead.
        Feature: InventoryRiskPanel.tsx — recommendation panel added to each
          CRITICAL/WARNING product card showing urgency label, recommended
          days of supply, and one-sentence rationale naming supplier and lead
          time. Critical alert banner shows quick-reference pills per product.
        Feature: /lib/generateBrief.ts — Inventory Action Required section
          added to PDF with dark red section header, urgency badges, and
          order quantities per product. Inserted between Situation Snapshot
          and AI Advisor Recommendations.
        Feature: DashboardClient.tsx — inventoryRecs state computed from
          inventorySnapshot via useEffect, passed to DailyBriefButton as
          inventoryRecommendations prop. BriefData interface extended.
        Note: Expressed in days of supply (not units) since profile stores
          inventory in days, not unit quantities.
v3.5 — 7-Day Category Trend Sparklines (May 9, 2026):
        Feature: /lib/categoryTrends.ts — snapshot storage engine. Saves
          daily event counts per category to scm_category_trends localStorage
          key on each dashboard visit. Keeps 7-day rolling history. Calculates
          trend (rising/falling/stable) based on % change from oldest to newest
          entry. Generates SVG polyline points for sparkline rendering.
          Color coded: red=rising, green=falling, slate=stable.
        Feature: /components/CategorySparkline.tsx — 36×14px inline SVG
          sparkline component. Renders as polyline with no fill, 1.5px stroke,
          rounded caps. Only renders with 2+ data points.
        Feature: DisruptionFeed.tsx — sparkline and trend arrow (↑↓→) added
          inside each category filter pill. Hover tooltip shows 7-day percentage
          change. Existing filter functionality unchanged.
        Feature: AnalyticsTab.tsx — 7-Day Category Trends panel added below
          CategoryChart. 6 category cards each showing current event count,
          percentage change vs 7 days ago, sparkline, and trend direction label.
          Shows "building trend data" message on first visit until 2+ days of
          data are available.
        Data accumulates passively — no API calls, no user action required.
          Gets richer with every daily dashboard visit.
v3.6 — UI fixes: badge animation + article links (May 10, 2026):
        Fix: Removed animate-pulse from all text-bearing severity badges
          throughout the app. CRITICAL/WARNING/MONITOR badges in
          DisruptionFeed, KPIBar, InventoryRiskPanel, PerformanceAlertBanner,
          Navbar, and DisruptionUpdatePrompt are now static and fully readable.
          LIVE dot in navbar and small colored dot indicators retain their
          pulse animation. Root cause was criticalPulse keyframe + .critical-card
          CSS rule in globals.css — removed entirely. critical-card class
          reference removed from DisruptionFeed card div.
        Fix: Article links in the Live Disruption Feed no longer go to
          broken/placeholder pages. Events are NEVER removed from the feed
          regardless of URL quality. Good URLs show "Read →" linking directly
          to the article. Bad or empty URLs show "Search →" linking to a Google
          News search for that exact headline and source domain — user always
          reaches the content. Source domain displayed prominently in
          text-slate-400 on each card so users know the source before clicking.
        Added isUsableUrl() helper in /lib/fetchDisruptions.ts to detect
          placeholder domains (example.com etc.) without filtering events.
        Added buildFallbackSearchUrl() helper in /components/DisruptionFeed.tsx
          that constructs a Google News search URL from title + source domain.
        Updated DisruptionFeed.tsx to conditionally render "Read →" or
          "Search →" based on URL validity.
v3.7 — Supabase Phase B: supplier health, lead time, disruption history,
        performance alerts migrated to database (Jul 12, 2026):
        Feature: All 4 remaining localStorage-only datasets are now
          Supabase-backed for logged-in users, matching the pattern
          established by useCompanyProfile.ts — Supabase-first, localStorage
          fallback for guests, async save/load with an isLoaded flag.
        New files: /hooks/useSupplierHealth.ts, /hooks/useLeadTimeHistory.ts,
          /hooks/useDisruptionHistory.ts, /hooks/usePerformanceAlerts.ts —
          each owns all storage I/O for its dataset. The corresponding
          /lib/*.ts files were trimmed to pure types + calculation functions
          only (calculateCompositeScore, getGrade, calculateLeadTimeDrift,
          groupEntriesByMonth, exportHistoryAsCSV) — mirrors the existing
          lib/profile.ts (types) vs hooks/useCompanyProfile.ts (storage) split.
        Feature: One-time auto-migration — if a user has existing guest-mode
          localStorage data for any of these 4 features and Supabase has no
          rows yet on first login, it's bulk-copied once, then Supabase
          becomes the source of truth. Guest data is never silently discarded.
        DB migration: added UNIQUE(user_id, supplier_id) on supplier_health
          and UNIQUE(user_id, event_id) on disruption_history to support
          upsert-based dedup (all 4 tables already existed from the v3.1
          Supabase setup but were never wired into the app).
        Rewired components: PerformanceAlertBanner, DisruptionHistoryTab,
          SupplierHealthScorecard (handleSave is now async, added a
          "Saving…" disabled state), AIAdvisor, DashboardClient (removed
          duplicate localStorage reads for the History tab badge count).
        Fix (found during smoke testing): usePerformanceAlerts.ts's guest
          path eagerly evaluated loadLocalAlerts() at the moment its own
          "performanceAlertCreated" event listener fired, racing ahead of
          an in-flight localStorage write queued just before it in the same
          synchronous burst (e.g. two alerts created back-to-back in one
          handleSave call) — the second alert would silently overwrite the
          first in both React state and localStorage. Fixed by making that
          setState call functional (`setAlerts(() => loadLocalAlerts())`)
          so the read is deferred to match write ordering.
        Guest mode confirmed unaffected — verified end-to-end via browser
          automation (profile setup, health score save with threshold-
          crossing alerts, dismiss, history auto-save) since account
          creation/login could not be performed by the agent per policy;
          the logged-in Supabase path should be spot-checked manually.
v3.8 — Headquarters country field (Jul 12, 2026):
        Feature: CompanyProfile gained a required headquartersCountry field
          (free-text, same pattern as Supplier.country) — suggested by an
          Inventory Manager as context to sharpen AI insights. Added to
          Step 1 of the profile setup form (/app/profile/page.tsx), right
          after Company Name, with its own required-field validation.
        Feature: Wired into /api/advisor and /api/analyze prompts — the AI
          advisor and daily summary now know the company's headquarters
          location. /api/chat, /api/scenario, /api/event-brief, and
          /api/cost-estimate were intentionally left untouched (out of
          scope for this change).
        DB migration: added headquarters_country text column to the
          profiles table. useCompanyProfile.ts reads/writes it alongside
          the existing JSONB profile columns; existing rows read back as ""
          via a nullish-coalescing fallback.
v3.9 — Import AI: messy real-world file handling (Jul 12, 2026):
        Context: an Inventory Manager gave 3 real ERP exports (Sales
          Region / Customer / Factory Inventory Metrics) to stress-test
          the import flow. None contain supplier or product names —
          they're dollar-value rollups by internal dimensions the
          profile schema doesn't model. This release makes the import
          AI handle that kind of file honestly instead of mis-mapping
          it, without adding any new profile entities.
        Feature: recognize dollar-value inventory ("On Hand $" + a
          usage/consumption $ column) as an alternate way of expressing
          product inventory position, alongside the existing "days on
          hand" column recognition. Gemini extracts the raw $ figures
          only (onHandValue, usageValue, usageWindowDays inferred from
          the usage column's name, e.g. "3mo Usage $" → 90 days);
          lib/importCalculations.ts computes the actual days-on-hand
          number afterward.
        Feature: DIMENSION CLASSIFICATION gate — the row-identifying
          column's header (not the presence of $-value metrics) decides
          whether rows are suppliers, products, or unmappable. Fixes a
          bug caught during verification: the AI initially force-fit
          factory codes ("ATD", "ATH"...) into product lines purely
          because the $-value pattern matched, ignoring that the column
          was literally labeled "Factory".
        Feature: honest unmappedData reporting — ImportResult gained an
          unmappedData[] field (sheetOrSection, detectedDimension,
          detectedMetrics, reason). ImportProfileFlow.tsx's review step
          now shows what was actually found in a sheet that doesn't map
          to a supplier or product ("dollar-value inventory data
          organized by Customer...") instead of the old generic "could
          not extract supply chain data" dead end.
        Fix: Grand Total/Total/Subtotal rows are now excluded
          everywhere as aggregation artifacts, not real entities —
          verified against a real file where "Grand Total" was
          confirmed to be a plain sum of the rows above it.
        Fix: share % distribution across suppliers moved out of the AI
          prompt into distributeShareEvenly() — same for day-supply
          math — since LLM arithmetic across many rows is unreliable.
        New file: /lib/importCalculations.ts (computeDaysOnHand,
          distributeShareEvenly).
        Verified end-to-end against all 3 real test files (each
          correctly lands in unmappedData with accurate descriptions,
          zero garbage suppliers/products) plus a synthetic SKU-based
          $-value CSV (correct computed days-on-hand) and a regression
          check on a normal supplier-list CSV (unaffected).
        Note: primaryMarkets (region-level "where you sell") and HQ
          location were evaluated together — HQ location was judged low
          value for scoring (doesn't predict physical disruption exposure)
          and was added as AI context only, not wired into scoreEvents.ts.
v4.0 — 8 next-level features: compliance, market data, supply chain depth
        (Jul 13, 2026). Researched what real supply chain risk platforms
        (Resilinc, Everstream, Interos) treat as core capabilities, cross-
        checked against free/no-auth data sources before committing to any
        of them — one candidate (live freight rates via Freightos Baltic
        Index) turned out to require a paid account, so that item became an
        honesty fix instead of a new data feed. All 8 built and verified
        live via browser automation before this release:
        Feature 1: Backup/alternate supplier — ProductLine.backupSupplierId,
          Step 3 dropdown (filtered to exclude primary), inventoryRisk.ts
          resolves it with no fallback (unlike primary), InventoryRiskPanel
          shows "✓ Backup available: X (Nd lead time)" when an active
          disruption hits the primary supplier's region.
        Feature 2: Sanctions/OFAC screening — /api/sanctions-check fetches
          the Treasury SDN CSV (free, 24hr cache), lib/sanctionsScreening.ts
          does lightweight token-overlap name matching (no fuzzy-match
          library needed), SanctionsScreeningCard shows amber "⚠ Possible
          match — verify manually" (never a definitive claim) with a link to
          the official OFAC search tool. Individual-type SDN entries
          filtered out (companies only).
        Feature 3: Currency/FX exposure — /api/market-data extended with an
          8-currency FX block (CNY/VND/KRW/TWD/INR/MXN/EUR/GBP, Yahoo
          {CODE}=X tickers), CurrencyExposureCard filters to only the
          currencies of the logged-in profile's actual supplier countries
          via lib/currencyMapping.ts.
        Feature 4: Global disaster layer — lib/fetchGlobalDisasters.ts
          (GDACS: earthquakes/cyclones/floods/volcanoes/droughts/wildfires,
          genuinely global) + lib/fetchWeatherAlerts.ts (NOAA/NWS, US-only
          supplement for faster domestic alerts) merged into the existing
          GDELT pipeline via Promise.all in fetchDisruptions.ts — zero
          changes needed downstream since everything already consumes the
          generic DisruptionEvent/ScoredEvent shape. Live-verified: 90 total
          events (GDACS: 6, NOAA: 59). Cyclones/floods/wildfires map to
          category "Weather"; earthquakes/volcanoes/droughts map to
          "General" (no new categories added — DisruptionCategory stayed
          closed to avoid touching categoryPainPointMap/CategoryChart/
          categoryTrends fan-out). Used a country-NAME-keyed region map for
          GDACS, deliberately separate from GDELT's FIPS-style codes used
          elsewhere in the app (same 2-letter code can mean different
          countries between the two schemes, e.g. "CH").
        Feature 5: Freight rate honesty fix — added lastVerified date to
          each FreightRate entry, FreightRateCard now reads "Reference · not
          live" instead of implying real-time data. No live free freight
          index exists (Freightos Baltic Index requires a paid account) —
          documented rather than faked.
        Feature 6: Labor/union contract calendar — lib/laborCalendar.ts,
          two verified entries: ILWU/PMA West Coast (expires Jul 1, 2028)
          and ILA/USMX East/Gulf Coast (expires Sep 30, 2030), each sourced
          to a specific article (Supply Chain Dive, gCaptain) with a
          lastVerified date. LaborCalendarCard surfaces contracts within a
          180-day lookahead whose trade lanes overlap the profile; both
          verified entries are currently outside that window (freshly
          renewed long-term deals) so the card shows a compact reference
          line instead of an alert — stated plainly, not oversold.
        Feature 7: HS code / tariff lookup — ProductLine.hsCode (optional),
          /api/tariff-lookup queries the USITC HTS REST API (free, no auth,
          24hr per-code cache), TariffRateBadge shown on product cards
          ("Est. duty rate: X% (general rate, HTS Y)" + special program rate
          if present).
        Feature 8: Multi-tier sub-supplier visibility — Supplier.
          tier2Suppliers (optional, manual entry only — no public database
          of company supply relationships exists), Step 2 gets an
          expandable "Who does {supplier} buy from?" section per supplier
          card, WorldMap.tsx adds a third color tier (violet #a78bfa) for
          tier-2 countries with "📍 {country} — INDIRECT EXPOSURE via
          {tier-1 supplier names} — N active events" hover text.
        Architectural note: sanctions/tariff/labor-calendar are NOT news
          events — they're static profile-attribute checks — so they follow
          the self-contained "risk card" pattern (mirrors
          ConcentrationRiskCard.tsx/SupplierHealthScorecard.tsx): each
          self-fetches via useCompanyProfile(), not routed through the
          DisruptionEvent/ScoredEvent scoring pipeline.
        Bug caught during verification: a plain date-only ISO string
          (e.g. "2028-07-01") parses as UTC midnight, so
          .toLocaleDateString() without { timeZone: "UTC" } silently rolls
          the displayed month/day back by one in US timezones. Caught live
          in the browser on LaborCalendarCard ("Jun 2028" instead of "Jul
          2028"), fixed there and retroactively in FreightRateCard's
          verifiedDate which had the identical latent bug from Feature 5.
        Verification: all 4 external data sources (OFAC, GDACS, NOAA, USITC
          HTS) curl-tested live before wiring into the UI. Feature 8
          end-to-end verified via browser automation: added a tier-2
          supplier through the profile form, confirmed persistence in
          localStorage, confirmed the violet map highlight and hover text
          render correctly. npm run build passes clean.
v4.1 — Raw material BOM breakout, Phase 1 of the handwritten-notes roadmap
        (Aug 9, 2026):
        Feature: ProductLine gained an optional rawMaterials: RawMaterial[]
          field (cap 5) — RawMaterial has name, primaryVendorId/
          secondaryVendorId (references Supplier.id, secondary excludes
          primary), leadTimeDays (override; falls back to vendor's own
          leadTimeDays if unset), reorderPointDays (safety stock trigger,
          same convention as ProductLine.reorderPointDays). Manual entry,
          visibility only — same trust level as Supplier.tier2Suppliers,
          no inventoryRisk.ts math changes in this phase.
        UI: Step 3 of the profile form gained a collapsible "Break out raw
          materials for {product}" section per product line card, directly
          mirroring the Step 2 tier2Suppliers collapsible pattern (add/
          update/remove handlers, live label with running count). Vendor
          dropdowns are populated from the suppliers entered in Step 2;
          secondary vendor excludes whichever is picked as primary.
        UI: InventoryRiskPanel.tsx product cards show a "Raw materials (N)"
          list (material name, resolved vendor name, lead time) when
          present, resolved directly from profile.productLines/suppliers —
          no changes to ProductRisk or inventoryRisk.ts.
        Context: first phase of a 4-phase roadmap (raw material BOM →
          long-term structural risk watchlist → supply chain network graph
          + disruption propagation engine → AI structural risk radar with
          Google Search grounding) planned from a founder's handwritten
          notes; full plan and external research (industry n-tier mapping
          practice, single-point-of-failure formalism, Monte Carlo/VaR-style
          disruption simulation, verified @google/genai SDK grounding
          syntax) captured separately.
        Verified end-to-end via browser automation on a guest/localStorage
          test profile (2 suppliers, 1 product line, 1 raw material with
          both vendors assigned): confirmed save → dashboard display →
          profile-page reload pre-fill round-trip, then fully reverted
          (localStorage restored to pre-test state). npm run build passes
          clean (only pre-existing, unrelated ESLint warnings). One dev-only
          hydration warning observed (Navbar's live clock, server vs client
          time on first paint) — pre-existing, unrelated to this feature,
          confirmed absent from the production build.
v4.2 — Long-term structural risk watchlist, Phase 2 of the roadmap
        (Aug 9, 2026):
        Feature: new /lib/structuralRisk.ts — StructuralRisk type (name,
          riskType: Chokepoint/Single-Source Material/Capacity Concentration,
          affectedCategories, affectedTradeLanes, description, sourceUrl,
          sourceLabel, lastVerified, severity: Watch/Elevated/Critical) and
          a hand-curated STRUCTURAL_RISKS[] array — 4 entries, each
          independently researched and sourced on 2026-08-09 (not
          estimated), same discipline as lib/laborCalendar.ts:
            - Strait of Hormuz (Chokepoint, Elevated) — ~20% of global
              petroleum liquids consumption, ~25% of seaborne oil trade,
              >20% of global LNG trade. Source: U.S. EIA.
            - Taiwan/TSMC advanced-node semiconductor concentration
              (Capacity Concentration, Critical) — TSMC >90% of sub-7nm
              global capacity, no meaningful alternate capacity before
              2028. Source: Simply Wall St.
            - Nitto Boseki (Nittobo) low-loss glass fiber cloth (Single-
              Source Material, Critical) — ~90% share of T-glass used in
              AI server PCB substrates, fully utilized 24/7, no relief
              before mid-2027. Source: Tom's Hardware.
            - DRAM/HBM memory capacity concentration (Capacity
              Concentration, Critical) — Samsung/SK hynix/Micron
              reallocating DRAM/NAND capacity to HBM; SK hynix's 2026
              capacity reported essentially sold out. Source: Tom's
              Hardware.
        Feature: relevantStructuralRisks(profile) — matches on
          affectedTradeLanes overlap with profile.tradeLanes (same shape
          as laborCalendar.ts's contractsWithinWindow()) OR word-token
          overlap between each Supplier.category and an entry's
          affectedCategories keywords (handles free-text category
          variance like "Semiconductors" vs "Semiconductor" or
          "Glass-fiber yarn" vs "Glass fiber" without an exact-string
          requirement).
        Feature: new /components/StructuralRiskCard.tsx — mirrors
          LaborCalendarCard.tsx's structure and sourced-footer convention,
          but groups by severity (Critical/Elevated always expanded,
          Watch collapsed to a compact row) instead of a date-window
          split, since these risks aren't date-driven the way contract
          expirations are. Rendered on the Overview tab directly below
          LaborCalendarCard.
        Architectural note: fully additive — zero changes to the
          DisruptionEvent/GDELT/GDACS/NOAA pipeline, scoreEvents.ts, or
          severity keyword rules. Deliberately structural/evergreen in
          tone (percentages, capacity shares) rather than "breaking crisis"
          framing, since transient events are already the reactive feed's
          job — this card is the long-term counterpart called for in the
          roadmap notes ("Both are good to be aware of, but they are
          REACTIVE!").
        Verified end-to-end via browser automation on a guest/localStorage
          test profile (2 suppliers — "Glass-fiber yarn" and
          "Semiconductors" categories — and tradeLanes including "Middle
          East to Europe"): confirmed all 4 entries render with correct
          severity badges, grouping, and sourced footer links, then fully
          reverted (localStorage restored to pre-test state). npm run
          build passes clean (only pre-existing, unrelated ESLint
          warnings; one TS fix needed — Set iteration required
          Array.from() per the existing TypeScript-target note below).
v4.3 — Supply chain network graph + disruption propagation engine, Phase 3
        of the roadmap, plus its two research-driven additions (Aug 9, 2026):
        Feature: /lib/supplyChainGraph.ts — the multi-tier dependency graph
          engine (buildGraph, traverseDownstream, findNodesByRegionOrCountry,
          describePaths, summarizeDownstreamImpact). This is the payoff of the
          whole roadmap: "what happens in a disruption" is now computed from
          real profile data (tier2Suppliers, primary/backup suppliers, raw
          material vendors) instead of the LLM guessing from a flat region
          substring match. Verified against a fixture script mirroring the
          roadmap notes' own sketch (Nittobo -> SuppB -> ProdA) before being
          wired into any UI or protected route — every traversal, path
          reconstruction, and SPOF check matched expectations exactly on
          first correct run.
        Feature: /components/SupplyChainNetworkGraph.tsx — SVG dependency
          diagram (tier-2 suppliers -> suppliers -> raw materials -> product
          lines -> demand), colored by active regional disruption, click a
          supplier/tier-2 node to highlight its downstream cascade with a
          plain-English impact panel. Rendered on the Scenarios tab above
          ScenarioPlanner.
        Feature (research finding, essentially free once the graph existed):
          Single Point of Failure detection — findSinglePointsOfFailure()
          flags any product line with no backupSupplierId or any raw material
          with a primary but no secondary vendor. Surfaced as a purple badge
          on InventoryRiskPanel.tsx cards and a new KPI bar tile slotted into
          the existing card-4 priority chain (now: inventory critical >
          concentration risk > single points of failure > inventory warning >
          network HHI > data window).
        Feature (research finding): probabilistic "Supply Chain VaR"
          simulation — simulateDisruptionRisk() runs a 1,000-trial Monte
          Carlo using active-region disruptions + structuralRisk.ts severity
          as per-node probability inputs (Critical 45% / Elevated 20% / Watch
          5% / ambient baseline 3%), reporting what fraction of trials touch
          each product line's supply network. Deliberately framed as a
          network-exposure-frequency metric, not a stockout-date forecast —
          the app has no real per-product consumption-rate data to compute
          that honestly (dailyConsumptionRate is a hardcoded 0 elsewhere).
          Surfaced inside SupplyChainNetworkGraph.tsx below the diagram.
        Integration (the actual payoff) — both PROTECTED files, modified with
          the plan's explicit authorization:
          - /app/api/scenario/route.ts: the old flat case-insensitive
            substring match on scenario.affectedRegion is now supplemented
            with a COMPUTED DOWNSTREAM IMPACT prompt section built from
            summarizeDownstreamImpact(), and the CASCADING EFFECTS
            instruction explicitly tells the model to use those traced paths
            as verified fact.
          - /app/api/advisor/route.ts: a MULTI-TIER DEPENDENCY IMPACT prompt
            section is computed from all currently-relevant event regions,
            and a new CRITICAL-priority rule instructs the model to name the
            full chain (e.g. "your tier-2 dependency on X feeds Supplier Y,
            which feeds Product Z") when a path reaches a product line.
          Both verified live with real Gemini output, not just inspected:
          a scenario run against "Japan" produced cascading-effects prose
          that explicitly named the tier-2 supplier ("the downstream impact
          tracing through Nittobo Test, which supplies SuppB Test, indicates
          a deeper fragility..."), and the Advisor tab produced a CRITICAL
          recommendation whose recommended action named the tier-2 supplier
          by name unprompted ("investigate the status of Nittobo Test, your
          tier-2 supplier for glass fiber..."). Both are the exact behavior
          this phase set out to produce.
        Verified end-to-end via browser automation on a guest/localStorage
          test profile (3 suppliers incl. one with a tier-2 sub-supplier, 2
          product lines — one with a raw material + no backup [SPOF], one
          with a backupSupplierId [not SPOF]): confirmed graph renders
          correctly, click-to-highlight isolates the right downstream nodes
          (including the tier-2 -> supplier -> material -> product chain),
          SPOF badge/KPI tile render correctly, Monte Carlo section renders
          plausible numbers, then ran real /api/scenario and /api/advisor
          calls and confirmed the tier-2 citations above, then fully reverted
          (localStorage restored to exact pre-test state, including a backup/
          restore of a pre-existing scm_disruption_history value that
          predated this test session). npm run build passes clean (only
          pre-existing, unrelated ESLint warnings).
v4.4 — AI Structural Risk Radar, Phase 4 (final phase) of the roadmap
        (Aug 9, 2026):
        Feature: /lib/gemini.ts gained enableGoogleSearch?: boolean on
          GeminiCallOptions — the first use of Gemini's live Google Search
          grounding tool anywhere in this app. Verified against the actually-
          installed @google/genai SDK (v1.49.0) type definitions rather than
          trusting docs alone: a general web search surfaced a newer,
          unrelated "Interactions API" with different syntax that does not
          match what's installed here. Real grounding source citations
          (title/uri) are extracted from the API response's
          groundingMetadata.groundingChunks and threaded through the cache —
          additive change, every other caller of callGeminiWithRetry is
          unaffected (enableGoogleSearch defaults to false).
        Feature: new /app/api/structural-risk-radar/route.ts — prompt scoped
          to the profile's actual supplier categories, raw material names
          (from Phase 1's rawMaterials, if present), sector, and trade lanes.
          Explicitly instructed to only report a finding attributable to a
          real source found via search, and that an empty array is a valid,
          expected response — no fabricated findings when search turns up
          nothing specific. 24hr fresh / 7-day stale cache, same tier as
          /api/market-data, keyed by profile.updatedAt + sorted supplier
          category list.
        Feature: StructuralRiskCard.tsx (Phase 2) gained a self-fetching "AI
          Risk Radar" sub-section below the hand-curated list — amber
          "AI-sourced · unverified, refreshed {date}" treatment (same
          provenance-first convention as SanctionsScreeningCard's "verify
          manually" copy), with the real grounding citation links in the
          footer, not model-generated URLs. The component now renders for
          any profile with suppliers even when zero curated entries match,
          since the AI radar is independently profile-scoped and meant to
          broaden coverage beyond the small hand-curated list.
        Verification — this phase carried the most technical risk of the
          four (unverified SDK syntax, a genuinely new capability), so it was
          checked at three levels before being called done: (1) confirmed
          `Tool.googleSearch?: GoogleSearch` exists in the installed SDK's
          own .d.ts files; (2) curl-tested /api/structural-risk-radar
          directly against a "Semiconductors" category profile — returned 4
          real, specific, well-known findings (TSMC/ASML/Samsung concentration,
          real grounding-redirect source URLs), not generic filler; (3) full
          browser verification on a guest/localStorage test profile — the AI
          Risk Radar section rendered ASML EUV lithography monopoly, high-
          purity neon gas (real 2022 Ukraine-linked semiconductor supply
          shock), and gallium export-control history (real 2023 China
          restriction), each with a correct relevanceToProfile line and
          genuine clickable source citations (moodys.com, wikipedia.org,
          asml.com, etc.) in the footer — then fully reverted (localStorage
          restored to exact pre-test state). npm run build passes clean.
        Roadmap complete: all 4 phases planned from the handwritten notes
          (raw material BOM v4.1 -> structural risk watchlist v4.2 -> supply
          chain network graph + SPOF + Monte Carlo VaR v4.3 -> AI structural
          risk radar v4.4) are now live in production.
v4.5 — Fix: NOAA weather alerts were clustering the disruption feed
        (Aug 10, 2026):
        Problem reported by user: the Live Disruption Feed felt dominated
          by weather alerts, crowding out genuine supply chain news (port
          strikes, tariffs, labor disruptions).
        Root cause, confirmed by a live check against api.weather.gov: the
          NOAA fetch (lib/fetchWeatherAlerts.ts, added v4.0) had no record
          cap — unlike GDELT's maxrecords=25/query — and NWS's own
          "severity=Severe,Extreme" query param is a broad event
          classification, not a supply-chain relevance filter. A live check
          returned 34 active alerts under that filter in one sample,
          dominated by Extreme Heat Warning (10), Severe Thunderstorm
          Warning (9), and Red Flag Warning (8, fire-weather conditions) —
          none meaningfully disruptive to freight/logistics, yet every one
          mapped to the same severity tier (WARNING) as a real port strike
          or tariff headline, all under the "Weather" category. GDACS, by
          contrast, stayed small (6-18 events) because it's genuinely a
          disaster-alert-level feed, not the source of the clustering.
        Fix: lib/fetchWeatherAlerts.ts now filters NOAA features through a
          DISRUPTIVE_EVENT_TYPES allowlist — Warning-level event types only
          (Hurricane, Tornado, Flash Flood/Flood, Blizzard, Ice Storm,
          Winter Storm, Storm Surge, Tsunami, Dust Storm, Extreme Wind) —
          explicitly excluding all Watches (conditions merely favorable,
          nothing confirmed) and routine/localized types (Heat Warning, Red
          Flag Warning, Severe Thunderstorm Watch/Warning). Result is also
          capped at 15, mirroring GDELT's own cap pattern, as a safety net
          against a single widespread event (e.g. a hurricane) producing
          dozens of county-level warnings. Severity mapping (NWS
          Extreme->3, Severe->2) and everything else in the pipeline is
          unchanged — this is purely an inclusion filter on lib/fetchWeatherAlerts.ts,
          not a change to the severity scoring rules CLAUDE.md flags as
          frozen (those govern GDELT title-keyword scoring, untouched here).
        Verified at three levels: (1) filtered the live NOAA response against
          the proposed allowlist before writing code — all 33-34 alerts
          active that day were excluded, confirming today's clutter was
          exactly the kind of noise being targeted; (2) after implementing,
          confirmed via the dev server's [Disruptions] log line that NOAA's
          contribution dropped from 34 (pre-fix baseline) to a small, dynamic
          count (13, then 0 minutes later as short-lived alerts expired —
          expected NWS behavior, not a bug); (3) browser-verified the live
          feed: the Weather-category filter now shows genuine GDACS wildfire
          events plus a real NOAA "Flash Flood Warning issued by NWS
          Midland/Odessa TX" — an allowlisted, genuinely disruptive event —
          with none of the earlier heat/thunderstorm/fire-weather noise.
          npm run build passes clean.

v4.6 — Fix: GDELT queries silently failing since day one — syntax,
        timeout, and duplicate build-time fetch bugs (Aug 15, 2026):
        Problem reported by user: the Live Disruption Feed showed almost
          entirely NOAA/GDACS weather events — no Port, Tariff, Labor, or
          Geopolitical events from GDELT ever appeared.
        Root cause 1 (the main one): 2 of the 3 GDELT queries — "port
          strike OR port closure OR freight delay" and "tariff OR
          sanctions OR trade war" — have been syntactically invalid since
          the very first commit that added GDELT (07bf257, before v1.0).
          GDELT rejects any OR'd clause not wrapped in parentheses,
          returning HTTP 200 with a plain-text error body instead of JSON
          ("Queries containing OR'd terms must be surrounded by ()."),
          which the existing `if (!res.ok)` check didn't catch (200 is
          "ok") — `res.json()` then threw on the non-JSON body, silently
          rejecting the query inside Promise.allSettled every single
          time. Fixed by wrapping both queries in parentheses.
        Root cause 2: fetchQuery()'s AbortController timeout (8000ms) was
          too short for GDELT's response time to datacenter/cloud-origin
          requests — verified live at 11-13s for a single request from
          the diagnosing environment, and confirmed via Vercel's own
          build logs: all 3 queries (including the syntactically-simple,
          no-OR query) hit AbortError at exactly 8000ms with zero
          response — not a 429, a true timeout. Bumped to 20000ms.
        Root cause 3: the 3 GDELT queries fired simultaneously via
          Promise.all, reliably tripping GDELT's "one request every 5
          seconds" per-client throttle (reproduced live: 2 of 3
          simultaneous requests came back 429). Replaced with
          fetchGdeltQueriesSequentially() — sequential fetches with a 2s
          gap between each.
        Root cause 4 (surfaced by the new logging added while diagnosing
          root cause 2): fetchDisruptions() runs at build time since both
          consuming pages (/ and /scenarios) are statically prerendered,
          and Next.js invokes each page's data-fetching more than once
          per build (2-4 separate calls observed in Vercel's build log
          per single deploy — likely a "collecting page data" pass plus
          the actual static-generation pass). Each invocation
          independently re-fired all 3 GDELT queries, multiplying
          request volume against the same per-IP throttle within one
          deploy. Fixed with a module-level promise (disruptionsPromise)
          so the actual network fetch runs once per build process
          regardless of how many times the page component is invoked —
          confirmed via the build log going from 2-4 "[Disruptions] ..."
          summary lines per deploy down to exactly 1.
        Also: the diagnostic logging ([GDELT] Query N failed: ...,
          [Disruptions] N total events (GDELT queries ok: X/3, ...)) was
          ungated from NODE_ENV === "development" — it's the only window
          into GDELT failures on Vercel, since dev-only logs never reach
          the build log for a statically-prerendered page, and this is
          how root causes 2 and 4 were actually diagnosed rather than
          guessed at.
        Verified end-to-end against the live production deployment
          (https://scm-disruption-monitor.vercel.app): confirmed via
          Vercel build logs that the fetch now succeeds when GDELT isn't
          actively throttling that specific request, and confirmed via
          the served static HTML that Port (2), Tariff (5), and Labor (1)
          categories are present alongside GDACS/NOAA Weather (18) and
          General (24) — 50 total events, up from 25 (GDACS+NOAA only,
          zero GDELT) before this fix.
        Known limitation, not fully fixable from this side: GDELT's
          free-tier throttle is strict (~1 request/5s per client) and
          responds slowly to datacenter-origin IPs. Because the homepage
          and /scenarios are statically built once per deploy (not
          fetched live per visitor), an individual deploy can still
          occasionally land with fewer or zero GDELT articles if that
          specific build's IP gets rate-limited mid-build — inherent to
          GDELT's free API, not a remaining code bug. The module-level
          memoization (root cause 4 fix) minimizes how often this happens
          by cutting redundant request volume per build, but can't
          eliminate GDELT-side throttling entirely.

v4.7 — Overview tab reorganization + sanctions screening disabled
        (Sep 26, 2026):
        Context: the Overview tab had grown to lead with two reference
          cards (labor calendar, structural risk) before the live map and
          feed — the reactive, day-to-day content most visits are actually
          for. This reorders around that, and takes sanctions screening
          out of the product surface without deleting any of it.
        Change 1 — Overview order. Now: DisruptionUpdatePrompt /
          PerformanceAlertBanner -> InventoryRiskPanel -> WorldMap +
          DisruptionFeed grid -> AIRiskRadarCard -> StructuralRiskCard ->
          LaborCalendarCard. The live map and feed move up above the
          standing-reference cards. The map/feed grid div gained mb-6
          since it's no longer last and every card below it already uses
          mb-6 — verified in-browser that all stacked gaps measure a
          uniform 24px with no doubling.
        Change 2 — AI Risk Radar split into its own card. New
          /components/AIRiskRadarCard.tsx holds what was a sub-section
          inside StructuralRiskCard since v4.4: the
          /api/structural-risk-radar fetch, the radar/isLoading/error/
          hasFetched state, all four render states, the RadarFindingRow
          helper, and the amber "AI-sourced · unverified" footer with real
          groundingMetadata citation links. Behavior is unchanged — this
          is a lift-and-shift into a standard card wrapper. Only the intro
          copy changed, from "the curated list above" to "the curated
          long-term list below", since the curated card now renders under
          it rather than over it.
        Change 3 — StructuralRiskCard render gate restored. With the radar
          gone, the card returns null again when
          relevantStructuralRisks(profile) is empty. It had been rendering
          on zero curated matches purely so the radar sub-section had a
          home (v4.4), which no longer applies. Its description also flips
          "distinct from today's news feed below" to "above", matching the
          new order. Curated list, severity grouping and sourced footer are
          untouched. Net effect: a profile with suppliers but no curated
          match now sees no structural card at all — the AI radar covers
          that profile on its own, so the Overview is never left empty.
        Change 4 — LaborCalendarCard hidden unless imminent. Returns null
          unless a relevant contract expires within 0-180 days. The 0-180
          filtering is done in the component rather than in
          lib/laborCalendar.ts (left untouched): contractsWithinWindow()
          only tests `daysUntil <= windowDays`, so an already-expired
          contract passes it with negative days and would have rendered as
          "expires in -412 days" — the >= 0 filter is what guards that
          edge case. The old "No expirations within 180 days" neutral-list
          branch is deleted as unreachable. Both tracked contracts
          (ILWU/PMA 2028-07-01, ILA/USMX 2030-09-30) sit outside the
          window, so this card is dormant until roughly Jan 2028 — that's
          intended, and a comment in the file says so, since a component
          that never appears otherwise reads as broken.
        Change 5 — Sanctions screening disabled behind a flag. New
          /lib/featureFlags.ts exports ENABLE_SANCTIONS_SCREENING = false;
          DashboardClient renders <SanctionsScreeningCard /> only when it's
          true. Reason: the screening is name-only token matching with no
          alias, address or country cross-check, and it shouldn't read as a
          compliance clearance in the MVP. SanctionsScreeningCard.tsx,
          lib/sanctionsScreening.ts and /api/sanctions-check are all
          deliberately KEPT — flipping the flag restores the feature. Note
          the card is now only compile-checked, not exercised at runtime.
        Explicitly unchanged: the tariff/HS-code path (TariffRateBadge,
          InventoryRiskPanel's badge rendering, and the hsCode field in the
          profile form) stays exactly as it was — it was considered
          alongside sanctions and deliberately left in place, since a duty
          rate from the USITC HTS API is a real published figure, not a
          screening judgment.
        Protected files untouched: no API route, lib/profile.ts,
          lib/scoreEvents.ts or lib/gemini.ts was modified. The radar route
          is referenced only via `import type`, the existing pattern.
        Verified end-to-end via browser automation on a guest/localStorage
          test profile (2 suppliers — "Semiconductors" and "Glass-fiber
          yarn" — with an "Asia-Pacific to US West Coast" trade lane and a
          product line carrying hsCode 8542.31.00): card order read from
          the DOM rather than eyeballed; radar rendered 4 real findings
          (neon gas, EUV lithography, TSMC concentration) with 6 working
          grounding citations; structural card showed curated entries only
          and said "above"; Advisor tab had no sanctions card and no orphan
          gap where it used to sit; tariff badge still resolved live
          ("Free", HTS 8542.31.00). Then swapped both supplier categories
          to non-matching values and confirmed the structural card
          disappears while the radar still renders — the point of the
          split. localStorage was backed up first and restored
          byte-identical afterward (including a pre-existing 61KB
          scm_disruption_history), and stray scm_* keys written to the
          127.0.0.1:3000 origin during testing were cleared too.
        Verification note worth keeping: because LaborCalendarCard now
          renders nothing in every normal case, "the card is absent" is
          true whether it works or is broken — an untestable assertion. It
          was smoke-tested by temporarily widening the window to 3000 days,
          confirming the surviving amber branch rendered "⚠ ILWU/PMA
          contract expires in 644 days" with its sourced footer and no
          negative-days bug, then reverting to 180. Use that trick again if
          this card is ever touched.
        npm run lint and npm run build both pass. The only ESLint warnings
          are the three pre-existing react-hooks/exhaustive-deps ones in
          AnalyticsTab/DisruptionFeed/InventoryRiskPanel; no new warnings.
          The one console error in dev is the known Navbar live-clock
          hydration mismatch (v4.1), absent from production builds.

v4.8 — Fix: weather alerts dominating the feed — GDELT throttling
        survivability + ISR (Sep 26, 2026):
        Problem reported by user: the Live Disruption Feed still looked
          almost entirely weather-related, with no Port/Tariff/Labor/
          Geopolitical events, despite the v4.5 NOAA filter and the v4.6
          GDELT fixes.
        Confirmed at the source, not inferred: the live production payload
          was 23 events — Weather 18, General 5, from weather.gov (15) and
          gdacs.org (8) only. Zero Port, Tariff, Labor, Geopolitical. The
          build log for that deploy read "GDELT queries ok: 0/3".
        Root cause 1 — GDELT throttles far harder than v4.6 assumed, and
          NOT because of our pacing. Probed directly: a single isolated
          request after 20s, 60s and 90s of total silence all returned 429.
          Ruled out User-Agent (curl's default UA got both 429 and 200 at
          different times) and query shape (the bare word "tariff" fails
          identically). The driver is Vercel's SHARED egress IPs — other
          tenants consume the per-IP budget — which is why retries and
          backoff cannot fix it and were deliberately not used.
        Root cause 2 — a second, previously unseen failure mode: GDELT
          answers HTTP 200 with a bare `{}`, no articles key. Not an empty
          result ("tariff" over 24H returns `{}` too). The old code set
          anySuccess = true before `articles ?? []`, so a soft-throttled
          query was reported as "ok" while contributing nothing — the
          diagnostic line actively overstated GDELT's health.
        Root cause 3 (the amplifier) — both consuming pages were statically
          prerendered with no revalidation, so GDELT was queried exactly
          once per deploy inside a few-second window. Whatever that single
          roll of the dice returned was frozen into the served HTML until
          someone deployed again. Across four production deploys the GDELT
          success rate was 2/3, 1/3, 0/3, 0/3 — and the 0/3 one had been
          serving a weather-only feed for 42 days.
        Fix (Phase 1) — survive failures. Soft-throttle detection (a 200
          whose body lacks an articles array now throws). A last-known-good
          cache PER QUERY INDEX, deliberately not one merged blob: the
          failures are not uniform, and a lucky query 0 would otherwise
          mask the loss of queries 1 and 2, which are precisely the ones
          that produce Port/Labor/Tariff/Geopolitical. Write rule: the
          cache is only ever overwritten on a genuine non-empty success, so
          a throttle can never wipe the data protecting us. Inter-query gap
          2s -> 6s to respect GDELT's published limit (not the root cause,
          but no reason to stay self-inflicted). The [Disruptions] log line
          now reports live / cached / failed per query plus cache age,
          replacing the "ok: N/3" count that counted soft throttles as
          successes.
        Fix (Phase 2) — re-roll more than once per deploy. revalidate =
          1800 on / and /scenarios. Critically, disruptionsPromise had to
          become TTL-aware (5min) first: v4.6's permanent module-level memo
          was correct for a build process that exits, but under ISR a warm
          instance would hold the resolved promise forever and never
          refetch, making revalidate a SILENT NO-OP. Anyone touching this
          again should check that interaction first.
        Verified by forcing failures rather than waiting for one: a
          standalone harness stubbed the network and advanced Date.now past
          the memo TTL. Confirmed healthy fetch populates the cache; a
          same-tick call hits the memo with zero network calls; a 429 round
          serves 9 cached events with Port and Tariff intact; a soft-
          throttle `{}` does not wipe the cache; recovery returns to live.
          A second harness reproduced the real production pattern (only
          query 0 succeeds) and confirmed "1 live / 2 cached" with Port and
          Tariff both preserved.
        ISR confirmed via .next/prerender-manifest.json —
          initialRevalidateSeconds = 1800 on / and /scenarios vs False on
          untouched /about. NOTE: the build output table still prints these
          routes as "○ (Static)", so the table alone does NOT tell you
          whether revalidate took effect — check the manifest.
        Known limitation carried forward: a COLD serverless instance during
          a GDELT outage still has an empty cache and renders weather-only.
          Accepted deliberately rather than building a durable Supabase
          cache, because Phase 3 (a non-throttled trade-press RSS source)
          closes that hole better than caching a source we intend to
          demote. Revisit durable storage only if Phase 3 proves
          insufficient.
        Found but NOT fixed (deliberately out of scope, for Phase 3):
          assignCategory() does bare substring matching, so "port" matches
          inside "imported", "important", "export", "transport" and
          "reporter" — e.g. "new tariff announced on imported goods"
          classifies as Port, not Tariff. Harmless today (there are no
          GDELT events to misclassify) but it will skew categories as soon
          as GDELT flows again. Fix alongside Phase 3.

v4.9 — Trade-press RSS as primary source for Port/Tariff/Labor/Geopolitical,
        word-boundary category and severity matching (Sep 26, 2026):
        Problem: the feed carried zero Port/Tariff/Labor/Geopolitical events
          because those categories came only from GDELT, which v4.8
          established is effectively unreachable from Vercel's shared egress
          IPs. Measured on production 2026-09-26: 23 events, Weather 18 /
          General 5, from weather.gov and gdacs.org only.
        Delivered: lib/tradeFeeds.ts — a registry of 6 trade publications
          (supplychaindive.com, freightwaves.com, maritime-executive.com
          [Atom, not RSS], gcaptain.com, splash247.com, joc.com), each
          sourced with a lastVerified date, same discipline as
          laborCalendar.ts/structuralRisk.ts. A two-gate admission filter
          (DISRUPTION_TERMS AND SUPPLY_CHAIN_TERMS — both must match) plus
          HEADLINE_REGION_HINTS (133 entries, incl. demonyms) + inferRegionFromHeadline(),
          since RSS items carry no country field the way GDELT/GDACS do.
          Pure, no I/O — deliberately NOT reusing lib/fetchDisruptions.ts's
          mapCountryToRegion(), since that map is keyed for GDELT's FIPS-style
          country codes, where the same 2-letter code can mean a different
          country (the collision v4.0 documented for GDACS) — not the right
          fit for free-text headline scanning.
        Delivered: lib/fetchTradeNews.ts — fetches all 6 feeds in parallel
          via Promise.allSettled (10s timeout each, so one slow or dead feed
          can't block the others), fast-xml-parser normalises RSS 2.0 <item>
          and Atom <entry> into one shape, per-feed last-good cache using the
          v4.8 write rule (only a genuine non-empty success overwrites it),
          capped at 30 items allocated round-robin across feeds rather than
          concatenate-and-slice — FreightWaves returns 56 items against
          Supply Chain Dive's 10, so naive truncation would let one publisher
          fill the entire allowance.
        Integration: lib/fetchDisruptions.ts — fetchTradeNews() added to the
          existing Promise.all alongside GDELT/GDACS/NOAA; URL dedup is scoped
          to GDELT and the trade-press feeds only — the two sources that
          report real articles with genuine per-article URLs (previously
          GDELT-only, so a story picked up by both GDELT and a trade feed
          would have shown twice). GDACS and NOAA are appended WITHOUT any
          URL dedup: every NOAA alert hardcodes the identical placeholder url
          (https://www.weather.gov/), so an initial version of this same
          integration that keyed dedup on url uniformly across every source
          collapsed a whole day's worth of distinct NOAA alerts down to a
          single surviving entry — a real data-loss bug this branch
          introduced and then caught and fixed during pre-merge review,
          since the [Disruptions] log kept printing NOAA's true pre-dedup
          count regardless and never surfaced the loss. GDACS/NOAA ids are
          already source-prefixed ("gdacs-...", "noaa-...") and stable, so
          they need no url-keyed dedupe at all — do not reintroduce one.
          Word-boundary fixes applied to assignCategory and scoreSeverity
          (see Severity scoring rules above for the exact bugs fixed).
        Testing: scripts/verify.sh plus three harnesses — the repo's FIRST
          test suite; no test framework was installed before this task. 47
          checks, run with `npm run verify`. .eslintrc.json gained "root":
          true (this worktree lives inside the parent checkout, and ESLint
          was ascending out of it into the parent's own .eslintrc config,
          causing a plugin conflict).
        Key decision — word boundary is LEADING-ONLY, not full. A full
          boundary fixes the substring bugs but breaks every inflected form:
          verified that "tariffs", "sanctions", "shipping", "delays",
          "closures", "banned" and "containers" all stop matching their
          keywords under a full-boundary rule — among the most common words
          in real trade headlines. Leading-only fixes all nine demonstrated
          bugs (below) while preserving all seven inflections. Residual,
          accepted cost: prefix false positives like "portal"/"bankruptcy".
          HEADLINE_REGION_HINTS deliberately uses a stricter rule than
          keyword matching instead — not a trailing \b, but a leading \b plus
          a negative lookahead for a word character. A trailing boundary
          requires a word character immediately after the match, which "u.s."
          (ending in a non-word dot) could never satisfy — that gap made the
          "u.s." hint unmatchable altogether, which is why "U.S.-China trade
          war halts cargo" was resolving to Asia Pacific instead of North
          America. The lookahead instead only blocks a hint from being a
          prefix of a longer word — so "us" still doesn't fire inside
          "using" — while letting "u.s." match before punctuation,
          whitespace, or end of string.
        The nine bugs fixed: "port" matched inside
          imported/export/transport/reporter; "ban"/"halt" matched inside
          Albania/urban/abandoned/Lebanon/asphalt. lib/fetchDisruptions.ts's
          scoreSeverity keyword lists and 3/2/1 tiers are CLAUDE.md-frozen and
          are UNCHANGED — only the matching semantics changed, with explicit
          permission granted for that specific edit.
        Key decision — assignCategory is called with the TITLE ONLY for RSS
          items, not title+url as elsewhere. Verified directly: a neutral
          headline classifies General alone, but Port once a
          maritime-executive.com or splash247.com/shipping/ URL is appended
          to the match string — which would have forced all 68 live Maritime
          Executive items into Port regardless of actual content.
        Key decision — two gates, not one. Gate 2 (SUPPLY_CHAIN_TERMS) exists
          because a real live headline, "Iceland's Last Whaling Company
          Shrugs Off Threat Of Permanent Ban," passes gate 1 on "ban" alone
          and would otherwise enter a supply-chain feed at CRITICAL severity.
        The [TradeNews] summary line distinguishes live / empty / cached /
          failed per feed, not just ok/failed — because the original three-bucket
          version (live / cached / failed) conflated healthy-but-quiet feeds with
          unreachable ones (a run reporting "3 live / 0 cached / 3 failed" where only
          gcaptain.com had genuinely failed HTTP 503, the other two fetched and parsed
          fine while admitting no items). A first fix added an `empty` bucket but still
          incremented `cached` when a prior cache existed, so a quiet publisher with
          cached data was mislabelled — just differently. The working rule: FETCH
          OUTCOME decides the bucket first, and the four are mutually exclusive. A
          successful fetch is never `cached`; fetch-OK with zero admitted items is
          `empty` whether or not a cache was served. This is the same class of
          misleading-diagnostic that misdirected the v4.8 GDELT investigation (see
          v4.8 root cause 2 above), and CLAUDE.md tells maintainers to check these
          summary lines first.
        Measured result (2026-09-26 build): 75 total events — TradeNews 9,
          GDACS 9, NOAA 7, GDELT 50. Trade-news categories: Port 6, Tariff 1,
          General 2 — unchanged from the original measurement, all three were
          zero before this task. All 9 admitted article URLs resolve HTTP
          200. (Re-measured during the pre-merge review after fixing findings
          1 and 6 below — the original measurement here read 69 total /
          GDELT 44 before those fixes. NOAA's reported count (7) is the same
          in both measurements — that number is weatherEvents.length, taken
          before any dedup, so it was never wrong — but finding 1 fixed a bug
          where NOAA's events could collapse from 7 down to as few as 1 in
          the actual merged total because every NOAA alert shares the same
          hardcoded placeholder url; that data loss was invisible in this
          summary line, which is exactly why it survived to this review.
          GDELT's count is not meaningfully comparable build to build — it
          swings with GDELT's rate limiting, which finding 6 did not touch;
          finding 6 only changed how the kept count is computed, not what it
          counts.)
        Known limitation: admission is strict by design — 9 of 184 live items
          across all 6 feeds (4.9%). The 30-item cap is NOT the binding
          constraint; filter strictness is. Maritime Executive admitted 0 of
          68 items because its editorial focus (vessel orders, lease
          agreements) is maritime industry news, which gate 2 correctly
          rejects as not supply-chain-disruptive.
        Known limitation: gcaptain.com returned HTTP 503 during verification.
          Not a bug — per-feed isolation via Promise.allSettled meant only
          that one feed was lost; it did usefully demonstrate the failure
          path actually works.
        Known limitation: the Labor category is still empty. "German
          dockworkers weigh strike action amid port congestion" classifies as
          Port because assignCategory checks Port before Labor. This is
          pre-existing precedence, deliberately NOT reordered here — the plan
          scoped this task to the word-boundary fix only, and reordering
          category precedence would reshuffle the already-stored 7-day
          category trend history. Candidate for a later phase.
        Known limitation: a genuine miss — "Greek Cargo RoRo Abandoned After
          Fire Breaks Out Off Mykonos" is a real disruption not admitted,
          because "fire" is not currently a DISRUPTION_TERM. Candidate for
          term-widening.
        Not verified: the in-browser console-error check could not be
          performed — the Chrome extension refused interaction. Recorded
          honestly as unverified rather than implied passing; everything else
          in the verification step was confirmed by other means (live curl
          checks, the 60-check harness, and the production event counts
          above).

v5.0 — First Light redesign + Foreglow rebrand (Oct 6, 2026). Presentation only:
        no data, scoring, caching, prompt, API or storage behaviour changed. Built
        from docs/superpowers/specs/2026-10-06-first-light-redesign.md and the five
        reference mockups beside it, on branch feat/first-light-redesign, one commit
        per phase (tokens → shell → Overview → Advisor → Scenarios → Analytics →
        History → profile/auth/about → PDF → docs).
        Rebrand: product name "Foreglow" (working name) everywhere user-visible, all
          sourced from lib/brand.ts. Repo, npm package, Vercel URL, Supabase tables and
          scm_* localStorage keys intentionally keep their old names.
        Design system: light-only First Light tokens in tailwind.config.ts (paper/ink/
          line/ember/ochre/sea/moss/ai/heat), Newsreader + Public Sans via next/font,
          class recipes in lib/ui.ts, raw hex in COLOR (lib/brand.ts). Geist fonts,
          favicon.ico and the dark-mode toggle were removed; app/icon.svg added. See
          "Design system (First Light)" above for the rules.
        Removed everywhere: emoji/pictographs, animate-ping, non-skeleton pulses,
          hover:scale, coloured side/top accent borders, all-caps section labels.
        Layout changes: underline tab bar with the export button on its right;
          computed brief headline; 12-col map/feed grid; Advisor as main column +
          sidebar; Scenarios as three full-width cards; Analytics bar chart + 7-day
          trend cards merged into one category strip (CategoryChart.tsx deleted);
          History as monthly tables.
        Non-protected lib colour strings swapped to tokens (logic untouched):
          inventoryRisk.ts (bar/urgency colours, per spec), categoryTrends.ts (per
          spec), and — beyond the spec's list, because they returned old palette
          classes — concentrationRisk.ts and supplierHealth.ts.
        Deliberate deviations from the spec / mockups:
          - Chat launcher stays floating (spec 6.6); Export daily brief sits in the
            tab-bar row, not the header; the header company "dropdown" is a link.
          - SupplierHealthScorecard stays in the Advisor sidebar (rows + 2×2 metrics
            + stacked form fit ~390px). Fit at 1280px is NOT browser-verified — if it
            clips, move it to a full-width row under the grid per spec 7.2.
          - New shared components not named in the spec: SiteFooter.tsx (footer on /,
            /scenarios, /about) and MarketRow.tsx (commodity/currency rows).
          - AIInsightPanel got a third optional prop, totalCount, for the no-profile
            headline (the spec's two props don't carry the total).
          - Header clock, tab-bar "Updated" time and brief date are set after mount —
            the pages are prerendered, so render-time clocks always mismatched on
            hydration (this should also retire the v4.1 Navbar hydration warning).
          - SPOF KPI value uses ochre (spec gives no colour for that state).
          - Newsreader gets adjustFontFallback: false — next/font has no metrics
            for it and logged "Failed to find font override values" every compile.
          - Profile page: there was no back-to-dashboard link or "Clear profile"
            button despite the spec describing both. Added the Logo + back link
            (navigation only); did NOT add a clear button (that would be new behaviour).
            Validation stays a single form-level error (ui.errorBox), as before.
          - Scenario result text is formatted client-side (numbered section titles →
            headings, "- "/"* " lines → ember bullets); "Copy analysis" still copies
            the raw text.
          - PDF: the old addDivider rules now render as spacing only (each section title
            carries its own rule, so two lines stacked); footer left-aligned so it no
            longer collides with "Page N of M"; arrows replaced by signed percents
            because jsPDF's built-in fonts can't encode → ▲ ▼ (they printed as
            garbage before).
          - README keeps the line "Formerly SCM Disruption Monitor" as the spec
            requests, so spec grep #5 has exactly that one intended hit.
        Verified: npm run lint (only the 3 pre-existing exhaustive-deps warnings),
          npm run build and npm run verify after every phase; all six section-12
          greps clean (bar the README line above); text-white only on ember; every
          route returns 200 with the right <title>; the PDF was generated in Node
          from fixture data and rendered to PNG (pdftoppm) and inspected — header
          band + logo mark, Times headings, chip colours, footer.
        NOT verified (Chrome extension refused to drive the page again): every
          browser check in spec section 12 — visual comparison with the mockups at
          1440/1280px, no horizontal scroll, KPI/map/feed filters, Why-this-matters,
          tab switching + switchTab links, advisor expand + cost estimate, supplier
          health log/save, a real scenario run, history filters/expand/CSV, PDF
          download in the browser, chat open/send/close + "/", no-profile modal,
          loading/error states, /profile all 5 steps + import dropzone, keyboard
          focus rings, console errors/hydration warnings, OS dark mode still light.
          The LaborCalendarCard is dormant until ~Jan 2028; use the v4.7 trick
          (temporarily widen the window) to see its restyle.
        Shipped: the owner reviewed the app on a local dev server and approved it,
          then main was fast-forwarded to the branch (f41617c) and pushed; Vercel
          production deploy went Ready on Oct 6, 2026. Live smoke test: every route
          200 with the Foreglow titles. That build's log: TradeNews 12 events (5 live
          / 1 empty / 0 failed), GDELT timed out from Vercel (the known v4.8
          limitation, unrelated to this release).

v5.1 — Onboarding + sign-in (Oct 8-18, 2026). Branch feat/onboarding-and-sign-in, one commit per phase.
        Spec: docs/superpowers/specs/2026-10-08-onboarding-and-sign-in.md.
        Shipped Oct 18: PR #1 (17 commits) fast-forwarded to main at 5bfac84; Vercel production deploy Ready.
          Live smoke test: /, /signup, /login, /onboarding, /about, /scenarios, /profile, /auth/error,
          /reset-password all 200 with the right titles; /signup live panel populated; provider buttons hidden
          (flags unset); /auth/callback?next=//evil.com → /auth/error. Production deployed before the email
          setup existed (owner's call, made knowing new users couldn't sign up until it was done).
        Phase 1: auth callback / error / reset-password, authProviders + authRouting, sign-out keys,
          lib/supabase-server.ts moved to getAll/setAll (get/set/remove are deprecated in @supabase/ssr 0.10),
          migration applied to live.
        Phase 2: /signup and /login rebuilt (server pages + AuthPanel + LiveEventsPanel), OnboardingMap heat mode,
          lib/mapGeo.ts, on-ink token. Password sign-up removed from /signup by owner decision.
        Phase 3: data layer (onboarding, countries, ports, textMatch, eventOrder, onboardingInsights,
          useOnboardingExtras, flags); verify harness gained a tsconfig with the "@/" alias.
        Phase 4: /onboarding shell, header + HorizonProgress, draft autosave/resume, choose path, Company step.
          Owner reviewed sign-up + first screens in the browser before Phases 5-10.
        Phase 5: Suppliers (table, combobox, paste) + Now watching; Ports + Port watch.
        Phase 6: Products + MiniNetwork + insight; First light finish + lib/setupChecklist.ts.
        Phase 7: import path (onResult prop, StepImport review).
        Phase 8: sample-company mode + guest carry-over (owner-requested addition).
        Phase 9: entry-port scoring in lib/scoreEvents.ts (+15), explicitly authorized.
        Phase 10: SetupChecklist, inventory as-of dates, /profile additions, docs.
        Deviations from the spec (all deliberate, reasons in commit messages):
          - Extra files: authRouting, mapGeo, textMatch, eventOrder, asOfDates, AuthScreen, StepLayout,
            CountryCombobox, display.tsx, GuestCarryOverPrompt.
          - ImportProfileFlow onResult fires after parsing, not after its own review (StepImport is the review).
          - "Already set up" notice also shows for guests with a profile (else Try it without an account would
            overwrite their local profile); it's decided once at load.
          - Draft autosave starts only once a path is chosen.
          - /profile: added a "Counted on" date (spec check 10 needs one), Save changes on steps 1-4 for existing
            profiles (otherwise every checklist link forces a walk through the pain-points step), unchanged
            products keep their stock date on save, a failed save shows an error instead of a success toast.
          - Product rows require a supplier; "I'll add products later" only shows while no product exists.
          - Order recommendation hidden when the lead time isn't set (it would claim "covers a 0-day lead time").
          - Import review rows below high confidence keep lead time editable.
          - ScenarioPageClient also passes entry ports to the scorer so it agrees with the dashboard.
        Bugs found and fixed during browser testing: "Inc.." in the notice; clipped progress labels; Company
          step primary action below the fold at 1280×800; a visit alone creating a draft; the finish save
          flipping to the "already set up" notice; the checklist dismissing itself before the profile loaded;
          ProfilePromptModal showing for signed-in users with a Supabase profile (pre-existing).
        Verified: npm run lint (3 pre-existing warnings only), build and verify after every phase; ISR 1800 on
          /, /signup, /login, /onboarding via prerender-manifest; First Light greps clean (README line expected).
          Browser (Chrome extension worked this time), with localStorage backed up/restored byte-identical and the
          signed-in session cookie set aside for guest runs and restored: /signup + /login live panel, password
          fallback, choose path, Company validation/combobox/preview, suppliers (keyboard entry, edit, remove,
          paste, resume), ports (tiles, custom, CLEAR), products + insight, First light (real cards), import path
          with a real Gemini call (flagged row, continue disabled until fixed), sample mode from both entry points
          with zero scm_* and zero Supabase writes, exit / set up my company, checklist (0 of 7 → 1 of 7), the
          muted unknown-stock card, /profile?step=3 30 days counted 10 days ago → 20 days left. Console: only the
          Grammarly extension's hydration attribute warning.
        Follow-ups on the same branch (Oct 18, 2026, owner-approved):
          - fix: supplier exposure only when the supplier's country is named (no same-region fallback;
            Japan sanctions / TSMC is now a negative test).
          - fix: whole-number supplier shares that sum to 100 (largest remainder; replaces distributeShareEvenly,
            also used by the /profile import).
          - fix: contain GDELT timeouts (lib/fetchDisruptions.ts, owner-authorized, GDELT fetch only): root cause
            traced in Next 14.2's patch-fetch — background refresh of a stale Data Cache entry ran outside our
            try/catch and rejected the response's waitUntil. Verified with a clean build while GDELT was
            unreachable: 3 caught [GDELT] failures, "GDELT 0 events … 3 failed", 21 events from the other sources,
            ISR 1800 intact on all five ISR pages, 0 GDELT entries in .next/cache/fetch-cache (3 before).
          - fix: keep trade news, GDACS and NOAA out of Next's fetch cache (owner-authorized): shared
            lib/uncachedFetch.ts used by all four sources. Clean build: ISR intact, fetch cache empty, NOAA 2MB
            warning gone, two trade-feed timeouts caught by fetchTradeNews.
        NOT verified: email-code sign-up end to end (needs 3.3/3.4), Google/Microsoft (flags off), a signed-in
          account with NO profile (so the carry-over prompt itself and signed-in onboarding saves to
          profiles.onboarding were not exercised in a browser — agent cannot create accounts), the 1280×800 fit
          by eye (the window would not resize; measured 791px instead), a full keyboard-only pass, narrow widths.

v5.2 — Invite-only access + AI cost limits (Dec 5, 2026). Branch feat/invite-only-access, one commit per item,
        merged as PR #2 (00a9ba2) and deployed via GitHub on Dec 6, 2026. See "Invite-only access (v5.2)" for the design.
        Items: (1) PUBLIC_SIGNUP / GUEST_MODE flags, AUTH.emailCode off; (2) middleware access rules; (3) password-
          first /login with Request a demo; (4) /auth/confirm + /auth/set-password; (5) guest mode off, sample
          company kept for signed-in users (navbar button + "already set up" notice); (6) AI routes 401 without a
          session, per-user + global limits counting real model calls only, calm "resting" UI; (7) /profile save
          sets onboarding.completedAt; (8) reorder banner shows the cards' days of cover (shared daysOfCover —
          it printed the order quantity before); (9) noindex + robots.txt; (10) env-based site URL.
        Environment note: this Mac had no git/Node at the start; Xcode CLT was installed by the owner, Node 22.23.5
          (~/.local/node) and gh 2.106.1 (~/.local/bin) by the agent, and node_modules reinstalled with npm ci (it
          had been installed on Apple Silicon; @next/swc-darwin-x64 was missing). core.fileMode=false set for the
          repo (the copied tree showed 177 mode-only changes).
        Verified: lint (3 pre-existing warnings), verify and build after every item; new harnesses
          verify-access-routing.js, verify-ai-limits.js, verify-inventory-cover.js plus additions to
          verify-auth-routing.js and verify-onboarding.js. `next start`: all 8 AI routes 401 signed out with the log
          line, market-data/tariff-lookup 200, every app page 307 → /login?next=, /signup → /login, bad invite token
          → /auth/error, robots.txt Disallow: /, noindex meta. Browser (Chrome, dev server): signed-out redirect,
          wrong-password copy, Show/Hide, owner's own password sign-in (typed by the owner) landing on next=, the
          dashboard with real data (banner 8/18/0/12 d == cards), sample mode from the navbar and exit, and with
          perUserPerHour temporarily 2: Advisor, chat, event brief and the radar show the calm note, brief and map
          stay, no error boxes, no console errors, scenario/cost-estimate/import-profile 429 with Retry-After.
          That test found the per-route fallback store bug (fixed, see aiGuard globalThis note).
        Preview fixes (Dec 6, same branch, one commit each): sign-out does a full navigation to /login (it left a
          guest-style dashboard); sign-in does a full navigation to safe next or / (the URL stayed /login); days on
          hand everywhere come from lib/inventoryRisk.ts currentDaysOnHand(product, stockContext(profile, dates))
          — cards/banner, advisor/chat/scenario prompts (clients send stockDates incl. the user's local date, since
          the server is UTC), scoreEvents' low-inventory check, simulateDisruptionRisk's currentBufferDays and the
          supplier-health lead-time alert (owner-authorized app/api/** + lib/scoreEvents.ts edit; number only).
          Advisor cache key includes the current days. Only the profile editor, import, onboarding and the sample
          profile read the stored inventoryDaysOnHand. Browser-verified on the owner's account: URL / after sign-in,
          advisor 0 / 7 / 17 d == banner, sign-out → /login. The ai_usage RPC was live (log: store=supabase).
        NOT verified: invite → set-password end to end (/auth/set-password now also does a full navigation to /,
          same fix as sign-in, build-checked only), password reset through /auth/confirm, ScenarioPlanner/CostImpactPanel/ImportProfileFlow notes in the browser (their
          routes were checked by fetch), narrow widths.

v5.3 — AI usage hardening (Dec 6, 2026). PR #3 merged to main (ac477a7); production deploy dpl_5L6z5AMttZ1YCS3GU6JkKAT81skv
        READY. See "AI usage hardening (v5.3)". Commits: service-role reservation, per-user caches, login panel, docs.
        Verified: npm run verify (new verify-server-only, verify-ai-cache-scope, verify-login-headlines; new
          reserveWithFallback section in verify-ai-limits), lint (3 pre-existing warnings), build. Browser (Chrome,
          next start): /login shows 4 tiles (Tornado/Blizzard/Flash Flood warnings with City, ST and a sanctions
          headline), place · time, new closing line, no console errors.
        Migration 20261206 applied after owner approval and checked: 5-arg signature, search_path "", execute
          service_role only (rolled-back live calls: service_role ok, authenticated/anon 42501), advisor warning gone.
        Preview (owner-tested): brief, advisor and radar log store=supabase, ai_usage recorded the calls, login panel
          correct. Production: /login shows the new copy, signed-out /api/advisor 401 with the unauthorized log line.
          A signed-in production call logging store=supabase is being confirmed by the owner separately.

v5.4 — Gemini model setting (Dec 12, 2026). PR #4, branch fix/gemini-model. The new GEMINI_API_KEY's project cannot
        use gemini-2.5-flash (404), so all AI failed in production. One GEMINI_MODEL setting (default
        gemini-3.5-flash-lite), model-aware thinking config, customer-safe errors with server-side reasons, shared
        lib/aiParse.ts, two-step radar. See "Gemini model setting (v5.4)".
        Verified: real requests from a dev machine (400 with thinkingBudget 0, 200 with thinkingLevel MINIMAL for plain,
          grounded and streaming calls; the radar's two steps chained gave 8 citations then 4 findings), npm run
          verify (new verify-ai-parse.js on captured 3.5 Flash-Lite responses), lint (3 pre-existing warnings), build.
          Owner tested the Preview (brief, Advisor, chat, scenario, Why this matters).
        NOT verified: radar findings on a deployment (Preview logged no grounding sources), cost estimate and import
          on a deployment.

## Known issues / next session notes
- v5.2 (merged): the OWNER STEPS still open — do the OWNER STEPS in "Invite-only access (v5.2)" (migration,
  disable public sign-ups in Supabase, email templates + Site URL, env vars). The invite → set-password flow has
  NOT been run end to end (needs the template + a real invite).
- v5.3 RESOLVED (live): Gemini cache keys are per user (userCacheKey). Old note: Gemini cache keys in lib/gemini.ts callers were not per user. Advisor/
  analyze/radar key on profile.updatedAt (practically unique), but cost-estimate keys on supplier.id + event url
  and import-profile on fileName + first 50 chars, so two accounts with colliding supplier ids or identical files
  could be served each other's cached result. Now that every caller is a known user, adding the user id to those
  keys is a small follow-up (protected file; needs authorization).
- v5.3 RESOLVED (live, migration applied Dec 7 UTC): service-role only. Old note: the ai_usage_reserve() SQL function is callable by any signed-in user directly (only an anon key exists),
  so a user could pass their own limits; the hard ceilings in the function cap the damage (500/day per user).
  Adding SUPABASE_SERVICE_ROLE_KEY and revoking authenticated execute would close it.
- v5.4 FOLLOW-UP, cause found (Dec 12, 2026; fix on branch fix/radar-grounding): the radar's empty Preview was NOT a
  key, billing or Vercel issue (Vercel key ends in the same 4 characters as .env.local). The step-1 prompt asked for a raw
  JSON array, and gemini-3.5-flash-lite then usually skipped Google Search and answered from memory: grounded in 4 of
  15 local runs across 5 sample profiles (the earlier "4 of 4" used profiles that happened to search). A research-notes
  prompt ("Search before answering", no JSON) grounded 30 of 30, and the full chain gave 3-9 sources and 3-4 findings
  for all 5 profiles. Grounded calls now log "[Gemini] grounding model=… queries=N chunks=N sources=N metadata=yes|no
  finish=… textLen=N" (counts only). If grounding is unavailable, the card correctly stays empty rather than showing
  unsourced findings — do not remove that guard.
- v5.5 Structural risk section: owner tested the Preview on Northgate (Dec 12, 2026): 3 items, each tied to the correct
  supplier and product, Nittobo hidden; log "supplier check: curated kept=0 hidden=1, ai kept=3 dropped=0". Owner approved
  the DashboardClient.tsx edit and curated items depending on the AI call. FOLLOW-UPS (not done):
  (1) Severity inflation: all 3 Northgate items came back Critical. Tighten the rule in buildStructuringPrompt (and
      enforce it in code in buildStructuralRiskItems, since the model inflates): Critical only when the affected
      supplier's share is >= 25% AND a product depending on it is at or below its reorder point (use currentDaysOnHand,
      not the stored inventoryDaysOnHand); otherwise Elevated or Watch.
  (2) Wording: items said "sole supplier" when the profile only records a primary supplier (primarySupplierId; a
      backupSupplierId may exist). The prompt should say "primary supplier" and forbid "sole"/"only" unless no backup
      exists.
  (3) The curated Taiwan/TSMC item never becomes a candidate for a "Microcontrollers" supplier: the keyword filter
      (relevantStructuralRisks, word-token overlap) misses it. Add related terms (microcontrollers, MCUs, ICs) to its
      affectedCategories. Note the item is about sub-7nm logic and most MCUs are mature-node, so the structuring call's
      judgment then decides whether it applies; check on Northgate that it is not shown by keyword alone.
- NEXT SESSION FIRST: owner re-tests email-code sign-up on production with a never-used email (ideally through
  onboarding to First light). Then verify in Supabase: new auth.users row, last_sign_in_at set, profiles row with
  onboarding.completedAt. That also covers the never-browser-tested signed-in onboarding save. Then push this
  CLAUDE.md update (committed locally on main, deliberately not pushed — a push to main deploys production).
- v5.2 RESOLVED (Dec 6): AI routes now use currentDaysOnHand, so their numbers match the Inventory panel.
- v5.1 RESOLVED (Oct 18): region-wide supplier matching removed (country-only now); even splits are whole numbers.
- v5.1 trade-off of country-only matching: a regional event that never names the country (e.g. "typhoon
  hits South China Sea ports") no longer lights up a Taiwan or China supplier in onboarding panels. Accepted
  by the owner as the honest choice. The dashboard scorer (lib/scoreEvents.ts) still weights region share
  independently — this rule governs the onboarding panels (Now watching, MiniNetwork, found-while-you-typed)
  and the first-light cards only.
- v5.1: Gemini import misread a lead time (25 → 21) in testing; mitigated by editable lead time on less-sure rows.
- v5.1 RESOLVED (Oct 18): the "failed to pipe response" error (v5.0 note below). All four external sources
  (GDELT, trade news, GDACS, NOAA) now fetch through lib/uncachedFetch.ts, so none of them enters Next's Data
  Cache and a timeout can no longer escape from a background refresh. NOAA's "items over 2MB can not be cached"
  build warning disappeared with it. Owner-authorized edits to fetchDisruptions/fetchTradeNews/
  fetchGlobalDisasters/fetchWeatherAlerts — the fetch call only.
- v5.1: the brief headline can read "4 events touch X today. 9 are critical." (critical count is global, not
  relevant-only) — pre-existing v5.0 wording, not changed.
- v5.0 browser checks: the Chrome extension again refused to drive the page
  (navigation reported success, tab stayed blank), so the agent could not run
  the spec's section-12 browser checklist itself. The owner reviewed the app
  locally and approved it before deploy, but the individual checklist items
  were not reported item by item — if something looks off, start from the
  list in the v5.0 history entry.
- v5.0: one transient "fetch failed / other side closed" + "failed to pipe
  response" on the first cold dev render of / (179s, then 500). A second pass
  of every route was clean (200s, no new errors). The error never named a
  font, so it was attributed to an upstream data fetch, but the root cause
  was not proven. Watch for it on the Vercel preview.
- v4.9 KNOWN ISSUE, live in production: keyword matching uses a LEADING word
  boundary, so "bankruptcy" matches `\bban` and "portal" matches `\bport`.
  Confirmed live: "Spiking US diesel prices increase surcharges, truck
  bankruptcy risk" is in the feed at severity 3 CRITICAL, and it also cleared
  gate 1 of the admission filter for the same reason. This is the accepted
  residual of the v4.9 matching decision — a FULL boundary would fix it but
  breaks every inflection ("tariffs", "sanctions", "shipping", "delays",
  "closures", "banned", "containers"), which is far worse. Verified fix
  available and not yet applied: `\b(kw)(s|es|ed|ing|ned)?\b` keeps all seven
  inflections AND rejects bankruptcy/portal. Do this as its own focused change
  with measurement — the matching rule has already produced one Critical and
  one ambiguity that cost two fix rounds.
- v4.9 NOT VERIFIED: the in-browser console-error check was never performed.
  The Chrome extension refused interaction across two tabs and four attempts.
  Every other verification step had a non-browser substitute; this one does
  not. Treat the app's client-side console as unchecked since v4.9.
- v4.9 deferred backlog (none are blocking, all recorded so they are not lost):
  - Labor category is still empty. "German dockworkers weigh strike action amid
    port congestion" classifies as Port because assignCategory checks Port
    before Labor. Pre-existing precedence; reordering would also reshuffle the
    stored 7-day category trend history.
  - Genuine admission misses: "Greek Cargo RoRo Abandoned After Fire Breaks Out"
    is a real disruption rejected because "fire" is not a DISRUPTION_TERM.
    Admission runs ~5% of live items, so the 30-item cap is not the binding
    constraint — filter strictness is.
  - DISRUPTION_TERMS mixes roots and inflections inconsistently with the
    leading-boundary rule: "tariffs"/"delays"/"halts" are dead weight, while
    "sanctions"/"disruption" appear ONLY as inflected forms so "sanctioned" and
    "disrupting" never match.
  - CachedFeed.fetchedAt in lib/fetchTradeNews.ts is written and never read, so
    a cache-served trade feed reports no staleness age (unlike GDELT's).
  - Atom <link> is taken as link[0] with no rel filter. Works today because
    maritime-executive emits rel="alternate" first; a feed ordering
    rel="replies" first would silently yield the wrong URL.
  - No dedup inside fetchTradeNews across feeds, so two publishers syndicating
    the same URL each consume a slot of the 30 before one is dropped downstream.
  - The regex-escape helper exists in three hand-written copies
    (fetchDisruptions.ts, and twice in tradeFeeds.ts). The leading-vs-full
    boundary distinction is this feature's subtlest invariant and it lives in
    three places.
  - GDACS/NOAA now bypass URL dedup entirely (required — every NOAA alert
    hardcodes the same placeholder url). A GDACS event with a genuinely
    populated url could therefore duplicate against a trade-news article
    sharing it. Accepted: GDACS urls are usually empty.
- Supabase env vars ARE set in Vercel (NEXT_PUBLIC_SUPABASE_URL and
  NEXT_PUBLIC_SUPABASE_ANON_KEY, both Preview + Production) — verified
  2026-09-26 via `vercel env ls`. This line previously said they still
  needed adding, which was stale.
- Logged-in Supabase path for supplier health / lead time / disruption
  history / performance alerts (v3.7) and headquarters_country (v3.8) has
  not been manually verified in production — guest/localStorage path was
  verified via browser automation, but sign-in flows are outside what the
  agent can drive. Spot-check after deploy.
- v4.0's 8 features (Feature 1–8) were verified via browser automation using a
  guest/localStorage test profile — the logged-in Supabase path for the new
  optional Supplier/ProductLine fields (tier2Suppliers, backupSupplierId,
  hsCode) has not been separately spot-checked in production. These fields
  live inside the existing JSONB profile column so no new migration is
  needed, but worth a production sanity check after deploy.
- v4.1's rawMaterials field follows the same pattern (lives inside the
  existing JSONB profile column, no migration needed) and was only verified
  via guest/localStorage browser automation, same caveat as above.
- v4.2's structuralRisk.ts content is hand-curated and dated 2026-08-09 —
  same as labor calendar entries, this needs periodic manual re-verification
  against its sources rather than being treated as permanently accurate
  (capacity/share figures shift, e.g. Nittobo/TSMC capacity expansion
  timelines).
- v4.3's Monte Carlo "Supply Chain VaR" simulation (simulateDisruptionRisk in
  lib/supplyChainGraph.ts) uses fixed probability weights (active disruption
  40%, structural severity 45/20/5%, ambient baseline 3%) chosen as
  reasonable defaults, not calibrated against any real historical disruption-
  frequency data — treat the reported percentages as directional (which
  product lines are more exposed than others), not as precise forecasts.
- v4.4's AI Risk Radar findings (structural-risk-radar route) are LLM output
  over live search results — genuinely well-sourced in every test run so
  far (real citations, specific/current facts), but unlike v4.2's curated
  STRUCTURAL_RISKS[], nobody has manually verified each finding against its
  source. This is by design (the "AI-sourced · unverified" framing is meant
  to be read that way) but worth remembering if a finding ever looks off —
  it hasn't been through the same human-verification pass as the curated
  list.
- GDELT throttling is a permanent external constraint, not a bug to keep
  chasing. v4.6 fixed real code bugs (unparenthesized OR queries, a
  too-short timeout, duplicate build-time fetches); v4.8 established that
  what remains is driven by Vercel's SHARED egress IPs and cannot be fixed
  from this side — a single isolated request after 90s of silence still
  returns 429, so retries/backoff are not the answer. v4.8 makes failures
  survivable (per-query last-good cache + 30min ISR) rather than trying to
  prevent them. If the feed looks weather-heavy again, check the
  "[Disruptions] ... GDELT N events from X live / Y cached / Z failed"
  line in the Vercel build or function logs FIRST. All-cached or
  all-failed with an empty cache means a cold instance during an outage —
  expected, and what Phase 3 (trade-press RSS) is meant to solve.
- 4-phase roadmap (planned from handwritten notes) is now fully shipped —
  no roadmap items remain. Next priorities are the pre-existing backlog:
  [ ] Watchlist with notification badges
  [ ] Custom domain setup
  [ ] Mobile responsiveness (deferred — desktop only for now)

## Backlog
- [x] Switched to Gemini 2.5 Flash (free)
- [x] Premium UI redesign with visual hierarchy (Apr 14, 2026)
- [x] Category bar chart (Apr 14, 2026)
- [x] Map choropleth coloring fixed (Apr 14, 2026)
- [x] Category filter tabs fixed (Apr 14, 2026)
- [x] Cross-filtering map ↔ feed (Apr 14, 2026)
- [x] Connected GitHub to Vercel auto-deploy (Apr 14, 2026)
- [x] Staggered card entrance animations (Apr 15, 2026)
- [x] Clickable KPI filters (Critical + Most Affected Region) (Apr 15, 2026)
- [x] Live search bar with clear button and result count (Apr 15, 2026)
- [x] Refresh button with spinner (Apr 15, 2026)
- [x] Improved card hover states with border expansion (Apr 15, 2026)
- [x] Live real-time clock in Navbar (Apr 15, 2026)
- [x] Micro-animations on pills, map fill, KPI cards (Apr 15, 2026)
- [x] Company profile system — 5-step form, localStorage, profile-aware components (Apr 24, 2026)
- [x] Profile-aware map + relevance scoring engine (Apr 24, 2026)
- [x] AI Advisor panel — proactive Gemini recommendations (Apr 24, 2026)
- [x] AI Chat Panel — floating streaming chat with full feed context (Apr 24, 2026)
- [x] Personalized AI summary in AIInsightPanel (Apr 24, 2026)
- [x] Scenario Planner — streaming what-if analysis with inventory risk (Apr 24, 2026)
- [x] Tabbed layout consolidation — 4-tab intelligence hub (Apr 25, 2026)
- [x] External data feeds — Yahoo Finance commodity prices + freight rates (Apr 25, 2026)
- [x] Per-event "Why This Matters" AI brief on card click (Apr 26, 2026)
- [x] Export / PDF daily brief generator (Apr 26, 2026)
- [x] Inventory Risk Calculator with reorder alerts (Apr 28, 2026)
- [x] Supplier Health Scorecard with performance logging and AI integration (Apr 28, 2026)
- [x] Cost Impact Estimator with financial framing for recommendations (Apr 28, 2026)
- [x] Supplier Concentration Risk Score (HHI) with visual breakdown (Apr 28, 2026)
- [x] Disruption History Log with 90-day timeline and CSV export (Apr 28, 2026)
- [x] Gemini rate limit fix — retry, dedup, stale cache, status indicator (Apr 30, 2026)
- [x] Supplier-to-product mapping fix (May 8, 2026)
- [x] History badge count fix (May 8, 2026)
- [x] On-time delivery threshold alerts (May 8, 2026)
- [x] Lead time drift tracking (May 8, 2026)
- [x] Disruption-triggered supplier update prompts (May 8, 2026)
- [x] Supabase auth + database migration (May 8, 2026)
- [x] Session 4: File import with AI interpretation (May 9, 2026)
- [x] Profile isolation fix — sign out clears localStorage (May 9, 2026)
- [x] Multi-sheet Excel import (May 9, 2026)
- [x] Primary supplier auto-assignment from imported file (May 9, 2026)
- [x] Order quantity recommendation engine (May 9, 2026)
- [x] 7-day trend sparklines per disruption category (May 9, 2026)
- [x] Remove pulse animation from text-bearing severity badges (May 10, 2026)
- [x] Google News fallback links for broken article URLs (May 10, 2026)
- [x] Supabase Phase B: migrate supplier health, lead time history,
      disruption history, performance alerts to database tables (Jul 12, 2026)
- [x] Headquarters country field on profile, wired into AI advisor/analyze prompts (Jul 12, 2026)
- [x] Import AI: dollar-value inventory recognition, dimension classification, honest
      unmappedData reporting for messy real-world files (Jul 12, 2026)
- [x] Backup/alternate supplier designation (Jul 13, 2026)
- [x] Sanctions/OFAC screening with legally careful match copy (Jul 13, 2026)
- [x] Currency/FX exposure tracking (Jul 13, 2026)
- [x] Global disaster layer — GDACS (global) + NOAA (US supplement) (Jul 13, 2026)
- [x] Freight rate honesty fix — labeled reference, not live (Jul 13, 2026)
- [x] Labor/union contract expiration calendar (Jul 13, 2026)
- [x] HS code / tariff duty rate lookup via USITC HTS API (Jul 13, 2026)
- [x] Multi-tier sub-supplier visibility on WorldMap (Jul 13, 2026)
- [x] Raw material BOM breakout per product line — visibility only (Aug 9, 2026)
- [x] Long-term structural risk watchlist (chokepoints, single-source materials) (Aug 9, 2026)
- [x] Supply chain network graph + disruption propagation engine, wired into
      Scenario Planner and AI Advisor (+ SPOF detection, probabilistic
      "Supply Chain VaR" simulation) (Aug 9, 2026)
- [x] AI structural risk radar (Gemini + Google Search grounding) (Aug 9, 2026)
- [x] Fix: NOAA weather alerts filtered to genuinely disruptive event types,
      no longer clustering the feed (Aug 10, 2026)
- [x] Fix: GDELT queries silently failing since inception — missing
      parens on OR clauses, too-short timeout for datacenter-origin
      requests, and redundant duplicate build-time fetches (Aug 15, 2026)
- [x] Overview tab reorganization + sanctions screening disabled (Sep 2026)
- [x] Fix: GDELT throttling survivability — per-query last-good cache,
      soft-throttle detection, ISR revalidation (Sep 2026)
- [x] Trade-press RSS as primary source for Port/Tariff/Labor/Geopolitical,
      word-boundary category and severity matching (Sep 2026)
- [x] First Light redesign + Foreglow rebrand (v5.0, Oct 2026)
- [ ] Watchlist with notification badges
- [ ] Custom domain setup
- [ ] Mobile responsiveness (deferred — desktop only for now)
- [x] Onboarding + sign-in: /onboarding flow, Google/Microsoft/email-code sign-in, sample company,
      setup checklist, inventory as-of dates, entry-port scoring (v5.1, branch — not yet merged)
- [x] Inventory numbers agree between panels and AI routes (currentDaysOnHand, v5.2, Dec 6, 2026)
- [ ] Morning email sending (then flip ENABLE_EMAIL_BRIEF) (v5.1 follow-up)
- [ ] Team accounts and invites (then flip ENABLE_TEAMS) (v5.1 follow-up)
- [ ] Supabase custom auth domain so Google's consent screen shows the Foreglow domain (v5.1 follow-up)
- [x] AI routes reading inventoryAsOf (v5.2, Dec 6, 2026)
- [ ] Onboarding analytics (step completion / drop-off) once a privacy-friendly tool is chosen (v5.1 follow-up)
- [ ] Monthly "update your stock levels" reminder email (v5.1 follow-up)
- [ ] Header "Ask the analyst" button (mockup) instead of the floating launcher — needs a
      small event bridge between Navbar and AIChatPanel.
- [ ] "Export daily brief" in the header (mockup) instead of the tab-bar row.
- [ ] Company switcher dropdown in the header (only one profile exists today, so it's a link).
- [ ] Dark theme built from the same tokens.
- [ ] Mobile-specific layouts.
- [ ] Marketing site (landing page, pricing) on the same design system.
- [ ] Name clearance: USPTO search and domain for "Foreglow" (lib/brand.ts makes a rename cheap).
