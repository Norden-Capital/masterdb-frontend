/**
 * Consent and Do Not Email: the API shapes and their wording, free of React
 * so `npm test` can check them (backend README, "Consent" and "Do Not Email").
 */

export type BlockScope = "GLOBAL" | "WORKSPACE" | "BRAND"
export type BlockReason = "HARD_BOUNCE" | "COMPLAINT" | "SPAM_TRAP" | "UNSUBSCRIBE" | "MANUAL"
export type BlockSource = "MANUAL" | "VALIDATION" | "FEED" | "UNSUBSCRIBE_LINK"

/** An active block as shown on a contact (Contacts list, contact page). */
export type ActiveBlock = {
  publicId: string
  scope: BlockScope
  reason: BlockReason
  brand?: { publicId: string; name: string }
  createdAt: string
}

/** GET /api/v1/do-not-email items. */
export type Block = {
  publicId: string
  email: string
  scope: BlockScope
  brand?: { publicId: string; name: string }
  reason: BlockReason
  source: BlockSource
  note?: string
  createdAt: string
  createdBy?: string
  active: boolean
  removedAt?: string
  removedBy?: string
  removedNote?: string
  /** Set when the address is a contact of this workspace. */
  contactId?: string
}

export const REASON_LABELS: Record<BlockReason, string> = {
  HARD_BOUNCE: "Hard bounce", COMPLAINT: "Complaint", SPAM_TRAP: "Spam trap", UNSUBSCRIBE: "Unsubscribed",
  MANUAL: "Manual",
}

export const SCOPE_LABELS: Record<BlockScope, string> = {
  GLOBAL: "All businesses", WORKSPACE: "This business", BRAND: "One brand",
}

export const SOURCE_LABELS: Record<BlockSource, string> = {
  MANUAL: "By hand", VALIDATION: "Our SMTP check", FEED: "Sending feed", UNSUBSCRIBE_LINK: "Unsubscribe link",
}

/** The reasons a person may pick for a scope (the backend refuses the others). */
export function reasonsFor(scope: BlockScope): BlockReason[] {
  return scope === "GLOBAL" ? ["HARD_BOUNCE", "COMPLAINT", "SPAM_TRAP", "MANUAL"] : ["UNSUBSCRIBE", "MANUAL"]
}

/** Where a block applies, in words: "All businesses", "This business", or the brand's name. */
export function scopeText(b: { scope: BlockScope; brand?: { name: string } }): string {
  return b.scope === "BRAND" && b.brand ? `Brand: ${b.brand.name}` : SCOPE_LABELS[b.scope]
}

/** One short line for a block: "Hard bounce · All businesses". */
export function blockText(b: { scope: BlockScope; reason: BlockReason; brand?: { name: string } }): string {
  return `${REASON_LABELS[b.reason] ?? b.reason} · ${scopeText(b)}`
}

/** Only the Owner removes a global block; anyone with DO_NOT_EMAIL:DELETE the others. */
export function canRemove(b: Pick<Block, "scope" | "active">, can: (p: string) => boolean): boolean {
  if (!b.active) return false
  return b.scope === "GLOBAL" ? can("OWNER") : can("DO_NOT_EMAIL:DELETE")
}

// ---- consent -------------------------------------------------------------------------

export type ConsentType = "EXPRESS" | "IMPLIED"
export type ConsentStatus = "NONE" | "VALID" | "EXPIRED" | "WITHDRAWN"

/** GET /api/v1/consent/wordings items. */
export type Wording = {
  publicId: string
  brand: { publicId: string; name: string; archived: boolean }
  version: number
  title: string
  text: string
  consentType: ConsentType
  impliedMonths?: number
  createdAt: string
  createdBy?: string
  latest: boolean
  optIns: number
}

export type ConsentRecord = {
  publicId: string
  brand: { publicId: string; name: string; archived: boolean }
  wordingId: string
  wordingVersion: number
  wordingTitle: string
  consentType: ConsentType
  source: string
  form?: string
  ip?: string
  optedInAt: string
  expiresAt?: string
  note?: string
  recordedAt: string
  recordedBy?: string
}

export type BrandConsent = {
  brand: { publicId: string; name: string; archived: boolean }
  status: ConsentStatus
  latest?: ConsentRecord
  withdrawnAt?: string
  blocked: boolean
  emailable: boolean
}

/** GET /api/v1/contacts/{id}/consent */
export type ContactConsent = { brands: BrandConsent[]; history: ConsentRecord[] }

export const CONSENT_TYPE_LABELS: Record<ConsentType, string> = { EXPRESS: "Express", IMPLIED: "Implied" }

export const STATUS_META: Record<ConsentStatus, { label: string; tone: string }> = {
  VALID: { label: "Consent valid", tone: "green" },
  EXPIRED: { label: "Consent expired", tone: "amber" },
  WITHDRAWN: { label: "Withdrawn (unsubscribed)", tone: "red" },
  NONE: { label: "No consent", tone: "grey" },
}

/** "v2 · Sign-up form" */
export function wordingLabel(w: { version: number; title: string }): string {
  return `v${w.version} · ${w.title}`
}

/** The proof of an opt-in in one line: "Website · IP 203.0.113.7 · quickloans.test/apply". */
export function proofText(r: Pick<ConsentRecord, "source" | "ip" | "form">): string {
  return [r.source, r.ip ? `IP ${r.ip}` : null, r.form ?? null].filter(Boolean).join(" · ")
}
