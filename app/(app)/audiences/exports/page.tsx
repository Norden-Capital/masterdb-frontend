"use client"

import { Download, Eye, FileDown } from "lucide-react"
import Link from "next/link"
import { useCallback, useEffect, useState } from "react"

import { useSession } from "@/components/md/session"
import { EmptyState, ErrorState, Forbidden, LoadingState } from "@/components/md/states"
import { Modal } from "@/components/md/ui"
import { api } from "@/lib/api"
import type { AudienceExport, SegmentRef } from "@/lib/audiences"
import { date, when } from "@/lib/format"
import { count } from "@/lib/table"
import { download } from "../download"
import { StepsTable } from "../steps-table"

const segs = (list: SegmentRef[]) => list.map((s) => `${s.name} v${s.version}`).join(", ")

/**
 * Past audience exports of this business: who, when, brand, segment versions,
 * counts. The file can be downloaded again for 7 days (addresses blocked or
 * erased since are left out); after that only the record stays.
 */
export default function ExportsPage() {
  const { can } = useSession()
  const [items, setItems] = useState<AudienceExport[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [viewing, setViewing] = useState<AudienceExport | null>(null)

  const load = useCallback(() => { api<AudienceExport[]>("/api/v1/audiences/exports").then((e) => { setItems(e); setError(null) }, setError) }, [])
  useEffect(() => { document.title = "Exports · MasterDB" }, [])
  useEffect(() => { if (can("AUDIENCES:VIEW")) load() }, [can, load])

  if (!can("AUDIENCES:VIEW")) return <Forbidden module="Audience builder" />

  return (
    <div className="page">
      <div className="page-head"><h1>Exports</h1>{items && <span className="meta">newest {count(items.length)}</span>}</div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "47.5rem" }}>
        Every audience exported here. A file can be downloaded again for 7 days; a new download leaves out addresses put on
        Do Not Email or erased since. Nothing was ever sent from MasterDB.
      </p>
      {error ? <ErrorState title="Couldn't load the exports" error={error} onRetry={load} /> : null}
      {!items && !error && <LoadingState />}
      {items && items.length === 0 && (
        <div className="card"><EmptyState icon={<FileDown />} title="No export yet" text="Build an audience and export it as a CSV."
          action={<Link className="btn" href="/audiences">Open the builder</Link>} /></div>
      )}
      {items && items.length > 0 && (
        <div className="table-card">
          <div className="tbl-scroll">
            <table className="t" aria-label="Exports">
              <thead><tr><th>When</th><th>Brand</th><th>Segments</th><th className="num">Picked</th><th className="num">Exported</th>
                <th>Download</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {items.map((e) => (
                  <tr key={e.publicId}>
                    <td className="cell2">{when(e.createdAt)}{e.createdBy && <span>{e.createdBy}</span>}</td>
                    <td>{e.brand.name}</td>
                    <td className="small">{segs(e.include)}{e.exclude.length > 0 && <div className="muted">but not {segs(e.exclude)}</div>}</td>
                    <td className="num">{count(e.matched)}</td>
                    <td className="num"><b>{count(e.eligible)}</b></td>
                    <td className="small">{e.available ? <>Until {date(e.expiresAt)}{e.downloads > 0 && <div className="muted">{count(e.downloads)} download{e.downloads === 1 ? "" : "s"}</div>}</>
                      : <span className="pill grey">Expired</span>}</td>
                    <td className="actions-cell" style={{ whiteSpace: "nowrap" }}>
                      <button className="btn" onClick={() => setViewing(e)} aria-label="Details"><Eye /></button>
                      {e.available && can("AUDIENCES:EXPORT") && (
                        <button className="btn" onClick={() => { download(`/api/v1/audiences/exports/${e.publicId}/download`); setTimeout(load, 1500) }}>
                          <Download />CSV</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {viewing && (
        <Modal open onClose={() => setViewing(null)} size="wide" icon={<FileDown />} title={`${viewing.brand.name} · ${when(viewing.createdAt)}`}
          text={`Include ${segs(viewing.include)}${viewing.exclude.length ? `, but not ${segs(viewing.exclude)}` : ""}`}
          footer={<button type="button" className="btn" onClick={() => setViewing(null)}>Close</button>}>
          <div className="tbl-scroll"><StepsTable matched={viewing.matched} steps={viewing.steps} eligible={viewing.eligible} /></div>
        </Modal>
      )}
    </div>
  )
}
