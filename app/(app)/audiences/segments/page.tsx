"use client"

import { Filter, Plus } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"

import { useSession } from "@/components/md/session"
import { EmptyState, ErrorState, Forbidden, LoadingState } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { api } from "@/lib/api"
import type { SegmentSummary } from "@/lib/audiences"
import { when } from "@/lib/format"
import { count } from "@/lib/table"
import { SegmentEditor } from "./segment-editor"

/**
 * Segments of this business: saved filters on its contacts (brand, tag, list,
 * first source, domain, freshness, validation result, consent, Do Not Email).
 * Editing a filter saves a new version; old versions stay readable.
 */
export default function SegmentsPage() {
  const { me, can } = useSession()
  const toast = useToast()
  const router = useRouter()
  const [items, setItems] = useState<SegmentSummary[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [adding, setAdding] = useState(false)

  const load = useCallback(() => { api<SegmentSummary[]>("/api/v1/segments").then((s) => { setItems(s); setError(null) }, setError) }, [])
  useEffect(() => { document.title = "Segments · MasterDB" }, [])
  useEffect(() => { if (can("SEGMENTS:VIEW")) load() }, [can, load])

  if (!can("SEGMENTS:VIEW")) return <Forbidden module="Segments" />

  return (
    <div className="page">
      <div className="page-head">
        <h1>Segments</h1>
        {items && <span className="meta">{count(items.length)} in {me.workspace?.name ?? "this workspace"}</span>}
        <div className="actions">
          {can("SEGMENTS:CREATE") && <button className="btn primary" onClick={() => setAdding(true)}><Plus />Add segment</button>}
        </div>
      </div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "47.5rem" }}>
        Saved filters on this business&apos;s contacts. The Audience Builder combines them for a brand and applies the Sending
        Rules, which no segment can override. Every change to a filter is a new version; exports remember the version used.
      </p>

      {error ? <ErrorState title="Couldn't load the segments" error={error} onRetry={load} /> : null}
      {!items && !error && <LoadingState />}
      {items && items.length === 0 && (
        <div className="card">
          <EmptyState icon={<Filter />} title="No segment yet" text="Save a filter, e.g. fresh contacts of one brand with a tag."
            action={can("SEGMENTS:CREATE") && <button className="btn primary" onClick={() => setAdding(true)}><Plus />Add segment</button>} />
        </div>
      )}
      {items && items.length > 0 && (
        <div className="table-card">
          <div className="tbl-scroll">
            <table className="t" aria-label="Segments">
              <thead><tr><th>Segment</th><th>Version</th><th className="num">Matched when saved</th><th>Changed</th></tr></thead>
              <tbody>
                {items.map((s) => (
                  <tr key={s.publicId}>
                    <td className="cell2"><Link href={`/audiences/segments/${s.publicId}`} style={{ fontWeight: 600 }}>{s.name}</Link>
                      {s.description && <span>{s.description}</span>}</td>
                    <td><span className="pill grey">v{s.version}</span></td>
                    <td className="num">{s.matched == null ? "—" : count(s.matched)}</td>
                    <td className="small">{when(s.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {adding && <SegmentEditor segment={null} onClose={() => setAdding(false)}
        onSaved={(s) => { toast(`${s.name} saved`); router.push(`/audiences/segments/${s.publicId}`) }} />}
    </div>
  )
}
