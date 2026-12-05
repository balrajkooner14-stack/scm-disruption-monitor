// Which sign-in options are shown. Each provider needs manual setup in Google
// Cloud / Microsoft Entra and Supabase first, so its button stays hidden until
// the matching env flag is set to "1" in Vercel.
export const AUTH = {
  google: process.env.NEXT_PUBLIC_AUTH_GOOGLE === "1",
  microsoft: process.env.NEXT_PUBLIC_AUTH_MICROSOFT === "1",
  // 6-digit email-code sign-in. Off for invite-only access: invited users set a
  // password instead. The code path in AuthPanel is kept; set true to show it.
  emailCode: false,
} as const

// Calendly/Cal.com link. Empty means every "Book a setup call" link is hidden.
export const SETUP_CALL_URL = process.env.NEXT_PUBLIC_SETUP_CALL_URL ?? ""

// The marketing website, where people without an account request a demo.
// Linked from /login ("Don't have access? Request a demo").
export const WEBSITE_URL = process.env.NEXT_PUBLIC_WEBSITE_URL || "https://foreglowai.com"
