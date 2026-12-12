/**
 * Contacts → Import helpers, free of React so `npm test` can check them: the
 * API shapes of /api/v1/contacts/imports, the fields a column can be imported
 * as, the step an import is at, and the mapping the page starts from.
 */

import type { ListSource, ListStatus } from "./lists.ts"

export type ImportField =
  | "EMAIL" | "FIRST_NAME" | "LAST_NAME" | "PHONE" | "BRAND" | "SOURCE" | "CONSENT" | "CONSENT_DATE" | "CONSENT_PROOF"

/** What a file's column can be imported as, in the order of the menu. */
export const FIELDS: { key: ImportField; label: string }[] = [
  { key: "EMAIL", label: "Email" },
  { key: "FIRST_NAME", label: "First name" },
  { key: "LAST_NAME", label: "Last name" },
  { key: "PHONE", label: "Phone" },
  { key: "BRAND", label: "Brand" },
  { key: "SOURCE", label: "Source" },
  { key: "CONSENT", label: "Consent: given (yes / no)" },
  { key: "CONSENT_DATE", label: "Consent: date" },
  { key: "CONSENT_PROOF", label: "Consent: proof" },
]

export type Existing = "FILL_EMPTY" | "OVERWRITE"
export type HoldReason = "BLOCKED" | "NO_CONSENT"
export type HoldStatus = "HELD" | "RELEASED" | "DROPPED"
export type BrandRef = { publicId: string; name: string }

export type ImportReview = {
  totalLines: number; ready: number; readyNew: number; readyUpdates: number
  invalid: number; duplicates: number; unknownBrand: number; dropped: number; erased: number
  holds: { reason: HoldReason; held: number; released: number; dropped: number }[]
  reviewedAt?: string; reviewedBy?: string
}

/** GET /api/v1/contacts/imports/{id} (and the items of the list). */
export type ImportItem = {
  publicId: string
  fileName: string
  source: ListSource
  status: ListStatus
  message?: string
  upload: { size?: number; received: number }
  /** READING (bytes), CHECKING or SAVING (rows) while it runs; QUEUED before. */
  progress?: { phase: string; done: number; total: number }
  mapping?: {
    hasHeader: boolean; columns?: string[]; fields: Partial<Record<ImportField, number>>
    defaultBrand?: BrandRef; defaultSource?: string; defaultProof?: string; existing: Existing
  }
  review?: ImportReview
  result?: { created: number; updated: number; consents: number; importedAt?: string }
  createdBy?: string
  createdAt: string
}

export type ImportPreview = {
  delimiter: string; hasHeader: boolean; columns: string[]; rows: string[][]; emailsPerColumn: number[]
  guess: Partial<Record<ImportField, number>>
}

/** GET …/held items. `locked`: never imported (Do Not Email). */
export type ImportHeldRow = {
  seq: number; email: string; firstName?: string; lastName?: string; brand?: BrandRef
  reason: HoldReason; detail: string; locked: boolean; status: HoldStatus
  heldAt: string; decidedAt?: string; decidedBy?: string; note?: string
}

/** The four steps of the page. */
export const STEPS = ["Upload file", "Map columns", "Review", "Import"] as const

/** Which step (0-3) an import is at; `done`: every step is behind it. */
export function stepOf(i: Pick<ImportItem, "status" | "review">): { step: number; done: boolean } {
  switch (i.status) {
    case "UPLOADING":
    case "DOWNLOADING":
      return { step: 0, done: false }
    case "MAPPING":
      return { step: 1, done: false }
    case "QUEUED":
    case "IMPORTING":
      return { step: i.review?.reviewedAt ? 3 : 1, done: false }
    case "REVIEW":
      return { step: 2, done: false }
    case "READY":
      return { step: 3, done: true }
    default:
      return { step: 0, done: false }
  }
}

/** The step's name for the breadcrumb ("Contacts / Import / Review"). */
export function stepCrumb(i: Pick<ImportItem, "status" | "review">): string {
  if (i.status === "FAILED") return "Failed"
  const s = stepOf(i)
  if (i.status === "QUEUED" || i.status === "IMPORTING") return s.step === 3 ? "Importing" : "Checking"
  return s.done ? "Imported" : STEPS[s.step]
}

/** Rows still waiting for a decision. */
export function stillHeld(r?: ImportReview): number {
  return (r?.holds ?? []).reduce((a, h) => a + h.held, 0)
}

export function heldOf(r: ImportReview | undefined, reason: HoldReason): number {
  return r?.holds.find((h) => h.reason === reason)?.held ?? 0
}

/** One field per column: choosing a field for a column takes it away from the column that had it. */
export function assign(map: Partial<Record<ImportField, number>>, column: number, field: ImportField | ""):
  Partial<Record<ImportField, number>> {
  const out: Partial<Record<ImportField, number>> = {}
  for (const [f, c] of Object.entries(map) as [ImportField, number][]) {
    if (c !== column && f !== field) out[f] = c
  }
  if (field) out[field] = column
  return out
}

/** The field a column is imported as, or "" (not imported). */
export function fieldOf(map: Partial<Record<ImportField, number>>, column: number): ImportField | "" {
  return (Object.entries(map) as [ImportField, number][]).find(([, c]) => c === column)?.[0] ?? ""
}

/** What still keeps "Check the rows" off, or null. */
export function mappingProblem(map: Partial<Record<ImportField, number>>, defaultBrand: string): string | null {
  if (map.EMAIL === undefined) return "Choose the column that holds the email address."
  if (map.BRAND === undefined && !defaultBrand) return "Choose a brand column, or a brand for every row under “When a cell is empty”."
  return null
}
