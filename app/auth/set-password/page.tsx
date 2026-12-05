"use client"
import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import Logo from "@/components/ui/Logo"
import PasswordInput from "@/components/auth/PasswordInput"
import { createClient } from "@/lib/supabase"
import { useAuth } from "@/hooks/useAuth"
import { postAuthPath } from "@/lib/authRouting"
import { BRAND } from "@/lib/brand"
import { ui } from "@/lib/ui"

const MIN_LENGTH = 8

// Reached via /auth/confirm?type=invite&next=/auth/set-password: the confirm
// route has already verified the invite and set a session, so the invited
// user is signed in here with no password yet.
export default function SetPasswordPage() {
  const { user, isLoading } = useAuth()
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!user) return
    if (password.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters.`)
      return
    }
    if (password !== confirm) {
      setError("The two passwords don't match.")
      return
    }
    setIsSaving(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    if (updateError) {
      setError(
        updateError.code === "weak_password"
          ? "Choose a stronger password: longer, or less common."
          : "We couldn't save that password. Try again in a moment."
      )
      setIsSaving(false)
      return
    }
    // New invitees have no profile yet, so this is normally /onboarding.
    router.replace(await postAuthPath(supabase, user.id))
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-paper flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-[420px] bg-paper-raised border border-line rounded-xl p-8 space-y-6">
        <Logo />

        {isLoading ? (
          <div className="space-y-3" aria-label="Loading">
            <div className={`${ui.skeleton} h-7 w-2/3`} />
            <div className={`${ui.skeleton} h-11 w-full`} />
            <div className={`${ui.skeleton} h-11 w-full`} />
          </div>
        ) : !user ? (
          <div className="space-y-4">
            <h1 className={ui.h2}>This invite link has expired</h1>
            <p className={ui.body}>
              Invite links work once. Ask the person who invited you to send a new one, or sign in
              if you&apos;ve already set a password.
            </p>
            <Link href="/login" className={`${ui.btnPrimary} w-full py-3`}>
              Go to sign in
            </Link>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <h1 className={ui.h2}>Welcome to {BRAND.name}.</h1>
              <p className={ui.body}>Set a password to finish setting up your account.</p>
              <p className={ui.meta}>Signing in as {user.email}</p>
            </div>

            {error && <p className={ui.errorBox} role="alert">{error}</p>}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="new-password" className={`block ${ui.label}`}>Password</label>
                <PasswordInput
                  id="new-password"
                  value={password}
                  onChange={setPassword}
                  autoComplete="new-password"
                  minLength={MIN_LENGTH}
                  autoFocus
                />
                <p className={ui.help}>At least {MIN_LENGTH} characters.</p>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="confirm-password" className={`block ${ui.label}`}>Confirm password</label>
                <PasswordInput
                  id="confirm-password"
                  value={confirm}
                  onChange={setConfirm}
                  autoComplete="new-password"
                />
              </div>
              <button
                type="submit"
                disabled={isSaving}
                className={`${ui.btnPrimary} w-full py-3 disabled:cursor-not-allowed`}
              >
                {isSaving ? "Saving…" : "Set password and continue"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
