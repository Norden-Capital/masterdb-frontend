"use client"

import { Check } from "lucide-react"

import { SideActions } from "@/components/md/side-actions"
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

/** What the import page adds next to its steps: the file's name (and brand) in the second sidebar. No title row. */
export function ImportHead({ meta }: { meta?: React.ReactNode }) {
  if (!meta) return null
  return <SideActions><div className="side-note">{meta}</div></SideActions>
}
