import { countries } from "country-flag-icons"

/**
 * Countries for list forms: ISO 3166 two-letter codes (those with a flag in
 * public/flags, copied from the MIT package country-flag-icons) and their
 * English names. A list stores the name; the flag is found from it.
 */
const names = new Intl.DisplayNames(["en"], { type: "region" })

export type Country = { code: string; name: string }

export const COUNTRIES: Country[] = countries
  .filter((c) => /^[A-Z]{2}$/.test(c))
  .map((code) => ({ code, name: names.of(code) ?? code }))
  .filter((c) => c.name !== c.code)
  .sort((a, b) => a.name.localeCompare(b.name))

/** Code of a stored country (its name, or a code), or null for free text that matches none. */
export function countryCode(value: string | null | undefined): string | null {
  const v = value?.trim().toLowerCase()
  if (!v) return null
  return COUNTRIES.find((c) => c.name.toLowerCase() === v || c.code.toLowerCase() === v)?.code ?? null
}
