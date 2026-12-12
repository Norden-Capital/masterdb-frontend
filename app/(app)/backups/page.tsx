"use client"

import {
  ArchiveRestore, CalendarClock, CircleCheck, CloudUpload, DatabaseBackup, Ellipsis, FlaskConical, LoaderCircle, Pause,
  Play, Search, Settings2, Trash2, TriangleAlert,
} from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { ConfirmDialog, SheetForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { DataTable } from "@/components/md/data-table"
import { EmptyState, ErrorState, Forbidden, LoadingState } from "@/components/md/states"
import { useLocalTable } from "@/components/md/use-local-table"
import { useToast } from "@/components/md/toast"
import { FieldError, Modal, OtpInput } from "@/components/md/ui"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { api, ApiError, describe } from "@/lib/api"
import {
  ACTION_LABEL, type BackupItem, type BackupsView, busy, KIND_LABEL, REQUEST_STATUS, scheduleLabel, validTime, WEEKDAYS,
} from "@/lib/backups"
import { when } from "@/lib/format"
import { bytes } from "@/lib/lists"

const matchFile = (b: BackupItem, _q: string, f: Record<string, string>) => !f.ok || (f.ok === "ok") === b.ok
const FILE_SORT: Record<string, (a: BackupItem, b: BackupItem) => number> = {
  createdAt: (a, b) => a.createdAt.localeCompare(b.createdAt),
  sizeBytes: (a, b) => (a.sizeBytes ?? 0) - (b.sizeBytes ?? 0),
}

/**
 * Backups (plan M10.3–M10.6), owner only: what the nightly backups did, the
 * list of backup files, and the actions. Every action is queued for the
 * server's backup helper, so it shows under "Recent actions" and the page
 * refreshes until it finishes.
 */
export default function BackupsPage() {
  const { can } = useSession()
  const toast = useToast()
  const [view, setView] = useState<BackupsView | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState<BackupItem | null>(null)
  const [testing, setTesting] = useState<BackupItem | null>(null)
  const [restoring, setRestoring] = useState<BackupItem | null>(null)

  const load = useCallback(() => {
    api<BackupsView>("/api/v1/backups").then((v) => { setError(null); setView(v) }, setError)
  }, [])
  useEffect(() => { document.title = "Backups · MasterDB" }, [])
  useEffect(() => { if (can("OWNER")) load() }, [can, load])
  const files = useLocalTable<BackupItem>({ rows: view?.items ?? null, onReload: load, match: matchFile, filters: { ok: "" }, sorters: FILE_SORT,
    sort: { field: "createdAt", dir: "desc" }, size: 10 })
  // Keep refreshing while an action waits or runs on the server.
  const running = view ? busy(view.requests) : false
  useEffect(() => {
    if (!running) return
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [running, load])

  if (!can("OWNER")) return <Forbidden module="backups" />

  async function act(path: string, done: string, method: "POST" | "DELETE" = "POST", body?: unknown) {
    await api(path, { method, body })
    toast(done)
    load()
  }

  const notBuilt = error instanceof ApiError && error.status === 404
  const s = view?.status

  return (
    <div className="page">
      <div className="page-head">
        <h1>Backups</h1>
        <span className="meta">Copies of the whole MasterDB database, made on the server.</span>
        {s && (
          <div className="actions">
            <button className="btn icon-only" title="Schedule and retention" aria-label="Schedule and retention" onClick={() => setEditing(true)}><Settings2 /></button>
            {s.paused
              ? <button className="btn" onClick={() => act("/api/v1/backups/resume", "Backups resume on schedule").catch((e) => toast(describe(e), "bad"))}><Play />Resume</button>
              : <button className="btn" onClick={() => act("/api/v1/backups/pause", "Scheduled backups paused").catch((e) => toast(describe(e), "bad"))}><Pause />Pause</button>}
            <button className="btn primary" disabled={running} onClick={() => act("/api/v1/backups/run", "Backup started").catch((e) => toast(describe(e), "bad"))}>
              {running ? <LoaderCircle className="spin" /> : <DatabaseBackup />}Back up now
            </button>
          </div>
        )}
      </div>

      {notBuilt ? (
        <div className="card"><EmptyState icon={<DatabaseBackup />} title="Backups aren't connected yet"
          text="The server already makes a backup every night. This page shows them once the server part of the page is ready." /></div>
      ) : error ? <ErrorState title="Couldn't load the backups" error={error} onRetry={load} /> : null}
      {!view && !error && <LoadingState />}

      {view && s && (
        <>
          <div className="kpis backup-kpis">
            <div className="kpi" role="group" aria-label="Last backup">
              <span className="kpi-l"><DatabaseBackup />Last backup</span>
              <span className="kpi-v">{s.lastRunAt ? when(s.lastRunAt) : "None yet"}</span>
              <span className="kpi-m">{s.lastOk === null ? "—" : s.lastOk
                ? <span className="pill green">OK · {bytes(s.lastSizeBytes)}</span>
                : <span className="pill red" title={s.lastError ?? undefined}>Failed</span>}</span>
            </div>
            <div className="kpi" role="group" aria-label="Next backup">
              <span className="kpi-l"><CalendarClock />Next backup</span>
              <span className="kpi-v">{s.paused ? "Paused" : s.nextRunAt ? when(s.nextRunAt) : "—"}</span>
              <span className="kpi-m">{scheduleLabel(s)}{s.retentionDays ? ` · kept ${s.retentionDays} days` : ""}</span>
            </div>
            <div className="kpi" role="group" aria-label="Restore test">
              <span className="kpi-l"><FlaskConical />Restore test</span>
              <span className="kpi-v">{s.lastRestoreTestAt ? when(s.lastRestoreTestAt) : "Not yet"}</span>
              <span className="kpi-m">{s.lastRestoreTestOk === null ? "Proves a backup can be read back" : s.lastRestoreTestOk
                ? <span className="pill green">Worked</span> : <span className="pill red">Failed</span>}</span>
            </div>
            <div className="kpi" role="group" aria-label="Off-site copy">
              <span className="kpi-l"><CloudUpload />Off-site copy</span>
              <span className="kpi-v">{s.offsite ? s.offsite.target : "Not set up"}</span>
              <span className="kpi-m">{!s.offsite ? "Backups stay on the server only" : s.offsite.lastCopyAt
                ? <>{when(s.offsite.lastCopyAt)} {s.offsite.ok === false && <span className="pill red">Failed</span>}</> : "No copy yet"}</span>
            </div>
          </div>

          {!s.lastOk && s.lastOk !== null && (
            <div className="banner red"><TriangleAlert /><div><b>The last backup failed</b>{s.lastError && <p>{s.lastError}</p>}</div></div>
          )}

          <div className="split-2-3 backup-split">
            <div className="card">
              <div className="card-head"><h2>Backup files</h2><span className="count">{view.items.length}</span></div>
              <DataTable table={files} label="Backup files" rowKey={(b) => String(b.id)} errorTitle="Couldn't load the backups"
                filters={<SelectField className={`filter ${files.filters.ok ? "on" : ""}`} aria-label="Status" value={files.filters.ok ?? ""} onChange={(e) => files.setFilter("ok", e.target.value)}>
                  <option value="">Status: All</option>
                  <option value="ok">Status: OK</option>
                  <option value="failed">Status: Failed</option>
                </SelectField>}
                columns={[
                  { key: "made", header: "Made", sortField: "createdAt", skel: "two", render: (b) => <span className="cell2"><b>{when(b.createdAt)}</b><span>{KIND_LABEL[b.kind]}{b.offsiteCopied ? " · copied off-site" : ""}</span></span> },
                  { key: "size", header: "Size", sortField: "sizeBytes", className: "num", render: (b) => bytes(b.sizeBytes) },
                  { key: "status", header: "Status", skel: "badge", render: (b) => b.ok ? <span className="pill green">OK</span> : <span className="pill red">Failed</span> },
                  { key: "actions", header: "", width: "3.5rem", render: (b) => (
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<button className="btn sm icon-only" aria-label={`Actions for the backup of ${when(b.createdAt)}`} />}>
                        <Ellipsis />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="md-menu">
                        <DropdownMenuItem disabled={!b.ok} onClick={() => setTesting(b)}><FlaskConical />Test restore</DropdownMenuItem>
                        <DropdownMenuItem disabled={!b.ok} variant="destructive" onClick={() => setRestoring(b)}><ArchiveRestore />Restore over live data</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onClick={() => setDeleting(b)}><Trash2 />Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) },
                ]}
                rowBusy={(b) => {
                  const r = view.requests.find((x) => x.backupId === b.id && (x.status === "QUEUED" || x.status === "RUNNING"))
                  return r ? { label: `${ACTION_LABEL[r.action]}…` } : null
                }}
                empty={(d) => {
                  if (d.totalItems > 0) return null
                  if (files.filtered) return <EmptyState icon={<Search />} title="No backups match" text="Try another status."
                    action={<button className="btn" onClick={files.clearFilters}>Clear filters</button>} />
                  return <EmptyState icon={<DatabaseBackup />} title="No backup yet" text="Press Back up now, or wait for the next scheduled one." />
                }} />
            </div>

            <div className="card">
              <div className="card-head"><h2>Recent actions</h2></div>
              {view.requests.length === 0 ? (
                <EmptyState icon={<CircleCheck />} title="No actions yet" text="Backups run by hand, restores and deletes show up here." />
              ) : (
                <div className="tbl-scroll">
                  <table className="t" aria-label="Recent actions">
                    <thead><tr><th>Action</th><th>By</th><th>Asked</th><th>Status</th></tr></thead>
                    <tbody>
                      {view.requests.map((r) => {
                        const st = REQUEST_STATUS[r.status]
                        return (
                          <tr key={r.id}>
                            <td>{ACTION_LABEL[r.action]}</td>
                            <td>{r.by}</td>
                            <td>{when(r.createdAt)}</td>
                            <td><span className={`pill ${st.tone}`} title={r.message ?? undefined}>{st.label}</span></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {s && <ScheduleSheet open={editing} onClose={() => setEditing(false)} status={s} onSaved={load} />}
      <ConfirmDialog open={!!testing} onClose={() => setTesting(null)} icon={<FlaskConical />}
        title="Test this backup?" confirmLabel="Start the test"
        text="The backup is restored into a separate test database and checked, then the test database is removed. Live data is not touched."
        onConfirm={() => testing ? act(`/api/v1/backups/${testing.id}/restore-test`, "Restore test started").then(() => setTesting(null)) : undefined} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} danger icon={<Trash2 />}
        title="Delete this backup?" confirmLabel="Delete backup"
        text={deleting ? `The backup of ${when(deleting.createdAt)} is removed from the server${deleting.offsiteCopied ? " and from the off-site copy" : ""}. This can't be undone.` : ""}
        onConfirm={() => deleting ? act(`/api/v1/backups/${deleting.id}`, "Backup deleted", "DELETE").then(() => setDeleting(null)) : undefined} />
      {restoring && <RestoreDialog backup={restoring} onClose={() => setRestoring(null)} onStarted={load} />}
    </div>
  )
}

/** Schedule (daily / weekly, time) and how many days backups are kept. */
function ScheduleSheet(props: { open: boolean; onClose: () => void; status: BackupsView["status"]; onSaved: () => void }) {
  const toast = useToast()
  // Before the first backup status the server knows no schedule: start from the server's defaults (daily, 03:15, 14 days).
  const [v, setV] = useState({
    schedule: props.status.schedule ?? "DAILY", time: props.status.time ?? "03:15",
    weekday: String(props.status.weekday ?? 7), retention: String(props.status.retentionDays ?? 14),
  })
  const retention = Number(v.retention)
  const okRetention = Number.isInteger(retention) && retention >= 1 && retention <= 365
  return (
    <SheetForm open={props.open} onClose={props.onClose} title="Schedule and retention" submitLabel="Save"
      text="Backups run on the server at this time (server time)." canSubmit={validTime(v.time) && okRetention}
      onSubmit={async () => {
        await api("/api/v1/backups/settings", {
          method: "PUT",
          body: { schedule: v.schedule, time: v.time.trim(), weekday: v.schedule === "WEEKLY" ? Number(v.weekday) : null, retentionDays: retention },
        })
        toast("Schedule saved")
        props.onSaved()
      }}>
      <div className="grid-2">
        <div className="field">
          <label className="label" htmlFor="bk-every">How often</label>
          <SelectField id="bk-every" className="input" value={v.schedule} onChange={(e) => setV({ ...v, schedule: e.target.value as "DAILY" | "WEEKLY" })}>
            <option value="DAILY">Every day</option>
            <option value="WEEKLY">Once a week</option>
          </SelectField>
        </div>
        {v.schedule === "WEEKLY" && (
          <div className="field">
            <label className="label" htmlFor="bk-day">Day</label>
            <SelectField id="bk-day" className="input" value={v.weekday} onChange={(e) => setV({ ...v, weekday: e.target.value })}>
              {WEEKDAYS.map((d, i) => <option key={d} value={String(i + 1)}>{d}</option>)}
            </SelectField>
          </div>
        )}
        <div className="field">
          <label className="label" htmlFor="bk-time">Time</label>
          <input id="bk-time" className={`input mono ${validTime(v.time) ? "" : "invalid"}`} value={v.time} placeholder="03:15"
            onChange={(e) => setV({ ...v, time: e.target.value })} inputMode="numeric" />
          {!validTime(v.time) && <FieldError text="Use HH:MM, for example 03:15." />}
        </div>
        <div className="field">
          <label className="label" htmlFor="bk-keep">Keep backups for (days)</label>
          <input id="bk-keep" className={`input ${okRetention ? "" : "invalid"}`} value={v.retention} placeholder="14" inputMode="numeric"
            onChange={(e) => setV({ ...v, retention: e.target.value })} />
          {!okRetention && <FieldError text="A whole number from 1 to 365." />}
        </div>
      </div>
    </SheetForm>
  )
}

/**
 * Restore over the live database: owner only, the backup's file name typed
 * out and a fresh two-factor code. The server makes a safety copy first.
 */
function RestoreDialog(props: { backup: BackupItem; onClose: () => void; onStarted: () => void }) {
  const toast = useToast()
  const [typed, setTyped] = useState("")
  const [code, setCode] = useState("")
  const [busyNow, setBusyNow] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const ready = typed === props.backup.fileName && code.length === 6

  async function restore() {
    setBusyNow(true)
    setError(null)
    try {
      await api(`/api/v1/backups/${props.backup.id}/restore`, { body: { confirm: typed, code } })
      toast("Restore started. A safety copy is made first.")
      props.onStarted()
      props.onClose()
    } catch (e) {
      setError(e)
      setCode("")
    } finally {
      setBusyNow(false)
    }
  }

  return (
    <Modal open onClose={props.onClose} tone="red" icon={<ArchiveRestore />} title="Restore over live data?" locked={busyNow}
      text={`Everything in MasterDB goes back to ${when(props.backup.createdAt)}. Changes made since then are lost. A safety copy of today's data is made first.`}
      footer={<>
        <button className="btn" onClick={props.onClose} disabled={busyNow}>Cancel</button>
        <button className="btn danger" onClick={restore} disabled={!ready || busyNow}>
          {busyNow ? <><LoaderCircle className="spin" />Starting…</> : "Restore"}
        </button>
      </>}>
      {error ? <p className="err" role="alert" style={{ marginBottom: "0.75rem" }}>{describe(error)}</p> : null}
      <div className="field">
        <label className="label" htmlFor="rs-name">Type <span className="mono">{props.backup.fileName}</span> to confirm</label>
        <input id="rs-name" className="input mono" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={props.backup.fileName}
          autoComplete="off" spellCheck={false} />
      </div>
      <div className="field" style={{ marginBottom: 0 }}>
        <span className="label">Code from your authenticator app</span>
        <OtpInput value={code} onChange={setCode} disabled={busyNow} />
      </div>
    </Modal>
  )
}
