// Sanctions screening is name-only token matching against the OFAC SDN list — no
// alias, address or country cross-check — so it must not read as a compliance
// clearance while that's true. The route, lib/sanctionsScreening.ts and
// SanctionsScreeningCard.tsx are all kept intact; flip this to true to re-enable.
export const ENABLE_SANCTIONS_SCREENING: boolean = false

// Morning-email opt-in UI (first-light card, setup checklist item). Off until
// email sending exists; the preference is stored but nothing is sent.
export const ENABLE_EMAIL_BRIEF: boolean = false

// Invite-a-teammate checklist item. Off until team accounts exist.
export const ENABLE_TEAMS: boolean = false

// Invite-only access (Dec 2026). Customers get an account only when invited
// (Supabase "Invite user", later an admin page); demo requests go through the
// marketing website. Public self-serve stays in the code behind this flag so
// it can return: true brings back /signup (and its links from /login).
// While false, middleware redirects /signup to /login.
export const PUBLIC_SIGNUP: boolean = false

// Using the app without an account (guest onboarding, guest localStorage
// profile, the guest carry-over prompt, "Try it without an account", the
// sample-company link for signed-out visitors). While false, every app page
// requires a signed-in session (middleware sends signed-out visitors to
// /login). Signed-in users can still open the sample company for demos.
export const GUEST_MODE: boolean = false
