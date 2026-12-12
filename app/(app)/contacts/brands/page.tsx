"use client"

import { Archive, ArchiveRestore, Pencil, Plus, Search, Tags } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { ConfirmDialog, SheetForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { type Column, DataTable } from "@/components/md/data-table"
import { EmptyState, Forbidden } from "@/components/md/states"
import { hasText, useLocalTable } from "@/components/md/use-local-table"
import { useToast } from "@/components/md/toast"
import { FieldError } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import { type Brand, LANGUAGES, TIME_ZONES } from "@/lib/contacts"
import { date } from "@/lib/format"
import { count } from "@/lib/table"

const PATH = "/api/v1/brands"

const matchBrand = (b: Brand, q: string) => hasText(q, b.name, b.domain, b.sendingDomain)
const BRAND_SORT: Record<string, (a: Brand, b: Brand) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  domain: (a, b) => (a.domain ?? "").localeCompare(b.domain ?? ""),
  contacts: (a, b) => a.contacts - b.contacts,
  lists: (a, b) => a.lists - b.lists,
  createdAt: (a, b) => a.createdAt.localeCompare(b.createdAt),
}

/**
 * Brands of the current workspace (business): add, edit (rename, domains,
 * time zone, language), archive and restore. Brands are never deleted: their
 * contacts and lists keep the link. Needs BRANDS:VIEW; the API checks again.
 */
export default function BrandsPage() {
  const { me, can } = useSession()
  const toast = useToast()
  const [archived, setArchived] = useState(false)
  const [editing, setEditing] = useState<Brand | "new" | null>(null)
  const [archiving, setArchiving] = useState<Brand | null>(null)
  const load = useCallback(() => api<Brand[]>(`${PATH}?archived=${archived}`), [archived])
  const t = useLocalTable<Brand>({ load, enabled: can("BRANDS:VIEW"), match: matchBrand, sorters: BRAND_SORT })
  const items = t.all

  useEffect(() => { document.title = "Brands · MasterDB" }, [])

  if (!can("BRANDS:VIEW")) return <Forbidden module="Brands" />

  async function setArchive(b: Brand, archive: boolean) {
    await api(`${PATH}/${b.publicId}/${archive ? "archive" : "restore"}`, { method: "POST" })
    toast(archive ? `${b.name} archived` : `${b.name} restored`)
    t.refresh()
  }

  const columns: Column<Brand>[] = [
    { key: "name", header: "Brand", sortField: "name", skel: "two", render: (b) => <span className="cell2"><b>{b.name}</b>{b.archived && <span>Archived {date(b.archivedAt)}</span>}</span> },
    { key: "domain", header: "Domain", sortField: "domain", className: "mono small", render: (b) => b.domain ?? <span className="muted">—</span> },
    { key: "sending", header: "Sending domain", className: "mono small", render: (b) => b.sendingDomain ?? <span className="muted">—</span> },
    { key: "zone", header: "Time zone", className: "small", render: (b) => b.timeZone },
    { key: "lang", header: "Language", render: (b) => LANGUAGES.find((l) => l.value === b.language)?.label ?? b.language },
    { key: "imports", header: "Imports", className: "small", skel: "badge", render: (b) => b.consentRequired
      ? <span className="pill amber" title="Rows without valid consent for this brand are held for review">Consent required</span>
      : <span className="muted">Blocks only</span> },
    { key: "contacts", header: "Contacts", sortField: "contacts", className: "num", render: (b) => count(b.contacts) },
    { key: "lists", header: "Lists", sortField: "lists", className: "num", render: (b) => count(b.lists) },
    { key: "added", header: "Added", sortField: "createdAt", className: "small", skel: "date", render: (b) => date(b.createdAt) },
    { key: "actions", header: "", render: (b) => can("BRANDS:EDIT") && <span className="row-actions">
      <button className="btn sm" onClick={() => setEditing(b)} aria-label={`Edit ${b.name}`}><Pencil />Edit</button>
      {b.archived
        ? <button className="btn sm" onClick={() => setArchive(b, false).catch(() => toast("Couldn't restore it", "bad"))}
            aria-label={`Restore ${b.name}`}><ArchiveRestore />Restore</button>
        : <button className="btn sm icon-only" onClick={() => setArchiving(b)} aria-label={`Archive ${b.name}`} title="Archive"><Archive /></button>}
    </span> },
  ]

  const active = items?.filter((b) => !b.archived).length ?? 0
  return (
    <div className="page">
      <div className="page-head">
        <h1>{items ? `${count(items.length)} Brand${items.length === 1 ? "" : "s"}` : "Brands"}</h1>
        {items && <span className="meta">{count(active)} active in {me.workspace?.name ?? "this workspace"}</span>}
        <div className="actions">
          {can("BRANDS:CREATE") && <button className="btn primary" onClick={() => setEditing("new")}><Plus />Add brand</button>}
        </div>
      </div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "45rem" }}>
        The brands of this business. A list added with a brand links its contacts to it, and each brand remembers where it
        first got a contact. A domain can be used by one brand only, across every business.
      </p>

      <DataTable table={t} label="Brands" columns={columns} rowKey={(b) => b.publicId}
        rowClassName={(b) => (b.archived ? "muted" : undefined)}
        search={{ placeholder: "Search by name or domain", label: "Search brands" }}
        filters={<SelectField className={`filter ${archived ? "on" : ""}`} aria-label="Show" value={archived ? "all" : ""}
          onChange={(e) => setArchived(e.target.value === "all")}>
          <option value="">Status: Active</option>
          <option value="all">Status: All (with archived)</option>
        </SelectField>}
        errorTitle="Couldn't load the brands"
        empty={(d) => {
          if (d.totalItems > 0) return null
          if (t.filtered) return <EmptyState icon={<Search />} title="No brands match" text="Try another search."
            action={<button className="btn" onClick={t.clearFilters}>Clear filters</button>} />
          return <EmptyState icon={<Tags />} title={archived ? "No brand yet" : "No active brand"}
            text="Add the brands this business sends from."
            action={can("BRANDS:CREATE") && <button className="btn primary" onClick={() => setEditing("new")}><Plus />Add brand</button>} />
        }} />

      {editing && (
        <BrandForm brand={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onSaved={(name, added) => { t.refresh(); toast(added ? `${name} added` : `${name} saved`) }} />
      )}
      <ConfirmDialog open={!!archiving} onClose={() => setArchiving(null)} icon={<Archive />}
        title={`Archive ${archiving?.name ?? ""}?`}
        text="Its contacts and lists keep the link, but it can't be picked for new lists or contacts. You can restore it later."
        confirmLabel="Archive brand" onConfirm={() => archiving ? setArchive(archiving, true) : undefined} />
    </div>
  )
}

type Form = { name: string; domain: string; sendingDomain: string; timeZone: string; language: "en" | "fr"; consentRequired: boolean }

/** Add or edit a brand in a side sheet; the backend's field errors show under each field. */
function BrandForm(props: { brand: Brand | null; onClose: () => void; onSaved: (name: string, added: boolean) => void }) {
  const adding = props.brand === null
  const [v, setV] = useState<Form>({
    name: props.brand?.name ?? "", domain: props.brand?.domain ?? "", sendingDomain: props.brand?.sendingDomain ?? "",
    timeZone: props.brand?.timeZone ?? "America/Toronto", language: props.brand?.language ?? "en",
    consentRequired: props.brand?.consentRequired ?? false,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const zones = TIME_ZONES.includes(v.timeZone) ? TIME_ZONES : [v.timeZone, ...TIME_ZONES]

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setV((x) => ({ ...x, [k]: e.target.value }))
    setErrors((x) => ({ ...x, [k]: "" }))
  }

  async function submit() {
    try {
      const saved = await api<Brand>(adding ? PATH : `${PATH}/${props.brand!.publicId}`,
        { method: adding ? "POST" : "PUT", body: v })
      props.onSaved(saved.name, adding)
    } catch (e) {
      if (e instanceof ApiError && e.fields.length) {
        setErrors(Object.fromEntries(e.fields.map((f) => [f.field, f.message])))
        return false
      }
      throw e
    }
  }

  const text = (k: "name" | "domain" | "sendingDomain", label: string, placeholder: string, mono = false) => (
    <div className="field">
      <label className="label" htmlFor={`b-${k}`}>{label}{k !== "name" && <span className="muted"> (optional)</span>}</label>
      <input id={`b-${k}`} className={`input ${mono ? "mono" : ""} ${errors[k] ? "invalid" : ""}`} value={v[k]}
        maxLength={k === "name" ? 80 : 253} placeholder={placeholder} autoComplete="off" spellCheck={false}
        autoFocus={k === "name"} onChange={set(k)} />
      {errors[k] && <FieldError text={errors[k]} />}
    </div>
  )

  return (
    <SheetForm open onClose={props.onClose} onSubmit={submit} title={adding ? "Add brand" : `Edit ${props.brand!.name}`}
      text={adding ? "A brand of this business. Its domains can't be used by another brand." : "Contacts and lists keep their link."}
      submitLabel={adding ? "Add brand" : "Save"} canSubmit={v.name.trim().length > 0}>
      {text("name", "Name", "e.g. Quick Loans")}
      {text("domain", "Website domain", "quickloans.example", true)}
      {text("sendingDomain", "Sending domain", "mail.quickloans.example", true)}
      <div className="grid-2">
        <div className="field">
          <label className="label" htmlFor="b-zone">Time zone</label>
          <SelectField id="b-zone" className="input" value={v.timeZone} onChange={set("timeZone")}>
            {zones.map((z) => <option key={z} value={z}>{z}</option>)}
          </SelectField>
          {errors.timeZone && <FieldError text={errors.timeZone} />}
        </div>
        <div className="field">
          <label className="label" htmlFor="b-lang">Language</label>
          <SelectField id="b-lang" className="input" value={v.language} onChange={set("language")}>
            {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </SelectField>
        </div>
      </div>
      <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start" }}>
        <input type="checkbox" checked={v.consentRequired} style={{ marginTop: "0.1875rem" }}
          onChange={(e) => setV((x) => ({ ...x, consentRequired: e.target.checked }))} />
        <span>Imports need consent
          <span className="small muted" style={{ display: "block" }}>Rows of a list for this brand without valid consent for it are held for review instead of imported. Rows on Do Not Email are always held.</span>
        </span>
      </label>
    </SheetForm>
  )
}
