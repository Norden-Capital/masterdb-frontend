"use client"

import { FileText, Plus, Search } from "lucide-react"
import { useEffect, useState } from "react"

import { SheetForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { type Column, DataTable } from "@/components/md/data-table"
import { EmptyState, Forbidden } from "@/components/md/states"
import { hasText, useLocalTable } from "@/components/md/use-local-table"
import { useToast } from "@/components/md/toast"
import { FieldError } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import type { BrandOption } from "@/lib/contacts"
import { CONSENT_TYPE_LABELS, type ConsentType, type Wording } from "@/lib/donotemail"
import { when } from "@/lib/format"
import { count } from "@/lib/table"

const PATH = "/api/v1/consent/wordings"
const loadWordings = () => api<Wording[]>(PATH)
const matchWording = (w: Wording, q: string, f: Record<string, string>) =>
  (!f.brand || w.brand.publicId === f.brand) && (!f.version || (f.version === "current") === w.latest)
  && (!f.type || w.consentType === f.type) && hasText(q, w.title, w.text, w.brand.name)
const WORDING_SORT: Record<string, (a: Wording, b: Wording) => number> = {
  brand: (a, b) => a.brand.name.localeCompare(b.brand.name) || a.version - b.version,
  version: (a, b) => a.version - b.version,
  optIns: (a, b) => a.optIns - b.optIns,
  createdAt: (a, b) => a.createdAt.localeCompare(b.createdAt),
}

/**
 * Consent wordings of this workspace's brands: the exact words shown on each
 * form, numbered per brand. A change is a new version; old versions never
 * change, so every opt-in keeps the words the person really saw.
 */
export default function ConsentPage() {
  const { me, can } = useSession()
  const toast = useToast()
  const [brands, setBrands] = useState<BrandOption[]>([])
  const [adding, setAdding] = useState<Wording | "new" | null>(null)
  const t = useLocalTable<Wording>({ load: loadWordings, enabled: can("CONSENT:VIEW"), match: matchWording,
    filters: { brand: "", version: "", type: "" }, sorters: WORDING_SORT })
  const items = t.all
  useEffect(() => { document.title = "Consent · MasterDB" }, [])
  useEffect(() => {
    if (can("CONSENT:VIEW")) api<BrandOption[]>("/api/v1/brands/options").then(setBrands, () => setBrands([]))
  }, [can])

  if (!can("CONSENT:VIEW")) return <Forbidden module="Consent" />

  const brandCount = new Set((items ?? []).map((w) => w.brand.publicId)).size
  const f = t.filters
  const columns: Column<Wording>[] = [
    { key: "brand", header: "Brand", sortField: "brand", render: (w) => <b>{w.brand.name}</b> },
    { key: "version", header: "Version", sortField: "version", skel: "badges", render: (w) => <span className="row-actions">
      <span className="pill grey">v{w.version}</span>{w.latest && <span className="pill green">Current</span>}</span> },
    { key: "wording", header: "Wording", skel: "two", width: "34%", render: (w) => <span className="cell2"><b>{w.title}</b><span>{w.text}</span></span> },
    { key: "type", header: "Type", skel: "badge", render: (w) => <span className="pill blue">{CONSENT_TYPE_LABELS[w.consentType]}{w.impliedMonths ? `, ${w.impliedMonths} months` : ""}</span> },
    { key: "optIns", header: "Opt-ins", sortField: "optIns", className: "num", render: (w) => count(w.optIns) },
    { key: "added", header: "Added", sortField: "createdAt", skel: "two", render: (w) => <span className="cell2">{when(w.createdAt)}{w.createdBy && <span>{w.createdBy}</span>}</span> },
    { key: "actions", header: "", render: (w) => can("CONSENT:CREATE") && w.latest && !w.brand.archived &&
      <button className="btn sm" onClick={() => setAdding(w)}><Plus />New version</button> },
  ]

  return (
    <div className="page">
      <div className="page-head">
        <h1>{items ? `${count(items.length)} Consent wording${items.length === 1 ? "" : "s"}` : "Consent wordings"}</h1>
        {items && <span className="meta">{count(brandCount)} brand{brandCount === 1 ? "" : "s"} in {me.workspace?.name ?? "this workspace"}</span>}
        <div className="actions">
          {can("CONSENT:CREATE") && <button className="btn primary" onClick={() => setAdding("new")}><Plus />Add wording</button>}
        </div>
      </div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "47.5rem" }}>
        The exact words a person agrees to, per brand. Editing a wording makes a new version: older versions stay exactly as
        they were, and every opt-in points at the version the person saw. Consent for one brand never covers another.
      </p>

      <DataTable table={t} label="Consent wordings" columns={columns} rowKey={(w) => w.publicId}
        rowClassName={(w) => (w.latest ? undefined : "muted")}
        filters={<>
          <SelectField className={`filter ${f.brand ? "on" : ""}`} aria-label="Brand" value={f.brand ?? ""} onChange={(e) => t.setFilter("brand", e.target.value)}>
            <option value="">Brand: All</option>
            {brands.map((b) => <option key={b.publicId} value={b.publicId}>Brand: {b.name}</option>)}
          </SelectField>
          <SelectField className={`filter ${f.version ? "on" : ""}`} aria-label="Version" value={f.version ?? ""} onChange={(e) => t.setFilter("version", e.target.value)}>
            <option value="">Version: All</option>
            <option value="current">Version: Current only</option>
            <option value="old">Version: Older ones</option>
          </SelectField>
          <SelectField className={`filter ${f.type ? "on" : ""}`} aria-label="Type" value={f.type ?? ""} onChange={(e) => t.setFilter("type", e.target.value)}>
            <option value="">Type: All</option>
            {(Object.keys(CONSENT_TYPE_LABELS) as ConsentType[]).map((k) => <option key={k} value={k}>Type: {CONSENT_TYPE_LABELS[k]}</option>)}
          </SelectField>
        </>}
        search={{ placeholder: "Search the wordings", label: "Search wordings" }}
        errorTitle="Couldn't load the wordings"
        empty={(d) => {
          if (d.totalItems > 0) return null
          if (t.filtered) return <EmptyState icon={<Search />} title="No wordings match" text="Try another search or clear the filters."
            action={<button className="btn" onClick={t.clearFilters}>Clear filters</button>} />
          return <EmptyState icon={<FileText />} title="No wording yet"
            text="Add the consent text of each brand's sign-up form before recording opt-ins."
            action={can("CONSENT:CREATE") && <button className="btn primary" onClick={() => setAdding("new")}><Plus />Add wording</button>} />
        }} />
      {adding && <AddWording base={adding === "new" ? null : adding} brands={brands.filter((b) => !b.archived)}
        onClose={() => setAdding(null)} onAdded={(w) => { toast(`${w.brand.name}: version ${w.version} added`); t.refresh() }} />}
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
