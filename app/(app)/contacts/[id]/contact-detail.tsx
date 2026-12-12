"use client"

import { ArrowLeft, Eraser, GitMerge, Link2, Pencil, Search, UserRound } from "lucide-react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"

import { useCrumbs } from "@/components/md/crumbs"
import { ConfirmDialog, ModalForm, SheetForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { EmptyState, ErrorState, Forbidden, LoadingState } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { FieldError } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import {
  type BrandOption, type ContactDetail, type ContactItem, describeEvent, fullName, sourceText, type TimelineEntry,
} from "@/lib/contacts"
import { when } from "@/lib/format"
import { count } from "@/lib/table"
import type { Category, Page } from "@/lib/types"
import { CategoryPill } from "../../validation/category-pill"
import { FRESHNESS } from "@/lib/validation"
import { BlocksCard, ConsentCard } from "./consent-cards"
import { TagsCard } from "./tags-card"

const TIMELINE_PAGE = 25

/** One contact as this workspace sees it: details, brands with first sources, lists, timeline; edit, link, merge, erase. */
export function ContactDetailView() {
  const { id } = useParams<{ id: string }>()
  const { can } = useSession()
  const toast = useToast()
  const router = useRouter()
  const [c, setC] = useState<ContactDetail | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [timelineKey, setTimelineKey] = useState(0)
  const [dialog, setDialog] = useState<"edit" | "link" | "merge" | "erase" | null>(null)

  const load = useCallback(() => {
    api<ContactDetail>(`/api/v1/contacts/${id}`).then((d) => { setC(d); setError(null) }, setError)
  }, [id])
  useEffect(() => { if (can("CONTACTS:VIEW")) load() }, [can, load])
  useEffect(() => { document.title = `${c?.email ?? "Contact"} · MasterDB` }, [c?.email])
  useCrumbs([c?.email])

  if (!can("CONTACTS:VIEW")) return <Forbidden module="Contacts" />
  if (!c) {
    const missing = error instanceof ApiError && error.code === "NOT_FOUND"
    return (
      <div className="page">
        {error ? (missing
          ? <div className="card"><EmptyState icon={<UserRound />} title="This contact isn't in this workspace"
              text="It may belong to another business, or it was merged or erased."
              action={<Link className="btn" href="/contacts">Back to contacts</Link>} /></div>
          : <ErrorState title="Couldn't load this contact" error={error} onRetry={load} />) : <LoadingState />}
      </div>
    )
  }

  const changed = (d: ContactDetail, message: string) => {
    setC(d)
    setTimelineKey((k) => k + 1)
    toast(message)
  }
  const name = fullName(c)
  return (
    <div className="page">
      <Link href="/contacts" className="small muted" style={{ display: "inline-flex", gap: "0.375rem", alignItems: "center", marginBottom: "0.75rem" }}>
        <ArrowLeft size={14} />Contacts</Link>
      <div className="page-head">
        <h1 className="mono" style={{ wordBreak: "break-all" }}>{c.email}</h1>
        <div className="actions" style={{ flexWrap: "wrap" }}>
          {can("CONTACTS:EDIT") && <button className="btn" onClick={() => setDialog("edit")}><Pencil />Edit</button>}
          {can("CONTACTS:EDIT") && <button className="btn" onClick={() => setDialog("link")}><Link2 />Link a brand</button>}
          {can("CONTACTS:DELETE") && <button className="btn" onClick={() => setDialog("merge")}><GitMerge />Merge a duplicate</button>}
          {can("OWNER") && <button className="btn text-danger" onClick={() => setDialog("erase")}><Eraser />Erase</button>}
        </div>
      </div>
      <p className="small muted" style={{ marginTop: "-0.875rem", marginBottom: "1.125rem" }}>
        {name ? `${name} · ` : ""}In MasterDB since {when(c.createdAt)}
        {c.blocks.length > 0 && <span className="pill red" style={{ marginLeft: "0.5rem" }}>Do not email</span>}
      </p>

      <div className="grid-2" style={{ gap: "1rem", alignItems: "start", marginBottom: "1rem" }}>
        <div className="card">
          <div className="card-head"><h2>Details</h2><span className="right small muted">Shared by every business</span></div>
          <div className="card-pad">
            <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "0.375rem 1rem", margin: 0 }}>
              <dt className="muted">First name</dt><dd style={{ margin: 0 }}>{c.firstName ?? "—"}</dd>
              <dt className="muted">Last name</dt><dd style={{ margin: 0 }}>{c.lastName ?? "—"}</dd>
              <dt className="muted">Phone</dt><dd style={{ margin: 0 }}>{c.phone ?? "—"}</dd>
              <dt className="muted">Domain</dt><dd style={{ margin: 0 }} className="mono small">{c.domain}</dd>
              <dt className="muted">Latest validation</dt>
              <dd style={{ margin: 0 }}>{c.validation
                ? <><CategoryPill category={c.validation.category as Category} /> <span className="small muted">{when(c.validation.checkedAt)}{c.validation.jobName ? ` · ${c.validation.jobName}` : ""}</span></>
                : <span className="muted">Not validated in this business yet</span>}</dd>
              <dt className="muted">Freshness</dt>
              <dd style={{ margin: 0 }}><span className={`pill ${FRESHNESS[c.freshness].tone}`}>{FRESHNESS[c.freshness].label}</span>
                <span className="small muted"> {c.validatedAt ? `last result ${when(c.validatedAt)} (any business)` : FRESHNESS[c.freshness].hint}</span></dd>
            </dl>
          </div>
        </div>
        <div className="card">
          <div className="card-head"><h2>Brands</h2><span className="right small muted">In this business</span></div>
          <ul className="card-pad" style={{ listStyle: "none", margin: 0, display: "grid", gap: "0.625rem" }} aria-label="Brands of this contact">
            {c.brands.map((b) => (
              <li key={b.publicId}>
                <b>{b.name}</b>{b.archived && <span className="pill grey" style={{ marginLeft: "0.375rem" }}>Archived</span>}
                <div className="small muted">
                  First source: {b.sourceList && b.sourceType !== "MANUAL"
                    ? <Link href={b.sourceType === "CONTACT_IMPORT" ? `/contacts/import/${b.sourceList}` : `/lists/emails/${b.sourceList}`}>{sourceText(b)}</Link>
                    : sourceText(b)} · {when(b.firstSeenAt)}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid-2" style={{ gap: "1rem", alignItems: "start", marginBottom: "1rem" }}>
        <ConsentCard key={`consent-${timelineKey}`} contact={c} onChanged={() => { setTimelineKey((k) => k + 1); toast("Opt-in recorded") }} />
        <BlocksCard contact={c} onChanged={(message) => {
          setTimelineKey((k) => k + 1)
          toast(message)
          load()
        }} />
      </div>

      <TagsCard contact={c} onChanged={(tags, message) => { setC({ ...c, tags }); setTimelineKey((k) => k + 1); toast(message) }} />

      {c.lists.length > 0 && (
        <div className="card" style={{ marginBottom: "1rem" }}>
          <div className="card-head"><h2>Lists</h2><span className="right small muted">{count(c.lists.length)} in this business</span></div>
          <div className="card-pad" style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            {c.lists.map((l) => (
              <Link key={l.publicId} href={`/lists/emails/${l.publicId}`} className="pill grey">
                {l.name}{l.rows > 1 ? ` ×${l.rows}` : ""}
              </Link>
            ))}
          </div>
        </div>
      )}

      <Timeline key={timelineKey} contactId={c.publicId} />

      {dialog === "edit" && <EditContact contact={c} onClose={() => setDialog(null)} onSaved={(d) => changed(d, "Contact saved")} />}
      {dialog === "link" && <LinkBrand contact={c} onClose={() => setDialog(null)} onSaved={(d) => changed(d, "Brand linked")} />}
      {dialog === "merge" && <MergeContact contact={c} onClose={() => setDialog(null)} onSaved={(d) => changed(d, "Contacts merged")} />}
      <ConfirmDialog open={dialog === "erase"} onClose={() => setDialog(null)} danger icon={<Eraser />}
        title={`Erase ${c.email}?`}
        text={<>Right to be forgotten: the contact, its brands and history, its rows in every list, and the address in past
          validation results are removed in <b>every business</b>. Only a fingerprint of the address is kept so it can
          never be imported again. This can&apos;t be undone.</>}
        typed={c.email} confirmLabel="Erase contact"
        onConfirm={async () => {
          await api(`/api/v1/contacts/${c.publicId}/erase`, { body: { email: c.email } })
          toast("Contact erased")
          router.push("/contacts")
        }} />
    </div>
  )
}

/** Newest first; "Show more" loads the next page. */
function Timeline({ contactId }: { contactId: string }) {
  const [items, setItems] = useState<TimelineEntry[]>([])
  const [page, setPage] = useState<Page<TimelineEntry> | null>(null)
  const [error, setError] = useState<unknown>(null)

  const fetchPage = useCallback((n: number) => {
    api<Page<TimelineEntry>>(`/api/v1/contacts/${contactId}/timeline?page=${n}&size=${TIMELINE_PAGE}`).then((p) => {
      setPage(p)
      setItems((old) => (n === 0 ? p.items : [...old, ...p.items]))
      setError(null)
    }, setError)
  }, [contactId])
  useEffect(() => { fetchPage(0) }, [fetchPage])

  return (
    <div className="card">
      <div className="card-head"><h2>Timeline</h2>{page && <span className="right small muted">{count(page.totalItems)} events</span>}</div>
      <div className="card-pad">
        {error ? <ErrorState title="Couldn't load the timeline" error={error} onRetry={() => fetchPage(0)} /> : null}
        {!page && !error && <LoadingState lines={2} />}
        {page && items.length === 0 && <p className="muted" style={{ margin: 0 }}>Nothing yet.</p>}
        {items.length > 0 && (
          <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.75rem" }} aria-label="Timeline">
            {items.map((e) => {
              const { title, lines } = describeEvent(e)
              return (
                <li key={e.id} style={{ display: "grid", gridTemplateColumns: "9.375rem 1fr", gap: "0.75rem" }}>
                  <span className="small muted">{when(e.occurredAt)}</span>
                  <div>
                    <b>{title}</b>
                    {lines.map((l, i) => <div key={i} className="small muted">{l}</div>)}
                    {e.actor && <div className="small muted">By {e.actor}</div>}
                  </div>
                </li>
              )
            })}
          </ol>
        )}
        {page && page.page + 1 < page.totalPages && (
          <button className="btn" style={{ marginTop: "0.875rem" }} onClick={() => fetchPage(page.page + 1)}>Show more</button>
        )}
      </div>
    </div>
  )
}

function EditContact({ contact, onClose, onSaved }: { contact: ContactDetail; onClose: () => void; onSaved: (c: ContactDetail) => void }) {
  const [v, setV] = useState({ firstName: contact.firstName ?? "", lastName: contact.lastName ?? "", phone: contact.phone ?? "" })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const field = (k: keyof typeof v, label: string) => (
    <div className="field">
      <label className="label" htmlFor={`e-${k}`}>{label}</label>
      <input id={`e-${k}`} className={`input ${errors[k] ? "invalid" : ""}`} maxLength={k === "phone" ? 40 : 100} value={v[k]}
        autoComplete="off" onChange={(e) => { setV((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: "" })) }} />
      {errors[k] && <FieldError text={errors[k]} />}
    </div>
  )
  return (
    <SheetForm open onClose={onClose} title="Edit contact" submitLabel="Save"
      text="Every business sees the same contact. The change goes on its timeline."
      onSubmit={async () => {
        try {
          onSaved(await api<ContactDetail>(`/api/v1/contacts/${contact.publicId}`, { method: "PUT", body: v }))
        } catch (e) {
          if (e instanceof ApiError && e.fields.length) {
            setErrors(Object.fromEntries(e.fields.map((f) => [f.field, f.message])))
            return false
          }
          throw e
        }
      }}>
      {field("firstName", "First name")}
      {field("lastName", "Last name")}
      {field("phone", "Phone")}
    </SheetForm>
  )
}

function LinkBrand({ contact, onClose, onSaved }: { contact: ContactDetail; onClose: () => void; onSaved: (c: ContactDetail) => void }) {
  const [options, setOptions] = useState<BrandOption[] | null>(null)
  const [brandId, setBrandId] = useState("")
  useEffect(() => { api<BrandOption[]>("/api/v1/brands/options").then(setOptions, () => setOptions([])) }, [])
  const free = (options ?? []).filter((b) => !b.archived && !contact.brands.some((l) => l.publicId === b.publicId))
  return (
    <ModalForm open onClose={onClose} title="Link a brand" icon={<Link2 />} submitLabel="Link brand" canSubmit={!!brandId}
      text="The brand's first source for this contact will be “Added by hand”."
      onSubmit={async () => onSaved(await api<ContactDetail>(`/api/v1/contacts/${contact.publicId}/brands`, { body: { brandId } }))}>
      {options === null ? <LoadingState lines={1} /> : free.length === 0
        ? <p className="muted" style={{ margin: 0 }}>It is already linked to every active brand of this business.</p>
        : (
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="link-brand">Brand</label>
            <SelectField id="link-brand" className="input" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
              <option value="">Choose a brand</option>
              {free.map((b) => <option key={b.publicId} value={b.publicId}>{b.name}</option>)}
            </SelectField>
          </div>
        )}
    </ModalForm>
  )
}

/** Find the duplicate by address or name, then fold it into this contact. */
function MergeContact({ contact, onClose, onSaved }: { contact: ContactDetail; onClose: () => void; onSaved: (c: ContactDetail) => void }) {
  const [q, setQ] = useState("")
  const [results, setResults] = useState<ContactItem[] | null>(null)
  const [chosen, setChosen] = useState<ContactItem | null>(null)
  const found = q.trim().length >= 2 ? results : null

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) return
    const ctl = new AbortController()
    const t = setTimeout(() => {
      api<Page<ContactItem>>(`/api/v1/contacts?q=${encodeURIComponent(term)}&size=8`, { signal: ctl.signal })
        .then((p) => setResults(p.items.filter((i) => i.publicId !== contact.publicId)), () => setResults([]))
    }, 300)
    return () => { clearTimeout(t); ctl.abort() }
  }, [q, contact.publicId])

  return (
    <ModalForm open onClose={onClose} title="Merge a duplicate" icon={<GitMerge />} submitLabel="Merge into this contact"
      canSubmit={!!chosen} size="wide"
      text={<>The duplicate&apos;s brands, list rows and timeline move to <b className="mono">{contact.email}</b>, its empty fields
        are filled, and the duplicate is deleted. Recorded on the timeline. This can&apos;t be undone.</>}
      onSubmit={async () => onSaved(await api<ContactDetail>(`/api/v1/contacts/${contact.publicId}/merge`,
        { body: { contactId: chosen!.publicId } }))}>
      <div className="field">
        <label className="label" htmlFor="merge-q">Find the duplicate</label>
        <div style={{ position: "relative" }}>
          <input id="merge-q" className="input" value={q} autoFocus autoComplete="off" spellCheck={false}
            placeholder="Email or name" onChange={(e) => { setQ(e.target.value); setChosen(null) }} />
          <Search size={16} className="muted" style={{ position: "absolute", right: "0.625rem", top: "0.625rem" }} aria-hidden="true" />
        </div>
      </div>
      {found && found.length === 0 && <p className="small muted" style={{ margin: 0 }}>No other contact of this business matches.</p>}
      {found && found.length > 0 && (
        <div role="radiogroup" aria-label="Contacts found" style={{ display: "grid", gap: "0.375rem" }}>
          {found.map((f) => (
            <label key={f.publicId} className="card" style={{ display: "flex", gap: "0.625rem", padding: "0.5rem 0.75rem", cursor: "pointer",
              alignItems: "center", borderColor: chosen?.publicId === f.publicId ? "var(--primary)" : undefined }}>
              <input type="radio" name="merge-pick" checked={chosen?.publicId === f.publicId} onChange={() => setChosen(f)} />
              <span className="mono" style={{ wordBreak: "break-all" }}>{f.email}</span>
              <span className="small muted">{fullName(f) ?? ""}</span>
              <span className="small muted" style={{ marginLeft: "auto" }}>{f.brands.map((b) => b.name).join(", ")}</span>
            </label>
          ))}
        </div>
      )}
    </ModalForm>
  )
}
