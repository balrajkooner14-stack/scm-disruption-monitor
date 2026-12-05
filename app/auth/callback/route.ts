import { NextResponse } from "next/server"
import { createServerSupabaseClient } from "@/lib/supabase-server"
import { postAuthPath, redirectBase, safeNextPath } from "@/lib/authRouting"

export const dynamic = "force-dynamic"

// OAuth (Google, Microsoft) and password-recovery links land here with a PKCE
// code. Exchange it for a session cookie, then route (spec 5.4).
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get("code")
  const next = safeNextPath(searchParams.get("next"))
  const base = redirectBase(request)

  if (!code) {
    return NextResponse.redirect(`${base}/auth/error`)
  }

  const supabase = createServerSupabaseClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)
  if (error || !data.user) {
    return NextResponse.redirect(`${base}/auth/error`)
  }

  const destination = next ?? (await postAuthPath(supabase, data.user.id))
  return NextResponse.redirect(`${base}${destination}`)
}
