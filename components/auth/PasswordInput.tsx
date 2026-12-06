"use client"

import { useState } from "react"
import { ui } from "@/lib/ui"

// Password field with a Show/Hide toggle. Used by /login, /auth/set-password
// and /reset-password.
export default function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  autoFocus,
  minLength,
  className = "",
}: {
  id: string
  value: string
  onChange: (value: string) => void
  autoComplete: "current-password" | "new-password"
  autoFocus?: boolean
  minLength?: number
  className?: string
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={e => onChange(e.target.value)}
        required
        minLength={minLength}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        className={`${ui.input} pr-16 ${className}`}
      />
      <button
        type="button"
        onClick={() => setVisible(v => !v)}
        aria-pressed={visible}
        aria-controls={id}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 flex items-center px-3 text-[13px] font-semibold text-ink-2 transition-colors hover:text-ink"
      >
        {visible ? "Hide" : "Show"}
      </button>
    </div>
  )
}
