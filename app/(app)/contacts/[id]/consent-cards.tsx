"use client"

import { Ban, BadgeCheck, Plus, Undo2 } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { ModalForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { ErrorState, LoadingState } from "@/components/md/states"
import { FieldError } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import type { ContactDetail } from "@/lib/contacts"
import {
  type ActiveBlock, blockText, canRemove, CONSENT_TYPE_LABELS, type ContactConsent, proofText, STATUS_META, type Wording,
  wordingLabel,
} from "@/lib/donotemail"
import { date, when } from "@/lib/format"
import { AddBlockSheet, RemoveBlockDialog } from "../do-not-email/block-forms"

/** Consent per brand of this business (status, latest proof) and every opt-in here; record a new one. */
export function ConsentCard({ contact, onChanged }: { contact: ContactDetail; onChanged: () => void }) {
  const { can } = useSession()
  const [data, setData] = useState<ContactConsent | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [recording, setRecording] = useState(false)
  const [showAll, setShowAll] = useState(false)

  const load = useCallback(() => {
    api<ContactConsent>(`/api/v1/contacts/${contact.publicId}/consent`).then((d) => { setData(d); setError(null) }, setError)
  }, [contact.publicId])
  useEffect(() => { load() }, [load])

  return (
    <div className="card">
      <div className="card-head">
        <h2>Consent</h2>
        <span className="right small muted">In this business</span>
        {can("CONSENT:CREATE") && <button className="btn sm" style={{ marginLeft: "0.75rem" }} onClick={() => setRecording(true)}><Plus />Record opt-in</button>}
      </div>
      <div className="card-pad">
        {error ? <ErrorState title="Couldn't load the consent" error={error} onRetry={load} /> : null}
        {!data && !error && <LoadingState lines={2} />}
        {data && (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.625rem" }} aria-label="Consent per brand">
            {data.brands.map((b) => {
              const meta = STATUS_META[b.status]
              return (
                <li key={b.brand.publicId}>
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                    <b>{b.brand.name}</b>
                    <span className={`pill ${meta.tone}`}>{meta.label}</span>
                    {b.blocked && <span className="pill red">Blocked</span>}
                    {b.status === "VALID" && !b.blocked && <span className="small muted">Can be emailed</span>}
                  </div>
                  {b.latest && (
                    <div className="small muted">
                      {CONSENT_TYPE_LABELS[b.latest.consentType]} · {wordingLabel({ version: b.latest.wordingVersion, title: b.latest.wordingTitle })}
                      {" · "}{date(b.latest.optedInAt)} · {proofText(b.latest)}
                      {b.latest.expiresAt ? ` · ${b.status === "EXPIRED" ? "ended" : "ends"} ${date(b.latest.expiresAt)}` : ""}
                      {b.withdrawnAt ? ` · unsubscribed ${date(b.withdrawnAt)}` : ""}
                    </div>
                  )}
                  {!b.latest && <div className="small muted">No opt-in recorded: never emailed for this brand.</div>}
                </li>
              )
            })}
          </ul>
        )}
        {data && data.history.length > 1 && (
          <>
            <button className="btn sm" style={{ marginTop: "0.75rem" }} onClick={() => setShowAll((x) => !x)}>
              {showAll ? "Hide history" : `All ${data.history.length} opt-ins`}
            </button>
            {showAll && (
              <ol style={{ listStyle: "none", margin: "0.625rem 0 0", padding: 0, display: "grid", gap: "0.375rem" }} aria-label="Opt-in history">
                {data.history.map((r) => (
                  <li key={r.publicId} className="small">
                    <b>{r.brand.name}</b> · {when(r.optedInAt)} · {wordingLabel({ version: r.wordingVersion, title: r.wordingTitle })}
                    <span className="muted"> · {proofText(r)}{r.note ? ` · ${r.note}` : ""}{r.recordedBy ? ` · recorded by ${r.recordedBy}` : ""}</span>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>
      {recording && <RecordOptIn contactId={contact.publicId} onClose={() => setRecording(false)}
        onSaved={() => { load(); onChanged() }} />}
    </div>
  )
}

/** Proof of an opt-in: which wording version, the source, the IP and/or the form, when. */
function RecordOptIn({ contactId, onClose, onSaved }: { contactId: string; onClose: () => void; onSaved: () => void }) {
  const [wordings, setWordings] = useState<Wording[] | null>(null)
  const [v, setV] = useState({ wordingId: "", source: "", ip: "", form: "", optedInAt: "", note: "" })
  const [errors, setErrors] = useState<Record<string, string>>({})
  useEffect(() => {
    api<Wording[]>("/api/v1/consent/wordings").then((w) => {
      const latest = w.filter((x) => x.latest && !x.brand.archived)
      setWordings(w.filter((x) => !x.brand.archived))
      if (latest.length === 1) setV((x) => ({ ...x, wordingId: latest[0].publicId }))
    }, () => setWordings([]))
  }, [])
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setV((x) => ({ ...x, [k]: e.target.value }))
    setErrors((x) => ({ ...x, [k]: "" }))
  }
  const err = (k: string) => errors[k] ? <FieldError text={errors[k]} /> : null
  const field = (k: "source" | "ip" | "form" | "note", label: string, placeholder: string, max: number) => (
    <div className="field">
      <label className="label" htmlFor={`oi-${k}`}>{label}</label>
      <input id={`oi-${k}`} className={`input ${errors[k] ? "invalid" : ""}`} maxLength={max} value={v[k]} placeholder={placeholder}
        autoComplete="off" onChange={set(k)} />
      {err(k)}
    </div>
  )
  return (
    <ModalForm open onClose={onClose} title="Record an opt-in" icon={<BadgeCheck />} submitLabel="Record opt-in" size="wide"
      canSubmit={!!(v.wordingId && v.source.trim() && (v.ip.trim() || v.form.trim()))}
      text="The proof that this person agreed to emails from a brand. It can't be edited afterwards."
      onSubmit={async () => {
        try {
          await api(`/api/v1/contacts/${contactId}/consent`, { body: {
            wordingId: v.wordingId, source: v.source, ip: v.ip || undefined, form: v.form || undefined, note: v.note || undefined,
            optedInAt: v.optedInAt ? new Date(v.optedInAt).toISOString() : undefined,
          } })
          onSaved()
        } catch (e) {
          if (e instanceof ApiError && e.fields.length) {
            setErrors(Object.fromEntries(e.fields.map((f) => [f.field, f.message])))
            return false
          }
          throw e
        }
      }}>
      <div className="field">
        <label className="label" htmlFor="oi-wording">Wording the person agreed to</label>
        <SelectField id="oi-wording" className={`input ${errors.wordingId ? "invalid" : ""}`} value={v.wordingId} onChange={set("wordingId")}>
          <option value="">{wordings === null ? "Loading…" : wordings.length ? "Choose a wording" : "No wording yet: add one on the Consent tab"}</option>
          {(wordings ?? []).map((w) => <option key={w.publicId} value={w.publicId}>{w.brand.name} · {wordingLabel(w)}{w.latest ? "" : " (older)"}</option>)}
        </SelectField>
        {err("wordingId")}
      </div>
      <div className="grid-2">
        {field("source", "Source", "e.g. Website form", 120)}
        <div className="field">
          <label className="label" htmlFor="oi-at">Opted in on</label>
          <input id="oi-at" type="datetime-local" className={`input ${errors.optedInAt ? "invalid" : ""}`} value={v.optedInAt} onChange={set("optedInAt")} />
          {err("optedInAt")}
          <span className="small muted">Empty = now</span>
        </div>
      </div>
      <div className="grid-2">
        {field("ip", "IP address", "e.g. 203.0.113.7", 45)}
        {field("form", "Form or page", "e.g. quickloans.example/apply", 500)}
      </div>
      <p className="small muted" style={{ margin: "-0.375rem 0 0.75rem" }}>Give the IP address, the form or page, or both.</p>
      {field("note", "Note", "Optional", 500)}
    </ModalForm>
  )
}

/** The contact's active blocks seen here (global and this business's), with block and remove. */
export function BlocksCard({ contact, onChanged }: { contact: ContactDetail; onChanged: (message: string) => void }) {
  const { can } = useSession()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<ActiveBlock | null>(null)
  return (
    <div className="card">
      <div className="card-head">
        <h2>Do Not Email</h2>
        <span className="right small muted">{contact.blocks.length ? "Blocked" : "Not blocked"}</span>
        {can("DO_NOT_EMAIL:CREATE") && <button className="btn sm" style={{ marginLeft: "0.75rem" }} onClick={() => setAdding(true)}><Ban />Block</button>}
      </div>
      <div className="card-pad">
        {contact.blocks.length === 0
          ? <p className="muted" style={{ margin: 0 }}>No block in this business or globally.</p>
          : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.625rem" }} aria-label="Blocks">
              {contact.blocks.map((b) => (
                <li key={b.publicId} style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                  <span className={`pill ${b.scope === "GLOBAL" ? "red" : "amber"}`}>{blockText(b)}</span>
                  <span className="small muted">since {date(b.createdAt)}</span>
                  {canRemove({ scope: b.scope, active: true }, can) &&
                    <button className="btn sm" style={{ marginLeft: "auto" }} onClick={() => setRemoving(b)}><Undo2 />Remove</button>}
                </li>
              ))}
            </ul>
          )}
      </div>
      {adding && <AddBlockSheet email={contact.email} onClose={() => setAdding(false)}
        onAdded={(_, created) => onChanged(created ? "Address blocked" : "Already blocked there")} />}
      {removing && <RemoveBlockDialog block={{ ...removing, email: contact.email }} onClose={() => setRemoving(null)}
        onRemoved={() => onChanged("Block removed")} />}
    </div>
  )
}
