"use client"

import { Download, Eye, FileDown, Search } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { useSession } from "@/components/md/session"
import { type Column, DataTable } from "@/components/md/data-table"
import { SelectField } from "@/components/md/select-field"
import { EmptyState, Forbidden } from "@/components/md/states"
import { hasText, useLocalTable } from "@/components/md/use-local-table"
import { Modal } from "@/components/md/ui"
import { api } from "@/lib/api"
import type { AudienceExport, SegmentRef } from "@/lib/audiences"
import { date, when } from "@/lib/format"
import { count } from "@/lib/table"
import { download } from "../download"
import { StepsTable } from "../steps-table"

const segs = (list: SegmentRef[]) => list.map((s) => `${s.name} v${s.version}`).join(", ")
const loadExports = () => api<AudienceExport[]>("/api/v1/audiences/exports")
const matchExport = (e: AudienceExport, q: string, f: Record<string, string>) =>
  (!f.brand || e.brand.publicId === f.brand) && (!f.file || (f.file === "available") === e.available)
  && hasText(q, segs(e.include), segs(e.exclude), e.createdBy, e.brand.name)
const EXPORT_SORT: Record<string, (a: AudienceExport, b: AudienceExport) => number> = {
  createdAt: (a, b) => a.createdAt.localeCompare(b.createdAt),
  matched: (a, b) => a.matched - b.matched,
  eligible: (a, b) => a.eligible - b.eligible,
}

/**
 * Past audience exports of this business: who, when, brand, segment versions,
 * counts. The file can be downloaded again for 7 days (addresses blocked or
 * erased since are left out); after that only the record stays.
 */
export default function ExportsPage() {
  const { can } = useSession()
  const [viewing, setViewing] = useState<AudienceExport | null>(null)
  const t = useLocalTable<AudienceExport>({ load: loadExports, enabled: can("AUDIENCES:VIEW"), match: matchExport,
    filters: { brand: "", file: "" }, sorters: EXPORT_SORT, sort: { field: "createdAt", dir: "desc" } })
  const items = t.all
  useEffect(() => { document.title = "Exports · MasterDB" }, [])

  if (!can("AUDIENCES:VIEW")) return <Forbidden module="Audience builder" />

  const brands = [...new Map((items ?? []).map((e) => [e.brand.publicId, e.brand.name])).entries()]
  const columns: Column<AudienceExport>[] = [
    { key: "when", header: "When", sortField: "createdAt", skel: "two", render: (e) => <span className="cell2">{when(e.createdAt)}{e.createdBy && <span>{e.createdBy}</span>}</span> },
    { key: "brand", header: "Brand", render: (e) => e.brand.name },
    { key: "segments", header: "Segments", className: "small", render: (e) => <>{segs(e.include)}{e.exclude.length > 0 && <span className="muted"> · but not {segs(e.exclude)}</span>}</> },
    { key: "picked", header: "Picked", sortField: "matched", className: "num", render: (e) => count(e.matched) },
    { key: "exported", header: "Exported", sortField: "eligible", className: "num", render: (e) => <b>{count(e.eligible)}</b> },
    { key: "download", header: "Download", className: "small", skel: "badge", render: (e) => e.available
      ? <>Until {date(e.expiresAt)}{e.downloads > 0 && <span className="muted"> · {count(e.downloads)} download{e.downloads === 1 ? "" : "s"}</span>}</>
      : <span className="pill grey">Expired</span> },
    { key: "actions", header: "", render: (e) => <span className="row-actions">
      <button className="btn sm icon-only" onClick={() => setViewing(e)} aria-label="Details" title="Details"><Eye /></button>
      {e.available && can("AUDIENCES:EXPORT") && (
        <button className="btn sm" onClick={() => { download(`/api/v1/audiences/exports/${e.publicId}/download`); setTimeout(t.refresh, 1500) }}>
          <Download />CSV</button>
      )}
    </span> },
  ]

  return (
    <div className="page">
      <div className="page-head"><h1>{items ? `${count(items.length)} Export${items.length === 1 ? "" : "s"}` : "Exports"}</h1>{items && <span className="meta">newest first</span>}</div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "47.5rem" }}>
        Every audience exported here. A file can be downloaded again for 7 days; a new download leaves out addresses put on
        Do Not Email or erased since. Nothing was ever sent from MasterDB.
      </p>
      <DataTable table={t} label="Exports" columns={columns} rowKey={(e) => e.publicId}
        filters={<>
          <SelectField className={`filter ${t.filters.brand ? "on" : ""}`} aria-label="Brand" value={t.filters.brand ?? ""} onChange={(e) => t.setFilter("brand", e.target.value)}>
            <option value="">Brand: All</option>
            {brands.map(([id, name]) => <option key={id} value={id}>Brand: {name}</option>)}
          </SelectField>
          <SelectField className={`filter ${t.filters.file ? "on" : ""}`} aria-label="File" value={t.filters.file ?? ""} onChange={(e) => t.setFilter("file", e.target.value)}>
            <option value="">File: All</option>
            <option value="available">File: Can download</option>
            <option value="expired">File: Expired</option>
          </SelectField>
        </>}
        search={{ placeholder: "Search by segment or person", label: "Search exports" }}
        errorTitle="Couldn't load the exports"
        empty={(d) => {
          if (d.totalItems > 0) return null
          if (t.filtered) return <EmptyState icon={<Search />} title="No exports match" text="Try another search or clear the filters."
            action={<button className="btn" onClick={t.clearFilters}>Clear filters</button>} />
          return <EmptyState icon={<FileDown />} title="No export yet" text="Build an audience and export it as a CSV."
            action={<Link className="btn primary" href="/audiences">Open the builder</Link>} />
        }} />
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
