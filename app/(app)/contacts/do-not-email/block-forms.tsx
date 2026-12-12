"use client"

import { Ban, Undo2 } from "lucide-react"
import { useEffect, useState } from "react"

import { ModalForm, SheetForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { FieldError } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import type { BrandOption } from "@/lib/contacts"
import {
  type Block, type BlockReason, type BlockScope, blockText, REASON_LABELS, reasonsFor, SCOPE_LABELS,
} from "@/lib/donotemail"

/**
 * Block an address by hand: where (all businesses, this business, one brand),
 * why, and a note. `email` given = fixed (from a contact's page).
 */
export function AddBlockSheet({ email, onClose, onAdded }: {
  email?: string
  onClose: () => void
  onAdded: (b: Block, created: boolean) => void
}) {
  const [v, setV] = useState({ email: email ?? "", scope: "BRAND" as BlockScope, brandId: "", reason: "UNSUBSCRIBE" as BlockReason, note: "" })
  const [brands, setBrands] = useState<BrandOption[] | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  useEffect(() => {
    api<BrandOption[]>("/api/v1/brands/options").then((b) => {
      setBrands(b)
      const active = b.filter((x) => !x.archived)
      if (active.length === 1) setV((x) => ({ ...x, brandId: x.brandId || active[0].publicId }))
    }, () => setBrands([]))
  }, [])

  const setScope = (scope: BlockScope) => setV((x) => ({ ...x, scope, reason: reasonsFor(scope).includes(x.reason) ? x.reason : reasonsFor(scope)[0] }))
  const err = (k: string) => errors[k] ? <FieldError text={errors[k]} /> : null
  const ready = v.email.trim() && v.note.trim() && (v.scope !== "BRAND" || v.brandId)
  return (
    <SheetForm open onClose={onClose} title="Block an address" submitLabel="Block" canSubmit={!!ready}
      text="Blocked addresses are never emailed and no import brings them back. A global block covers every business; an unsubscribe covers one brand or this business."
      onSubmit={async () => {
        try {
          const r = await api<{ created: boolean; block: Block }>("/api/v1/do-not-email", {
            body: { email: v.email, scope: v.scope, reason: v.reason, note: v.note, brandId: v.scope === "BRAND" ? v.brandId : undefined },
          })
          onAdded(r.block, r.created)
        } catch (e) {
          if (e instanceof ApiError && e.fields.length) {
            setErrors(Object.fromEntries(e.fields.map((f) => [f.field, f.message])))
            return false
          }
          if (e instanceof ApiError && e.code === "CONTACT_ERASED") {
            setErrors({ email: "This address was erased on request: it can never be emailed again." })
            return false
          }
          throw e
        }
      }}>
      <div className="field">
        <label className="label" htmlFor="dne-email">Email</label>
        <input id="dne-email" className={`input mono ${errors.email ? "invalid" : ""}`} value={v.email} readOnly={!!email}
          autoComplete="off" spellCheck={false} placeholder="name@example.com"
          onChange={(e) => { setV((x) => ({ ...x, email: e.target.value })); setErrors((x) => ({ ...x, email: "" })) }} />
        {err("email")}
      </div>
      <div className="field">
        <label className="label" htmlFor="dne-scope">Applies to</label>
        <SelectField id="dne-scope" className="input" value={v.scope} onChange={(e) => setScope(e.target.value as BlockScope)}>
          <option value="BRAND">One brand</option>
          <option value="WORKSPACE">{SCOPE_LABELS.WORKSPACE} (every brand)</option>
          <option value="GLOBAL">{SCOPE_LABELS.GLOBAL}</option>
        </SelectField>
      </div>
      {v.scope === "BRAND" && (
        <div className="field">
          <label className="label" htmlFor="dne-brand">Brand</label>
          <SelectField id="dne-brand" className={`input ${errors.brandId ? "invalid" : ""}`} value={v.brandId}
            onChange={(e) => setV((x) => ({ ...x, brandId: e.target.value }))}>
            <option value="">{brands === null ? "Loading…" : "Choose a brand"}</option>
            {(brands ?? []).map((b) => <option key={b.publicId} value={b.publicId}>{b.name}{b.archived ? " (archived)" : ""}</option>)}
          </SelectField>
          {err("brandId")}
        </div>
      )}
      <div className="field">
        <label className="label" htmlFor="dne-reason">Reason</label>
        <SelectField id="dne-reason" className="input" value={v.reason} onChange={(e) => setV((x) => ({ ...x, reason: e.target.value as BlockReason }))}>
          {reasonsFor(v.scope).map((r) => <option key={r} value={r}>{REASON_LABELS[r]}</option>)}
        </SelectField>
        {err("reason")}
      </div>
      <div className="field">
        <label className="label" htmlFor="dne-note">Why</label>
        <textarea id="dne-note" className={`input ${errors.note ? "invalid" : ""}`} rows={3} maxLength={500} value={v.note}
          placeholder="e.g. Asked by phone on 12 Dec to stop all emails"
          onChange={(e) => { setV((x) => ({ ...x, note: e.target.value })); setErrors((x) => ({ ...x, note: "" })) }} />
        {err("note")}
      </div>
    </SheetForm>
  )
}

/** Remove a block with a reason (it stays in the history). Global blocks: Owner only (the API checks again). */
export function RemoveBlockDialog({ block, onClose, onRemoved }: { block: Pick<Block, "publicId" | "scope" | "reason" | "brand"> & { email?: string }; onClose: () => void; onRemoved: (b: Block) => void }) {
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  return (
    <ModalForm open onClose={onClose} title="Remove this block?" icon={<Undo2 />} submitLabel="Remove block" canSubmit={!!note.trim()}
      text={<>{block.email ? <b className="mono">{block.email}</b> : "This address"} — {blockText(block)}. It can be emailed again
        here once it has valid consent. The block stays in the history.</>}
      onSubmit={async () => {
        try {
          onRemoved(await api<Block>(`/api/v1/do-not-email/${block.publicId}/remove`, { body: { note } }))
        } catch (e) {
          if (e instanceof ApiError && e.fields.length) {
            setError(e.fields[0].message)
            return false
          }
          throw e
        }
      }}>
      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="unblock-note">Why</label>
        <textarea id="unblock-note" className={`input ${error ? "invalid" : ""}`} rows={3} maxLength={500} value={note} autoFocus
          placeholder="e.g. Opted back in on the website form" onChange={(e) => { setNote(e.target.value); setError(null) }} />
        {error && <FieldError text={error} />}
      </div>
    </ModalForm>
  )
}

export function BlockedPill({ title }: { title?: string }) {
  return <span className="pill red" title={title} style={{ display: "inline-flex", gap: "0.25rem", alignItems: "center" }}><Ban size={12} />Do not email</span>
}
