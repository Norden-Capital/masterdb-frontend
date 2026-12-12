"use client"

import { Plus, Search, Tag as TagIcon, UserRound } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useEffect, useState } from "react"

import { type Column, DataTable } from "@/components/md/data-table"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { EmptyState, Forbidden } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { useTableQuery } from "@/components/md/use-table-query"
import { api } from "@/lib/api"
import type { TagRef } from "@/lib/audiences"
import { type BrandOption, type ContactItem, fullName } from "@/lib/contacts"
import { blockText } from "@/lib/donotemail"
import { when } from "@/lib/format"
import { FRESHNESS } from "@/lib/validation"
import { count } from "@/lib/table"
import { AddContactSheet } from "./add-contact-sheet"
import { BlockedPill } from "./do-not-email/block-forms"
import { BulkTagDialog, type BulkTarget } from "./bulk-tag-dialog"

/**
 * Contacts of this workspace: the shared contact records linked to one of
 * its brands. Search by address or name, filter by brand, first source and
 * domain; a contact opens its page with the timeline.
 */
export default function ContactsPage() {
  return <Suspense fallback={<div className="page muted">Loading…</div>}><ContactsView /></Suspense>
}

function ContactsView() {
  const { me, can } = useSession()
  const params = useSearchParams()
  const router = useRouter()
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const [brands, setBrands] = useState<BrandOption[]>([])
  const [tags, setTags] = useState<TagRef[]>([])
  const [bulk, setBulk] = useState<BulkTarget | null>(null)
  const t = useTableQuery<ContactItem>({
    path: "/api/v1/contacts", enabled: can("CONTACTS:VIEW"),
    filters: { brand: "", source: "", domain: "", blocked: "", freshness: "", tag: params.get("tag") ?? "" },
  })

  useEffect(() => { document.title = "Contacts · MasterDB" }, [])
  useEffect(() => {
    if (!can("CONTACTS:VIEW")) return
    api<BrandOption[]>("/api/v1/brands/options").then(setBrands, () => setBrands([]))
    api<TagRef[]>("/api/v1/tags/options").then(setTags, () => setTags([]))
  }, [can])

  if (!can("CONTACTS:VIEW")) return <Forbidden module="Contacts" />

  const columns: Column<ContactItem>[] = [
    {
      key: "email", header: "Email", sortField: "email",
      render: (c) => <Link href={`/contacts/${c.publicId}`} className="mono" style={{ fontWeight: 600, wordBreak: "break-all" }}>{c.email}</Link>,
    },
    { key: "name", header: "Name", sortField: "name", render: (c) => fullName(c) ?? <span className="muted">—</span> },
    {
      key: "brands", header: "Brands",
      render: (c) => <span style={{ display: "inline-flex", gap: "0.25rem", flexWrap: "wrap" }}>
        {c.brands.map((b) => <span key={b.publicId} className="pill grey">{b.name}</span>)}</span>,
    },
    {
      key: "tags", header: "Tags",
      render: (c) => c.tags.length ? <span style={{ display: "inline-flex", gap: "0.25rem", flexWrap: "wrap" }}>
        {c.tags.map((g) => <span key={g.publicId} className="pill blue">{g.name}</span>)}</span> : <span className="muted">—</span>,
    },
    {
      key: "dne", header: "Do Not Email",
      render: (c) => c.blocks.length ? <BlockedPill title={c.blocks.map(blockText).join("\n")} /> : <span className="muted">—</span>,
    },
    {
      key: "fresh", header: "Validation",
      render: (c) => <span className={`pill ${FRESHNESS[c.freshness].tone}`}
        title={c.validatedAt ? `${c.validationCategory ?? ""} · ${when(c.validatedAt)}` : FRESHNESS[c.freshness].hint}>{FRESHNESS[c.freshness].label}</span>,
    },
    { key: "domain", header: "Domain", sortField: "domain", className: "small", render: (c) => c.domain },
    { key: "firstSeen", header: "First here", sortField: "firstSeenAt", render: (c) => c.firstSeenAt ? when(c.firstSeenAt) : "—" },
    { key: "created", header: "In MasterDB since", sortField: "createdAt", render: (c) => when(c.createdAt) },
  ]

  const f = t.filters
  return (
    <div className="page">
      <div className="page-head">
        <h1>{t.data ? `${count(t.data.totalItems)} Contact${t.data.totalItems === 1 ? "" : "s"}` : "Contacts"}</h1>
        {t.data && <span className="meta">{t.filtered ? "matching" : `in ${me.workspace?.name ?? "this workspace"}`}</span>}
        <div className="actions">
          {can("TAGS:EDIT") && (!!t.query || Object.values(f).some(Boolean)) && t.data && t.data.totalItems > 0 && tags.length > 0 && (
            <button className="btn" onClick={() => setBulk({ kind: "filter", filter: { ...t.filters, q: t.query }, total: t.data!.totalItems })}>
              <TagIcon />Tag all {count(t.data.totalItems)} matching</button>
          )}
          {can("CONTACTS:CREATE") && <button className="btn primary" onClick={() => setAdding(true)}><Plus />Add contact</button>}
        </div>
      </div>
      <DataTable
        filters={<>
          <SelectField className={`filter ${f.brand ? "on" : ""}`} aria-label="Brand" value={f.brand ?? ""} onChange={(e) => t.setFilter("brand", e.target.value)}>
            <option value="">Brand: All</option>
            {brands.map((b) => <option key={b.publicId} value={b.publicId}>Brand: {b.name}{b.archived ? " (archived)" : ""}</option>)}
          </SelectField>
          <SelectField className={`filter ${f.source ? "on" : ""}`} aria-label="First source" value={f.source ?? ""} onChange={(e) => t.setFilter("source", e.target.value)}>
            <option value="">Source: All</option>
            <option value="CONTACT_IMPORT">Source: Import</option>
            <option value="LIST_IMPORT">Source: List (before imports)</option>
            <option value="MANUAL">Source: Added by hand</option>
          </SelectField>
          <SelectField className={`filter ${f.blocked ? "on" : ""}`} aria-label="Do Not Email" value={f.blocked ?? ""} onChange={(e) => t.setFilter("blocked", e.target.value)}>
            <option value="">Do Not Email: All</option>
            <option value="ANY">Blocked (any)</option>
            <option value="GLOBAL">Blocked in all businesses</option>
            <option value="BUSINESS">Blocked in this business</option>
            <option value="NONE">Not blocked</option>
          </SelectField>
          <SelectField className={`filter ${f.freshness ? "on" : ""}`} aria-label="Validation" value={f.freshness ?? ""} onChange={(e) => t.setFilter("freshness", e.target.value)}>
            <option value="">Validation: All</option>
            <option value="FRESH">Fresh (under 6 months)</option>
            <option value="STALE">Stale (over 6 months)</option>
            <option value="NEVER">Never checked</option>
          </SelectField>
          {tags.length > 0 && (
            <SelectField className={`filter ${f.tag ? "on" : ""}`} aria-label="Tag" value={f.tag ?? ""} onChange={(e) => t.setFilter("tag", e.target.value)}>
              <option value="">Tag: All</option>
              {tags.map((g) => <option key={g.publicId} value={g.publicId}>Tag: {g.name}</option>)}
            </SelectField>
          )}
          <DomainFilter key={f.domain ?? ""} value={f.domain ?? ""} onChange={(v) => t.setFilter("domain", v)} />
        </>}
        table={t}
        label="Contacts"
        columns={columns}
        rowKey={(c) => c.publicId}
        rowLabel={(c) => c.email}
        selectable={can("TAGS:EDIT") && tags.length > 0 ? () => true : undefined}
        bulkActions={(chosen) => <>
          <button className="btn sm" onClick={() => setBulk({ kind: "selection", ids: chosen.map((c) => c.publicId), action: "ADD" })}><TagIcon />Tag</button>
          <button className="btn sm" onClick={() => setBulk({ kind: "selection", ids: chosen.map((c) => c.publicId), action: "REMOVE" })}>Untag</button>
        </>}
        search={{ placeholder: "Search by email or name", label: "Search contacts" }}
        errorTitle="Couldn't load the contacts"
        empty={(d) => {
          if (d.totalItems > 0) return null
          if (t.filtered) {
            return <EmptyState icon={<Search />} title="No contacts match" text="Try another search or clear the filters."
              action={<button className="btn" onClick={t.clearFilters}>Clear filters</button>} />
          }
          return <EmptyState icon={<UserRound />} title="No contacts here yet"
            text="Contacts appear when a list is added with one of this business's brands, or when you add one by hand."
            action={can("CONTACTS:CREATE") && <button className="btn primary" onClick={() => setAdding(true)}><Plus />Add contact</button>} />
        }}
      />
      {bulk && <BulkTagDialog target={bulk} tags={tags} onClose={() => setBulk(null)}
        onDone={(message) => { toast(message); t.setSelected(new Set()); t.reload() }} />}
      {adding && <AddContactSheet brands={brands} onClose={() => setAdding(false)}
        onAdded={(id, created) => { toast(created ? "Contact added" : "Already in MasterDB: linked to the brand"); router.push(`/contacts/${id}`) }} />}
    </div>
  )
}

/** Exact domain filter: applied on Enter or when leaving the box, not on every key (remounted when cleared). */
function DomainFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value)
  const apply = () => { const v = text.trim().toLowerCase(); if (v !== value) onChange(v) }
  return (
    <input className={`input filter ${value ? "on" : ""}`} style={{ width: "11.25rem" }} aria-label="Domain" placeholder="Domain, e.g. gmail.com"
      value={text} onChange={(e) => setText(e.target.value)} onBlur={apply}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); apply() } }} />
  )
}
