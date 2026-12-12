"use client"

import { ListChecks, Play, SearchX, Trash2 } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { type Column, DataTable } from "@/components/md/data-table"
import { ConfirmDialog } from "@/components/md/dialogs"
import { useSession } from "@/components/md/session"
import { EmptyState, Forbidden } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { Banner } from "@/components/md/ui"
import { useTableQuery } from "@/components/md/use-table-query"
import { api } from "@/lib/api"
import { when } from "@/lib/format"
import { count } from "@/lib/table"
import type { ValidationJob } from "@/lib/types"
import { CATEGORIES, categoryMeta, jobCounts, jobStatus } from "@/lib/validation"
import { SelectField } from "@/components/md/select-field"

/** What POST /api/v1/validation/jobs/delete answers. */
type DeleteResult = { deleted: number; skipped: { publicId: string; name: string; reason: string }[]; notFound: string[] }

/** Results: one row per validation job, newest first, with its counts. Opening one shows it live, with its exports. */
export default function ValidationResultsPage() {
  const { can } = useSession()
  const t = useTableQuery<ValidationJob>({
    path: "/api/v1/validation/jobs", enabled: can("VALIDATION:VIEW"), size: 25, filters: { status: "" },
  })
  const toast = useToast()
  const [deleting, setDeleting] = useState<ValidationJob[] | null>(null)
  const [skipped, setSkipped] = useState<DeleteResult["skipped"]>([])
  useEffect(() => { document.title = "Validation results · MasterDB" }, [])
  if (!can("VALIDATION:VIEW")) return <Forbidden module="Validation" />

  const { status = "" } = t.filters
  const columns: Column<ValidationJob>[] = [
    {
      key: "name", header: "Job", className: "cell2",
      render: (j) => <><b><Link href={`/validation/results/${j.publicId}`} style={{ color: "inherit" }}>{j.name}</Link></b>
        <span>{when(j.startedAt)}{j.startedBy ? ` · ${j.startedBy}` : ""}{j.source === "LIST" ? " · from a list" : j.source === "RECHECK" ? " · nightly re-check" : ""}</span></>,
    },
    { key: "status", header: "Status", render: (j) => { const s = jobStatus(j.status); return <span className={`pill ${s.tone}`}>{s.label}</span> } },
    { key: "checked", header: "Checked", className: "num", render: (j) => `${count(j.checked)} of ${count(j.total)}` },
    {
      key: "results", header: "Results",
      render: (j) => {
        const c = jobCounts(j)
        const shown = CATEGORIES.filter((k) => c[k] > 0)
        return shown.length === 0 ? <span className="muted">—</span> : (
          <div style={{ display: "flex", gap: "0.25rem", flexWrap: "wrap" }}>
            {shown.map((k) => (
              <span key={k} className={`pill ${categoryMeta(k).tone}`} title={categoryMeta(k).meaning}>{categoryMeta(k).label} {count(c[k])}</span>
            ))}
          </div>
        )
      },
    },
  ]

  async function removeSelected(jobs: ValidationJob[]) {
    const r = await api<DeleteResult>("/api/v1/validation/jobs/delete", { method: "POST", body: { ids: jobs.map((j) => j.publicId) } })
    setSkipped(r.skipped)
    toast(`${count(r.deleted)} job${r.deleted === 1 ? "" : "s"} deleted${r.skipped.length ? `, ${count(r.skipped.length)} skipped` : ""}`)
    t.setSelected(new Set())
    t.reload()
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>{t.data ? `${count(t.data.totalItems)} validation job${t.data.totalItems === 1 ? "" : "s"}` : "Results"}</h1>
        <div className="actions">
          {can("VALIDATION:RUN") && <Link className="btn primary" href="/validation/bulk"><Play />New bulk validation</Link>}
        </div>
      </div>
      {skipped.length > 0 && (
        <Banner tone="amber" title={`${count(skipped.length)} job${skipped.length === 1 ? " was" : "s were"} not deleted`} style={{ marginBottom: "1rem" }}>
          <ul style={{ margin: 0, paddingLeft: "1.125rem" }}>
            {skipped.map((k) => <li key={k.publicId}><Link href={`/validation/results/${k.publicId}`}>{k.name}</Link>: {k.reason}</li>)}
          </ul>
          <button className="link-btn small" onClick={() => setSkipped([])}>Hide</button>
        </Banner>
      )}
      <DataTable
        search={{ placeholder: "Search by job, list or id", label: "Search jobs" }}
        selectable={can("VALIDATION:DELETE") ? () => true : undefined}
        rowLabel={(j) => j.name}
        bulkActions={(chosen) => can("VALIDATION:DELETE") && (
          <button className="btn text-danger" onClick={() => setDeleting(chosen)}><Trash2 />Delete selected ({count(chosen.length)})</button>
        )}
        filters={<>
        <SelectField className={`filter ${status ? "on" : ""}`} aria-label="Status" value={status} onChange={(e) => t.setFilter("status", e.target.value)}>
          <option value="">Status: All</option>
          <option value="PREPARING">Status: Preparing</option>
          <option value="RUNNING">Status: Running</option>
          <option value="STOPPED">Status: Stopped</option>
          <option value="COMPLETED">Status: Done</option>
        </SelectField>
        </>}
        table={t}
        label="Validation jobs"
        columns={columns}
        rowKey={(j) => j.publicId}
        errorTitle="Couldn't load the jobs"
        empty={(d) => d.totalItems > 0 ? null : (status || t.query)
          ? <EmptyState icon={<SearchX />} title="No job matches" text="Try another search or status." />
          : <EmptyState icon={<ListChecks />} title="No validation job yet" text="Start one from Bulk validation."
            action={can("VALIDATION:RUN") && <Link className="btn primary" href="/validation/bulk"><Play />New bulk validation</Link>} />}
      />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} danger icon={<Trash2 />}
        title={`Delete ${count(deleting?.length ?? 0)} job${deleting?.length === 1 ? "" : "s"}?`}
        text="Each job is deleted with its results and exports. This can't be undone. Running or preparing jobs are skipped, never deleted."
        confirmLabel={`Delete ${count(deleting?.length ?? 0)} job${deleting?.length === 1 ? "" : "s"}`}
        onConfirm={() => deleting ? removeSelected(deleting) : undefined} />
    </div>
  )
}
