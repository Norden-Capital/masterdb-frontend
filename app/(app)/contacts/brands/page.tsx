"use client"

import { Archive, ArchiveRestore, Pencil, Plus, Tags } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { ConfirmDialog, SheetForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { EmptyState, ErrorState, Forbidden, LoadingState } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { FieldError } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import { type Brand, LANGUAGES, TIME_ZONES } from "@/lib/contacts"
import { date } from "@/lib/format"
import { count } from "@/lib/table"

const PATH = "/api/v1/brands"

/**
 * Brands of the current workspace (business): add, edit (rename, domains,
 * time zone, language), archive and restore. Brands are never deleted: their
 * contacts and lists keep the link. Needs BRANDS:VIEW; the API checks again.
 */
export default function BrandsPage() {
  const { me, can } = useSession()
  const toast = useToast()
  const [items, setItems] = useState<Brand[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [archived, setArchived] = useState(false)
  const [editing, setEditing] = useState<Brand | "new" | null>(null)
  const [archiving, setArchiving] = useState<Brand | null>(null)

  const load = useCallback(() => {
    api<Brand[]>(`${PATH}?archived=${archived}`).then((b) => { setError(null); setItems(b) }, setError)
  }, [archived])

  useEffect(() => { document.title = "Brands · MasterDB" }, [])
  useEffect(() => { if (can("BRANDS:VIEW")) load() }, [can, load])

  if (!can("BRANDS:VIEW")) return <Forbidden module="Brands" />

  async function setArchive(b: Brand, archive: boolean) {
    await api(`${PATH}/${b.publicId}/${archive ? "archive" : "restore"}`, { method: "POST" })
    toast(archive ? `${b.name} archived` : `${b.name} restored`)
    load()
  }

  const active = items?.filter((b) => !b.archived).length ?? 0
  return (
    <div className="page">
      <div className="page-head">
        <h1>Brands</h1>
        {items && <span className="meta">{count(active)} active in {me.workspace?.name ?? "this workspace"}</span>}
        <div className="actions">
          <label className="small muted" style={{ display: "inline-flex", gap: "0.375rem", alignItems: "center" }}>
            <input type="checkbox" aria-label="Show archived brands" checked={archived} onChange={(e) => setArchived(e.target.checked)} />Show archived
          </label>
          {can("BRANDS:CREATE") && <button className="btn primary" onClick={() => setEditing("new")}><Plus />Add brand</button>}
        </div>
      </div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "45rem" }}>
        The brands of this business. A list added with a brand links its contacts to it, and each brand remembers where it
        first got a contact. A domain can be used by one brand only, across every business.
      </p>

      {error ? <ErrorState title="Couldn't load the brands" error={error} onRetry={load} /> : null}
      {!items && !error && <LoadingState />}
      {items && items.length === 0 && (
        <div className="card">
          <EmptyState icon={<Tags />} title={archived ? "No brand yet" : "No active brand"}
            text="Add the brands this business sends from."
            action={can("BRANDS:CREATE") && <button className="btn primary" onClick={() => setEditing("new")}><Plus />Add brand</button>} />
        </div>
      )}
      {items && items.length > 0 && (
        <div className="table-card">
          <div className="tbl-scroll">
            <table className="t" aria-label="Brands">
              <thead>
                <tr><th>Brand</th><th>Domain</th><th>Sending domain</th><th>Time zone</th><th>Language</th><th>Imports</th>
                  <th className="num">Contacts</th><th className="num">Lists</th><th>Added</th>
                  <th><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {items.map((b) => (
                  <tr key={b.publicId} className={b.archived ? "muted" : undefined}>
                    <td className="cell2"><b>{b.name}</b>{b.archived && <span>Archived {date(b.archivedAt)}</span>}</td>
                    <td className="mono small">{b.domain ?? <span className="muted">—</span>}</td>
                    <td className="mono small">{b.sendingDomain ?? <span className="muted">—</span>}</td>
                    <td className="small">{b.timeZone}</td>
                    <td>{LANGUAGES.find((l) => l.value === b.language)?.label ?? b.language}</td>
                    <td className="small">{b.consentRequired
                      ? <span className="pill amber" title="Rows without valid consent for this brand are held for review">Consent required</span>
                      : <span className="muted">Blocks only</span>}</td>
                    <td className="num">{count(b.contacts)}</td>
                    <td className="num">{count(b.lists)}</td>
                    <td className="small">{date(b.createdAt)}</td>
                    <td className="actions-cell" style={{ whiteSpace: "nowrap" }}>
                      {can("BRANDS:EDIT") && <>
                        <button className="btn" onClick={() => setEditing(b)} aria-label={`Edit ${b.name}`}><Pencil />Edit</button>
                        {b.archived
                          ? <button className="btn" onClick={() => setArchive(b, false).catch(() => toast("Couldn't restore it", "bad"))}
                              aria-label={`Restore ${b.name}`}><ArchiveRestore />Restore</button>
                          : <button className="btn" onClick={() => setArchiving(b)} aria-label={`Archive ${b.name}`} title="Archive"><Archive /></button>}
                      </>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing && (
        <BrandForm brand={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onSaved={(name, added) => { load(); toast(added ? `${name} added` : `${name} saved`) }} />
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
