import { countryCode } from "@/lib/countries"

/** A country's flag from flagcdn.com (free, no key; 3:2 SVG). Decorative: the name is always shown next to it. */
export function Flag({ code }: { code: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- tiny SVGs from a CDN, no optimisation needed
  return <img className="flag" src={`https://flagcdn.com/${code.toLowerCase()}.svg`} alt="" width={18} height={12} loading="lazy" />
}

/** A stored country with its flag when it is a known one; "—" when empty. */
export function CountryName({ value }: { value: string | null | undefined }) {
  if (!value) return <span className="muted">—</span>
  const code = countryCode(value)
  return <span className="country">{code && <Flag code={code} />}{value}</span>
}
