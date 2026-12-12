"use client"

import { Pencil, Plus, Tag as TagIcon, Trash2 } from "lucide-react"
import Link from "next/link"
import { useCallback, useEffect, useState } from "react"

import { ConfirmDialog, SheetForm } from "@/components/md/dialogs"
import { useSession } from "@/components/md/session"
import { EmptyState, ErrorState, Forbidden, LoadingState } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { FieldError } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import type { Tag } from "@/lib/audiences"
import { date } from "@/lib/format"
import { count } from "@/lib/table"

const PATH = "/api/v1/tags"

/**
 * Tags of this business: only these can be put on contacts. Add, rename,
 * delete (takes the tag off every contact; refused while a segment uses it).
 * Tagging itself happens on the Contacts page (one, a selection or every
 * contact a filter shows) and on a contact's page.
 */
export default function TagsPage() {
  const { me, can } = useSession()
  const toast = useToast()
  const [items, setItems] = useState<Tag[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [editing, setEditing] = useState<Tag | "new" | null>(null)
  const [deleting, setDeleting] = useState<Tag | null>(null)

  const load = useCallback(() => { api<Tag[]>(PATH).then((t) => { setItems(t); setError(null) }, setError) }, [])
  useEffect(() => { document.title = "Tags · MasterDB" }, [])
  useEffect(() => { if (can("TAGS:VIEW")) load() }, [can, load])

  if (!can("TAGS:VIEW")) return <Forbidden module="Tags" />

  return (
    <div className="page">
      <div className="page-head">
        <h1>Tags</h1>
        {items && <span className="meta">{count(items.length)} in {me.workspace?.name ?? "this workspace"}</span>}
        <div className="actions">
          {can("TAGS:CREATE") && <button className="btn primary" onClick={() => setEditing("new")}><Plus />Add tag</button>}
        </div>
      </div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "47.5rem" }}>
        Labels this business puts on its contacts, to build segments from. Only the tags listed here can be used. Tag
        contacts one by one on their page, or many at once from the Contacts page (tick rows, or tag everyone a filter shows).
      </p>

      {error ? <ErrorState title="Couldn't load the tags" error={error} onRetry={load} /> : null}
      {!items && !error && <LoadingState />}
      {items && items.length === 0 && (
        <div className="card">
          <EmptyState icon={<TagIcon />} title="No tag yet" text="Add the labels you want to target, e.g. “Applied online” or “VIP”."
            action={can("TAGS:CREATE") && <button className="btn primary" onClick={() => setEditing("new")}><Plus />Add tag</button>} />
        </div>
      )}
      {items && items.length > 0 && (
        <div className="table-card">
          <div className="tbl-scroll">
            <table className="t" aria-label="Tags">
              <thead><tr><th>Tag</th><th>Description</th><th className="num">Contacts</th><th>Added</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t.publicId}>
                    <td><span className="pill blue">{t.name}</span></td>
                    <td className="small">{t.description ?? <span className="muted">—</span>}</td>
                    <td className="num">{can("CONTACTS:VIEW") && t.contacts > 0
                      ? <Link href={`/contacts?tag=${t.publicId}`}>{count(t.contacts)}</Link> : count(t.contacts)}</td>
                    <td className="small">{date(t.createdAt)}</td>
                    <td className="actions-cell" style={{ whiteSpace: "nowrap" }}>
                      {can("TAGS:EDIT") && <button className="btn" onClick={() => setEditing(t)} aria-label={`Rename ${t.name}`}><Pencil />Rename</button>}
                      {can("TAGS:DELETE") && <button className="btn" onClick={() => setDeleting(t)} aria-label={`Delete ${t.name}`} title="Delete"><Trash2 /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing && <TagForm tag={editing === "new" ? null : editing} onClose={() => setEditing(null)}
        onSaved={(t, added) => { load(); toast(added ? `${t.name} added` : `${t.name} saved`) }} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} danger icon={<Trash2 />}
        title={`Delete ${deleting?.name ?? ""}?`}
        text={deleting?.contacts ? `It comes off ${count(deleting.contacts)} contact${deleting.contacts === 1 ? "" : "s"}. This can't be undone.` : "No contact carries it."}
        confirmLabel="Delete tag"
        onConfirm={async () => {
          if (!deleting) return
          await api(`${PATH}/${deleting.publicId}`, { method: "DELETE" })
          toast(`${deleting.name} deleted`)
          load()
        }} />
    </div>
  )
}

function TagForm({ tag, onClose, onSaved }: { tag: Tag | null; onClose: () => void; onSaved: (t: Tag, added: boolean) => void }) {
  const [v, setV] = useState({ name: tag?.name ?? "", description: tag?.description ?? "" })
  const [errors, setErrors] = useState<Record<string, string>>({})
  return (
    <SheetForm open onClose={onClose} title={tag ? `Rename ${tag.name}` : "Add tag"} submitLabel={tag ? "Save" : "Add tag"}
      canSubmit={v.name.trim().length > 0} text={tag ? "Contacts keep the tag under its new name." : "A label of this business only."}
      onSubmit={async () => {
        try {
          onSaved(await api<Tag>(tag ? `${PATH}/${tag.publicId}` : PATH, { method: tag ? "PUT" : "POST", body: v }), !tag)
        } catch (e) {
          if (e instanceof ApiError && e.fields.length) {
            setErrors(Object.fromEntries(e.fields.map((f) => [f.field, f.message])))
            return false
          }
          throw e
        }
      }}>
      <div className="field">
        <label className="label" htmlFor="t-name">Name</label>
        <input id="t-name" className={`input ${errors.name ? "invalid" : ""}`} maxLength={60} autoFocus autoComplete="off"
          value={v.name} placeholder="e.g. Applied online" onChange={(e) => { setV((x) => ({ ...x, name: e.target.value })); setErrors({}) }} />
        {errors.name && <FieldError text={errors.name} />}
      </div>
      <div className="field">
        <label className="label" htmlFor="t-desc">Description <span className="muted">(optional)</span></label>
        <input id="t-desc" className="input" maxLength={300} autoComplete="off" value={v.description}
          onChange={(e) => setV((x) => ({ ...x, description: e.target.value }))} />
      </div>
    </SheetForm>
  )
}
