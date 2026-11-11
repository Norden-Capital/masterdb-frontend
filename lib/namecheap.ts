/**
 * Several Namecheap accounts (backend V21, 2026-11-10): shapes and small
 * helpers, kept apart from lib/types.ts. Free of React so `npm test` checks them.
 */

/** GET /api/v1/dns/namecheap/accounts (one row). Never the key, only `apiKeySet`. */
export type NamecheapAccountItem = {
  publicId: string
  label: string
  apiUser: string
  username: string
  apiKeySet: boolean
  /** The IP actually sent as ClientIp: the account's own, or the server's. */
  clientIp: string
  customClientIp: boolean
  environment: "production" | "sandbox"
  createdAt: string
  updatedAt: string
  lastTest?: { at: string; ok: boolean; message: string }
  /** Domains read and written through this account. */
  domainCount: number
}

/** On every domain: the account its records go through; absent = not linked (can't be written). */
export type AccountLink = { publicId: string; label: string }

export type WithAccount = { namecheapAccount?: AccountLink }

/** Body of POST/PUT /api/v1/dns/namecheap/accounts. Blank key = keep (required when adding). */
export type AccountInput = {
  label: string
  apiUser: string
  username: string
  apiKey: string
  clientIp: string
  environment: "production" | "sandbox"
}

export function emptyInput(): AccountInput {
  return { label: "", apiUser: "", username: "", apiKey: "", clientIp: "", environment: "production" }
}

/** The form, filled from a saved account (the key always starts empty). */
export function inputFrom(a: NamecheapAccountItem): AccountInput {
  return {
    label: a.label, apiUser: a.apiUser, username: a.username, apiKey: "",
    clientIp: a.customClientIp ? a.clientIp : "", environment: a.environment,
  }
}

/** Submit stays off until the required fields are there. */
export function canSave(input: AccountInput, adding: boolean): boolean {
  return input.label.trim() !== "" && input.apiUser.trim() !== "" && (!adding || input.apiKey.trim() !== "")
}

/** The account to preselect in a picker: the only one, else none (the user chooses). */
export function defaultAccount(accounts: readonly { publicId: string }[]): string {
  return accounts.length === 1 ? accounts[0].publicId : ""
}
