"use client"

import { ArrowLeft, Ban, Check, ChevronRight, CircleAlert, FileText, Lock, SearchX, Undo2, Upload } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"

import { useCrumbs } from "@/components/md/crumbs"
import { type Column, DataTable } from "@/components/md/data-table"
import { ConfirmDialog, ModalForm } from "@/components/md/dialogs"
import { Counter, LiveStatus, ProgressRing } from "@/components/md/progress"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { EmptyState, ErrorState, Forbidden, LoadingState } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { Banner, FieldError } from "@/components/md/ui"
import { usePoll } from "@/components/md/use-poll"
import { useTableQuery } from "@/components/md/use-table-query"
import { api, describe } from "@/lib/api"
import type { BrandOption } from "@/lib/contacts"
import { when } from "@/lib/format"
import {
  assign, type Existing, fieldOf, FIELDS, heldOf, type HoldReason, type ImportField, type ImportHeldRow, type ImportItem,
  type ImportPreview, mappingProblem, stepCrumb, stepOf, stillHeld,
} from "@/lib/imports"
import { bytes, isBusy } from "@/lib/lists"
import { count } from "@/lib/table"
import { UploadStage } from "../../../lists/import-flow"
import { chosenFiles, ImportHead, ImportSteps } from "../parts"

const BASE = "/api/v1/contacts/imports"

/** One import, whatever step it is at: upload, map columns, checking, review, importing, done (or failed). */
export function ImportView({ id }: { id: string }) {
  const { can } = useSession()
  const poll = usePoll<ImportItem>((signal) => api<ImportItem>(`${BASE}/${id}`, { signal }),
    { interval: 1500, isDone: (i) => !isBusy(i.status) })
  const item = poll.data
  const refresh = poll.refresh
  useCrumbs([item ? stepCrumb(item) : null])
  useEffect(() => { document.title = `Import contacts${item ? ` · ${item.fileName}` : ""} · MasterDB` }, [item])

  if (!can("CONTACTS:IMPORT")) return <Forbidden module="Contacts import" />
  if (!item) {
    return <div className="page">{poll.error ? <ErrorState title="Couldn't load the import" error={poll.error} onRetry={refresh} /> : <LoadingState />}</div>
  }
  const { step, done } = stepOf(item)
  const live = <LiveStatus status={poll.status} updatedAt={poll.updatedAt} failures={poll.failures} />
  const meta = item.status === "REVIEW" || item.status === "READY"
    ? <>{item.fileName}{item.mapping?.defaultBrand ? ` · ${item.mapping.defaultBrand.name}` : ""}</>
    : "Contacts are added only here. Lists are for bounce checks and never add contacts."

  return (
    <div className="page">
      <ImportHead meta={meta} />
      <ImportSteps step={step} done={done} />
      {item.status === "UPLOADING" && (
        <UploadStage base={BASE} upload={{ id: item.publicId, name: item.fileName, size: item.upload.size, received: item.upload.received }}
          file={chosenFiles.get(item.publicId) ?? null} onDone={refresh} />
      )}
      {item.status === "DOWNLOADING" && (
        <div className="card card-pad" style={{ display: "flex", gap: "1.5rem", alignItems: "center", flexWrap: "wrap" }}>
          <ProgressRing done={item.upload.size ? item.upload.received : null} total={item.upload.size ?? null} label="Downloaded" />
          <div>
            <h2 style={{ margin: "0 0 0.375rem" }}>Downloading from Google Drive</h2>
            <p className="muted" style={{ margin: 0 }}>The server has {bytes(item.upload.received)}{item.upload.size ? ` of ${bytes(item.upload.size)}` : " so far"}. You can leave this page.</p>
            <p className="small" style={{ marginTop: "0.5rem" }}>{live}</p>
          </div>
        </div>
      )}
      {item.status === "MAPPING" && <MapStage item={item} onStarted={refresh} />}
      {(item.status === "QUEUED" || item.status === "IMPORTING") && <Working item={item} live={live} />}
      {item.status === "REVIEW" && <ReviewStage item={item} onChanged={refresh} />}
      {item.status === "READY" && <DoneStage item={item} onChanged={refresh} />}
      {item.status === "FAILED" && (
        <Banner tone="red" icon={<CircleAlert />} title="This file couldn't be imported">
          <p>{item.message ?? "Something went wrong."}</p>
          <p style={{ marginTop: "0.5rem" }}><Link href="/contacts/import">Import another file</Link></p>
        </Banner>
      )}
    </div>
  )
}

// ---- step 2: map the columns ---------------------------------------------------------------

function MapStage({ item, onStarted }: { item: ImportItem; onStarted: () => void }) {
  const router = useRouter()
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [map, setMap] = useState<Partial<Record<ImportField, number>>>({})
  const [header, setHeader] = useState(true)
  const [brands, setBrands] = useState<BrandOption[]>([])
  const [brand, setBrand] = useState(item.mapping?.defaultBrand?.publicId ?? "")
  const [source, setSource] = useState(item.mapping?.defaultSource ?? "")
  const [proof, setProof] = useState(item.mapping?.defaultProof ?? "")
  const [existing, setExisting] = useState<Existing>(item.mapping?.existing ?? "FILL_EMPTY")
  const [busy, setBusy] = useState(false)
  const [startError, setStartError] = useState<unknown>(null)
  const [cancel, setCancel] = useState(false)

  const load = useCallback(() => {
    api<ImportPreview>(`${BASE}/${item.publicId}/preview`).then((p) => {
      setPreview(p)
      setHeader(item.mapping?.hasHeader ?? p.hasHeader)
      setMap(item.mapping?.fields ?? p.guess)
    }, setError)
  }, [item.publicId, item.mapping])
  useEffect(load, [load])
  useEffect(() => {
    api<BrandOption[]>("/api/v1/brands/options").then((all) => {
      const active = all.filter((b) => !b.archived)
      setBrands(active)
      if (active.length === 1) setBrand((b) => b || active[0].publicId)
    }, () => setBrands([]))
  }, [])

  if (error) return <ErrorState title="Couldn't read the start of the file" error={error} onRetry={() => { setError(null); load() }} />
  if (!preview) return <LoadingState />

  const width = Math.max(preview.columns.length, ...preview.rows.map((r) => r.length), 1)
  const names = Array.from({ length: width }, (_, i) => header ? (preview.rows[0]?.[i]?.trim() || `Column ${i + 1}`) : `Column ${i + 1}`)
  const first = (header ? preview.rows[1] : preview.rows[0]) ?? []
  const used = Object.keys(map).length
  const problem = mappingProblem(map, brand)

  async function check() {
    if (problem || busy) return
    setBusy(true)
    setStartError(null)
    try {
      await api(`${BASE}/${item.publicId}/map`, {
        body: { hasHeader: header, columns: map, defaultBrandId: brand || undefined, defaultSource: source, defaultProof: proof, existing },
      })
      onStarted()
    } catch (e) {
      setStartError(e)
      setBusy(false)
    }
  }

  return (
    <>
      <div className="card file-card">
        <FileText />
        <div className="grow">
          <b>{item.fileName}</b>
          <span>{bytes(item.upload.size)} · {count(width)} column{width === 1 ? "" : "s"}{item.createdBy ? ` · uploaded by ${item.createdBy}` : ""}</span>
        </div>
        <button className="btn sm" onClick={() => setCancel(true)}>Choose another file</button>
      </div>

      <div className="map-grid">
        <div className="card">
          <div className="card-head"><h2>Match the file&apos;s columns</h2>
            <span className="right small muted">{count(used)} of {count(width)} columns used</span></div>
          <div className="tbl-scroll">
            <table className="t map-table" aria-label="Columns of the file">
              <thead><tr><th>Column in the file</th><th>First row</th><th>Import as</th></tr></thead>
              <tbody>
                {names.map((n, c) => {
                  const f = fieldOf(map, c)
                  return (
                    <tr key={c} className={f ? "" : "off"}>
                      <td style={{ fontWeight: 600 }}>{n}</td>
                      <td className="mono small" style={{ wordBreak: "break-all" }}>{first[c] ?? ""}</td>
                      <td>
                        <SelectField className="input" aria-label={`Import ${n} as`} value={f} disabled={busy}
                          onChange={(e) => setMap((m) => assign(m, c, e.target.value as ImportField | ""))}>
                          <option value="">Don&apos;t import</option>
                          {FIELDS.map((x) => <option key={x.key} value={x.key}>{x.label}{x.key === "EMAIL" ? " (required)" : ""}</option>)}
                        </SelectField>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <label className="small" style={{ display: "flex", gap: "0.5rem", alignItems: "center", padding: "0.75rem 1.25rem" }}>
            <input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} disabled={busy} />
            The first row is a header (not imported)
          </label>
        </div>

        <div className="map-side">
          <div className="card">
            <div className="card-head"><h2>When a cell is empty</h2></div>
            <div className="card-pad">
              <div className="field">
                <label className="label" htmlFor="im-brand">Brand</label>
                <SelectField id="im-brand" className="input" value={brand} onChange={(e) => setBrand(e.target.value)} disabled={busy}>
                  <option value="">{map.BRAND === undefined ? "Choose a brand" : "None (rows without a brand are dropped)"}</option>
                  {brands.map((b) => <option key={b.publicId} value={b.publicId}>{b.name}</option>)}
                </SelectField>
              </div>
              <div className="field">
                <label className="label" htmlFor="im-source">Source</label>
                <input id="im-source" className="input" maxLength={120} value={source} placeholder="e.g. Spring Expo 2026"
                  onChange={(e) => setSource(e.target.value)} disabled={busy} />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="im-proof">Consent proof</label>
                <input id="im-proof" className="input" maxLength={500} value={proof} placeholder="e.g. Expo sign-up form, booth 14"
                  onChange={(e) => setProof(e.target.value)} disabled={busy} />
                <span className="help" style={{ display: "block", marginTop: "0.375rem" }}>Saved with each consent this file gives.</span>
              </div>
            </div>
          </div>
          <div className="card">
            <div className="card-head"><h2>Already a contact?</h2></div>
            <div className="card-pad choice-cards" role="radiogroup" aria-label="Already a contact?">
              {([["FILL_EMPTY", "Fill in empty fields only", "Nothing already saved is overwritten."],
                ["OVERWRITE", "Overwrite with the file's values", "Every change is kept in the contact's history."]] as const).map(([v, t, d]) => (
                <label key={v} className={`choice ${existing === v ? "on" : ""}`}>
                  <input type="radio" name="existing" value={v} checked={existing === v} onChange={() => setExisting(v)} disabled={busy} />
                  <span><b>{t}</b><span className="small muted">{d}</span></span>
                </label>
              ))}
            </div>
          </div>
          <div className="map-actions">
            {problem && <p className="small muted" style={{ margin: 0, flex: "1 1 100%" }}>{problem}</p>}
            <button className="btn" onClick={() => setCancel(true)} disabled={busy}>Back</button>
            <button className="btn primary" onClick={check} disabled={busy || !!problem}>
              {busy ? "Starting…" : "Check the rows"}<ChevronRight />
            </button>
          </div>
          {startError ? <p className="small text-danger" role="alert" style={{ margin: 0 }}>{describe(startError)}</p> : null}
        </div>
      </div>

      <ConfirmDialog open={cancel} onClose={() => setCancel(false)} title="Choose another file?" tone="red" confirmLabel="Choose another file"
        text={<>This upload ({item.fileName}) is cancelled and nothing is imported.</>}
        onConfirm={async () => {
          await api(`${BASE}/${item.publicId}`, { method: "DELETE" })
          router.push("/contacts/import")
        }} />
    </>
  )
}

// ---- checking / importing ------------------------------------------------------------------------

function Working({ item, live }: { item: ImportItem; live: React.ReactNode }) {
  const p = item.progress
  const writing = !!item.review?.reviewedAt
  const reading = p?.phase === "READING"
  const saving = p?.phase === "SAVING"
  return (
    <div className="card card-pad" style={{ display: "flex", gap: "1.5rem", alignItems: "center", flexWrap: "wrap" }}>
      <ProgressRing done={p && (reading || saving) ? p.done : null} total={p && (reading || saving) ? p.total : null}
        label={reading ? "File read" : saving ? "Contacts saved" : "Checking"} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <h2 style={{ margin: "0 0 0.375rem" }}>
          {item.status === "QUEUED" ? "Waiting for its turn" : reading ? "Reading the file" : saving ? "Importing the contacts" : "Checking every row"}
        </h2>
        <p className="muted" style={{ margin: 0 }}>
          {item.status === "QUEUED" && "Another file is being read; this one starts right after it. "}
          {reading && p && `${bytes(p.done)} of ${bytes(p.total)} read. `}
          {!reading && !saving && item.status === "IMPORTING" && "Brands, Do Not Email, erased addresses and consent are checked before anything is saved. "}
          {saving && p && `${count(p.done)} of ${count(p.total)} rows written. `}
          {writing ? "The file is checked once more first. " : ""}It runs on the server: you can leave this page.
        </p>
        <p className="small" style={{ marginTop: "0.5rem" }}>{live}</p>
      </div>
    </div>
  )
}

// ---- step 3: review ---------------------------------------------------------------------------

type Pending = { action: "release" | "drop"; reason?: HoldReason; rows?: ImportHeldRow[] }

function Counters({ item }: { item: ImportItem }) {
  const r = item.review!
  const blocked = item.review!.holds.find((h) => h.reason === "BLOCKED")
  const noConsent = item.review!.holds.find((h) => h.reason === "NO_CONSENT")
  return (
    <div className="card review-counters">
      <Counter label={item.status === "READY" ? "Imported" : "Ready to import"} value={item.status === "READY" ? (item.result?.created ?? 0) + (item.result?.updated ?? 0) : r.ready}
        hint={item.status === "READY" && item.result ? `${count(item.result.created)} new · ${count(item.result.updated)} updated · ${count(item.result.consents)} consents`
          : `${count(r.readyNew)} new · ${count(r.readyUpdates)} updates`} />
      <Counter label="Held for review" value={stillHeld(r)} tone={stillHeld(r) ? "amber" : undefined}
        hint={`${count(blocked?.held ?? 0)} Do Not Email · ${count(noConsent?.held ?? 0)} no consent`} />
      <Counter label="Dropped" value={r.dropped + r.erased + (noConsent?.dropped ?? 0) + (blocked?.dropped ?? 0)}
        hint={[r.invalid || r.duplicates ? "bad email or twice in the file" : null, r.unknownBrand ? `${count(r.unknownBrand)} no or unknown brand` : null,
          r.erased ? `${count(r.erased)} erased` : null].filter(Boolean).join(" · ") || "none"} />
      <Counter label="Total rows" value={r.totalLines} hint={item.status === "READY" ? "in the file" : "nothing saved yet"} />
    </div>
  )
}

function ReviewStage({ item, onChanged }: { item: ImportItem; onChanged: () => void }) {
  const router = useRouter()
  const toast = useToast()
  const [committing, setCommitting] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const r = item.review!

  async function commit() {
    setCommitting(true)
    setError(null)
    try {
      await api(`${BASE}/${item.publicId}/commit`, { method: "POST" })
      toast("Importing the contacts")
      onChanged()
    } catch (e) {
      setError(e)
      setCommitting(false)
    }
  }

  async function back() {
    try {
      await api(`${BASE}/${item.publicId}/remap`, { method: "POST" })
      onChanged()
    } catch (e) {
      setError(e)
    }
  }

  return (
    <>
      <Counters item={item} />
      <HeldRows item={item} onChanged={onChanged} />
      <div className="review-foot">
        <p className="small muted" style={{ margin: 0 }}>Held rows wait here until you decide. Do Not Email rows are never imported.</p>
        <span className="tb-spacer" />
        <button className="btn" onClick={back} disabled={committing}><ArrowLeft />Back to matching</button>
        <button className="btn primary" onClick={commit} disabled={committing || r.ready === 0}>
          <Upload className={committing ? "spin" : undefined} />{committing ? "Starting…" : `Import ${count(r.ready)} contact${r.ready === 1 ? "" : "s"}`}
        </button>
      </div>
      {error ? <p className="small text-danger" role="alert">{describe(error)}</p> : null}
      {r.ready === 0 && stillHeld(r) === 0 && (
        <p className="small muted">Nothing to import in this file. <button className="btn ghost sm" onClick={() => router.push("/contacts/import")}>Import another file</button></p>
      )}
    </>
  )
}

function HeldRows({ item, onChanged }: { item: ImportItem; onChanged: () => void }) {
  const toast = useToast()
  const [pending, setPending] = useState<Pending | null>(null)
  const [key, setKey] = useState(0)
  const r = item.review!
  const done = item.status === "READY"
  const t = useTableQuery<ImportHeldRow>({ path: `${BASE}/${item.publicId}/held`, size: 25, filters: { reason: "", status: "HELD" } })
  const reload = t.refresh
  useEffect(() => { reload() }, [key, reload])
  const all = stillHeld(r)
  const noConsent = heldOf(r, "NO_CONSENT")
  const blocked = heldOf(r, "BLOCKED")
  if (!done && all === 0 && r.holds.every((h) => h.released + h.dropped === 0)) return null
  if (done && all === 0) return null

  const columns: Column<ImportHeldRow>[] = [
    {
      key: "row", header: "Row",
      render: (h) => <span style={{ display: "block", minWidth: 0 }}>
        <span style={{ display: "block", fontWeight: 500 }}>{[h.firstName, h.lastName].filter(Boolean).join(" ") || "—"}</span>
        <span className="small muted mono" style={{ wordBreak: "break-all" }}>{h.email}</span>
      </span>,
    },
    { key: "why", header: "Held because", render: (h) => <span className={`pill ${h.reason === "BLOCKED" ? "red" : "amber"}`}>{h.reason === "BLOCKED" ? "Do Not Email" : "No consent"}</span> },
    { key: "detail", header: "Detail", render: (h) => h.detail },
    {
      key: "action", header: "Action", className: "right",
      render: (h) => h.status !== "HELD" ? <span className="small muted">{h.status === "RELEASED" ? "Imported anyway" : "Dropped"}{h.note ? ` · ${h.note}` : ""}</span>
        : h.locked ? <span className="small muted lock-note"><Lock />Never imported</span>
          : <span className="row-actions">
            <button className="btn sm" onClick={() => setPending({ action: "release", rows: [h] })}>Import anyway</button>
            <button className="btn sm" onClick={() => setPending({ action: "drop", rows: [h] })}>Drop</button>
          </span>,
    },
  ]

  return (
    <div className="card held-card">
      <div className="card-head">
        <h2>{done ? "Still held" : "Held rows"}</h2>
        <div className="seg" role="tablist" aria-label="Held because">
          {([["", `All ${count(all)}`], ["BLOCKED", `Do Not Email ${count(blocked)}`], ["NO_CONSENT", `No consent ${count(noConsent)}`]] as const).map(([v, l]) => (
            <button key={v} role="tab" aria-selected={(t.filters.reason ?? "") === v} className={(t.filters.reason ?? "") === v ? "on" : ""}
              onClick={() => t.setFilter("reason", v)}>{l}</button>
          ))}
        </div>
        <span className="tb-spacer" />
        {noConsent > 0 && (
          <button className="btn sm" onClick={() => setPending({ action: "release", reason: "NO_CONSENT" })}>
            Import all {count(noConsent)} without consent
          </button>
        )}
      </div>
      <DataTable table={t} label="Held rows" columns={columns} rowKey={(h) => String(h.seq)} rowLabel={(h) => h.email}
        selectable={(h) => h.status === "HELD" && !h.locked}
        bulkActions={(chosen) => <>
          <button className="btn sm" onClick={() => setPending({ action: "release", rows: chosen })}><Undo2 />Import anyway</button>
          <button className="btn sm" onClick={() => setPending({ action: "drop", rows: chosen })}><Ban />Drop</button>
        </>}
        sizes={[25, 50, 100]} errorTitle="Couldn't load the held rows"
        empty={(d) => d.totalItems > 0 ? null : <EmptyState icon={<SearchX />} title="No held row here" text="Try another filter." />} />
      {pending && (
        <DecisionDialog item={item} pending={pending} onClose={() => setPending(null)}
          onDone={(rows) => {
            setKey((k) => k + 1)
            t.setSelected(new Set())
            onChanged()
            toast(`${count(rows)} row${rows === 1 ? "" : "s"} ${pending.action === "release" ? "to import without consent" : "dropped"}`)
          }} />
      )}
    </div>
  )
}

function DecisionDialog({ item, pending, onClose, onDone }: { item: ImportItem; pending: Pending; onClose: () => void; onDone: (rows: number) => void }) {
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const release = pending.action === "release"
  const what = pending.rows ? `${count(pending.rows.length)} row${pending.rows.length === 1 ? "" : "s"}`
    : `all ${count(heldOf(item.review, pending.reason!))} rows without consent`
  return (
    <ModalForm open onClose={onClose} icon={release ? <Check /> : <Ban />} tone={release ? undefined : "red"}
      title={release ? "Import without consent" : "Drop rows"} submitLabel={release ? "Import anyway" : "Drop"} canSubmit={!!note.trim()}
      text={release
        ? <>Import {what} without consent{item.status === "READY" ? " now" : " with the others"}. They won&apos;t pass audiences for a brand that requires consent until an opt-in is recorded.</>
        : <>Never import {what}. The decision and your reason are kept.</>}
      onSubmit={async () => {
        try {
          const res = await api<{ rows: number }>(`${BASE}/${item.publicId}/held/${pending.action}`, {
            method: "POST",
            body: { note: note.trim(), ...(pending.rows ? { seqs: pending.rows.map((r) => r.seq) } : { reason: pending.reason }) },
          })
          onDone(res.rows)
        } catch (e) {
          setError(describe(e))
          return false
        }
      }}>
      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="hold-note">Reason (kept with the decision)</label>
        <textarea id="hold-note" className="input" rows={3} maxLength={500} value={note} autoFocus
          placeholder={release ? "e.g. Signed paper form on file" : "e.g. Not our customer"} onChange={(e) => { setNote(e.target.value); setError(null) }} />
        {error && <FieldError text={error} />}
      </div>
    </ModalForm>
  )
}

// ---- step 4: done -------------------------------------------------------------------------------

function DoneStage({ item, onChanged }: { item: ImportItem; onChanged: () => void }) {
  return (
    <>
      <Banner tone="green" icon={<Check />} title="Imported">
        <p>{count(item.result?.created ?? 0)} new contact{item.result?.created === 1 ? "" : "s"}, {count(item.result?.updated ?? 0)} updated,
          {" "}{count(item.result?.consents ?? 0)} consent{item.result?.consents === 1 ? "" : "s"} recorded
          {item.result?.importedAt ? ` · ${when(item.result.importedAt)}` : ""}{item.review?.reviewedBy ? ` by ${item.review.reviewedBy}` : ""}.</p>
        <p style={{ marginTop: "0.5rem" }}><Link href="/contacts">Open Contacts</Link> · <Link href="/contacts/import">Import another file</Link></p>
      </Banner>
      {item.review && <Counters item={item} />}
      {item.review && <HeldRows item={item} onChanged={onChanged} />}
    </>
  )
}
