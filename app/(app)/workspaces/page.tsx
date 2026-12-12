"use client"

import { Building2, Pencil, Plus, Search, Trash2 } from "lucide-react"
import { useEffect, useState } from "react"

import { ConfirmDialog, SheetForm } from "@/components/md/dialogs"
import { useSession } from "@/components/md/session"
import { type Column, DataTable } from "@/components/md/data-table"
import { EmptyState, Forbidden } from "@/components/md/states"
import { hasText, useLocalTable } from "@/components/md/use-local-table"
import { useToast } from "@/components/md/toast"
import { FieldError } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import { count } from "@/lib/table"
import type { WorkspaceView } from "@/lib/types"

const PATH = "/api/v1/workspaces"
const loadWorkspaces = () => api<WorkspaceView[]>(PATH)
const matchWorkspace = (w: WorkspaceView, q: string) => hasText(q, w.name)
const inUse = (w: WorkspaceView) => w.lists + w.validationJobs + w.singleChecks + (w.brands ?? 0) > 0
const WS_SORT: Record<string, (a: WorkspaceView, b: WorkspaceView) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  brands: (a, b) => (a.brands ?? 0) - (b.brands ?? 0),
  lists: (a, b) => a.lists - b.lists,
  validationJobs: (a, b) => a.validationJobs - b.validationJobs,
  singleChecks: (a, b) => a.singleChecks - b.singleChecks,
}

/**
 * Owner only (Administration): the businesses, one workspace each. Rename,
 * add, delete. A workspace that still holds lists, validation jobs or checks
 * can't be deleted (the backend answers 409 WORKSPACE_IN_USE). Which Admin may
 * use which workspace is set on each user's page.
 */
export default function WorkspacesPage() {
  const { can, refresh } = useSession()
  const toast = useToast()
  const [editing, setEditing] = useState<WorkspaceView | "new" | null>(null)
  const [removing, setRemoving] = useState<WorkspaceView | null>(null)
  const t = useLocalTable<WorkspaceView>({ load: loadWorkspaces, enabled: can("OWNER"), match: matchWorkspace, sorters: WS_SORT })
  const items = t.all

  useEffect(() => { document.title = "Workspaces · MasterDB" }, [])

  if (!can("OWNER")) return <Forbidden module="workspaces" />

  async function remove(w: WorkspaceView) {
    // A 409 (it still holds data, or it is the last one) stays in the dialog with the backend's reason.
    await api(`${PATH}/${w.publicId}`, { method: "DELETE" })
    toast(`${w.name} deleted`)
    t.refresh()
    await refresh()
  }

  const columns: Column<WorkspaceView>[] = [
    { key: "name", header: "Name", sortField: "name", skel: "two", render: (w) => <span className="cell2"><b>{w.name}</b>{w.current && <span>You are working here</span>}</span> },
    { key: "brands", header: "Brands", sortField: "brands", className: "num", render: (w) => count(w.brands ?? 0) },
    { key: "lists", header: "Lists", sortField: "lists", className: "num", render: (w) => count(w.lists) },
    { key: "jobs", header: "Validation jobs", sortField: "validationJobs", className: "num", render: (w) => count(w.validationJobs) },
    { key: "checks", header: "Single checks", sortField: "singleChecks", className: "num", render: (w) => count(w.singleChecks) },
    { key: "actions", header: "", render: (w) => <span className="row-actions">
      <button className="btn sm" onClick={() => setEditing(w)} aria-label={`Rename ${w.name}`}><Pencil />Rename</button>
      <button className="btn sm icon-only text-danger" onClick={() => setRemoving(w)} aria-label={`Delete ${w.name}`}
        title={inUse(w) ? "Holds data: only an empty workspace can be deleted" : "Delete"}><Trash2 /></button>
    </span> },
  ]
  return (
    <div className="page">
      <div className="page-head">
        <h1>{items ? `${count(items.length)} Workspace${items.length === 1 ? "" : "s"}` : "Workspaces"}</h1>
        {items && <span className="meta">one per business</span>}
        <div className="actions">
          <button className="btn primary" onClick={() => setEditing("new")}><Plus />Add workspace</button>
        </div>
      </div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "45rem" }}>
        One workspace per business. Brands, lists and validation are kept apart per workspace; the contact record,
        servers, DNS and users are shared (each business sees only the contacts linked to its brands). You see every workspace; choose which ones each Admin can use on their user page.
      </p>

      <DataTable table={t} label="Workspaces" columns={columns} rowKey={(w) => w.publicId}
        search={{ placeholder: "Search workspaces", label: "Search workspaces" }}
        errorTitle="Couldn't load the workspaces"
        empty={(d) => {
          if (d.totalItems > 0) return null
          if (t.filtered) return <EmptyState icon={<Search />} title="No workspaces match" text="Try another search."
            action={<button className="btn" onClick={t.clearFilters}>Clear filters</button>} />
          return <EmptyState icon={<Building2 />} title="No workspace yet" text="Add one for each business."
            action={<button className="btn primary" onClick={() => setEditing("new")}><Plus />Add workspace</button>} />
        }} />

      {editing && (
        <NameForm workspace={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onSaved={(name, added) => { t.refresh(); refresh(); toast(added ? `${name} added` : `Renamed to ${name}`) }} />
      )}
      <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} danger icon={<Trash2 />}
        title={`Delete ${removing?.name ?? ""}?`}
        text={removing && inUse(removing)
          ? `${removing.name} still has ${plural(removing.brands ?? 0, "brand")}, ${plural(removing.lists, "list")}, ${plural(removing.validationJobs, "validation job")} and ${plural(removing.singleChecks, "single check")}. Only an empty workspace can be deleted (brands are archived, never deleted).`
          : "Admins who had it lose it. This can't be undone."}
        confirmLabel="Delete workspace" onConfirm={() => removing ? remove(removing) : undefined} />
    </div>
  )
}

function plural(n: number, word: string): string {
  return `${count(n)} ${word}${n === 1 ? "" : "s"}`
}

/** Add or rename: one name, 1–80 characters, unique. */
function NameForm(props: { workspace: WorkspaceView | null; onClose: () => void; onSaved: (name: string, added: boolean) => void }) {
  const adding = props.workspace === null
  const [name, setName] = useState(props.workspace?.name ?? "")
  const [fieldErr, setFieldErr] = useState<string | null>(null)

  async function submit() {
    setFieldErr(null)
    try {
      const saved = await api<WorkspaceView>(adding ? PATH : `${PATH}/${props.workspace!.publicId}`,
        { method: adding ? "POST" : "PATCH", body: { name } })
      props.onSaved(saved.name, adding)
    } catch (e) {
      if (e instanceof ApiError && e.field("name")) {
        setFieldErr(e.field("name")!)
        return false
      }
      throw e
    }
  }

  return (
    <SheetForm open onClose={props.onClose} onSubmit={submit}
      title={adding ? "Add workspace" : `Rename ${props.workspace!.name}`}
      text={adding ? "A new business with its own lists and validation." : "Lists and jobs stay where they are."}
      submitLabel={adding ? "Add workspace" : "Save"} canSubmit={name.trim().length > 0 && name.trim().length <= 80}>
      <div className="field">
        <label className="label" htmlFor="ws-name">Name</label>
        <input id="ws-name" className={`input ${fieldErr ? "invalid" : ""}`} value={name} maxLength={80} autoFocus
          placeholder="e.g. Insurance" autoComplete="off" onChange={(e) => setName(e.target.value)} />
        {fieldErr && <FieldError text={fieldErr} />}
      </div>
    </SheetForm>
  )
}
