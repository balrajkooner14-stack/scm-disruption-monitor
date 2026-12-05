import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase-server"
import { parseEmailLinkType, postAuthPath, redirectBase, safeNextPath } from "@/lib/authRouting"

export const dynamic = "force-dynamic"

// Email links built from a token hash (Supabase SSR pattern): the invite email
// (type=invite&next=/auth/set-password) and password reset
// (type=recovery&next=/reset-password). Templates are documented in CLAUDE.md
// under "Onboarding and auth". Unlike /auth/callback's PKCE code, a token hash
// works in any browser, not only the one that requested it.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const tokenHash = searchParams.get("token_hash")
  const type = parseEmailLinkType(searchParams.get("type"))
  const next = safeNextPath(searchParams.get("next"))
  const base = redirectBase(request)

  if (!tokenHash || !type) {
    return NextResponse.redirect(`${base}/auth/error`)
  }

  const supabase = createServerSupabaseClient()
  const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
  if (error || !data.user) {
    return NextResponse.redirect(`${base}/auth/error`)
  }

  const destination = next ?? (await postAuthPath(supabase, data.user.id))
  return NextResponse.redirect(`${base}${destination}`)
}
