"use client"

import { Check, Plus, X } from "lucide-react"
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react"

import { usePrefs, type PrefField } from "@/components/md/preferences"
import { useToast } from "@/components/md/toast"
import { ApiError } from "@/lib/api"
import { customShades, MAX_CUSTOM_ACCENTS, parseHex, readableOn, type Preferences } from "@/lib/preferences"

import {
  COPY, DENSITIES, FONTS, MODES, PageHead, Picker, Row, RowLabel, Section, SHAPES, SWITCHES, TEMPLATES, TEXT_SIZES,
} from "../parts"

// Settings › General: the signed-in user's OWN look, saved to their account.
// Choices wait for "Save changes" (the app keeps the saved look until then);
// leaving the page drops them. Nothing here changes another user's screen.

type Template = Preferences["template"]

const FIELD_NAMES: Record<PrefField, string> = {
  theme: COPY.mode.label,
  accent: COPY.accent.label,
  customAccents: "Saved colours",
  template: COPY.template.label,
  shape: COPY.shape.label,
  font: COPY.font.label,
  textSize: COPY.textSize.label,
  density: COPY.density.label,
  ...(Object.fromEntries(SWITCHES.map((w) => [w.key, w.label])) as Record<(typeof SWITCHES)[number]["key"], string>),
}

/** "Mode not saved", "Template, Shape and Font not saved", "Template, Shape, Font and 3 more not saved". */
export function notSavedLine(names: string[]) {
  if (names.length === 1) return `${names[0]} not saved`
  const head = names.length <= 3 ? names.slice(0, -1).join(", ") : names.slice(0, 3).join(", ")
  const tail = names.length <= 3 ? names[names.length - 1] : `${names.length - 3} more`
  return `${head} and ${tail} not saved`
}

export function GeneralSettings() {
  const { draft: prefs, setPref, setPrefs, changed, commit, discard, reset } = usePrefs()
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = (k: PrefField) => changed.includes(k)
  // In page order.
  const names = (Object.keys(FIELD_NAMES) as PrefField[]).filter((k) => changed.includes(k)).map((k) => FIELD_NAMES[k])
  const count = names.length

  useEffect(() => {
    document.title = "General · Settings · MasterDB"
  }, [])
  // Leaving the page drops the choices not saved (the app never showed them).
  useEffect(() => discard, [discard])
  // Leaving the browser tab with changes asks first.
  useEffect(() => {
    if (!count) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [count])

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await commit()
      toast(count === 1 ? "Saved. 1 change." : `Saved. ${count} changes.`)
    } catch (e) {
      setError(e instanceof ApiError ? e.detail : "Couldn't save. Try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page st-page">
      <PageHead title="General" description="How MasterDB looks for you. Saved to your account, on every device. Only you see it."
        action={<button type="button" className="btn sm" onClick={reset}>Reset to defaults</button>} />

      <Section id="colour" title="Theme & colour">
        <div className="st-colour-top">
          <Picker label={COPY.mode.label} help={COPY.mode.help} changed={dirty("theme")}>
            <Tiles label={COPY.mode.label} cols="mode" value={prefs.theme} onChange={(v) => setPref("theme", v)}
              options={MODES.map((m) => ({ id: m.id, name: m.name, preview: <ModePreview mode={m.id} template={prefs.template} /> }))} />
          </Picker>
          <Picker label={COPY.accent.label} help={COPY.accent.help(prefs.template)} changed={dirty("accent") || dirty("customAccents")}>
            <AccentPicker value={prefs.accent} saved={prefs.customAccents} template={prefs.template}
              onChange={(accent, customAccents) => setPrefs(customAccents ? { accent, customAccents } : { accent })} />
          </Picker>
        </div>
        <Picker label={COPY.template.label} help={COPY.template.help} changed={dirty("template")}>
          <TemplateTiles value={prefs.template} onChange={(v) => v !== prefs.template && setPrefs({ template: v, accent: "auto" })} />
        </Picker>
      </Section>

      <Section id="layout" title="Layout">
        <Picker label={COPY.shape.label} help={COPY.shape.help} changed={dirty("shape")}>
          <Tiles label={COPY.shape.label} cols="shape" value={prefs.shape} onChange={(v) => setPref("shape", v)}
            options={SHAPES.map((s) => ({ id: s.id, name: s.name, note: s.note, preview: <ShapePreview shape={s} /> }))} />
        </Picker>
      </Section>

      <Section id="text" title="Text">
        <div className="st-text-grid">
          <div className="st-text-left">
            <Picker label={COPY.font.label} help={COPY.font.help} changed={dirty("font")}>
              <Tiles label={COPY.font.label} cols="font" narrow value={prefs.font} onChange={(v) => setPref("font", v)}
                options={FONTS.map((f) => ({
                  id: f.id, name: f.name, font: f.family,
                  preview: (
                    <span className="st-font-sample" style={{ fontFamily: f.family }}>
                      <b>Aa</b><span>Toronto 09:40</span>
                    </span>
                  ),
                }))} />
            </Picker>
            <div className="st-row">
              <RowLabel label={COPY.textSize.label} help={COPY.textSize.help} changed={dirty("textSize")} />
              <Segmented label={COPY.textSize.label} value={prefs.textSize} onChange={(v) => setPref("textSize", v)} options={TEXT_SIZES} />
            </div>
          </div>
          <TextPreview font={FONTS.find((f) => f.id === prefs.font)?.family} size={prefs.textSize} />
        </div>
      </Section>

      <Section id="comfort" title="Comfort">
        <Row label={COPY.density.label} help={COPY.density.help} changed={dirty("density")}>
          <Segmented label={COPY.density.label} value={prefs.density} onChange={(v) => setPref("density", v)} options={DENSITIES} />
        </Row>
        {SWITCHES.map((s) => (
          <Row key={s.key} label={s.label} help={s.help} changed={dirty(s.key)} inline>
            <span className="st-switch-wrap">
              {s.key === "activeMarker" && <MarkerSample on={prefs.activeMarker} />}
              <input type="checkbox" role="switch" className="switch" aria-label={s.label} checked={prefs[s.key]}
                onChange={(e) => setPref(s.key, e.target.checked)} />
            </span>
          </Row>
        ))}
      </Section>

      {count > 0 && (
        <div className="savebar st-savebar" role="region" aria-label="Changes not saved">
          <span className="st-savebar-t">
            <span className="st-hide-sm">{notSavedLine(names)}</span>
            <span className="st-show-sm">{count === 1 ? "1 change not saved" : `${count} changes not saved`}</span>
            {error && <span className="st-savebar-err" role="alert">{error}</span>}
          </span>
          <button type="button" className="btn" onClick={() => { setError(null); discard() }} disabled={saving}>Discard</button>
          <button type="button" className="btn primary" onClick={() => void save()} disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      )}
    </div>
  )
}

// ---------- controls ----------

/** Arrow keys move (and select) inside a radio group; only the selected one is in the Tab order. */
function useArrowKeys<T extends string>(ids: readonly T[], value: T, onChange: (v: T) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const onKeyDown = (event: KeyboardEvent) => {
    const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[event.key]
    if (!step) return
    event.preventDefault()
    const index = (ids.indexOf(value) + step + ids.length) % ids.length
    onChange(ids[index])
    refs.current[index]?.focus()
  }
  /** The ref callback of option i (arrow keys move the focus to it). */
  const bind = (i: number) => (el: HTMLButtonElement | null) => {
    refs.current[i] = el
  }
  return { bind, onKeyDown }
}

function Radio({ on }: { on: boolean }) {
  return <span aria-hidden className={`st-radio${on ? " on" : ""}`}>{on && <i />}</span>
}

type TileOption<T extends string> = { id: T; name: string; note?: string; font?: string; preview: ReactNode }

function Tiles<T extends string>({ label, cols, narrow, value, onChange, options }: {
  label: string; cols: "mode" | "shape" | "font"; narrow?: boolean; value: T; onChange: (v: T) => void; options: TileOption<T>[]
}) {
  const keys = useArrowKeys(options.map((o) => o.id), value, onChange)
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={keys.onKeyDown} className={`st-tiles st-cols-${cols}`}>
      {options.map((o, i) => {
        const on = o.id === value
        return (
          <button key={o.id} ref={keys.bind(i)} type="button" role="radio" aria-checked={on}
            tabIndex={on ? 0 : -1} onClick={() => onChange(o.id)} className={`st-tile${on ? " on" : ""}`}>
            <span aria-hidden className="st-tile-preview">{o.preview}</span>
            <span className={`st-inner${narrow ? " narrow" : ""}`}>
              <span className="st-inner-radio"><Radio on={on} /></span>
              <span className="st-inner-text">
                <span className={`st-tile-name${narrow ? " narrow" : ""}`} style={o.font ? { fontFamily: o.font } : undefined}>{o.name}</span>
                {o.note && <span className="st-tile-note">{o.note}</span>}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

function Segmented<T extends string>({ label, value, onChange, options }: {
  label: string; value: T; onChange: (v: T) => void; options: readonly { id: T; label: ReactNode }[]
}) {
  const keys = useArrowKeys(options.map((o) => o.id), value, onChange)
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={keys.onKeyDown} className="st-seg">
      {options.map((o, i) => {
        const on = o.id === value
        return (
          <button key={o.id} ref={keys.bind(i)} type="button" role="radio" aria-checked={on}
            tabIndex={on ? 0 : -1} onClick={() => onChange(o.id)} className={on ? "on" : ""}>
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

// ---------- theme & colour ----------

function TemplateTiles({ value, onChange }: { value: Template; onChange: (v: Template) => void }) {
  const keys = useArrowKeys(TEMPLATES.map((t) => t.id), value, onChange)
  return (
    <div role="radiogroup" aria-label="Template" onKeyDown={keys.onKeyDown} className="st-tiles st-cols-template">
      {TEMPLATES.map((t, i) => {
        const on = t.id === value
        return (
          <button key={t.id} ref={keys.bind(i)} type="button" role="radio" aria-checked={on}
            tabIndex={on ? 0 : -1} onClick={() => onChange(t.id)} className={`st-tile st-tpl${on ? " on" : ""}`}>
            <span className="st-tpl-previews"><TemplatePreview id={t.id} /></span>
            <span className="st-inner center">
              <span className="st-tpl-name">{t.name}</span>
              {t.id === "masterdb" && <span className="st-chip">Default</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** A tiny app in the template's own colours, in the current light/dark mode. */
function TemplatePreview({ id }: { id: Template }) {
  return (
    <>
      {(["light", "dark"] as const).map((mode) => (
        <span key={mode} aria-hidden data-tpl={id} data-mode={mode} className={`st-tpl-preview only-${mode}`}>
          <span className="st-tpl-side">
            <i className="acc" /><i /><i />
          </span>
          <span className="st-tpl-main">
            <span className="st-tpl-card"><i className="t1" /><i className="t2" /></span>
            <span className="st-tpl-row">
              <i className="btn-dot" />
              {[1, 2, 3, 4].map((n) => <i key={n} className="chart" style={{ background: `var(--chart-${n})` }} />)}
            </span>
          </span>
        </span>
      ))}
    </>
  )
}

/** Mode tiles: a soft skeleton of the app in that mode's colours (System = half and half). */
function ModePreview({ mode, template }: { mode: Preferences["theme"]; template: Template }) {
  if (mode === "system") {
    return (
      <span className="st-mini-box st-split">
        <span><Skeleton dark={false} template={template} /></span>
        <span className="right"><Skeleton dark template={template} /></span>
      </span>
    )
  }
  return <Skeleton dark={mode === "dark"} template={template} />
}

function Skeleton({ dark, template }: { dark: boolean; template: Template }) {
  return (
    <span data-tpl={template} data-mode={dark ? "dark" : "light"} className="st-mini-box st-skel">
      <span className="st-skel-top" />
      <span className="st-skel-body">
        <span className="st-skel-side"><i className="b1" /><i className="b2" /><i className="b3" /></span>
        <span className="st-skel-page">
          <i className="b4" />
          <span className="st-skel-cards"><i /><i /></span>
        </span>
      </span>
    </span>
  )
}

/**
 * Round swatches: "Template" (its own colour), the saved colours (8 at most),
 * then a dashed "+" that opens a small hex field. Each saved colour has a ×
 * (hover, or the Delete key) that removes it; removing the chosen one goes back
 * to Template.
 */
function AccentPicker({ value, saved, template, onChange }: {
  value: Preferences["accent"]; saved: Preferences["customAccents"]; template: Template
  onChange: (accent: Preferences["accent"], customAccents?: Preferences["customAccents"]) => void
}) {
  const full = saved.length >= MAX_CUSTOM_ACCENTS
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const [error, setError] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const typed = parseHex(text)
  const ids = ["auto", ...saved] as Preferences["accent"][]
  const keys = useArrowKeys(ids, value, (id) => onChange(id))

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [open])

  function openAdd() {
    setText("")
    setError(false)
    setOpen(true)
    setTimeout(() => field.current?.focus(), 30)
  }
  function apply() {
    if (!typed) {
      setError(true)
      field.current?.focus()
      return
    }
    if (saved.includes(typed)) onChange(typed)
    else onChange(typed, [...saved, typed].slice(-MAX_CUSTOM_ACCENTS))
    setOpen(false)
  }
  function remove(hex: `#${string}`) {
    onChange(value === hex ? "auto" : value, saved.filter((h) => h !== hex))
  }

  return (
    <div className="st-accents">
      <div role="radiogroup" aria-label={COPY.accent.label} onKeyDown={keys.onKeyDown} className="st-swatches">
        <div className="st-swatch">
          <button ref={keys.bind(0)} type="button" role="radio" aria-checked={value === "auto"}
            aria-label="Template" tabIndex={value === "auto" ? 0 : -1} onClick={() => onChange("auto")}
            className={`st-swatch-dot${value === "auto" ? " on" : ""}`}>
            {(["light", "dark"] as const).map((mode) => (
              <span key={mode} data-tpl={template} data-mode={mode} className={`st-swatch-fill auto only-${mode}`}>
                {value === "auto" && <Check aria-hidden />}
              </span>
            ))}
          </button>
          <span className={`st-swatch-name${value === "auto" ? " on" : ""}`}>Template</span>
        </div>
        {saved.map((hex, i) => {
          const on = value === hex
          return (
            <div key={hex} className="st-swatch has-x">
              <button ref={keys.bind(i + 1)} type="button" role="radio" aria-checked={on}
                aria-label={`Saved colour ${hex}`} tabIndex={on ? 0 : -1} onClick={() => onChange(hex)}
                onKeyDown={(e) => { if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(hex) } }}
                className={`st-swatch-dot${on ? " on" : ""}`}>
                <span className="st-swatch-fill" style={{ background: customShades(hex).hex, color: readableOn(hex) } as CSSProperties}>
                  {on && <Check aria-hidden />}
                </span>
              </button>
              <span className={`st-swatch-name${on ? " on" : ""}`}>{hex}</span>
              <button type="button" className="st-swatch-x" aria-label={`Delete colour ${hex}`} title="Delete colour" tabIndex={-1}
                onClick={() => remove(hex)}><X aria-hidden /></button>
            </div>
          )
        })}
      </div>
      {!full && (
        <div className="st-swatch st-add" ref={box}>
          <button type="button" aria-label="Add a colour" aria-expanded={open} onClick={() => (open ? setOpen(false) : openAdd())}
            className="st-swatch-dot dashed"><Plus aria-hidden /></button>
          <span className="st-swatch-name">Add</span>
          {open && (
            <div className="st-pop" role="dialog" aria-label="Add a colour">
              <div className="st-pop-row">
                <span className="st-pop-input">
                  <span className={`st-pop-swatch${typed ? "" : " empty"}`} style={typed ? { background: typed } : undefined} />
                  <input ref={field} className="input mono" aria-label="Hex code" aria-invalid={error || undefined}
                    placeholder="#ff6b45" maxLength={7} spellCheck={false} autoComplete="off" value={text}
                    onChange={(e) => { setText(e.target.value); setError(false) }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { e.preventDefault(); apply() }
                      if (e.key === "Escape") setOpen(false)
                    }} />
                </span>
                <button type="button" className="btn primary sm icon-only" aria-label="Apply" onClick={apply}><Check aria-hidden /></button>
              </div>
              {error && <p className="st-pop-err">3 or 6 hex digits, like #ff6b45</p>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ---------- previews ----------

/** A card with a field, a button and a chip, at that shape's corners. */
function ShapePreview({ shape }: { shape: (typeof SHAPES)[number] }) {
  const sq = shape.squircle ? ({ cornerShape: "squircle" } as CSSProperties) : {}
  const ctl = shape.ctl >= 999 ? "999px" : `${shape.ctl / 16}rem`
  return (
    <span className="st-shape" style={{ borderRadius: `${shape.card / 16}rem`, ...sq }}>
      <span className="st-shape-field" style={{ borderRadius: ctl, ...sq }}>jane@example.com</span>
      <span className="st-shape-row">
        <span className="st-shape-btn" style={{ borderRadius: ctl, ...sq }}>Save</span>
        <span className="st-shape-chip">Valid</span>
      </span>
    </span>
  )
}

/** A live sample in the chosen font and size. */
function TextPreview({ font, size }: { font?: string; size: Preferences["textSize"] }) {
  const scale = size === "sm" ? 0.92 : size === "lg" ? 1.08 : 1
  return (
    <div className="st-preview" style={{ fontFamily: font, fontSize: `${scale}em` }}>
      <p className="st-preview-k">Preview</p>
      <p className="st-preview-t">Jane Cooper</p>
      <p><span className="st-shape-chip">Valid</span></p>
      <p className="st-preview-b">jane.cooper@example.com · Northwind Loans</p>
      <p className="st-preview-s">Consent given 12 Nov 2026 · Source: web form</p>
      <p className="st-preview-f">Imported from contacts-november.csv · 3 tags</p>
    </div>
  )
}

/** The "General" menu item, with or without the marker line. */
function MarkerSample({ on }: { on: boolean }) {
  return <span aria-hidden className={`st-marker${on ? " on" : ""}`}>General</span>
}
