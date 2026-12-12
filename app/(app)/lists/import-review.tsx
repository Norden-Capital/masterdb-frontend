"use client"

import { Ban, Check, ListChecks, SearchX, Undo2 } from "lucide-react"
import { useState } from "react"

import { Counter } from "@/components/md/progress"
import { type Column, DataTable } from "@/components/md/data-table"
import { ModalForm } from "@/components/md/dialogs"
import { useSession } from "@/components/md/session"
import { EmptyState } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { FieldError } from "@/components/md/ui"
import { useTableQuery } from "@/components/md/use-table-query"
import { api, describe } from "@/lib/api"
import { when } from "@/lib/format"
import {
  HOLD_REASONS, HOLD_STATUS, type HeldRow, type HoldReason, type ListItem, stillHeld, toImport,
} from "@/lib/lists"
import { count } from "@/lib/table"
import { SelectField } from "@/components/md/select-field"

/** What a decision is about: every still-held row of a reason, or chosen rows. */
type Pending = { action: "release" | "drop"; reason?: HoldReason; rows?: HeldRow[] }

/**
 * The review of a consent-checked import. Before the commit (REVIEW): the
 * counts per reason, release or drop held rows with a note, then import the
 * clean rows (and the released ones). After it (READY): the rows still held
 * can be decided later; a released row is added to the list at once.
 * Releasing never lifts a Do Not Email block.
 */
export function ImportReviewCard({ list, onChanged }: { list: ListItem; onChanged: (l: ListItem) => void }) {
  const { can } = useSession()
  const toast = useToast()
  const [pending, setPending] = useState<Pending | null>(null)
  const [committing, setCommitting] = useState(false)
  const [commitError, setCommitError] = useState<unknown>(null)
  const [tableKey, setTableKey] = useState(0)
  const review = list.review
  if (!review) return null
  const inReview = list.status === "REVIEW"
  const held = stillHeld(review)
  const decide = can("IMPORT_REVIEW:EDIT")
  const anyHolds = review.holds.some((h) => h.held + h.released + h.dropped > 0)

  async function commit() {
    setCommitting(true)
    setCommitError(null)
    try {
      onChanged(await api<ListItem>(`/api/v1/lists/${list.publicId}/commit`, { method: "POST" }))
      toast("Import committed: the rows are being saved")
    } catch (e) {
      setCommitError(e)
    } finally {
      setCommitting(false)
    }
  }

  return (
    <div className="card" style={{ marginBottom: "1rem" }}>
      <div className="card-head"><ListChecks size={18} /><h2>{inReview ? "Review the import" : "Import check"}</h2>
        <span className="right small muted">
          {review.reviewedAt ? `Committed ${when(review.reviewedAt)}${review.reviewedBy ? ` by ${review.reviewedBy}` : ""}` : inReview ? "Nothing is saved until you commit" : ""}
        </span>
      </div>
      <div className="card-pad">
        {inReview && (
          <p className="muted" style={{ marginTop: 0 }}>
            Every row was checked before anything was saved. Rows on Do Not Email{list.brand ? ` for ${list.brand.name}` : ""}, or without valid consent where
            the brand requires it, are held. Release or drop them with a reason, then import the clean rows. Rows you leave held stay on this list&apos;s page
            for later.
          </p>
        )}
        <div className="counters">
          <Counter label="Lines in the file" value={review.totalLines} hint="blank lines and the header not counted" />
          <Counter label="Clean" value={review.clean} tone="green" hint={inReview ? "imported when you commit" : "passed the check"} />
          {review.holds.map((h) => (
            <Counter key={h.reason} label={HOLD_REASONS[h.reason].label} value={h.held + h.released + h.dropped} tone={h.held ? "amber" : undefined}
              hint={<>{count(h.held)} held · {count(h.released)} released · {count(h.dropped)} dropped</>} />
          ))}
          {!!review.erased && <Counter label="Erased" value={review.erased} tone="amber" hint="right to be forgotten: never imported, address not kept" />}
          <Counter label="Invalid syntax" value={review.invalid} tone={review.invalid ? "red" : undefined} hint="no valid email in the column" />
        </div>

        {decide && held > 0 && (
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "1rem" }}>
            {review.holds.filter((h) => h.held > 0).map((h) => (
              <span key={h.reason} style={{ display: "inline-flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                <span className="small muted">{HOLD_REASONS[h.reason].label} ({count(h.held)}):</span>
                <button className="btn sm" onClick={() => setPending({ action: "release", reason: h.reason })}><Undo2 />Release all</button>
                <button className="btn sm" onClick={() => setPending({ action: "drop", reason: h.reason })}><Ban />Drop all</button>
              </span>
            ))}
          </div>
        )}

        {inReview && (
          <div style={{ marginTop: "1rem" }}>
            {can("LISTS:CREATE") ? (
              <button className="btn primary" onClick={commit} disabled={committing}>
                <Check className={committing ? "spin" : undefined} />
                {committing ? "Committing…" : `Import ${count(toImport(review))} row${toImport(review) === 1 ? "" : "s"}`}
              </button>
            ) : <p className="small muted" style={{ margin: 0 }}>Committing the import needs the Lists create permission.</p>}
            {held > 0 && <span className="small muted" style={{ marginLeft: "0.75rem" }}>{count(held)} still held: not imported for now</span>}
            {commitError ? <p className="small text-danger" role="alert" style={{ margin: "0.625rem 0 0" }}>{describe(commitError)}</p> : null}
          </div>
        )}
      </div>

      {anyHolds && can("IMPORT_REVIEW:VIEW") && (
        <HeldRows key={tableKey} list={list} canDecide={decide} onDecide={setPending} />
      )}
      {anyHolds && !can("IMPORT_REVIEW:VIEW") && (
        <p className="small muted card-pad" style={{ margin: 0 }}>Seeing the held addresses needs the Import review permission.</p>
      )}

      {pending && (
        <DecisionDialog list={list} pending={pending} onClose={() => setPending(null)}
          onDone={(rows, l) => {
            onChanged(l)
            setTableKey((k) => k + 1)
            toast(`${count(rows)} row${rows === 1 ? "" : "s"} ${pending.action === "release" ? "released" : "dropped"}`)
          }} />
      )}
    </div>
  )
}

function HeldRows({ list, canDecide, onDecide }: { list: ListItem; canDecide: boolean; onDecide: (p: Pending) => void }) {
  const t = useTableQuery<HeldRow>({ path: `/api/v1/lists/${list.publicId}/held`, size: 25, filters: { reason: "", status: "HELD" } })
  const columns: Column<HeldRow>[] = [
    { key: "seq", header: "Row", className: "num muted", render: (r) => count(r.seq) },
    { key: "email", header: "Email", className: "mono", render: (r) => <span style={{ wordBreak: "break-all" }}>{r.email}</span> },
    { key: "reason", header: "Why held", render: (r) => <span title={HOLD_REASONS[r.reason].hint}>{HOLD_REASONS[r.reason].label}</span> },
    {
      key: "status", header: "Decision",
      render: (r) => <>
        <span className={`pill ${HOLD_STATUS[r.status].tone}`}>{HOLD_STATUS[r.status].label}</span>
        {r.decidedAt && <div className="small muted">{when(r.decidedAt)}{r.decidedBy ? ` · ${r.decidedBy}` : ""}</div>}
      </>,
    },
    { key: "note", header: "Note", className: "small", render: (r) => r.note ?? <span className="muted">—</span> },
  ]
  return (
    <div style={{ padding: "0 1rem 1rem" }}>
      <h3 style={{ margin: "0.25rem 0 0.625rem" }}>Held rows</h3>
      <DataTable
        table={t}
        label="Held rows"
        columns={columns}
        rowKey={(r) => String(r.seq)}
        rowLabel={(r) => r.email}
        search={{ placeholder: "Search by email", label: "Search held rows" }}
        filters={<>
          <SelectField className={`filter ${t.filters.reason ? "on" : ""}`} aria-label="Why held" value={t.filters.reason ?? ""} onChange={(e) => t.setFilter("reason", e.target.value)}>
            <option value="">Why: All</option>
            {(Object.keys(HOLD_REASONS) as HoldReason[]).map((r) => <option key={r} value={r}>{HOLD_REASONS[r].label}</option>)}
          </SelectField>
          <SelectField className={`filter ${t.filters.status ? "on" : ""}`} aria-label="Decision" value={t.filters.status ?? ""} onChange={(e) => t.setFilter("status", e.target.value)}>
            <option value="">Decision: All</option>
            <option value="HELD">Held</option>
            <option value="RELEASED">Released</option>
            <option value="DROPPED">Dropped</option>
          </SelectField>
        </>}
        selectable={canDecide ? (r) => r.status === "HELD" : undefined}
        bulkActions={canDecide ? (chosen) => <>
          <button className="btn sm" onClick={() => onDecide({ action: "release", rows: chosen })}><Undo2 />Release</button>
          <button className="btn sm" onClick={() => onDecide({ action: "drop", rows: chosen })}><Ban />Drop</button>
        </> : undefined}
        sizes={[25, 50, 100]}
        errorTitle="Couldn't load the held rows"
        empty={(d) => d.totalItems > 0 ? null : <EmptyState icon={<SearchX />} title="No held row here" text="Try another filter." />}
      />
    </div>
  )
}

function DecisionDialog({ list, pending, onClose, onDone }: {
  list: ListItem; pending: Pending; onClose: () => void; onDone: (rows: number, l: ListItem) => void
}) {
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const release = pending.action === "release"
  const what = pending.rows ? `${count(pending.rows.length)} chosen row${pending.rows.length === 1 ? "" : "s"}`
    : `every held row: ${HOLD_REASONS[pending.reason!].label.toLowerCase()}`
  const blocked = pending.reason === "BLOCKED" || pending.rows?.some((r) => r.reason === "BLOCKED")
  return (
    <ModalForm open onClose={onClose} icon={release ? <Undo2 /> : <Ban />} tone={release ? undefined : "red"}
      title={release ? "Release held rows" : "Drop held rows"} submitLabel={release ? "Release" : "Drop"} canSubmit={!!note.trim()}
      text={<>
        {release ? "Import " : "Never import "}{what}.{" "}
        {release && (list.status === "READY" ? "They are added to the list now, after its last row." : "They are imported when you commit.")}
        {release && blocked && " A blocked address stays on Do Not Email: it is imported but never emailed."}
      </>}
      onSubmit={async () => {
        try {
          const res = await api<{ rows: number; list: ListItem }>(`/api/v1/lists/${list.publicId}/held/${pending.action}`, {
            method: "POST",
            body: { note: note.trim(), ...(pending.rows ? { seqs: pending.rows.map((r) => r.seq) } : { reason: pending.reason }) },
          })
          onDone(res.rows, res.list)
        } catch (e) {
          setError(describe(e))
          return false
        }
      }}>
      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="hold-note">Why (kept with the decision)</label>
        <textarea id="hold-note" className="input" rows={3} maxLength={500} value={note} autoFocus
          placeholder={release ? "e.g. Signed paper form on file" : "e.g. Not our customer"} onChange={(e) => { setNote(e.target.value); setError(null) }} />
        {error && <FieldError text={error} />}
      </div>
    </ModalForm>
  )
}
