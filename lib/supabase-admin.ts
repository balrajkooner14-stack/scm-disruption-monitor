import "server-only"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"

// Service-role Supabase client (v5.3). Server only: it bypasses Row Level
// Security, so it must never reach a browser bundle ("server-only" fails the
// build if a client component imports it; scripts/verify-server-only.js pins
// the allowed importers). Used only to call ai_usage_reserve(), which the
// service role alone may execute. No session: it acts as the service role,
// never as a user.
//
// Returns null when the key isn't configured, so callers can fall back
// (lib/aiGuard.ts counts in memory and logs it).
export function createAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
