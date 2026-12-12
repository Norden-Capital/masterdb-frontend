/**
 * Tags, segments, Sending Rules and the Audience Builder: the API shapes and
 * their wording, free of React so `npm test` can check them (backend README,
 * "Tags", "Segments", "Sending rules", "Audience builder").
 */

/** GET /api/v1/tags items. */
export type Tag = { publicId: string; name: string; description?: string; contacts: number; createdAt: string; updatedAt: string }

/** GET /api/v1/tags/options; also a contact's `tags`. */
export type TagRef = { publicId: string; name: string }

export type Freshness = "FRESH" | "STALE" | "NEVER"
export type ValidationValue = "VALID" | "CATCH_ALL" | "BOUNCE" | "SOFT_BOUNCE" | "REJECT" | "NONE"

/** A segment's filter: AND between fields, OR inside one. Every field optional. */
export type SegmentDefinition = {
  brands?: string[]
  tags?: string[]
  withoutTags?: string[]
  lists?: string[]
  firstSource?: "CONTACT_IMPORT" | "LIST_IMPORT" | "MANUAL" | null
  domains?: string[]
  freshness?: Freshness[]
  validation?: ValidationValue[]
  consent?: "VALID" | "NOT_VALID" | null
  doNotEmail?: "BLOCKED" | "NOT_BLOCKED" | null
}

export type SegmentSummary = { publicId: string; name: string; description?: string; version: number; matched?: number; updatedAt: string }
export type SegmentOption = { publicId: string; name: string; version: number }
export type VersionInfo = { version: number; createdAt: string; createdBy?: string; matched?: number }

export type SegmentDetail = {
  publicId: string
  name: string
  description?: string
  version: number
  definition: SegmentDefinition
  /** Names of the brands, tags and lists the filter points at (missing = deleted since). */
  names: Record<string, string | null>
  versions: VersionInfo[]
  createdAt: string
  updatedAt: string
}

export type VersionView = {
  segment: string
  name: string
  version: number
  current: boolean
  definition: SegmentDefinition
  names: Record<string, string | null>
  createdAt: string
  createdBy?: string
  matched?: number
}

export type Preview = { count: number; sample: string[] }

export type Rules = {
  requireConsent: boolean
  requireFresh: boolean
  freshMonths: number
  excludeCatchAll: boolean
  excludeUnknown: boolean
  maxEmailsPerWeek?: number
}

export type RuleSet = { publicId: string; version: number; inherit: boolean; rules: Rules; note?: string; createdAt: string; createdBy?: string }
export type Effective = { rulesId?: number; rulesPublicId?: string; from: "BRAND" | "BUSINESS" | "DEFAULT"; rules: Rules }
export type BrandRules = { brand: { publicId: string; name: string; archived: boolean; consentRequired: boolean }; own?: RuleSet; effective: Effective }
export type RulesOverview = { business?: RuleSet; businessEffective: Effective; brands: BrandRules[]; always: string[] }

export type RuleKey = "ERASED" | "BLOCKED" | "INVALID" | "NO_CONSENT" | "NOT_FRESH" | "UNKNOWN" | "CATCH_ALL"
export type Step = { rule: RuleKey; label: string; applied: boolean; removed: number; remaining: number }
export type SegmentRef = { publicId: string; name: string; version: number }

export type AudiencePreview = {
  brand: { publicId: string; name: string }
  include: SegmentRef[]
  exclude: SegmentRef[]
  matched: number
  steps: Step[]
  eligible: number
  rules: Effective
  brandConsentRequired: boolean
}

export type AudienceExport = {
  publicId: string
  brand: { publicId: string; name: string }
  include: SegmentRef[]
  exclude: SegmentRef[]
  matched: number
  steps: Step[]
  eligible: number
  rules: Partial<Rules> & { from?: string }
  createdAt: string
  createdBy?: string
  expiresAt: string
  available: boolean
  downloads: number
}

export const FRESHNESS_LABELS: Record<Freshness, string> = { FRESH: "Fresh", STALE: "Stale", NEVER: "Never checked" }
export const VALIDATION_LABELS: Record<ValidationValue, string> = {
  VALID: "Valid", CATCH_ALL: "Catch-all", BOUNCE: "Bounce", SOFT_BOUNCE: "Soft bounce", REJECT: "Rejected", NONE: "No result yet",
}
export const FROM_LABELS: Record<Effective["from"], string> = {
  BRAND: "This brand's own rules", BUSINESS: "Business rules", DEFAULT: "Default rules (never changed)",
}

/** Drops empty fields, so "no filter" is `{}` and two equal filters compare equal. */
export function cleanDefinition(d: SegmentDefinition): SegmentDefinition {
  const out: SegmentDefinition = {}
  for (const [k, v] of Object.entries(d) as [keyof SegmentDefinition, unknown][]) {
    if (v == null || v === "" || (Array.isArray(v) && v.length === 0)) continue
    ;(out as Record<string, unknown>)[k] = v
  }
  return out
}

/**
 * The filter in plain words, one line per condition ("Tag is VIP or Hot").
 * `names` gives the brands, tags and lists by id; an unknown one reads "(deleted)".
 */
export function describeDefinition(d: SegmentDefinition, names: Record<string, string | null | undefined>): string[] {
  const n = (id: string) => names[id] ?? "(deleted)"
  const or = (ids: string[]) => ids.map(n).join(" or ")
  const lines: string[] = []
  if (d.brands?.length) lines.push(`Brand is ${or(d.brands)}`)
  if (d.tags?.length) lines.push(`Has tag ${or(d.tags)}`)
  if (d.withoutTags?.length) lines.push(`Doesn't have tag ${or(d.withoutTags)}`)
  if (d.lists?.length) lines.push(`In list ${or(d.lists)}`)
  if (d.firstSource) lines.push(`First source: ${d.firstSource === "MANUAL" ? "added by hand" : d.firstSource === "CONTACT_IMPORT" ? "import" : "list import"}`)
  if (d.domains?.length) lines.push(`Domain is ${d.domains.join(" or ")}`)
  if (d.freshness?.length) lines.push(`Validation is ${d.freshness.map((f) => FRESHNESS_LABELS[f].toLowerCase()).join(" or ")}`)
  if (d.validation?.length) lines.push(`Last result: ${d.validation.map((v) => VALIDATION_LABELS[v].toLowerCase()).join(" or ")}`)
  if (d.consent) lines.push(d.consent === "VALID" ? "Has valid consent" : "No valid consent")
  if (d.doNotEmail) lines.push(d.doNotEmail === "BLOCKED" ? "On Do Not Email" : "Not on Do Not Email")
  return lines.length ? lines : ["Every contact of this business"]
}

/** The rules as short phrases, for a card or a history line. */
export function describeRules(r: Rules): string[] {
  return [
    r.requireConsent ? "Valid consent always required" : "Consent only where the brand requires it",
    r.requireFresh ? `Validated in the last ${r.freshMonths} month${r.freshMonths === 1 ? "" : "s"}` : "Any validation age",
    r.excludeUnknown ? "No conclusive result: left out" : "No conclusive result: allowed",
    r.excludeCatchAll ? "Catch-all: left out" : "Catch-all: allowed",
    r.maxEmailsPerWeek ? `At most ${r.maxEmailsPerWeek} email${r.maxEmailsPerWeek === 1 ? "" : "s"} a week (for the sending software)` : "No frequency cap",
  ]
}

/** Share of `part` in `whole`, as "12.3%" ("0%" for an empty whole). */
export function percent(part: number, whole: number): string {
  if (!whole) return "0%"
  const p = (part / whole) * 100
  return `${p < 10 && p > 0 ? p.toFixed(1) : Math.round(p)}%`
}

/** Splits "a.com, b.com  c.com" into clean domains (lowercase, no @). */
export function parseDomains(text: string): string[] {
  const out: string[] = []
  for (const raw of text.split(/[\s,;]+/)) {
    const d = raw.trim().toLowerCase().replace(/^@/, "")
    if (d && !out.includes(d)) out.push(d)
  }
  return out
}
