"use client"

import { Check } from "lucide-react"

import { STEPS } from "@/lib/imports"

/** Files chosen on the upload page, handed to the import's page (same tab) so the upload can start there. */
export const chosenFiles = new Map<string, File>()

/** The four steps (screens 09–10): done ones ticked, the current one numbered in orange. */
export function ImportSteps({ step, done }: { step: number; done?: boolean }) {
  return (
    <ol className="isteps" aria-label="Import steps">
      {STEPS.map((s, i) => {
        const state = done || i < step ? "done" : i === step ? "now" : "todo"
        return (
          <li key={s} className={state} aria-current={state === "now" ? "step" : undefined}>
            <span className="dot">{state === "done" ? <Check /> : i + 1}</span>{s}
          </li>
        )
      })}
    </ol>
  )
}

/** The page's title row: "Import contacts" and a short line next to it. */
export function ImportHead({ meta, actions }: { meta?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="page-head">
      <h1>Import contacts</h1>
      {meta && <span className="meta">{meta}</span>}
      {actions && <div className="actions">{actions}</div>}
    </div>
  )
}
