import { aiRestMessage, type AiRest } from "@/lib/aiRest"

// Calm, non-error note shown by AI panels when an AI route answers 401/429
// (lib/aiRest.ts). Deliberately not ui.errorBox: nothing is broken.
export default function AiRestingNote({ rest, className = "" }: { rest: AiRest; className?: string }) {
  return (
    <p role="status" className={`rounded-lg bg-paper-sunk px-4 py-3 text-[13px] leading-relaxed text-ink-2 ${className}`}>
      {aiRestMessage(rest)}
    </p>
  )
}
