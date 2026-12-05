// The app's own public URL, from NEXT_PUBLIC_SITE_URL (no trailing slash),
// so no code hard-codes a hostname. Fallbacks: the browser's own origin on the
// client; on the server, Vercel's VERCEL_PROJECT_PRODUCTION_URL (set
// automatically on Vercel); otherwise "" — callers must cope with that.
export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (configured) return configured.replace(/\/+$/, "")
  if (typeof window !== "undefined") return window.location.origin
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  return vercel ? `https://${vercel.replace(/\/+$/, "")}` : ""
}
