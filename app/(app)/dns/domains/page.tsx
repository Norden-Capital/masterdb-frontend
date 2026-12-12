"use client"

import { Globe, Plus, RefreshCw, Search, Trash2 } from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"

import { type Column, DataTable } from "@/components/md/data-table"
import { ConfirmDialog } from "@/components/md/dialogs"
import { useSession } from "@/components/md/session"
import { EmptyState, Forbidden } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { useAddSheet } from "@/components/md/use-add-sheet"
import { useTableQuery } from "@/components/md/use-table-query"
import { api, ApiError, describe } from "@/lib/api"
import { expiryInfo } from "@/lib/dns"
import { when } from "@/lib/format"
import { count } from "@/lib/table"
import { type NamecheapAccountItem, type WithAccount } from "@/lib/namecheap"
import type { DomainItem as BaseDomainItem } from "@/lib/types"
import { Banner } from "@/components/md/ui"
import { SelectField } from "@/components/md/select-field"
import { HealthPill } from "./health-pill"
import { AddDomainSheet } from "../add-domain-sheet"

type DomainItem = BaseDomainItem & WithAccount

/** A delete the backend refused because servers use the domain (409 DOMAIN_IN_USE). */
type Refused = { name: string; message: string }

/** DNS job 2: every domain, by hand or from Namecheap, with search, filters, sort and delete. */
export default function DomainListPage() {
  const { can } = useSession()
  const [adding, setAdding] = useAddSheet()
  const toast = useToast()
  const t = useTableQuery<DomainItem>({
    path: "/api/v1/dns/domains", enabled: can("DNS:VIEW"), sort: { field: "name", dir: "asc" },
    filters: { source: "", health: "", expiry: "", account: "" },
  })
  const [confirm, setConfirm] = useState<DomainItem[] | null>(null)
  const [refused, setRefused] = useState<Refused[]>([])
  const [accounts, setAccounts] = useState<NamecheapAccountItem[]>([])
  const today = useMemo(() => new Date(), [])

  useEffect(() => { document.title = "Domains · MasterDB" }, [])
  useEffect(() => {
    if (can("DNS:VIEW")) api<NamecheapAccountItem[]>("/api/v1/dns/namecheap/accounts").then(setAccounts, () => {})
  }, [can])

  if (!can("DNS:VIEW")) return <Forbidden module="DNS management" />

  /**
   * One call per domain, as before: domains a server uses are skipped and
   * listed in a banner with their servers; the free ones are deleted.
   */
  async function remove(list: DomainItem[]) {
    let ok = 0
    const blocked: Refused[] = []
    for (const d of list) {
      try {
        await api(`/api/v1/dns/domains/${d.publicId}`, { method: "DELETE" })
        ok++
      } catch (e) {
        if (e instanceof ApiError && e.code === "DOMAIN_IN_USE") {
          blocked.push({ name: d.name, message: e.detail })
        } else {
          toast(`${d.name}: ${describe(e)}`, "bad")
        }
      }
    }
    setRefused(blocked)
    if (ok) toast(`${ok} domain${ok === 1 ? "" : "s"} deleted`)
    if (blocked.length) toast(`${blocked.length} not deleted: in use by a server`, "bad")
    t.reload()
  }

  async function recheck(list: DomainItem[]) {
    let problems = 0
    for (const d of list) {
      try {
        const r = await api<{ status?: string }>(`/api/v1/dns/domains/${d.publicId}/health/check`, { method: "POST" })
        if (r.status !== "OK") problems++
      } catch (e) {
        toast(`${d.name}: ${describe(e)}`, "bad")
      }
    }
    toast(`${list.length} domain${list.length === 1 ? "" : "s"} re-checked${problems ? `, ${problems} not all good` : ""}`,
      problems ? "bad" : undefined)
    t.reload()
  }

  const columns: Column<DomainItem>[] = [
    {
      key: "name", header: "Domain", sortField: "name",
      render: (d) => <Link className="mono" href={`/dns/domains/${d.publicId}`} style={{ fontWeight: 600 }}>{d.name}</Link>,
    },
    {
      key: "source", header: "Source", sortField: "source",
      render: (d) => <span className={`pill ${d.source === "NAMECHEAP" ? "blue" : "grey"}`}>{d.source === "NAMECHEAP" ? "Namecheap" : "Manual"}</span>,
    },
    {
      key: "health", header: "DNS health", sortField: "healthStatus", className: "cell2",
      render: (d) => <><HealthPill status={d.healthStatus} />{d.healthCheckedAt && <span>{when(d.healthCheckedAt)}</span>}</>,
    },
    {
      key: "expires", header: "Expires", sortField: "expiresAt",
      render: (d) => {
        const e = expiryInfo(d, today)
        return d.expiresAt ? <span className={`pill ${e.tone}`}>{e.label}</span> : <span className="muted">—</span>
      },
    },
    {
      key: "renew", header: "Auto-renew",
      render: (d) => d.source === "NAMECHEAP" ? (d.autoRenew ? "On" : "Off") : <span className="muted">—</span>,
    },
    {
      key: "account", header: "Namecheap account",
      render: (d) => d.namecheapAccount ? d.namecheapAccount.label : <span className="muted">Not linked</span>,
    },
    { key: "created", header: "Added", sortField: "createdAt", render: (d) => when(d.createdAt) },
  ]

  const f = t.filters
  return (
    <div className="page">
      <div className="page-head">
        <h1>{t.data ? `${count(t.data.totalItems)} Domain${t.data.totalItems === 1 ? "" : "s"}` : "Domains"}</h1>
        {t.data && <span className="meta">{t.filtered ? "matching" : "in MasterDB"}</span>}
        <div className="actions">
          {can("DNS:CREATE") && <button className="btn primary" onClick={() => setAdding(true)}><Plus />Add domain</button>}
        </div>
      </div>
      {refused.length > 0 && (
        <Banner tone="red" title={`${refused.length} domain${refused.length === 1 ? " was" : "s were"} not deleted: a server uses ${refused.length === 1 ? "it" : "them"}`}
          style={{ marginBottom: "0.75rem" }}>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.125rem" }}>
            {refused.map((r) => <li key={r.name}><b className="mono">{r.name}</b>: {r.message}</li>)}
          </ul>
          <button className="btn" style={{ marginTop: "0.375rem" }} onClick={() => setRefused([])}>Dismiss</button>
        </Banner>
      )}
      <DataTable
        filters={<>
        <SelectField className={`filter ${f.source ? "on" : ""}`} aria-label="Source" value={f.source ?? ""}
          onChange={(e) => t.setFilter("source", e.target.value)}>
          <option value="">Source: All</option>
          <option value="NAMECHEAP">Source: Namecheap</option>
          <option value="MANUAL">Source: Manual</option>
        </SelectField>
        <SelectField className={`filter ${f.health ? "on" : ""}`} aria-label="DNS health" value={f.health ?? ""}
          onChange={(e) => t.setFilter("health", e.target.value)}>
          <option value="">Health: All</option>
          <option value="OK">Health: All good</option>
          <option value="PROBLEM">Health: Problems</option>
          <option value="ERROR">Health: Lookup failed</option>
          <option value="UNCHECKED">Health: Not checked</option>
        </SelectField>
        <SelectField className={`filter ${f.expiry ? "on" : ""}`} aria-label="Expiry" value={f.expiry ?? ""}
          onChange={(e) => t.setFilter("expiry", e.target.value)}>
          <option value="">Expiry: All</option>
          <option value="EXPIRED">Expiry: Expired</option>
          <option value="DAYS_30">Expiry: Within 30 days</option>
          <option value="DAYS_90">Expiry: Within 90 days</option>
          <option value="UNKNOWN">Expiry: Unknown</option>
        </SelectField>
        {accounts.length > 1 && (
          <SelectField className={`filter ${f.account ? "on" : ""}`} aria-label="Namecheap account" value={f.account ?? ""}
            onChange={(e) => t.setFilter("account", e.target.value)}>
            <option value="">Account: All</option>
            {accounts.map((a) => <option key={a.publicId} value={a.publicId}>Account: {a.label}</option>)}
          </SelectField>
        )}
        </>}
        table={t}
        label="Domains"
        columns={columns}
        rowKey={(d) => d.publicId}
        rowLabel={(d) => d.name}
        selectable={can("DNS:DELETE") || can("DNS:RUN") ? () => true : undefined}
        search={{ placeholder: "Search domains", label: "Search domains" }}
        errorTitle="Couldn't load domains"
        empty={(d) => {
          if (d.totalItems > 0) return null
          if (t.filtered) {
            return <EmptyState icon={<Search />} title="No domains match" text="Try another name or clear the filters."
              action={<button className="btn" onClick={t.clearFilters}>Clear filters</button>} />
          }
          return <EmptyState icon={<Globe />} title="No domains yet"
            text="Add one by hand, or fetch the domains on the Namecheap account."
            action={can("DNS:CREATE") && <button className="btn primary" onClick={() => setAdding(true)}><Plus />Add domain</button>} />
        }}
        bulkActions={(chosen) => (
          <>
            {can("DNS:RUN") && <button className="btn" onClick={() => recheck(chosen)}><RefreshCw />Re-check DNS</button>}
            {can("DNS:DELETE") && <button className="btn text-danger" onClick={() => setConfirm(chosen)}><Trash2 />Delete</button>}
          </>
        )}
      />
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} danger icon={<Trash2 />}
        title={confirm?.length === 1 ? `Delete ${confirm[0].name}?` : `Delete ${confirm?.length ?? 0} domains?`}
        text="They're removed from MasterDB with their health results and record snapshots. Nothing changes at Namecheap or in public DNS."
        confirmLabel={confirm?.length === 1 ? "Delete domain" : `Delete ${confirm?.length ?? 0} domains`}
        onConfirm={() => confirm ? remove(confirm) : undefined} />
      {can("DNS:CREATE") && <AddDomainSheet open={adding} onClose={() => setAdding(false)} onAdded={t.reload} />}
    </div>
  )
}

