"use client"

import { History, Pencil } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { SheetForm } from "@/components/md/dialogs"
import { useSession } from "@/components/md/session"
import { ErrorState } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { FieldError } from "@/components/md/ui"
import { api } from "@/lib/api"
import { when } from "@/lib/format"
import { count } from "@/lib/table"
import { capProblem, type RecheckSettings } from "@/lib/validation"

/**
 * Settings of the nightly re-check: stale addresses (validated more than
 * 6 months ago) that are in a ready list are checked again every night with
 * our own SMTP checker, on every ready server, with the pacing above. Off by
 * default; at most the daily cap per day over every business. Changing it
 * needs the Settings edit permission.
 */
export function RecheckCard() {
  const { can } = useSession()
  const toast = useToast()
  const [view, setView] = useState<RecheckSettings | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [editing, setEditing] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [cap, setCap] = useState("")

  const load = useCallback(() => {
    api<RecheckSettings>("/api/v1/validation/recheck").then((v) => { setError(null); setView(v) }, setError)
  }, [])
  useEffect(() => { load() }, [load])

  function edit() {
    if (!view) return
    setEnabled(view.enabled)
    setCap(String(view.dailyCap))
    setEditing(true)
  }

  async function save() {
    const v = await api<RecheckSettings>("/api/v1/validation/recheck", { method: "PUT", body: { enabled, dailyCap: Number(cap.trim()) } })
    setView(v)
    toast(v.enabled ? `Nightly re-check on, up to ${count(v.dailyCap)} addresses a day` : "Nightly re-check off")
  }

  const problem = capProblem(cap)
  return (
    <div className="card">
      <div className="card-head"><History size={18} /><h2>Nightly re-check</h2>
        {view && <span className={`pill ${view.enabled ? "green" : "grey"}`}>{view.enabled ? "On" : "Off"}</span>}
        <span className="right">{can("SETTINGS:EDIT") && view && <button className="btn" onClick={edit} aria-label="Edit the nightly re-check"><Pencil />Edit</button>}</span>
      </div>
      {error ? <ErrorState title="Couldn't load the nightly re-check" error={error} onRetry={load} style={{ margin: "1rem" }} /> : null}
      {view && (
        <div className="card-pad">
          <p className="muted" style={{ marginTop: 0 }}>
            A validation result is good for {view.freshMonths} months. Every night, addresses checked longer ago that are in a ready list are checked again
            with our own SMTP checker (no outside service), on every ready server, with the pacing below. Hard bounces it finds go on Do Not Email.
          </p>
          <dl className="kv" style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "0.375rem 1rem", margin: 0 }}>
            <dt className="muted">Daily cap</dt><dd style={{ margin: 0 }}>{count(view.dailyCap)} addresses a day, over every business</dd>
            <dt className="muted">Queued today</dt><dd style={{ margin: 0 }}>{count(view.queuedToday)}</dd>
            <dt className="muted">Stale in ready lists</dt><dd style={{ margin: 0 }}>{count(view.staleInLists)}</dd>
            <dt className="muted">Last run</dt>
            <dd style={{ margin: 0 }}>{view.lastRunAt ? <>{when(view.lastRunAt)} · {count(view.lastQueued ?? 0)} queued{view.lastMessage && <span className="muted"> · {view.lastMessage}</span>}</> : <span className="muted">Never</span>}</dd>
            {view.updatedBy && <><dt className="muted">Changed</dt><dd style={{ margin: 0 }}>{view.updatedAt ? when(view.updatedAt) : ""} by {view.updatedBy}</dd></>}
          </dl>
        </div>
      )}
      <SheetForm open={editing} onClose={() => setEditing(false)} onSubmit={save} title="Nightly re-check"
        text="Runs at 01:30 UTC. Stale addresses are checked oldest first, up to the cap; addresses already blocked for every brand are skipped."
        submitLabel="Save" canSubmit={!problem}>
        <label style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Re-check stale addresses every night
        </label>
        <div className="field">
          <label className="label" htmlFor="recheck-cap">Daily cap (addresses)</label>
          <input id="recheck-cap" className="input" inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value)} aria-invalid={!!problem} />
          {problem && <FieldError text={problem} />}
        </div>
      </SheetForm>
    </div>
  )
}
