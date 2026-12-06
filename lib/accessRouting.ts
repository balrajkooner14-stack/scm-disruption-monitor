import { safeNextPath } from "./authRouting"

// Invite-only access rules, used by middleware.ts. Pure (no I/O) so
// scripts/verify-access-routing.js can exercise every case.
//
// Signed out:   app pages → /login?next=<path>   (unless GUEST_MODE)
// Signed in:    /login (and /signup) → next= or profile-based landing
//               /  with no profile → /onboarding (not while in sample mode)
// /signup:      → /login when PUBLIC_SIGNUP is false (query kept, so next= survives)
// Always open:  /auth/*, /reset-password, /terms, /privacy, /api/*, robots.txt

const OPEN_PREFIXES = ["/auth/", "/api/", "/_next/"]
const OPEN_EXACT = new Set(["/auth", "/reset-password", "/terms", "/privacy", "/robots.txt", "/favicon.ico", "/icon.svg"])

export function isAlwaysOpen(pathname: string): boolean {
  if (OPEN_EXACT.has(pathname)) return true
  return OPEN_PREFIXES.some(p => pathname.startsWith(p))
}

// Does the decision for this request depend on whether the user has a
// profile? Middleware only queries the profiles table when it does.
export function needsProfileLookup(pathname: string, signedIn: boolean): boolean {
  return signedIn && (pathname === "/" || pathname === "/login" || pathname === "/signup")
}

export interface AccessInput {
  pathname: string
  search: string // "" or "?a=b", as on URL.search
  signedIn: boolean
  // undefined when it wasn't looked up (see needsProfileLookup)
  hasProfile?: boolean
  // foreglow_demo cookie: the user is exploring the sample company
  demo: boolean
  publicSignup: boolean
  guestMode: boolean
}

// Returns the path to redirect to, or null to let the request through.
export function accessRedirect(input: AccessInput): string | null {
  const { pathname, search, signedIn, hasProfile, demo, publicSignup, guestMode } = input
  if (isAlwaysOpen(pathname)) return null

  const landing = hasProfile === false ? "/onboarding" : "/"
  // A next= pointing back at /login or /signup would redirect forever.
  const rawNext = safeNextPath(new URLSearchParams(search).get("next"))
  const nextFromQuery = rawNext && !/^\/(login|signup)(?:[/?#]|$)/.test(rawNext) ? rawNext : null

  if (pathname === "/signup") {
    if (!publicSignup) return `/login${search}`
    return signedIn ? nextFromQuery ?? landing : null
  }

  if (pathname === "/login") {
    return signedIn ? nextFromQuery ?? landing : null
  }

  // Every other path is an app page.
  if (!signedIn) {
    if (guestMode) return null
    const intended = `${pathname}${search}`
    return intended === "/" ? "/login" : `/login?next=${encodeURIComponent(intended)}`
  }

  if (pathname === "/" && hasProfile === false && !demo) return "/onboarding"
  return null
}
