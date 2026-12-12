/**
 * Brands and contacts: the API shapes and the wording of the contact
 * timeline, free of React so `npm test` can check them (backend README,
 * "Brands" and "Contacts").
 */

import type { Freshness } from "./validation.ts"
import { type ActiveBlock, CONSENT_TYPE_LABELS, type ConsentType, REASON_LABELS, type BlockReason, type BlockScope, scopeText } from "./donotemail.ts"

/** GET /api/v1/brands items. */
export type Brand = {
  publicId: string
  name: string
  domain?: string
  sendingDomain?: string
  timeZone: string
  language: "en" | "fr"
  archived: boolean
  archivedAt?: string
  contacts: number
  lists: number
  createdAt: string
  /** Imports into this brand hold the rows without valid consent for it. */
  consentRequired: boolean
}

/** GET /api/v1/brands/options: for the brand pickers (any user in the workspace). */
export type BrandOption = { publicId: string; name: string; archived: boolean }

export type BrandRef = { publicId: string; name: string }

/** GET /api/v1/contacts items: only this workspace's brands. */
export type ContactItem = {
  publicId: string
  email: string
  domain: string
  firstName?: string
  lastName?: string
  brands: BrandRef[]
  firstSeenAt?: string
  createdAt: string
  /** Active Do Not Email blocks seen in this workspace (global first). */
  blocks: ActiveBlock[]
  /** Latest validation under 6 months old (FRESH), older (STALE), or none (NEVER). */
  freshness: Freshness
  validatedAt?: string
  validationCategory?: string
  /** This workspace's tags on the contact. */
  tags: BrandRef[]
}

/** CONTACT_IMPORT: Contacts → Import; LIST_IMPORT: a list, before lists stopped adding contacts; MANUAL: by hand. */
export type ContactSource = "CONTACT_IMPORT" | "LIST_IMPORT" | "MANUAL"

export type BrandLink = {
  publicId: string
  name: string
  archived: boolean
  sourceType: ContactSource
  sourceLabel: string
  sourceList?: string
  firstSeenAt: string
}

export type ContactDetail = {
  publicId: string
  email: string
  domain: string
  firstName?: string
  lastName?: string
  phone?: string
  createdAt: string
  updatedAt: string
  brands: BrandLink[]
  lists: { publicId: string; name: string; rows: number }[]
  validation?: { category: string; checkedAt: string; jobName?: string }
  /** Active Do Not Email blocks seen in this workspace (global first). */
  blocks: ActiveBlock[]
  freshness: Freshness
  validatedAt?: string
  validationCategory?: string
  /** This workspace's tags on the contact. */
  tags: BrandRef[]
}

export type ContactEventType = "CREATED" | "ADDED_TO_LIST" | "BRAND_LINKED" | "EDITED" | "MERGED" | "VALIDATED"
  | "CONSENT_GIVEN" | "BLOCKED" | "UNBLOCKED" | "TAGGED" | "UNTAGGED"

export type TimelineEntry = {
  id: number
  type: ContactEventType
  occurredAt: string
  brand?: BrandRef
  details: Record<string, unknown>
  actor?: string
  /** About the shared record (shown in every workspace). */
  shared: boolean
}

/** Time zones offered for a brand (the backend takes any IANA zone). */
export const TIME_ZONES = [
  "America/Toronto", "America/Montreal", "America/Halifax", "America/St_Johns", "America/Winnipeg", "America/Regina",
  "America/Edmonton", "America/Vancouver", "America/New_York", "America/Chicago", "America/Denver",
  "America/Los_Angeles", "Europe/London", "Europe/Paris", "Africa/Casablanca", "UTC",
]

export const LANGUAGES: { value: "en" | "fr"; label: string }[] = [
  { value: "en", label: "English" },
  { value: "fr", label: "French" },
]

/** "Ann Lee", or null when no name is known. */
export function fullName(c: { firstName?: string | null; lastName?: string | null }): string | null {
  const n = [c.firstName, c.lastName].filter(Boolean).join(" ").trim()
  return n || null
}

/** How a brand first got the contact, in words. */
export function sourceText(l: Pick<BrandLink, "sourceType" | "sourceLabel">): string {
  return l.sourceType === "LIST_IMPORT" ? `List: ${l.sourceLabel}` : l.sourceType === "CONTACT_IMPORT" ? `Import: ${l.sourceLabel}` : l.sourceLabel
}

const FIELD_LABELS: Record<string, string> = { firstName: "First name", lastName: "Last name", phone: "Phone" }

const CATEGORY_LABELS: Record<string, string> = {
  VALID: "valid", BOUNCE: "bounce", SOFT_BOUNCE: "soft bounce", REJECT: "rejected", CATCH_ALL: "catch-all",
  UNKNOWN: "unknown",
}

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v))

/** The title and the detail lines of a timeline entry. */
export function describeEvent(e: Pick<TimelineEntry, "type" | "details" | "brand">): { title: string; lines: string[] } {
  const d = e.details ?? {}
  switch (e.type) {
    case "CREATED":
      return {
        title: "Contact created",
        lines: [d.via === "MANUAL" ? "Added by hand" : d.via === "CONTACT_IMPORT" ? `Imported from ${str(d.importName)}` : "From a list import"],
      }
    case "ADDED_TO_LIST":
      return { title: `Added to list ${str(d.listName)}`, lines: e.brand ? [`Brand: ${e.brand.name}`] : [] }
    case "BRAND_LINKED":
      return {
        title: `Linked to ${e.brand?.name ?? str(d.brandName)}`,
        lines: [d.source === "MANUAL" ? "Added by hand" : d.source === "CONTACT_IMPORT"
          ? `First source: ${str(d.sourceLabel)}${d.importName && d.importName !== d.sourceLabel ? ` (import ${str(d.importName)})` : ""}`
          : `First source: list ${str(d.listName)}`],
      }
    case "EDITED":
      return {
        title: "Details edited",
        lines: Object.entries(d).map(([k, v]) => `${FIELD_LABELS[k] ?? k}: ${str(v)}`),
      }
    case "MERGED":
      return { title: `Merged with ${str(d.merged)}`, lines: ["Its lists, brands and history moved here."] }
    case "VALIDATED":
      return {
        title: `Validated: ${CATEGORY_LABELS[str(d.category)] ?? str(d.category).toLowerCase()}`,
        lines: d.jobName ? [`Job: ${str(d.jobName)}`] : [],
      }
    case "CONSENT_GIVEN":
      return {
        title: `Consent given to ${e.brand?.name ?? str(d.brandName)}`,
        lines: [
          `${CONSENT_TYPE_LABELS[d.consentType as ConsentType] ?? str(d.consentType)} consent, wording v${str(d.version)}${d.title ? ` (${str(d.title)})` : ""}`,
          ["Source: " + str(d.source), d.ip ? `IP ${str(d.ip)}` : null, d.form ? `Form: ${str(d.form)}` : null].filter(Boolean).join(" · "),
          ...(d.expiresAt ? [`Ends ${str(d.expiresAt).slice(0, 10)}`] : []),
        ],
      }
    case "BLOCKED":
    case "UNBLOCKED": {
      const scope = scopeText({ scope: d.scope as BlockScope, brand: e.brand ?? (d.brandName ? { name: str(d.brandName) } : undefined) })
      const reason = REASON_LABELS[d.reason as BlockReason] ?? str(d.reason)
      const lines = [e.type === "BLOCKED" && d.source === "VALIDATION"
        ? `Our SMTP check found no such mailbox${d.jobName ? ` (job ${str(d.jobName)})` : ""}` : null,
      d.note ? `Reason: ${str(d.note)}` : null].filter((l): l is string => !!l)
      return { title: `${e.type === "BLOCKED" ? "Blocked" : "Unblocked"}: ${reason} · ${scope}`, lines }
    }
    case "TAGGED":
    case "UNTAGGED":
      return {
        title: `${e.type === "TAGGED" ? "Tagged" : "Untagged"} ${str(d.tag)}`,
        lines: d.via === "BULK" ? ["With many contacts at once"] : [],
      }
    default:
      return { title: str(e.type), lines: [] }
  }
}
