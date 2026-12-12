"use client"

import { Pencil, Plus, Search, Tag as TagIcon, Trash2 } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { ConfirmDialog, SheetForm } from "@/components/md/dialogs"
import { useSession } from "@/components/md/session"
import { type Column, DataTable } from "@/components/md/data-table"
import { EmptyState, Forbidden } from "@/components/md/states"
import { hasText, useLocalTable } from "@/components/md/use-local-table"
import { useToast } from "@/components/md/toast"
import { FieldError } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import type { Tag } from "@/lib/audiences"
import { date } from "@/lib/format"
import { count } from "@/lib/table"

const PATH = "/api/v1/tags"
const loadTags = () => api<Tag[]>(PATH)
const matchTag = (g: Tag, q: string) => hasText(q, g.name, g.description)
const TAG_SORT: Record<string, (a: Tag, b: Tag) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  contacts: (a, b) => a.contacts - b.contacts,
  createdAt: (a, b) => a.createdAt.localeCompare(b.createdAt),
}

/**
 * Tags of this business: only these can be put on contacts. Add, rename,
 * delete (takes the tag off every contact; refused while a segment uses it).
 * Tagging itself happens on the Contacts page (one, a selection or every
 * contact a filter shows) and on a contact's page.
 */
export default function TagsPage() {
  const { me, can } = useSession()
  const toast = useToast()
  const [editing, setEditing] = useState<Tag | "new" | null>(null)
  const [deleting, setDeleting] = useState<Tag | null>(null)
  const t = useLocalTable<Tag>({ load: loadTags, enabled: can("TAGS:VIEW"), match: matchTag, sorters: TAG_SORT })
  const items = t.all
  useEffect(() => { document.title = "Tags · MasterDB" }, [])

  if (!can("TAGS:VIEW")) return <Forbidden module="Tags" />

  const columns: Column<Tag>[] = [
    { key: "name", header: "Tag", sortField: "name", skel: "badge", render: (g) => <span className="pill blue">{g.name}</span> },
    { key: "desc", header: "Description", className: "small", render: (g) => g.description ?? <span className="muted">—</span> },
    { key: "contacts", header: "Contacts", sortField: "contacts", className: "num", render: (g) => can("CONTACTS:VIEW") && g.contacts > 0
      ? <Link href={`/contacts?tag=${g.publicId}`}>{count(g.contacts)}</Link> : count(g.contacts) },
    { key: "added", header: "Added", sortField: "createdAt", className: "small", skel: "date", render: (g) => date(g.createdAt) },
    { key: "actions", header: "", render: (g) => <span className="row-actions">
      {can("TAGS:EDIT") && <button className="btn sm" onClick={() => setEditing(g)} aria-label={`Rename ${g.name}`}><Pencil />Rename</button>}
      {can("TAGS:DELETE") && <button className="btn sm icon-only" onClick={() => setDeleting(g)} aria-label={`Delete ${g.name}`} title="Delete"><Trash2 /></button>}
    </span> },
  ]

  return (
    <div className="page">
      <div className="page-head">
        <h1>{items ? `${count(items.length)} Tag${items.length === 1 ? "" : "s"}` : "Tags"}</h1>
        {items && <span className="meta">in {me.workspace?.name ?? "this workspace"}</span>}
        <div className="actions">
          {can("TAGS:CREATE") && <button className="btn primary" onClick={() => setEditing("new")}><Plus />Add tag</button>}
        </div>
      </div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "47.5rem" }}>
        Labels this business puts on its contacts, to build segments from. Only the tags listed here can be used. Tag
        contacts one by one on their page, or many at once from the Contacts page (tick rows, or tag everyone a filter shows).
      </p>

      <DataTable table={t} label="Tags" columns={columns} rowKey={(g) => g.publicId}
        search={{ placeholder: "Search tags", label: "Search tags" }}
        errorTitle="Couldn't load the tags"
        empty={(d) => {
          if (d.totalItems > 0) return null
          if (t.filtered) return <EmptyState icon={<Search />} title="No tags match" text="Try another search."
            action={<button className="btn" onClick={t.clearFilters}>Clear filters</button>} />
          return <EmptyState icon={<TagIcon />} title="No tag yet" text="Add the labels you want to target, e.g. “Applied online” or “VIP”."
            action={can("TAGS:CREATE") && <button className="btn primary" onClick={() => setEditing("new")}><Plus />Add tag</button>} />
        }} />

      {editing && <TagForm tag={editing === "new" ? null : editing} onClose={() => setEditing(null)}
        onSaved={(g, added) => { t.refresh(); toast(added ? `${g.name} added` : `${g.name} saved`) }} />}
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} danger icon={<Trash2 />}
        title={`Delete ${deleting?.name ?? ""}?`}
        text={deleting?.contacts ? `It comes off ${count(deleting.contacts)} contact${deleting.contacts === 1 ? "" : "s"}. This can't be undone.` : "No contact carries it."}
        confirmLabel="Delete tag"
        onConfirm={async () => {
          if (!deleting) return
          await api(`${PATH}/${deleting.publicId}`, { method: "DELETE" })
          toast(`${deleting.name} deleted`)
          t.refresh()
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
