import { createServerClient } from "@supabase/ssr"
import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { accessRedirect, isAlwaysOpen, needsProfileLookup } from "@/lib/accessRouting"
import { GUEST_MODE, PUBLIC_SIGNUP } from "@/lib/featureFlags"
import { DEMO_COOKIE } from "@/lib/demoMode"

// Session refresh + invite-only access (lib/accessRouting.ts holds the rules).
// API routes and the auth pages pass straight through.
export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if (pathname.startsWith("/api/")) return NextResponse.next()

  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://placeholder.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "placeholder-key",
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    }
  )

  // getUser (not getSession) validates the token with Supabase and refreshes
  // it when expired — the Supabase SSR guidance for middleware.
  const { data: { user } } = await supabase.auth.getUser()
  if (isAlwaysOpen(pathname)) return response

  const signedIn = !!user
  let hasProfile: boolean | undefined
  if (user && needsProfileLookup(pathname, signedIn)) {
    const { data, error } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle()
    // Lookup failed: let them through to the dashboard, which copes with a
    // missing profile (same rule as lib/authRouting.ts postAuthPath).
    hasProfile = error ? undefined : !!data
  }

  const target = accessRedirect({
    pathname,
    search,
    signedIn,
    hasProfile,
    demo: request.cookies.get(DEMO_COOKIE)?.value === "1",
    publicSignup: PUBLIC_SIGNUP,
    guestMode: GUEST_MODE,
  })
  if (!target) return response

  const redirect = NextResponse.redirect(new URL(target, request.url))
  // Keep any refreshed session cookies on the redirect.
  response.cookies.getAll().forEach(c => redirect.cookies.set(c))
  return redirect
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
}
