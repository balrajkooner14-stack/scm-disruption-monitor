// Sample-company (demo) mode (spec 4.7). A sessionStorage flag, so it ends
// with the tab and never touches the user's saved data. Every accessor is
// wrapped: private windows and blocked storage just mean "not in demo".

export const DEMO_STORAGE_KEY = "foreglow_demo"

// Mirror of the flag as a session cookie (no Max-Age, so it ends with the
// browser session) so middleware can tell sample mode apart from "signed in
// with no profile" and not bounce / to /onboarding. Holds no data.
export const DEMO_COOKIE = "foreglow_demo"

function setDemoCookie(on: boolean): void {
  try {
    document.cookie = on
      ? `${DEMO_COOKIE}=1; Path=/; SameSite=Lax`
      : `${DEMO_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`
  } catch {}
}

export function isDemoMode(): boolean {
  try {
    return typeof window !== "undefined" && window.sessionStorage.getItem(DEMO_STORAGE_KEY) === "1"
  } catch {
    return false
  }
}

export function enterDemoMode(): void {
  try {
    window.sessionStorage.setItem(DEMO_STORAGE_KEY, "1")
  } catch {}
  setDemoCookie(true)
}

export function exitDemoMode(): void {
  try {
    window.sessionStorage.removeItem(DEMO_STORAGE_KEY)
  } catch {}
  setDemoCookie(false)
}
