"use client"

import { FileText, Plus } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { SheetForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { EmptyState, ErrorState, Forbidden, LoadingState } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { FieldError } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import type { BrandOption } from "@/lib/contacts"
import { CONSENT_TYPE_LABELS, type ConsentType, type Wording } from "@/lib/donotemail"
import { when } from "@/lib/format"
import { count } from "@/lib/table"

const PATH = "/api/v1/consent/wordings"

/**
 * Consent wordings of this workspace's brands: the exact words shown on each
 * form, numbered per brand. A change is a new version; old versions never
 * change, so every opt-in keeps the words the person really saw.
 */
export default function ConsentPage() {
  const { me, can } = useSession()
  const toast = useToast()
  const [items, setItems] = useState<Wording[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [brand, setBrand] = useState("")
  const [brands, setBrands] = useState<BrandOption[]>([])
  const [adding, setAdding] = useState<Wording | "new" | null>(null)

  const load = useCallback(() => {
    api<Wording[]>(`${PATH}${brand ? `?brand=${brand}` : ""}`).then((w) => { setItems(w); setError(null) }, setError)
  }, [brand])
  useEffect(() => { document.title = "Consent · MasterDB" }, [])
  useEffect(() => { if (can("CONSENT:VIEW")) load() }, [can, load])
  useEffect(() => {
    if (can("CONSENT:VIEW")) api<BrandOption[]>("/api/v1/brands/options").then(setBrands, () => setBrands([]))
  }, [can])

  if (!can("CONSENT:VIEW")) return <Forbidden module="Consent" />

  const groups = new Map<string, Wording[]>()
  for (const w of items ?? []) groups.set(w.brand.publicId, [...(groups.get(w.brand.publicId) ?? []), w])
  return (
    <div className="page">
      <div className="page-head">
        <h1>Consent wordings</h1>
        {items && <span className="meta">{count(groups.size)} brand{groups.size === 1 ? "" : "s"} in {me.workspace?.name ?? "this workspace"}</span>}
        <div className="actions">
          <SelectField className={`filter ${brand ? "on" : ""}`} aria-label="Brand" value={brand} onChange={(e) => setBrand(e.target.value)}>
            <option value="">Brand: All</option>
            {brands.map((b) => <option key={b.publicId} value={b.publicId}>Brand: {b.name}</option>)}
          </SelectField>
          {can("CONSENT:CREATE") && <button className="btn primary" onClick={() => setAdding("new")}><Plus />Add wording</button>}
        </div>
      </div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "47.5rem" }}>
        The exact words a person agrees to, per brand. Editing a wording makes a new version: older versions stay exactly as
        they were, and every opt-in points at the version the person saw. Consent for one brand never covers another.
      </p>

      {error ? <ErrorState title="Couldn't load the wordings" error={error} onRetry={load} /> : null}
      {!items && !error && <LoadingState />}
      {items && items.length === 0 && (
        <div className="card">
          <EmptyState icon={<FileText />} title="No wording yet"
            text="Add the consent text of each brand's sign-up form before recording opt-ins."
            action={can("CONSENT:CREATE") && <button className="btn primary" onClick={() => setAdding("new")}><Plus />Add wording</button>} />
        </div>
      )}
      <div style={{ display: "grid", gap: "1rem" }}>
        {[...groups.values()].map((versions) => (
          <div className="card" key={versions[0].brand.publicId}>
            <div className="card-head">
              <h2>{versions[0].brand.name}</h2>
              <span className="right small muted">{count(versions.length)} version{versions.length === 1 ? "" : "s"}</span>
              {can("CONSENT:CREATE") && !versions[0].brand.archived &&
                <button className="btn sm" style={{ marginLeft: "0.75rem" }} onClick={() => setAdding(versions[0])}><Plus />New version</button>}
            </div>
            <ol className="card-pad" style={{ listStyle: "none", margin: 0, display: "grid", gap: "0.875rem" }} aria-label={`Wordings of ${versions[0].brand.name}`}>
              {versions.map((w) => (
                <li key={w.publicId} className={w.latest ? undefined : "muted"}>
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                    <b>v{w.version} · {w.title}</b>
                    {w.latest && <span className="pill green">Current</span>}
                    <span className="pill grey">{CONSENT_TYPE_LABELS[w.consentType]}{w.impliedMonths ? `, ends after ${w.impliedMonths} months` : ""}</span>
                    <span className="small muted">{count(w.optIns)} opt-in{w.optIns === 1 ? "" : "s"} · {when(w.createdAt)}{w.createdBy ? ` by ${w.createdBy}` : ""}</span>
                  </div>
                  <blockquote style={{ margin: "0.375rem 0 0", padding: "0.5rem 0.75rem", borderLeft: "0.1875rem solid var(--border)", whiteSpace: "pre-wrap" }}>{w.text}</blockquote>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      {adding && <AddWording base={adding === "new" ? null : adding} brands={brands.filter((b) => !b.archived)}
        onClose={() => setAdding(null)} onAdded={(w) => { toast(`${w.brand.name}: version ${w.version} added`); load() }} />}
    </div>
  )
}

/** A new version (from an existing one: brand fixed, text prefilled) or a brand's first wording. */
function AddWording({ base, brands, onClose, onAdded }: { base: Wording | null; brands: BrandOption[]; onClose: () => void; onAdded: (w: Wording) => void }) {
  const [v, setV] = useState({
    brandId: base?.brand.publicId ?? (brands.length === 1 ? brands[0].publicId : ""),
    title: base?.title ?? "", text: base?.text ?? "", consentType: (base?.consentType ?? "EXPRESS") as ConsentType,
    impliedMonths: String(base?.impliedMonths ?? 24),
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setV((x) => ({ ...x, [k]: e.target.value }))
    setErrors((x) => ({ ...x, [k]: "" }))
  }
  const err = (k: string) => errors[k] ? <FieldError text={errors[k]} /> : null
  return (
    <SheetForm open onClose={onClose} title={base ? `New version for ${base.brand.name}` : "Add a consent wording"}
      submitLabel="Save version" canSubmit={!!(v.brandId && v.title.trim() && v.text.trim())}
      text={base ? `Version ${base.version + 1}. Version ${base.version} stays as it is for the opt-ins that used it.` : "It becomes version 1 of the brand's wording."}
      onSubmit={async () => {
        try {
          onAdded(await api<Wording>(PATH, { body: {
            brandId: v.brandId, title: v.title, text: v.text, consentType: v.consentType,
            impliedMonths: v.consentType === "IMPLIED" ? Number(v.impliedMonths) : undefined,
          } }))
        } catch (e) {
          if (e instanceof ApiError && e.fields.length) {
            setErrors(Object.fromEntries(e.fields.map((f) => [f.field, f.message])))
            return false
          }
          throw e
        }
      }}>
      {!base && (
        <div className="field">
          <label className="label" htmlFor="w-brand">Brand</label>
          <SelectField id="w-brand" className={`input ${errors.brandId ? "invalid" : ""}`} value={v.brandId} onChange={set("brandId")}>
            <option value="">Choose a brand</option>
            {brands.map((b) => <option key={b.publicId} value={b.publicId}>{b.name}</option>)}
          </SelectField>
          {err("brandId")}
        </div>
      )}
      <div className="field">
        <label className="label" htmlFor="w-title">Name</label>
        <input id="w-title" className={`input ${errors.title ? "invalid" : ""}`} maxLength={120} value={v.title}
          placeholder="e.g. Website sign-up form" onChange={set("title")} />
        {err("title")}
      </div>
      <div className="field">
        <label className="label" htmlFor="w-text">Exact wording shown</label>
        <textarea id="w-text" className={`input ${errors.text ? "invalid" : ""}`} rows={6} maxLength={5000} value={v.text}
          placeholder="e.g. Yes, I want to receive offers by email from Quick Loans. I can unsubscribe at any time." onChange={set("text")} />
        {err("text")}
      </div>
      <div className="grid-2">
        <div className="field">
          <label className="label" htmlFor="w-type">Consent type</label>
          <SelectField id="w-type" className="input" value={v.consentType} onChange={set("consentType")}>
            <option value="EXPRESS">Express (no end date)</option>
            <option value="IMPLIED">Implied (ends)</option>
          </SelectField>
        </div>
        {v.consentType === "IMPLIED" && (
          <div className="field">
            <label className="label" htmlFor="w-months">Ends after (months)</label>
            <input id="w-months" type="number" min={1} max={120} className={`input ${errors.impliedMonths ? "invalid" : ""}`}
              value={v.impliedMonths} onChange={set("impliedMonths")} />
            {err("impliedMonths")}
          </div>
        )}
      </div>
    </SheetForm>
  )
}
