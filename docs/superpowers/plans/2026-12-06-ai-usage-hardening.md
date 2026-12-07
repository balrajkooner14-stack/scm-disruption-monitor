# AI usage hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Only the server can record AI usage, no user can ever get another user's cached AI answer, and the login "Right now" panel shows only English, supply-chain headlines with place and time.

**Architecture:** `ai_usage_reserve` becomes a 5-arg function only `service_role` can execute; `lib/aiGuard.ts` keeps reading the user from the session client, then reserves through a new server-only admin client, falling back to the in-memory store when the key or the new function is missing. Every Gemini cache key in `app/api/**` is wrapped in `userCacheKey(userId, key)` (this also scopes the in-flight dedup map, which shares the key). Headline selection for the login panel moves into a pure `lib/loginHeadlines.ts`.

**Tech Stack:** Next.js 14 App Router, @supabase/supabase-js 2 / @supabase/ssr, Postgres (Supabase), the repo's `npm run verify` harnesses (tsc → `.verify/` + node scripts).

**Spec:** the owner's request of Dec 6, 2026 (items 1-4), quoted in the conversation; no separate spec file.

## Global Constraints

- Branch `fix/ai-usage-hardening` off `origin/main` (00a9ba2).
- Authorized edits this batch only: `lib/aiGuard.ts`, `lib/aiLimits.ts`, `app/api/**` AI routes, `components/auth/LiveEventsPanel.tsx`, `CLAUDE.md`. New files: `supabase/migrations/20261206_ai_usage_service_role.sql`, `lib/supabase-admin.ts`, `lib/aiCacheKeys.ts`, `lib/loginHeadlines.ts`, `scripts/verify-*.js`. `lib/gemini.ts` is NOT edited.
- New function: `ai_usage_reserve(p_user_id uuid, p_route text, p_per_hour int, p_per_day int, p_global_per_day int)`, SECURITY DEFINER, fixed search_path, advisory lock, ceilings 120/hr, 500/day, 10000 global. Old 4-arg version dropped. Execute revoked from public, anon, authenticated; granted to service_role only.
- Migration is written and shown, NOT applied until the owner says so; then applied via Supabase MCP and verified (signature, grants, get_advisors).
- `lib/supabase-admin.ts`: `import "server-only"`, `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`, no session persistence.
- Keep the memory fallback and its log line `[AI] usage store=memory (per instance) — ...`.
- Login panel copy: "Which of these touch your suppliers? Foreglow tells you." (brand name from `BRAND.name`). At most 4 items; no source names or links; headline, place, time only.
- Never commit `.env*` or print a key. No direct Vercel deploys. Push and open a PR; don't merge.
- First Light rules (CLAUDE.md "Design system"): tokens only, no emoji, min 12px text.

## Review Focus

1. Deploy before the migration (or before `SUPABASE_SERVICE_ROLE_KEY` is set in Vercel): every AI route must still answer, counting in memory — tested in Task 1 (`rpc` missing / function-not-found → memory).
2. Two accounts whose profiles share a supplier id and event URL (cost-estimate's old key) or upload the same file name (import-profile) — each must get their own answer — tested in Task 2.
3. Concurrent identical requests from two different users must not join each other's in-flight call — tested in Task 2.
4. A GDELT headline in English with a site suffix ("... | Peak Oil News and Message Boards", "... - Reuters") must show without the suffix — tested in Task 3.
5. Mostly non-Latin or accented non-English headlines that happen to contain an English loanword must be dropped — tested in Task 3 with real titles from the Dec 6 production feed.

---

### Task 1: Service-role reservation

**Files:**
- Create: `supabase/migrations/20261206_ai_usage_service_role.sql`
- Create: `lib/supabase-admin.ts`
- Modify: `lib/aiLimits.ts` (add `parseReserveRpc`, `reserveWithFallback`)
- Modify: `lib/aiGuard.ts` (use the admin client + `reserveWithFallback`)
- Modify: `package.json` (add `server-only`)
- Test: `scripts/verify-ai-limits.js` (new section), `scripts/verify-server-only.js` (new)

**Interfaces:**
- Produces (`lib/aiLimits.ts`):
  - `parseReserveRpc(data: unknown): ReserveResult | null` (moved from aiGuard's `parseRpc`)
  - `type ReserveRpc = (fn: "ai_usage_reserve", args: { p_user_id: string; p_route: string; p_per_hour: number; p_per_day: number; p_global_per_day: number }) => PromiseLike<{ data: unknown; error: { message: string } | null }>`
  - `reserveWithFallback(opts: { rpc: ReserveRpc | null; userId: string; route: string; limits: AiLimits; memory: { reserve(userId: string, limits: AiLimits): ReserveResult }; onFallback(reason: string): void }): Promise<{ result: ReserveResult; store: "supabase" | "memory" }>` — `rpc === null` → memory with reason "SUPABASE_SERVICE_ROLE_KEY not set"; RPC error or unparseable result → memory with the error message.
- Produces (`lib/supabase-admin.ts`): `createAdminClient(): SupabaseClient | null` — null when either env var is missing.

- [ ] **Step 1: Write the failing tests** in `scripts/verify-ai-limits.js`, section `-- reserveWithFallback --`:
  - rpc records its args; result `{ok:true}` → `store: "supabase"`, args deep-equal `{ p_user_id: "user-a", p_route: "advisor", p_per_hour: 60, p_per_day: 300, p_global_per_day: 1500 }`.
  - rpc returns `{ ok:false, scope:"hour", retry_after: 90 }` → `{ ok:false, scope:"hour", retryAfterSeconds: 90 }`, store supabase.
  - rpc returns `error: { message: "Could not find the function public.ai_usage_reserve(p_global_per_day, p_per_day, p_per_hour, p_route, p_user_id)" }` → store memory, onFallback called once with that message, memory store count 1.
  - `rpc: null` → store memory, reason contains "SUPABASE_SERVICE_ROLE_KEY".
  - rpc returns `{ ok:false, scope:"auth" }` → memory (unparseable).
  - `scripts/verify-server-only.js`: every file under `app/`, `components/`, `hooks/`, `lib/`, `middleware.ts` that imports `supabase-admin` is in the allowlist `["lib/aiGuard.ts"]`, none has `"use client"`, and `lib/supabase-admin.ts` starts with `import "server-only"` and contains `persistSession: false`.
- [ ] **Step 2: Run `npm run verify`** — expect FAIL (`reserveWithFallback is not a function`; supabase-admin.ts missing).
- [ ] **Step 3: Implement.** `npm i server-only`. `lib/supabase-admin.ts` uses `createClient` from `@supabase/supabase-js` with `auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }`. `lib/aiGuard.ts`: user from `createServerSupabaseClient().auth.getUser()` as now (401 unchanged); `reserve` calls `reserveWithFallback({ rpc: admin ? (fn, args) => admin.rpc(fn, args) : null, ... })` and keeps the once-per-instance `fallback.warned` log line. Write the migration (full SQL below the task list is shown to the owner before anything is applied): drop the 4-arg function, create the 5-arg one with `set search_path = ''` and fully qualified `public.ai_usage`, `p_user_id` in place of `auth.uid()`, same lock/ceilings/housekeeping, then revoke/grant.
- [ ] **Step 4: Run `npm run verify`** — expect all pass.
- [ ] **Step 5: Commit** `fix: reserve AI usage through a service-role-only function`.

### Task 2: Per-user AI caches

**Files:**
- Create: `lib/aiCacheKeys.ts`
- Modify: `app/api/{analyze,advisor,event-brief,cost-estimate,import-profile,structural-risk-radar}/route.ts` (cache key only)
- Modify: `scripts/tsconfig.verify.json` (add `lib/aiCacheKeys.ts`, `lib/loginHeadlines.ts`)
- Test: `scripts/verify-ai-cache-scope.js`

**Interfaces:**
- Produces: `userCacheKey(userId: string, key: string): string` → `` `u:${userId}:${key}` ``; `contentHash(text: string): string` → first 16 hex chars of sha256 (node `crypto`).

Audit result (goes in the PR and CLAUDE.md):

| Cache | Stores | Decision |
| --- | --- | --- |
| `lib/gemini.ts` persistentCache + inFlightRequests (key from caller) | Gemini text per route | Per user: every caller's key wrapped in `userCacheKey` |
| analyze `analyze-${company}-${updatedAt}` / `analyze-generic` | daily summary | Per user (generic too: built from client-sent headlines, so a shared entry could be poisoned) |
| advisor, structural-risk-radar, event-brief | profile-based answers | Per user |
| cost-estimate `cost-${supplier.id}-${url.slice(0,30)}` | estimate | Per user; full-URL hash replaces the 30-char slice (same-user collision: many feed URLs share 30 chars) |
| import-profile `import-${fileName}-${data.slice(0,50)}` | parsed file | Per user; hash of the full data replaces the 50-char slice |
| chat, scenario | none (streaming) | n/a |
| market-data `cache`, tariff-lookup `cache`, sanctions-check `cache` | Yahoo / USITC / OFAC public data | Shared (public) |
| `lib/fetchDisruptions.ts` lastGoodByQuery, `lib/fetchTradeNews.ts` lastGoodByFeed | public news | Shared (public) |
| `lib/textMatch.ts` regex cache, `lib/countries.ts` BY_NAME | static | Shared |
| `lib/aiGuard.ts` `__foreglowAiUsage` | usage counts keyed by user id | Already per user |

- [ ] **Step 1: Write the failing test** `scripts/verify-ai-cache-scope.js`: stub the model caller to answer from the prompt; users A and B with different profiles call `callGeminiWithRetry` with `userCacheKey(id, "cost-s1-<hash of same url>")` and prompts carrying their profile → A gets "A's answer", B gets "B's answer", 2 model calls; A again → cache hit "A's answer"; A and B concurrently with the same base key → 2 model calls, each gets their own. Also: `contentHash` is 16 hex chars and differs for two strings sharing a 50-char prefix. Static check: every `callGeminiWithRetry(` call in `app/api/**/route.ts` has a `cacheKey` built with `userCacheKey(gate.userId,` (regex over the source).
- [ ] **Step 2: Run `npm run verify`** — expect FAIL (module missing; static check lists 6 routes).
- [ ] **Step 3: Implement** `lib/aiCacheKeys.ts` and wrap each route's key; cost-estimate uses `contentHash(event.url ?? "")`, import-profile `contentHash(extractedData)`.
- [ ] **Step 4: Run `npm run verify`** — expect pass.
- [ ] **Step 5: Commit** `fix: scope AI caches to the signed-in user`.

### Task 3: Login "Right now" panel

**Files:**
- Create: `lib/loginHeadlines.ts`
- Modify: `components/auth/LiveEventsPanel.tsx`
- Test: `scripts/verify-login-headlines.js`

**Interfaces:**
- Produces: `interface LoginHeadline { id: string; headline: string; place: string | null; date: string }`; `selectLoginHeadlines(events: DisruptionEvent[], max = 4): LoginHeadline[]`; `relativeTime(dateIso: string, nowMs: number): string | null` ("Just now", "45 min ago", "3 h ago", "2 d ago"; null for unparseable or future > 1 h).

Rules in `selectLoginHeadlines` (in order):
1. English: drop a title with any letter outside Latin script, or with more than 2 non-ASCII Latin letters (or > 5% of letters).
2. Clean the headline: drop a trailing ` | ...` segment; drop a trailing ` - X` / ` – X` when X (letters only, lower-cased) matches the source domain's main label; collapse spaced punctuation from GDELT (`" , "` → `", "`, `"U . S ."` → `"U.S."`). NOAA titles (`sourceDomain === "weather.gov"`) become the text before ` issued` ("Tornado Warning").
3. Relevant: category `Weather` from weather.gov / gdacs.org, or the cleaned headline whole-term-matches (via `containsTerm` from `lib/textMatch.ts`, allowing s/es/ed/ing) one of: ship, shipping, shipment, vessel, tanker, container, cargo, freight, port, terminal, harbor, harbour, dock, dockworker, canal, strait, maritime, seaborne, trucking, rail, intermodal, logistics, supply chain, tariff, trade, export, import, sanction, customs, embargo, factory, factories, plant, manufacturing, semiconductor, strike, walkout, union, storm, hurricane, typhoon, cyclone, flood, earthquake, wildfire, tornado, blizzard, drought, volcano, tsunami.
4. Fresh: dated within 7 days of the newest event in the list (deterministic; no clock at render).
5. Place: NOAA `by NWS <City> <ST>` → "City, ST"; else `region` unless "Unknown"; else null.
6. Distinct by (headline, place); order by `bySeverityThenDate`; take `max`.

Panel: tiles show headline, then place · time (time set after mount, like the clock). No category eyebrow, no source. When `selectLoginHeadlines` returns `[]`, the list and the closing line render nothing; the "Right now" heading, count line and map stay (they describe all of today's events). Closing line: `Which of these touch your suppliers? ${BRAND.name} tells you.` Grid: `grid-cols-2` for 4 tiles.

- [ ] **Step 1: Write failing tests** with real Dec 6 production titles: the 6 Birmingham/Fairbanks NOAA warnings collapse to distinct "Tornado Warning · Birmingham, AL" and "Blizzard Warning · Fairbanks, AK"; "Five oil tankers catch fire in Strait of Hormuz , Iran says  | Peak Oil News and Message Boards" → "Five oil tankers catch fire in Strait of Hormuz, Iran says"; Telugu, Chinese, Japanese, Greek, Russian, French ("Voilà zéro éclairage…"), Czech titles dropped; "Ukraine Zelenskiy urges US to change tactics on Russia", "Collateral damage", "Israel electricity prices to rise…" dropped (not supply chain); "Gulftainer acquires Bangkok terminal…" (12 days older than the newest) dropped by freshness; result length ≤ 4; `[]` for an all-irrelevant list; `relativeTime` cases above.
- [ ] **Step 2: Run `npm run verify`** — expect FAIL.
- [ ] **Step 3: Implement** `lib/loginHeadlines.ts` and the panel changes.
- [ ] **Step 4: Run `npm run verify`, `npm run lint`, `npm run build`** — expect pass; First Light greps clean on the panel.
- [ ] **Step 5: Commit** `fix: login panel shows English supply chain headlines only`.

### Task 4: Docs, PR, migration

- [ ] **Step 1:** CLAUDE.md: Status → v5.2 merged and live (PR #2, 00a9ba2); v5.3 batch entry; new files in the folder list; Known issues: cache keys and RPC items resolved; owner step: add `SUPABASE_SERVICE_ROLE_KEY` (Production + Preview, Sensitive) in Vercel. Commit `docs: CLAUDE.md for the AI usage hardening batch`.
- [ ] **Step 2:** verification-before-completion: `npm run verify`, `npm run lint`, `npm run build`, `git diff origin/main --stat` (no `.env*`). Push, open PR (not merged).
- [ ] **Step 3:** Show the owner the full SQL; wait. After approval: `apply_migration`, then `execute_sql` for `pg_get_function_identity_arguments`, `has_function_privilege` for anon/authenticated/service_role, a service-role call with a test uuid inside a rolled-back transaction, and `get_advisors(security)`.
