"use client"

import { History, Lock, Pencil, Undo2 } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { ConfirmDialog, SheetForm } from "@/components/md/dialogs"
import { useSession } from "@/components/md/session"
import { ErrorState, Forbidden, LoadingState } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { FieldError, Modal } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import { type BrandRules, describeRules, FROM_LABELS, type RuleSet, type Rules, type RulesOverview } from "@/lib/audiences"
import { when } from "@/lib/format"

const PATH = "/api/v1/sending-rules"

type Target = { brandId?: string; title: string; base: Rules }

/**
 * Sending Rules: who may be in an audience. Business rules apply to every
 * brand unless a brand has its own. Each change is a new version. A few checks
 * always apply and can't be turned off by anyone. Changing them needs
 * SENDING_RULES:EDIT (the Owner grants it); the Audience Builder always applies them.
 */
export default function SendingRulesPage() {
  const { me, can } = useSession()
  const toast = useToast()
  const [data, setData] = useState<RulesOverview | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [editing, setEditing] = useState<Target | null>(null)
  const [history, setHistory] = useState<{ brandId?: string; title: string } | null>(null)
  const [inheriting, setInheriting] = useState<BrandRules | null>(null)

  const load = useCallback(() => { api<RulesOverview>(PATH).then((d) => { setData(d); setError(null) }, setError) }, [])
  useEffect(() => { document.title = "Sending rules · MasterDB" }, [])
  useEffect(() => { if (can("SENDING_RULES:VIEW")) load() }, [can, load])

  if (!can("SENDING_RULES:VIEW")) return <Forbidden module="Sending rules" />
  const editable = can("SENDING_RULES:EDIT")

  return (
    <div className="page">
      <div className="page-head">
        <h1>Sending rules</h1>
        <span className="meta">{me.workspace?.name ?? "this workspace"}</span>
      </div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "47.5rem" }}>
        Who may be in an exported audience. The Audience Builder applies these rules every time; nobody can skip them from
        there. Each change is saved as a new version, so you can see what applied when.
      </p>
      {error ? <ErrorState title="Couldn't load the rules" error={error} onRetry={load} /> : null}
      {!data && !error && <LoadingState />}
      {data && (
        <>
          <div className="grid-2" style={{ gap: "1rem", alignItems: "start", marginBottom: "1rem" }}>
            <div className="card">
              <div className="card-head"><h2 style={{ display: "inline-flex", gap: "0.5rem", alignItems: "center" }}><Lock size={16} />Always applied</h2></div>
              <ul className="card-pad" style={{ margin: 0, paddingLeft: "2.25rem", display: "grid", gap: "0.375rem" }}>
                {data.always.map((a) => <li key={a}>{a}</li>)}
              </ul>
            </div>
            <div className="card">
              <div className="card-head">
                <h2>Business rules</h2>
                <span className="right small muted">{data.business ? `Version ${data.business.version}` : "Defaults"}</span>
                <button className="btn sm" style={{ marginLeft: "0.75rem" }} onClick={() => setHistory({ title: "Business rules" })}><History />History</button>
                {editable && <button className="btn sm" style={{ marginLeft: "0.375rem" }}
                  onClick={() => setEditing({ title: "Business rules", base: data.businessEffective.rules })}><Pencil />Change</button>}
              </div>
              <ul className="card-pad" style={{ margin: 0, paddingLeft: "2.25rem", display: "grid", gap: "0.375rem" }} aria-label="Business rules">
                {describeRules(data.businessEffective.rules).map((l) => <li key={l}>{l}</li>)}
              </ul>
              {data.business && <p className="small muted" style={{ margin: "0 1.25rem 1rem" }}>
                Saved {when(data.business.createdAt)}{data.business.createdBy ? ` by ${data.business.createdBy}` : ""}{data.business.note ? ` · ${data.business.note}` : ""}</p>}
            </div>
          </div>

          <div className="table-card">
            <div className="card-head"><h2>Per brand</h2><span className="right small muted">A brand follows the business rules unless it has its own</span></div>
            <div className="tbl-scroll">
              <table className="t" aria-label="Rules per brand">
                <thead><tr><th>Brand</th><th>Rules in force</th><th>Summary</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {data.brands.length === 0 && <tr><td colSpan={4} className="muted">No brand yet.</td></tr>}
                  {data.brands.map((b) => (
                    <tr key={b.brand.publicId} className={b.brand.archived ? "muted" : undefined}>
                      <td className="cell2"><b>{b.brand.name}</b>
                        {b.brand.consentRequired && <span><span className="pill amber">Consent required</span></span>}</td>
                      <td className="small">{FROM_LABELS[b.effective.from]}{b.effective.from === "BRAND" && b.own ? ` (v${b.own.version})` : ""}</td>
                      <td className="small">{describeRules(b.effective.rules).slice(0, 4).join(" · ")}</td>
                      <td className="actions-cell" style={{ whiteSpace: "nowrap" }}>
                        <button className="btn" onClick={() => setHistory({ brandId: b.brand.publicId, title: b.brand.name })} aria-label={`History of ${b.brand.name}`}><History /></button>
                        {editable && <button className="btn" onClick={() => setEditing({ brandId: b.brand.publicId, title: b.brand.name, base: b.effective.rules })}>
                          <Pencil />{b.effective.from === "BRAND" ? "Change" : "Own rules"}</button>}
                        {editable && b.effective.from === "BRAND" && <button className="btn" onClick={() => setInheriting(b)} title="Follow the business rules again"><Undo2 /></button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {editing && <RulesForm target={editing} onClose={() => setEditing(null)}
        onSaved={(d) => { setData(d); toast(`${editing.title}: new version saved`) }} />}
      {history && <HistoryModal brandId={history.brandId} title={history.title} onClose={() => setHistory(null)} />}
      <ConfirmDialog open={!!inheriting} onClose={() => setInheriting(null)} icon={<Undo2 />}
        title={`${inheriting?.brand.name ?? ""}: follow the business rules?`}
        text="Its own rules stay in the history. From now on the business rules apply to it."
        confirmLabel="Follow business rules"
        onConfirm={async () => {
          if (!inheriting) return
          setData(await api<RulesOverview>(PATH, { method: "PUT", body: { brandId: inheriting.brand.publicId, inherit: true } }))
          toast(`${inheriting.brand.name} follows the business rules`)
        }} />
    </div>
  )
}

function RulesForm({ target, onClose, onSaved }: { target: Target; onClose: () => void; onSaved: (d: RulesOverview) => void }) {
  const [v, setV] = useState({ ...target.base, months: String(target.base.freshMonths), cap: target.base.maxEmailsPerWeek ? String(target.base.maxEmailsPerWeek) : "", note: "" })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const check = (k: "requireConsent" | "requireFresh" | "excludeUnknown" | "excludeCatchAll", label: string, hint: string) => (
    <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", marginBottom: "0.875rem" }}>
      <input type="checkbox" aria-label={label} checked={v[k]} style={{ marginTop: "0.1875rem" }} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.checked }))} />
      <span>{label}<span className="small muted" style={{ display: "block" }}>{hint}</span></span>
    </label>
  )
  return (
    <SheetForm open onClose={onClose} title={`${target.title}: sending rules`} submitLabel="Save new version"
      text="Saved as a new version; the previous one stays in the history. The checks under “Always applied” stay on whatever you choose here."
      onSubmit={async () => {
        try {
          onSaved(await api<RulesOverview>(PATH, { method: "PUT", body: {
            brandId: target.brandId, requireConsent: v.requireConsent, requireFresh: v.requireFresh, freshMonths: Number(v.months),
            excludeUnknown: v.excludeUnknown, excludeCatchAll: v.excludeCatchAll, maxEmailsPerWeek: v.cap ? Number(v.cap) : 0, note: v.note,
          } }))
        } catch (e) {
          if (e instanceof ApiError && e.fields.length) {
            setErrors(Object.fromEntries(e.fields.map((f) => [f.field, f.message])))
            return false
          }
          throw e
        }
      }}>
      {check("requireConsent", "Valid consent for every brand", "Without it, consent is required only for brands marked “consent required”.")}
      {check("requireFresh", "Fresh validation only", "The last validation result must be recent enough.")}
      {v.requireFresh && (
        <div className="field" style={{ marginLeft: "1.625rem" }}>
          <label className="label" htmlFor="r-months">Validated in the last (months)</label>
          <input id="r-months" type="number" min={1} max={24} className={`input ${errors.freshMonths ? "invalid" : ""}`} style={{ width: "7.5rem" }}
            value={v.months} onChange={(e) => { setV((x) => ({ ...x, months: e.target.value })); setErrors({}) }} />
          {errors.freshMonths && <FieldError text={errors.freshMonths} />}
        </div>
      )}
      {check("excludeUnknown", "Leave out addresses with no conclusive result", "Never validated, or only “unknown” answers so far.")}
      {check("excludeCatchAll", "Leave out catch-all addresses", "The domain accepts every address, so the mailbox can't be proven.")}
      <div className="field">
        <label className="label" htmlFor="r-cap">Frequency cap: emails per person per week <span className="muted">(optional)</span></label>
        <input id="r-cap" type="number" min={0} max={50} className={`input ${errors.maxEmailsPerWeek ? "invalid" : ""}`} style={{ width: "7.5rem" }}
          value={v.cap} placeholder="None" onChange={(e) => { setV((x) => ({ ...x, cap: e.target.value })); setErrors({}) }} />
        <span className="small muted">Stored for the future sending software; MasterDB sends nothing.</span>
        {errors.maxEmailsPerWeek && <FieldError text={errors.maxEmailsPerWeek} />}
      </div>
      <div className="field">
        <label className="label" htmlFor="r-note">Why <span className="muted">(optional)</span></label>
        <input id="r-note" className="input" maxLength={300} value={v.note} placeholder="e.g. Tighter for the Q1 campaign"
          onChange={(e) => setV((x) => ({ ...x, note: e.target.value }))} />
      </div>
    </SheetForm>
  )
}

function HistoryModal({ brandId, title, onClose }: { brandId?: string; title: string; onClose: () => void }) {
  const [items, setItems] = useState<RuleSet[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  useEffect(() => { api<RuleSet[]>(`${PATH}/history${brandId ? `?brand=${brandId}` : ""}`).then(setItems, setError) }, [brandId])
  return (
    <Modal open onClose={onClose} size="wide" title={`${title}: versions`} icon={<History />}
      footer={<button type="button" className="btn" onClick={onClose}>Close</button>}>
      {error ? <ErrorState title="Couldn't load the history" error={error} /> : null}
      {!items && !error && <LoadingState lines={2} />}
      {items && items.length === 0 && <p className="muted" style={{ margin: 0 }}>Never changed: {brandId ? "it follows the business rules" : "the defaults apply"}.</p>}
      {items && items.length > 0 && (
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.75rem" }}>
          {items.map((r) => (
            <li key={r.publicId}>
              <b>v{r.version}</b> <span className="small muted">{when(r.createdAt)}{r.createdBy ? ` by ${r.createdBy}` : ""}{r.note ? ` · ${r.note}` : ""}</span>
              <div className="small">{r.inherit ? "Follows the business rules" : describeRules(r.rules).join(" · ")}</div>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  )
}
