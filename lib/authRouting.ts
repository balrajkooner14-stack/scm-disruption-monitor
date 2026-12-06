import type { SupabaseClient } from "@supabase/supabase-js"

// Post-auth routing, shared by app/auth/callback/route.ts (OAuth, recovery)
// and the client-side email-code verify, so the rule lives in one place.

// Only same-origin paths. "//evil.com" and "/\evil.com" are protocol-relative
// in browsers, so both are rejected along with anything not starting with "/".
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null
  if (!raw.startsWith("/")) return null
  if (raw.startsWith("//") || raw.startsWith("/\\")) return null
  return raw
}

// Signed-in user with a saved profile row → dashboard; otherwise → onboarding.
// A profiles row only exists once a profile has been saved (no sign-up trigger).
export async function postAuthPath(supabase: SupabaseClient, userId: string): Promise<string> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle()
  // Lookup failed: the dashboard already copes with a missing profile (it
  // shows the setup prompt), so it's the safe place to land.
  if (error) return "/"
  return data ? "/" : "/onboarding"
}

// Origin to redirect to from an auth route handler. Behind Vercel the request
// URL's origin can be the internal host; the forwarded host is what the
// browser actually used. Take the scheme from x-forwarded-proto too: `next
// start` on localhost sets the forwarded host over plain http, and assuming
// https there breaks the redirect.
export function redirectBase(request: Request): string {
  const { origin } = new URL(request.url)
  const forwardedHost = request.headers.get("x-forwarded-host")
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https"
  const isLocal = process.env.NODE_ENV === "development"
  return !isLocal && forwardedHost ? `${forwardedProto}://${forwardedHost}` : origin
}

// Email-link types /auth/confirm accepts (Supabase EmailOtpType).
export const EMAIL_LINK_TYPES = ["invite", "recovery", "email", "signup", "magiclink", "email_change"] as const
export type EmailLinkType = (typeof EMAIL_LINK_TYPES)[number]

export function parseEmailLinkType(raw: string | null): EmailLinkType | null {
  return (EMAIL_LINK_TYPES as readonly string[]).includes(raw ?? "") ? (raw as EmailLinkType) : null
}
