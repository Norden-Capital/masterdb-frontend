"use client"

import { useCrumbs } from "@/components/md/crumbs"
import { SideActions } from "@/components/md/side-actions"
import { ArrowLeft, Eye, Filter, Pencil, Trash2 } from "lucide-react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"

import { ConfirmDialog } from "@/components/md/dialogs"
import { useSession } from "@/components/md/session"
import { EmptyState, ErrorState, Forbidden, LoadingState } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { Modal } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import { describeDefinition, type Preview, type SegmentDetail, type VersionView } from "@/lib/audiences"
import { when } from "@/lib/format"
import { count } from "@/lib/table"
import { SegmentEditor } from "../segment-editor"

/** One segment: its current filter in words with a live count, and every saved version. */
export function SegmentDetailView() {
  const { id } = useParams<{ id: string }>()
  const { can } = useSession()
  const toast = useToast()
  const router = useRouter()
  const [s, setS] = useState<SegmentDetail | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [live, setLive] = useState<Preview | null>(null)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [viewing, setViewing] = useState<number | null>(null)

  const load = useCallback(() => {
    api<SegmentDetail>(`/api/v1/segments/${id}`).then((d) => { setS(d); setError(null) }, setError)
    api<Preview>(`/api/v1/segments/${id}/count`).then(setLive, () => setLive(null))
  }, [id])
  useEffect(() => { if (can("SEGMENTS:VIEW")) load() }, [can, load])
  useEffect(() => { document.title = `${s?.name ?? "Segment"} · MasterDB` }, [s?.name])
  useCrumbs([s?.name])

  if (!can("SEGMENTS:VIEW")) return <Forbidden module="Segments" />
  if (!s) {
    const missing = error instanceof ApiError && error.code === "NOT_FOUND"
    return (
      <div className="page">
        {error ? (missing
          ? <div className="card"><EmptyState icon={<Filter />} title="This segment isn't here" text="It may have been deleted or belong to another business."
              action={<Link className="btn" href="/audiences/segments">Back to segments</Link>} /></div>
          : <ErrorState title="Couldn't load this segment" error={error} onRetry={load} />) : <LoadingState />}
      </div>
    )
  }

  return (
    <div className="page">
      <Link href="/audiences/segments" className="small muted" style={{ display: "inline-flex", gap: "0.375rem", alignItems: "center", marginBottom: "0.75rem" }}>
        <ArrowLeft size={14} />Segments</Link>
      <SideActions>
        <div className="side-note"><span className="pill grey">Version {s.version}</span></div>
        {can("SEGMENTS:EDIT") && <button className="btn" onClick={() => setEditing(true)}><Pencil />Edit</button>}
          {can("SEGMENTS:DELETE") && <button className="btn" onClick={() => setDeleting(true)} title="Delete" aria-label={`Delete ${s.name}`}><Trash2 />Delete</button>}
      </SideActions>
      {s.description && <p className="muted" style={{ marginTop: 0, marginBottom: "1.125rem" }}>{s.description}</p>}

      <div className="grid-2" style={{ gap: "1rem", alignItems: "start", marginBottom: "1rem" }}>
        <div className="card">
          <div className="card-head"><h2>Filter</h2><span className="right small muted">Version {s.version}</span></div>
          <ul className="card-pad" style={{ margin: 0, paddingLeft: "2.25rem", display: "grid", gap: "0.375rem" }} aria-label="Conditions">
            {describeDefinition(s.definition, s.names).map((l) => <li key={l}>{l}</li>)}
          </ul>
        </div>
        <div className="card">
          <div className="card-head"><h2>Matches now</h2></div>
          <div className="card-pad">
            <div style={{ fontSize: "1.75rem", fontWeight: 600 }}>{live ? count(live.count) : "…"}</div>
            <div className="small muted">contacts of this business, before the Sending Rules</div>
          </div>
        </div>
      </div>

      <div className="table-card">
        <div className="card-head"><h2>Versions</h2><span className="right small muted">A version never changes</span></div>
        <div className="tbl-scroll">
          <table className="t" aria-label="Versions">
            <thead><tr><th>Version</th><th>Saved</th><th>By</th><th className="num">Matched then</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {s.versions.map((v) => (
                <tr key={v.version}>
                  <td><b>v{v.version}</b>{v.version === s.version && <span className="pill green" style={{ marginLeft: "0.5rem" }}>Current</span>}</td>
                  <td className="small">{when(v.createdAt)}</td>
                  <td className="small">{v.createdBy ?? "—"}</td>
                  <td className="num">{v.matched == null ? "—" : count(v.matched)}</td>
                  <td className="actions-cell"><button className="btn" onClick={() => setViewing(v.version)} aria-label={`View version ${v.version}`}><Eye />View</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && <SegmentEditor segment={s} onClose={() => setEditing(false)}
        onSaved={(d) => { toast(d.version > s.version ? `Saved as version ${d.version}` : "Saved"); load() }} />}
      {viewing !== null && <VersionModal segmentId={s.publicId} version={viewing} onClose={() => setViewing(null)} />}
      <ConfirmDialog open={deleting} onClose={() => setDeleting(false)} danger icon={<Trash2 />} title={`Delete ${s.name}?`}
        text="It leaves the lists and the Audience Builder. Past exports keep showing the versions they used."
        confirmLabel="Delete segment"
        onConfirm={async () => {
          await api(`/api/v1/segments/${s.publicId}`, { method: "DELETE" })
          toast(`${s.name} deleted`)
          router.push("/audiences/segments")
        }} />
    </div>
  )
}

function VersionModal({ segmentId, version, onClose }: { segmentId: string; version: number; onClose: () => void }) {
  const [v, setV] = useState<VersionView | null>(null)
  const [error, setError] = useState<unknown>(null)
  useEffect(() => { api<VersionView>(`/api/v1/segments/${segmentId}/versions/${version}`).then(setV, setError) }, [segmentId, version])
  return (
    <Modal open onClose={onClose} title={`Version ${version}`} icon={<Eye />}
      text={v ? `Saved ${when(v.createdAt)}${v.createdBy ? ` by ${v.createdBy}` : ""}${v.matched != null ? ` · matched ${count(v.matched)}` : ""}` : undefined}
      footer={<button type="button" className="btn" onClick={onClose}>Close</button>}>
      {error ? <ErrorState title="Couldn't load this version" error={error} /> : null}
      {!v && !error && <LoadingState lines={2} />}
      {v && <ul style={{ margin: 0, paddingLeft: "1.25rem", display: "grid", gap: "0.375rem" }}>{describeDefinition(v.definition, v.names).map((l) => <li key={l}>{l}</li>)}</ul>}
    </Modal>
  )
}
