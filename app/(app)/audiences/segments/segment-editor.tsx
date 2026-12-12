"use client"

import { LoaderCircle } from "lucide-react"
import { useEffect, useMemo, useState } from "react"

import { SheetForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { FieldError } from "@/components/md/ui"
import { api, ApiError, describe } from "@/lib/api"
import {
  cleanDefinition, FRESHNESS_LABELS, type Freshness, parseDomains, type Preview, type SegmentDefinition, type SegmentDetail,
  type TagRef, VALIDATION_LABELS, type ValidationValue,
} from "@/lib/audiences"
import type { BrandOption } from "@/lib/contacts"
import type { ListItem } from "@/lib/lists"
import type { Page } from "@/lib/types"
import { count } from "@/lib/table"

type Option = { publicId: string; name: string }

/** Toggle buttons for a multi-choice field (any of). */
export function Chips<T extends string>({ label, options, value, onChange }: {
  label: string; options: { value: T; label: string }[]; value: T[]; onChange: (v: T[]) => void
}) {
  if (options.length === 0) return null
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div role="group" aria-label={label} style={{ display: "flex", flexWrap: "wrap", gap: "0.375rem" }}>
        {options.map((o) => {
          const on = value.includes(o.value)
          return (
            <button key={o.value} type="button" aria-pressed={on} className={`pill ${on ? "blue" : "grey"}`}
              style={{ cursor: "pointer", fontWeight: on ? 600 : 400 }}
              onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}>{o.label}</button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Add a segment or edit one (a changed filter saves the next version), with a
 * live count of the contacts it matches while you edit.
 */
export function SegmentEditor({ segment, onClose, onSaved }: {
  segment: SegmentDetail | null; onClose: () => void; onSaved: (s: SegmentDetail) => void
}) {
  const { can } = useSession()
  const [name, setName] = useState(segment?.name ?? "")
  const [description, setDescription] = useState(segment?.description ?? "")
  const [d, setD] = useState<SegmentDefinition>(segment?.definition ?? {})
  const [domainText, setDomainText] = useState((segment?.definition.domains ?? []).join(", "))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [brands, setBrands] = useState<BrandOption[]>([])
  const [tags, setTags] = useState<TagRef[]>([])
  const [lists, setLists] = useState<Option[]>([])
  const [preview, setPreview] = useState<{ result?: Preview; error?: unknown; busy: boolean }>({ busy: true })

  useEffect(() => {
    api<BrandOption[]>("/api/v1/brands/options").then(setBrands, () => setBrands([]))
    api<TagRef[]>("/api/v1/tags/options").then(setTags, () => setTags([]))
    if (can("LISTS:VIEW")) {
      api<Page<ListItem>>("/api/v1/lists?size=100").then((p) => setLists(p.items), () => setLists([]))
    }
  }, [can])

  const definition = useMemo(() => cleanDefinition({ ...d, domains: parseDomains(domainText) }), [d, domainText])
  const key = JSON.stringify(definition)
  useEffect(() => {
    const ctl = new AbortController()
    const timer = setTimeout(() => {
      setPreview((p) => ({ ...p, busy: true }))
      api<Preview>("/api/v1/segments/preview", { body: { definition: JSON.parse(key) }, signal: ctl.signal })
        .then((result) => setPreview({ result, busy: false }), (error) => { if (!ctl.signal.aborted) setPreview({ error, busy: false }) })
    }, 400)
    return () => { clearTimeout(timer); ctl.abort() }
  }, [key])

  const set = <K extends keyof SegmentDefinition>(k: K, v: SegmentDefinition[K]) => setD((x) => ({ ...x, [k]: v }))
  // Keep ids that point at something deleted since, so an edit doesn't drop them silently.
  const opts = (items: Option[], chosen: string[] = []) => [
    ...items.map((i) => ({ value: i.publicId, label: i.name })),
    ...chosen.filter((id) => !items.some((i) => i.publicId === id)).map((id) => ({ value: id, label: segment?.names[id] ?? "(deleted)" })),
  ]

  return (
    <SheetForm open onClose={onClose} title={segment ? `Edit ${segment.name}` : "Add segment"} submitLabel={segment ? "Save" : "Add segment"}
      canSubmit={name.trim().length > 0}
      text={segment
        ? `A changed filter becomes version ${segment.version + 1}; version ${segment.version} stays readable as it was.`
        : "A saved filter on this business's contacts. Fields combine with AND; the choices inside one field with OR."}
      onSubmit={async () => {
        try {
          onSaved(await api<SegmentDetail>(segment ? `/api/v1/segments/${segment.publicId}` : "/api/v1/segments",
            { method: segment ? "PUT" : "POST", body: { name, description, definition } }))
        } catch (e) {
          if (e instanceof ApiError && e.fields.length) {
            setErrors(Object.fromEntries(e.fields.map((f) => [f.field, f.message])))
            return false
          }
          throw e
        }
      }}>
      <div className="card" style={{ padding: "0.75rem 1rem", marginBottom: "1.125rem", position: "sticky", top: 0, zIndex: 1 }} aria-live="polite">
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <b style={{ fontSize: "1.375rem" }}>{preview.result ? count(preview.result.count) : "…"}</b>
          <span className="muted">contact{preview.result?.count === 1 ? "" : "s"} match now</span>
          {preview.busy && <LoaderCircle className="spin" size={16} aria-label="Counting" />}
        </div>
        {preview.error ? <div className="small text-danger">{describe(preview.error)}</div> : null}
        {preview.result && preview.result.sample.length > 0 && (
          <div className="small muted mono" style={{ marginTop: "0.25rem" }}>{preview.result.sample.join(" · ")}</div>
        )}
        <div className="small muted" style={{ marginTop: "0.25rem" }}>Sending rules (consent, Do Not Email, freshness) are applied later, in the Audience Builder.</div>
      </div>

      <div className="field">
        <label className="label" htmlFor="s-name">Name</label>
        <input id="s-name" className={`input ${errors.name ? "invalid" : ""}`} maxLength={80} autoComplete="off" value={name}
          placeholder="e.g. Fresh Quick Loans leads" onChange={(e) => { setName(e.target.value); setErrors({}) }} />
        {errors.name && <FieldError text={errors.name} />}
      </div>
      <div className="field">
        <label className="label" htmlFor="s-desc">Description <span className="muted">(optional)</span></label>
        <input id="s-desc" className="input" maxLength={300} autoComplete="off" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>

      <Chips label="Brand (any of; none = every brand)" options={opts(brands, d.brands)} value={d.brands ?? []} onChange={(v) => set("brands", v)} />
      <Chips label="Has tag (any of)" options={opts(tags, d.tags)} value={d.tags ?? []} onChange={(v) => set("tags", v)} />
      <Chips label="Doesn't have tag" options={opts(tags, d.withoutTags)} value={d.withoutTags ?? []} onChange={(v) => set("withoutTags", v)} />
      <Chips label="In list (any of)" options={opts(lists, d.lists)} value={d.lists ?? []} onChange={(v) => set("lists", v)} />
      <Chips<Freshness> label="Validation freshness" value={d.freshness ?? []} onChange={(v) => set("freshness", v)}
        options={(Object.keys(FRESHNESS_LABELS) as Freshness[]).map((f) => ({ value: f, label: FRESHNESS_LABELS[f] }))} />
      <Chips<ValidationValue> label="Last validation result" value={d.validation ?? []} onChange={(v) => set("validation", v)}
        options={(Object.keys(VALIDATION_LABELS) as ValidationValue[]).map((v) => ({ value: v, label: VALIDATION_LABELS[v] }))} />
      <div className="grid-2" style={{ gap: "0.75rem" }}>
        <div className="field">
          <label className="label" htmlFor="s-source">First source</label>
          <SelectField id="s-source" className="input" value={d.firstSource ?? ""}
            onChange={(e) => set("firstSource", (e.target.value || null) as SegmentDefinition["firstSource"])}>
            <option value="">Any</option>
            <option value="CONTACT_IMPORT">Import</option>
            <option value="LIST_IMPORT">List (before imports)</option>
            <option value="MANUAL">Added by hand</option>
          </SelectField>
        </div>
        <div className="field">
          <label className="label" htmlFor="s-consent">Consent</label>
          <SelectField id="s-consent" className="input" value={d.consent ?? ""}
            onChange={(e) => set("consent", (e.target.value || null) as SegmentDefinition["consent"])}>
            <option value="">Any</option>
            <option value="VALID">Valid consent</option>
            <option value="NOT_VALID">No valid consent</option>
          </SelectField>
        </div>
        <div className="field">
          <label className="label" htmlFor="s-dne">Do Not Email</label>
          <SelectField id="s-dne" className="input" value={d.doNotEmail ?? ""}
            onChange={(e) => set("doNotEmail", (e.target.value || null) as SegmentDefinition["doNotEmail"])}>
            <option value="">Any</option>
            <option value="NOT_BLOCKED">Not blocked</option>
            <option value="BLOCKED">Blocked</option>
          </SelectField>
        </div>
      </div>
      <div className="field">
        <label className="label" htmlFor="s-domains">Domain (any of)</label>
        <input id="s-domains" className={`input mono ${errors.domains ? "invalid" : ""}`} autoComplete="off" spellCheck={false}
          value={domainText} placeholder="gmail.com, yahoo.ca" onChange={(e) => { setDomainText(e.target.value); setErrors({}) }} />
        {errors.domains && <FieldError text={errors.domains} />}
      </div>
      <p className="small muted" style={{ margin: 0 }}>Consent and Do Not Email are judged for the chosen brands, or every brand of this business.</p>
    </SheetForm>
  )
}
