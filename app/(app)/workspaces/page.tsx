"use client"

import { Building2, Pencil, Plus, Trash2 } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { ConfirmDialog, SheetForm } from "@/components/md/dialogs"
import { useSession } from "@/components/md/session"
import { EmptyState, ErrorState, Forbidden, LoadingState } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { FieldError } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import { count } from "@/lib/table"
import type { WorkspaceView } from "@/lib/types"

const PATH = "/api/v1/workspaces"

/**
 * Owner only (Administration): the businesses, one workspace each. Rename,
 * add, delete. A workspace that still holds lists, validation jobs or checks
 * can't be deleted (the backend answers 409 WORKSPACE_IN_USE). Which Admin may
 * use which workspace is set on each user's page.
 */
export default function WorkspacesPage() {
  const { can, refresh } = useSession()
  const toast = useToast()
  const [items, setItems] = useState<WorkspaceView[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [editing, setEditing] = useState<WorkspaceView | "new" | null>(null)
  const [removing, setRemoving] = useState<WorkspaceView | null>(null)

  const load = useCallback(() => {
    api<WorkspaceView[]>(PATH).then((w) => { setError(null); setItems(w) }, setError)
  }, [])

  useEffect(() => {
    document.title = "Workspaces · MasterDB"
    if (can("OWNER")) load()
  }, [can, load])

  if (!can("OWNER")) return <Forbidden module="workspaces" />

  async function remove(w: WorkspaceView) {
    // A 409 (it still holds data, or it is the last one) stays in the dialog with the backend's reason.
    await api(`${PATH}/${w.publicId}`, { method: "DELETE" })
    toast(`${w.name} deleted`)
    load()
    await refresh()
  }

  const inUse = (w: WorkspaceView) => w.lists + w.validationJobs + w.singleChecks + (w.brands ?? 0) > 0
  return (
    <div className="page">
      <div className="page-head">
        <h1>Workspaces</h1>
        {items && <span className="meta">{items.length} business{items.length === 1 ? "" : "es"}</span>}
        <div className="actions">
          <button className="btn primary" onClick={() => setEditing("new")}><Plus />Add workspace</button>
        </div>
      </div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "45rem" }}>
        One workspace per business. Brands, lists and validation are kept apart per workspace; the contact record,
        servers, DNS and users are shared (each business sees only the contacts linked to its brands). You see every workspace; choose which ones each Admin can use on their user page.
      </p>

      {error ? <ErrorState title="Couldn't load the workspaces" error={error} onRetry={load} /> : null}
      {!items && !error && <LoadingState />}
      {items && items.length === 0 && (
        <div className="card">
          <EmptyState icon={<Building2 />} title="No workspace yet" text="Add one for each business."
            action={<button className="btn primary" onClick={() => setEditing("new")}><Plus />Add workspace</button>} />
        </div>
      )}
      {items && items.length > 0 && (
        <div className="table-card">
          <div className="tbl-scroll">
            <table className="t" aria-label="Workspaces">
              <thead>
                <tr><th>Name</th><th>Brands</th><th>Lists</th><th>Validation jobs</th><th>Single checks</th>
                  <th><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {items.map((w) => (
                  <tr key={w.publicId}>
                    <td className="cell2"><b>{w.name}</b>{w.current && <span>You are working here</span>}</td>
                    <td className="num">{count(w.brands ?? 0)}</td>
                    <td className="num">{count(w.lists)}</td>
                    <td className="num">{count(w.validationJobs)}</td>
                    <td className="num">{count(w.singleChecks)}</td>
                    <td className="actions-cell" style={{ whiteSpace: "nowrap" }}>
                      <button className="btn" onClick={() => setEditing(w)} aria-label={`Rename ${w.name}`}><Pencil />Rename</button>
                      <button className="btn text-danger" onClick={() => setRemoving(w)} aria-label={`Delete ${w.name}`}
                        title={inUse(w) ? "Holds data: only an empty workspace can be deleted" : "Delete"}><Trash2 /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing && (
        <NameForm workspace={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onSaved={(name, added) => { load(); refresh(); toast(added ? `${name} added` : `Renamed to ${name}`) }} />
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
