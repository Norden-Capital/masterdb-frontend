"use client"

import { Ban, Download, Plus, Search, Undo2 } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { type Column, DataTable } from "@/components/md/data-table"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { EmptyState, Forbidden } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { useTableQuery } from "@/components/md/use-table-query"
import { api } from "@/lib/api"
import type { BrandOption } from "@/lib/contacts"
import { type Block, canRemove, REASON_LABELS, scopeText, SOURCE_LABELS } from "@/lib/donotemail"
import { when } from "@/lib/format"
import { count } from "@/lib/table"
import { AddBlockSheet, RemoveBlockDialog } from "./block-forms"

/**
 * Do Not Email of this workspace: every global block (hard bounces,
 * complaints, spam traps) plus this business's and its brands' blocks
 * (unsubscribes, manual). Read-only with DO_NOT_EMAIL:VIEW; block, remove
 * and export need their own grants; a global block only the Owner removes.
 */
export default function DoNotEmailPage() {
  const { me, can } = useSession()
  const toast = useToast()
  const [brands, setBrands] = useState<BrandOption[]>([])
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<Block | null>(null)
  const t = useTableQuery<Block>({
    path: "/api/v1/do-not-email", enabled: can("DO_NOT_EMAIL:VIEW"),
    filters: { scope: "", reason: "", brand: "", status: "ACTIVE" },
  })

  useEffect(() => { document.title = "Do Not Email · MasterDB" }, [])
  useEffect(() => {
    if (can("DO_NOT_EMAIL:VIEW")) api<BrandOption[]>("/api/v1/brands/options").then(setBrands, () => setBrands([]))
  }, [can])

  if (!can("DO_NOT_EMAIL:VIEW")) return <Forbidden module="Do Not Email" />

  const f = t.filters
  const exportHref = `/api/v1/do-not-email/export?${new URLSearchParams(Object.entries({ ...f, q: t.query })
    .filter(([, v]) => !!v) as [string, string][])}`
  const columns: Column<Block>[] = [
    {
      key: "email", header: "Email", sortField: "email",
      render: (b) => b.contactId
        ? <Link href={`/contacts/${b.contactId}`} className="mono" style={{ fontWeight: 600, wordBreak: "break-all" }}>{b.email}</Link>
        : <span className="mono" style={{ wordBreak: "break-all" }}>{b.email}</span>,
    },
    {
      key: "reason", header: "Reason", sortField: "reason",
      render: (b) => <span className={`pill ${b.scope === "GLOBAL" ? "red" : "amber"}`}>{REASON_LABELS[b.reason] ?? b.reason}</span>,
    },
    { key: "scope", header: "Applies to", sortField: "scope", render: (b) => scopeText(b) },
    {
      key: "note", header: "Why", className: "small",
      render: (b) => <span className="cell2">{b.note ?? <span className="muted">—</span>}<span>{SOURCE_LABELS[b.source] ?? b.source}</span></span>,
    },
    {
      key: "created", header: "Blocked", sortField: "createdAt",
      render: (b) => <span className="cell2">{when(b.createdAt)}<span>{b.createdBy ?? ""}</span></span>,
    },
    ...(f.status !== "ACTIVE" ? [{
      key: "removed", header: "Removed", sortField: "removedAt",
      render: (b: Block) => b.active ? <span className="pill green">Active</span>
        : <span className="cell2">{when(b.removedAt)}<span>{[b.removedBy, b.removedNote].filter(Boolean).join(" · ")}</span></span>,
    }] : []),
    {
      key: "actions", header: <span className="sr-only">Actions</span>, className: "actions-cell",
      render: (b) => canRemove(b, can)
        ? <button className="btn sm" onClick={() => setRemoving(b)} aria-label={`Remove the block on ${b.email}`}><Undo2 />Remove</button>
        : null,
    },
  ]

  return (
    <div className="page">
      <div className="page-head">
        <h1>Do Not Email</h1>
        {t.data && <span className="meta">{count(t.data.totalItems)} {t.filtered ? "matching" : `blocked in ${me.workspace?.name ?? "this workspace"}`}</span>}
        <div className="actions">
          {can("DO_NOT_EMAIL:EXPORT") && <a className="btn" href={exportHref} download><Download />Export CSV</a>}
          {can("DO_NOT_EMAIL:CREATE") && <button className="btn primary" onClick={() => setAdding(true)}><Plus />Block an address</button>}
        </div>
      </div>
      <p className="muted" style={{ margin: "-0.375rem 0 1.125rem", maxWidth: "47.5rem" }}>
        Addresses that must never be emailed. Hard bounces, complaints and spam traps block an address in every business
        (our own SMTP check adds hard bounces when a mailbox doesn&apos;t exist); an unsubscribe blocks one brand or this
        business only. Removing a block needs a reason; only the Owner removes a global one.
      </p>
      <DataTable
        filters={<>
          <SelectField className={`filter ${f.scope ? "on" : ""}`} aria-label="Applies to" value={f.scope ?? ""} onChange={(e) => t.setFilter("scope", e.target.value)}>
            <option value="">Applies to: All</option>
            <option value="GLOBAL">All businesses</option>
            <option value="WORKSPACE">This business</option>
            <option value="BRAND">One brand</option>
          </SelectField>
          <SelectField className={`filter ${f.reason ? "on" : ""}`} aria-label="Reason" value={f.reason ?? ""} onChange={(e) => t.setFilter("reason", e.target.value)}>
            <option value="">Reason: All</option>
            {Object.entries(REASON_LABELS).map(([k, l]) => <option key={k} value={k}>Reason: {l}</option>)}
          </SelectField>
          <SelectField className={`filter ${f.brand ? "on" : ""}`} aria-label="Brand" value={f.brand ?? ""} onChange={(e) => t.setFilter("brand", e.target.value)}>
            <option value="">Brand: All</option>
            {brands.map((b) => <option key={b.publicId} value={b.publicId}>Brand: {b.name}</option>)}
          </SelectField>
          <SelectField className={`filter ${f.status !== "ACTIVE" ? "on" : ""}`} aria-label="Status" value={f.status ?? "ACTIVE"} onChange={(e) => t.setFilter("status", e.target.value)}>
            <option value="ACTIVE">Active blocks</option>
            <option value="REMOVED">Removed blocks</option>
            <option value="ALL">Active and removed</option>
          </SelectField>
        </>}
        table={t}
        label="Do Not Email"
        columns={columns}
        rowKey={(b) => b.publicId}
        rowClassName={(b) => (b.active ? undefined : "muted")}
        search={{ placeholder: "Search by email", label: "Search blocked addresses" }}
        errorTitle="Couldn't load the Do Not Email list"
        empty={(d) => {
          if (d.totalItems > 0) return null
          if (t.filtered) {
            return <EmptyState icon={<Search />} title="Nothing matches" text="Try another search or clear the filters."
              action={<button className="btn" onClick={t.clearFilters}>Clear filters</button>} />
          }
          return <EmptyState icon={<Ban />} title="No blocked address"
            text="Unsubscribes, hard bounces and complaints will show here."
            action={can("DO_NOT_EMAIL:CREATE") && <button className="btn primary" onClick={() => setAdding(true)}><Plus />Block an address</button>} />
        }}
      />
      {adding && <AddBlockSheet onClose={() => setAdding(false)}
        onAdded={(b, created) => { setAdding(false); toast(created ? `${b.email} blocked` : "Already blocked there"); t.reload() }} />}
      {removing && <RemoveBlockDialog block={removing} onClose={() => setRemoving(null)}
        onRemoved={(b) => { setRemoving(null); toast(`Block removed for ${b.email}`); t.reload() }} />}
    </div>
  )
}
