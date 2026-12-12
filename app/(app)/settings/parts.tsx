import { Lock } from "lucide-react"
import type { ReactNode } from "react"

import type { Preferences, SwitchKey } from "@/lib/preferences"

// Shared by Settings › General, Account and Security: the texts, option lists
// and layout pieces (a section title with a thin line, rows divided by
// hairlines, label + help on the left, the control on the right).

export const SETTINGS_PAGES = [
  { label: "General", href: "/settings/general" },
  { label: "Account", href: "/settings/account" },
  { label: "Security", href: "/settings/security" },
] as const

type Template = Preferences["template"]

export const TEMPLATES: { id: Template; name: string }[] = [
  { id: "masterdb", name: "MasterDB" },
  { id: "claude", name: "Claude" },
  { id: "supabase", name: "Supabase" },
  { id: "modern-minimal", name: "Modern Minimal" },
  { id: "ocean-breeze", name: "Ocean Breeze" },
  { id: "sage-garden", name: "Sage Garden" },
]
export const templateName = (id: Template) => TEMPLATES.find((t) => t.id === id)?.name ?? "MasterDB"

export const MODES: { id: Preferences["theme"]; name: string }[] = [
  { id: "light", name: "Light" },
  { id: "dark", name: "Dark" },
  { id: "system", name: "System" },
]

/** Corners in px: control, card. Pill = round controls. */
export const SHAPES: { id: Preferences["shape"]; name: string; note: string; ctl: number; card: number; squircle?: boolean }[] = [
  { id: "soft", name: "Soft", note: "6px", ctl: 6, card: 8 },
  { id: "medium", name: "Medium", note: "8px · today", ctl: 8, card: 10 },
  { id: "rounded", name: "Rounded", note: "10px", ctl: 10, card: 12 },
  { id: "smooth", name: "Smooth", note: "14px squircle", ctl: 14, card: 16, squircle: true },
  { id: "pill", name: "Pill", note: "Round controls", ctl: 999, card: 12 },
]

export const FONTS: { id: Preferences["font"]; name: string; family: string }[] = [
  { id: "plus-jakarta", name: "Jakarta", family: "var(--font-jakarta)" },
  { id: "geist", name: "Geist", family: "var(--font-geist)" },
  { id: "dm-sans", name: "DM Sans", family: "var(--font-dm-sans)" },
  { id: "manrope", name: "Manrope", family: "var(--font-manrope)" },
  { id: "poppins", name: "Poppins", family: "var(--font-poppins)" },
  { id: "outfit", name: "Outfit", family: "var(--font-outfit)" },
  { id: "figtree", name: "Figtree", family: "var(--font-figtree)" },
  { id: "space-grotesk", name: "Space Grotesk", family: "var(--font-space-grotesk)" },
]

export const TEXT_SIZES: { id: Preferences["textSize"]; label: string }[] = [
  { id: "sm", label: "Small" },
  { id: "md", label: "Default" },
  { id: "lg", label: "Large" },
]

export const DENSITIES: { id: Preferences["density"]; label: string }[] = [
  { id: "comfortable", label: "Comfortable" },
  { id: "compact", label: "Compact" },
]

export const COPY = {
  mode: { label: "Mode", help: "Light, dark, or follow your device." },
  accent: {
    label: "Accent colour",
    help: (t: Template) => `Buttons, the open page, badges, focus ring. “Template” uses ${templateName(t)}’s own colour; “+” saves a hex colour (8 at most).`,
  },
  template: { label: "Template", help: "A full colour theme. Shape, font and size stay yours." },
  shape: { label: "Shape", help: "Corners of cards, buttons, fields and menu items." },
  font: { label: "Font", help: "8 fonts. Each tile is written in its own font." },
  textSize: { label: "Text size", help: "Bigger or smaller text everywhere." },
  density: { label: "Density", help: "Height of rows in tables, menus and lists." },
}

export const SWITCHES: { key: SwitchKey; label: string; help: string }[] = [
  { key: "reduceMotion", label: "Reduce motion", help: "No slides or fades. On by itself when your device asks for it." },
  { key: "activeMarker", label: "Active item marker", help: "A thin line on the left of the open page in the section menu." },
  { key: "menuOpenOnHover", label: "Open folded menu on hover", help: "When the section menu is folded to icons, it opens while your mouse is on it." },
  { key: "stickyHeaders", label: "Sticky table headers", help: "Column titles stay on top while you scroll a table." },
  { key: "showTooltips", label: "Show tooltips", help: "Small hints when you point at icons and buttons. The main menu keeps its names." },
  { key: "showNavCounts", label: "Show counters in the menu", help: "Numbers such as “3 ready” next to a page in the section menu." },
]

/** The title, then a thin line to the right edge; the rows under it. No cards. */
export function Section({ id, title, aside, children }: { id: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="st-section" aria-labelledby={`${id}-title`}>
      <div className="st-section-head">
        <h2 id={`${id}-title`}>{title}</h2>
        <span aria-hidden className="st-line" />
        {aside}
      </div>
      <div className="st-rows">{children}</div>
    </section>
  )
}

/** `changed`: a tiny dot after the title (a change not saved yet). */
export function RowLabel({ label, help, changed }: { label: string; help?: ReactNode; changed?: boolean }) {
  return (
    <div className="st-label">
      <div className="st-label-t">
        {label}
        {changed && <span role="img" aria-label="Not saved" className="st-dot" />}
      </div>
      {help && <div className="st-help">{help}</div>}
    </div>
  )
}

/** Label + help on the left, the control on the right (phone: under it). `below`: full width under the row. */
export function Row({ label, help, changed, inline, below, children }: {
  label: string; help?: ReactNode; changed?: boolean; inline?: boolean; below?: ReactNode; children?: ReactNode
}) {
  return (
    <div className="st-row-wrap">
      <div className={`st-row${inline ? " inline" : ""}`}>
        <RowLabel label={label} help={help} changed={changed} />
        {children != null && children !== false && <div className="st-control">{children}</div>}
      </div>
      {below && <div className="st-below">{below}</div>}
    </div>
  )
}

/** Label + help on top, the tiles under it. */
export function Picker({ label, help, changed, children }: { label: string; help: string; changed?: boolean; children: ReactNode }) {
  return (
    <div className="st-picker">
      <RowLabel label={label} help={help} changed={changed} />
      {children}
    </div>
  )
}

/** Why a value can't be changed here: a small lock and the reason. */
export function LockNote({ text }: { text: string }) {
  return <span className="st-lock"><Lock aria-hidden />{text}</span>
}

export function PageHead({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="page-head st-head">
      <div>
        <h1>{title}</h1>
        <p className="st-desc">{description}</p>
      </div>
      {action && <div className="actions">{action}</div>}
    </div>
  )
}
