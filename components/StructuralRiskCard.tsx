"use client"

import { useEffect, useState } from "react"
import { useCompanyProfile } from "@/hooks/useCompanyProfile"
import type { StructuralRiskRadarResponse, StructuralRiskItem } from "@/app/api/structural-risk-radar/route"
import type { StructuralRiskSeverity } from "@/lib/structuralRisk"
import { ui } from "@/lib/ui"
import AiRestingNote from "@/components/AiRestingNote"
import { readAiRest, type AiRest } from "@/lib/aiRest"

// App-wide severity system: Critical → critical, Elevated → warning, Watch → monitor.
const SEVERITY_CHIP: Record<StructuralRiskSeverity, string> = {
  Critical: ui.chipCritical,
  Elevated: ui.chipWarning,
  Watch: ui.chipMonitor,
}

const formatDate = (iso: string, utc = false) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(utc ? { timeZone: "UTC" } : {}),
  })

/**
 * "Structural risk": one section, one card list (v5.5). Merges the curated
 * long-term list and the AI risk radar. Curated items are candidates that the
 * radar's structuring call checks against this company's suppliers; AI-sourced
 * items come from the grounded search. Both pass a supplier check in code
 * (lib/structuralRisk.ts). Nothing qualifies → the section isn't shown.
 */
export default function StructuralRiskCard() {
  const { profile, isLoaded } = useCompanyProfile()
  const [data, setData] = useState<StructuralRiskRadarResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(false)
  const [rest, setRest] = useState<AiRest | null>(null)
  const [hasFetched, setHasFetched] = useState(false)

  useEffect(() => {
    if (!isLoaded || !profile || profile.suppliers.length === 0 || hasFetched) return
    setHasFetched(true)
    setIsLoading(true)
    setError(false)

    fetch("/api/structural-risk-radar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile }),
    })
      .then(async res => {
        const resting = await readAiRest(res)
        if (resting) {
          setRest(resting)
          return null
        }
        if (!res.ok) throw new Error("Failed")
        return (await res.json()) as StructuralRiskRadarResponse
      })
      .then(result => {
        if (result) setData(result)
      })
      .catch(() => setError(true))
      .finally(() => setIsLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, profile, hasFetched])

  if (!isLoaded || !profile || profile.suppliers.length === 0) return null
  // Loaded and nothing qualified for this company: show nothing.
  if (!isLoading && !error && !rest && data && data.items.length === 0) return null

  const items = data?.items ?? []
  const aiItems = items.filter(i => i.kind === "ai")

  return (
    <section className={`${ui.card} flex flex-col gap-4`}>
      <div className="flex flex-col md:flex-row md:items-baseline md:justify-between gap-x-10 gap-y-1">
        <h2 className={ui.h2}>Structural risk</h2>
        <p className={`${ui.meta} max-w-2xl md:text-right`}>
          Standing chokepoints, single-source materials and capacity concentration that touch
          your suppliers. Severity is how much each one matters to your company, not how big it
          is worldwide.
        </p>
      </div>

      {isLoading && (
        <div className="grid md:grid-cols-2 gap-4" aria-busy="true">
          <div className={`${ui.skeleton} h-32 rounded-[10px]`} />
          <div className={`${ui.skeleton} h-32 rounded-[10px]`} />
        </div>
      )}

      {!isLoading && !error && rest && !data && <AiRestingNote rest={rest} />}

      {!isLoading && error && (
        <p className={ui.errorBox}>Could not check structural risks right now. Try refreshing.</p>
      )}

      {!isLoading && !error && items.length > 0 && (
        <>
          <div className="grid md:grid-cols-2 gap-4">
            {items.map(item => (
              <StructuralRiskRow key={item.key} item={item} />
            ))}
          </div>
          {aiItems.length > 0 && data && (
            <p className="text-xs leading-relaxed text-ink-3">
              AI-sourced · unverified, refreshed {formatDate(data.generatedAt)}
              {data.isStale ? " (cached)" : ""}.{" "}
              {data.sources.length > 0 && (
                <>
                  Search sources:{" "}
                  {data.sources.map((s, i) => (
                    <span key={s.uri}>
                      <a href={s.uri} target="_blank" rel="noopener noreferrer" className="underline transition-colors hover:text-ember">
                        {s.title}
                      </a>
                      {i < data.sources.length - 1 ? " · " : ""}
                    </span>
                  ))}
                </>
              )}
            </p>
          )}
        </>
      )}
    </section>
  )
}

function StructuralRiskRow({ item }: { item: StructuralRiskItem }) {
  return (
    <article className={`${ui.cardInner} flex flex-col gap-2`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-ink-3">{item.riskType}</p>
        <div className="flex items-center gap-2 flex-shrink-0">
          {item.kind === "ai" && <span className={`${ui.chip} ${ui.chipAi}`}>AI-SOURCED</span>}
          <span className={`${ui.chip} ${SEVERITY_CHIP[item.severity]}`}>{item.severity.toUpperCase()}</span>
        </div>
      </div>
      <h3 className={ui.h3}>{item.name}</h3>
      <p className="text-sm leading-relaxed text-ink-2">{item.description}</p>
      <ul className="flex flex-col gap-1">
        {item.affects.map(a => (
          <li key={a.supplier} className="text-sm leading-relaxed text-ember-deep">
            <span className="font-medium">Affects {a.supplier}</span> ({a.category}): {a.reason}
          </li>
        ))}
      </ul>
      {item.severityReason && (
        <p className="text-xs leading-relaxed text-ink-3">
          {item.severity} for you: {item.severityReason}
        </p>
      )}
      {item.kind === "verified" && item.sourceUrl && (
        <p className="text-xs leading-relaxed text-ink-3">
          Verified reference · checked {formatDate(item.lastVerified ?? "", true)} ·{" "}
          <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline transition-colors hover:text-ember">
            Source: {item.sourceLabel}
          </a>
        </p>
      )}
    </article>
  )
}
