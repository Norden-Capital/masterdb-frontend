"use client"

import { Filter, Plus, Search } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { useSession } from "@/components/md/session"
import { type Column, DataTable } from "@/components/md/data-table"
import { EmptyState, Forbidden } from "@/components/md/states"
import { hasText, useLocalTable } from "@/components/md/use-local-table"
import { useToast } from "@/components/md/toast"
import { api } from "@/lib/api"
import type { SegmentSummary } from "@/lib/audiences"
import { when } from "@/lib/format"
import { count } from "@/lib/table"
import { SegmentEditor } from "./segment-editor"

const loadSegments = () => api<SegmentSummary[]>("/api/v1/segments")
const matchSegment = (g: SegmentSummary, q: string) => hasText(q, g.name, g.description)
const SEGMENT_SORT: Record<string, (a: SegmentSummary, b: SegmentSummary) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  matched: (a, b) => (a.matched ?? -1) - (b.matched ?? -1),
  updatedAt: (a, b) => a.updatedAt.localeCompare(b.updatedAt),
}

/**
 * Segments of this business: saved filters on its contacts (brand, tag, list,
 * first source, domain, freshness, validation result, consent, Do Not Email).
 * Editing a filter saves a new version; old versions stay readable.
 */
export default function SegmentsPage() {
  const { me, can } = useSession()
  const toast = useToast()
  const router = useRouter()
  const [adding, setAdding] = useState(false)
  const t = useLocalTable<SegmentSummary>({ load: loadSegments, enabled: can("SEGMENTS:VIEW"), match: matchSegment, sorters: SEGMENT_SORT })
  const items = t.all
  useEffect(() => { document.title = "Segments · MasterDB" }, [])

  if (!can("SEGMENTS:VIEW")) return <Forbidden module="Segments" />

  const columns: Column<SegmentSummary>[] = [
    { key: "name", header: "Segment", sortField: "name", skel: "two", render: (g) => <span className="cell2">
      <Link href={`/audiences/segments/${g.publicId}`} style={{ fontWeight: 600 }}>{g.name}</Link>{g.description && <span>{g.description}</span>}</span> },
    { key: "version", header: "Version", skel: "badge", render: (g) => <span className="pill grey">v{g.version}</span> },
    { key: "matched", header: "Matched when saved", sortField: "matched", className: "num", render: (g) => g.matched == null ? "—" : count(g.matched) },
    { key: "changed", header: "Changed", sortField: "updatedAt", className: "small", skel: "date", render: (g) => when(g.updatedAt) },
  ]

  return (
    <div className="page">
      <div className="page-head">
        <h1>{items ? `${count(items.length)} Segment${items.length === 1 ? "" : "s"}` : "Segments"}</h1>
        {items && <span className="meta">in {me.workspace?.name ?? "this workspace"}</span>}
        <div className="actions">
          {can("SEGMENTS:CREATE") && <button className="btn primary" onClick={() => setAdding(true)}><Plus />Add segment</button>}
        </div>
      </div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "47.5rem" }}>
        Saved filters on this business&apos;s contacts. The Audience Builder combines them for a brand and applies the Sending
        Rules, which no segment can override. Every change to a filter is a new version; exports remember the version used.
      </p>

      <DataTable table={t} label="Segments" columns={columns} rowKey={(g) => g.publicId}
        search={{ placeholder: "Search segments", label: "Search segments" }}
        errorTitle="Couldn't load the segments"
        empty={(d) => {
          if (d.totalItems > 0) return null
          if (t.filtered) return <EmptyState icon={<Search />} title="No segments match" text="Try another search."
            action={<button className="btn" onClick={t.clearFilters}>Clear filters</button>} />
          return <EmptyState icon={<Filter />} title="No segment yet" text="Save a filter, e.g. fresh contacts of one brand with a tag."
            action={can("SEGMENTS:CREATE") && <button className="btn primary" onClick={() => setAdding(true)}><Plus />Add segment</button>} />
        }} />
      {adding && <SegmentEditor segment={null} onClose={() => setAdding(false)}
        onSaved={(s) => { toast(`${s.name} saved`); router.push(`/audiences/segments/${s.publicId}`) }} />}
    </div>
  )
}
