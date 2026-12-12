/**
 * Each user's own look (Settings › General), saved to their account:
 * GET / PUT /api/v1/account/preferences, and `preferences` in /auth/me. It
 * applies to that user only: there is no owner-chosen or workspace-wide look.
 * The first value of each list is the default (today's MasterDB look). A copy
 * lives in the `md_prefs` cookie so the <head> script paints the right look
 * before React (no flash); logout clears it and the sign-in pages ignore it.
 */

export const PREF_CHOICES = {
  theme: ["light", "dark", "system"],
  template: ["masterdb", "claude", "supabase", "modern-minimal", "ocean-breeze", "sage-garden"],
  shape: ["medium", "soft", "rounded", "smooth", "pill"],
  font: ["plus-jakarta", "geist", "dm-sans", "manrope", "poppins", "outfit", "figtree", "space-grotesk"],
  textSize: ["md", "sm", "lg"],
  density: ["comfortable", "compact"],
} as const

export const PREF_VERSION = 1

type Choices = typeof PREF_CHOICES
export type PrefKey = keyof Choices
/** "auto" = the template's own colour; else a saved colour "#rrggbb" (lower case). */
export type Accent = "auto" | `#${string}`
export type SwitchKey = "reduceMotion" | "activeMarker" | "menuOpenOnHover" | "stickyHeaders" | "showTooltips" | "showNavCounts"

export type Preferences = {
  version: number
  accent: Accent
  /** The user's saved colours (newest last, at most 8). */
  customAccents: `#${string}`[]
} & { [K in PrefKey]: Choices[K][number] } & { [K in SwitchKey]: boolean }

/** On/off settings and their defaults. */
export const SWITCH_DEFAULTS: Record<SwitchKey, boolean> = {
  reduceMotion: false,
  activeMarker: false,
  menuOpenOnHover: false,
  stickyHeaders: true,
  showTooltips: true,
  showNavCounts: true,
}

export const DEFAULT_PREFS: Preferences = {
  version: PREF_VERSION,
  theme: "light",
  template: "masterdb",
  accent: "auto",
  customAccents: [],
  shape: "medium",
  font: "plus-jakarta",
  textSize: "md",
  density: "comfortable",
  ...SWITCH_DEFAULTS,
}

export const PREFS_COOKIE = "md_prefs"
/** The user's other tabs follow a save at once. */
export const PREFS_CHANNEL = "md_prefs"
export const MAX_CUSTOM_ACCENTS = 8

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i

/** "b4461f", "#B44" → "#b4461f", "#bb4444"; null when it is not a hex code. */
export function parseHex(input: string): `#${string}` | null {
  const m = HEX.exec(input.trim())
  if (!m) return null
  const d = m[1].toLowerCase()
  return `#${d.length === 3 ? d.replace(/./g, (c) => c + c) : d}`
}

export function normalizeCustomAccents(value: unknown): `#${string}`[] {
  if (!Array.isArray(value)) return []
  const out: `#${string}`[] = []
  for (const v of value) {
    const hex = typeof v === "string" ? parseHex(v) : null
    if (hex && !out.includes(hex)) out.push(hex)
    if (out.length === MAX_CUSTOM_ACCENTS) break
  }
  return out
}

/** Any input → a valid object: unknown or missing values become the default. */
export function normalizePrefs(raw: unknown): Preferences {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const out: Record<string, unknown> = {
    version: PREF_VERSION,
    accent: (typeof src.accent === "string" && parseHex(src.accent)) || "auto",
    customAccents: normalizeCustomAccents(src.customAccents),
  }
  for (const [key, def] of Object.entries(SWITCH_DEFAULTS)) out[key] = typeof src[key] === "boolean" ? src[key] : def
  for (const key of Object.keys(PREF_CHOICES) as PrefKey[]) {
    const allowed = PREF_CHOICES[key] as readonly string[]
    const v = src[key]
    out[key] = typeof v === "string" && allowed.includes(v) ? v : allowed[0]
  }
  return out as Preferences
}

/** The <html> attributes for a look: prefs.css does the rest. null = attribute removed. */
export function prefAttributes(p: Preferences, dark: boolean): Record<string, string | null> {
  return {
    "data-theme": dark ? "dark" : "light",
    "data-theme-choice": p.theme,
    "data-template": p.template === "masterdb" ? null : p.template,
    "data-accent": p.accent === "auto" ? null : "custom",
    "data-shape": p.shape,
    "data-font": p.font,
    "data-text-size": p.textSize,
    "data-density": p.density,
    "data-reduce-motion": p.reduceMotion ? "true" : null,
    "data-marker": p.activeMarker ? "on" : "off",
    "data-menu-hover": p.menuOpenOnHover ? "on" : "off",
    "data-sticky-headers": p.stickyHeaders ? "on" : "off",
    "data-tooltips": p.showTooltips ? "on" : "off",
    "data-nav-counts": p.showNavCounts ? "on" : "off",
  }
}

export function isDark(p: Preferences): boolean {
  return p.theme === "dark" || (p.theme === "system" && typeof window !== "undefined"
    && window.matchMedia("(prefers-color-scheme: dark)").matches)
}

/** Puts a look on <html>. The same steps exist as text in APPLY_JS (before React). */
export function applyPrefs(p: Preferences) {
  const html = document.documentElement
  const dark = isDark(p)
  html.style.colorScheme = dark ? "dark" : "light"
  for (const [name, value] of Object.entries(prefAttributes(p, dark))) {
    if (value === null) html.removeAttribute(name)
    else html.setAttribute(name, value)
  }
  if (p.accent === "auto") html.style.removeProperty("--md-accent")
  else html.style.setProperty("--md-accent", p.accent)
}

export function writePrefsCookie(p: Preferences) {
  document.cookie = `${PREFS_COOKIE}=${encodeURIComponent(JSON.stringify(p))}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`
}

export function clearPrefsCookie() {
  document.cookie = `${PREFS_COOKIE}=; path=/; max-age=0; samesite=lax`
}

/** Sign-in pages always show the default look (a shared computer never shows the last user's). */
export const SIGN_IN_PATHS = ["/login", "/accept-invite", "/forgot-password", "/reset-password", "/session-expired"]

// ---- The same logic as text, for the <head> script (runs before paint) ----

const APPLY_JS = `function(p){var e=document.documentElement,d=p.theme==="dark"||(p.theme==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);e.style.colorScheme=d?"dark":"light";var a={"data-theme":d?"dark":"light","data-theme-choice":p.theme,"data-template":p.template==="masterdb"?null:p.template,"data-accent":p.accent==="auto"?null:"custom","data-shape":p.shape,"data-font":p.font,"data-text-size":p.textSize,"data-density":p.density,"data-reduce-motion":p.reduceMotion?"true":null,"data-marker":p.activeMarker?"on":"off","data-menu-hover":p.menuOpenOnHover?"on":"off","data-sticky-headers":p.stickyHeaders?"on":"off","data-tooltips":p.showTooltips?"on":"off","data-nav-counts":p.showNavCounts?"on":"off"};for(var k in a){if(a[k]===null)e.removeAttribute(k);else e.setAttribute(k,a[k]);}if(p.accent==="auto")e.style.removeProperty("--md-accent");else e.style.setProperty("--md-accent",p.accent);}`

const NORMALIZE_JS = `function(r){var c=${JSON.stringify(PREF_CHOICES)},s=${JSON.stringify(SWITCH_DEFAULTS)},o={version:${PREF_VERSION}};r=r&&typeof r==="object"?r:{};for(var k in c){o[k]=c[k].indexOf(r[k])>=0?r[k]:c[k][0];}for(var w in s){o[w]=typeof r[w]==="boolean"?r[w]:s[w];}var h=typeof r.accent==="string"?/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(r.accent.trim()):null,d=h?h[1].toLowerCase():"";o.accent=h?"#"+(d.length===3?d.replace(/./g,function(x){return x+x;}):d):"auto";return o;}`

/**
 * <head> of every page: the cookie copy (only behind the login), else the
 * defaults. Every value is checked against the allow-lists first.
 */
export const PREFS_SCRIPT = `(function(){try{var a=${APPLY_JS},n=${NORMALIZE_JS},r=null,p=location.pathname,o=${JSON.stringify(SIGN_IN_PATHS)}.some(function(s){return p===s||p.indexOf(s+"/")===0;});var m=!o&&document.cookie.match(/(?:^|; )${PREFS_COOKIE}=([^;]*)/);if(m){try{r=JSON.parse(decodeURIComponent(m[1]));}catch(x){}}a(n(r));}catch(x){}})();`

/** Light/dark halves of a saved colour as applied (same rule as prefs.css). */
export const customShades = (hex: string) => ({
  hex,
  l: `oklch(from ${hex} min(l, 0.62) c h)`,
  d: `oklch(from ${hex} max(l, 0.7) c h)`,
})

/** White or near-black text on a colour. */
export function readableOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const lin = (c: number) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const y = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  return y > 0.4 ? "#1a1a1a" : "#ffffff"
}
