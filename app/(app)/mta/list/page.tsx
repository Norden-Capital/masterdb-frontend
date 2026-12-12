"use client"

import { Mails, PackagePlus, RefreshCw, Search, ServerCog, Trash2 } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { ConfirmDialog } from "@/components/md/dialogs"
import { useSession } from "@/components/md/session"
import { type Column, DataTable } from "@/components/md/data-table"
import { SelectField } from "@/components/md/select-field"
import { EmptyState, Forbidden } from "@/components/md/states"
import { hasText, useLocalTable } from "@/components/md/use-local-table"
import { useToast } from "@/components/md/toast"
import { Banner } from "@/components/md/ui"
import { api, describe } from "@/lib/api"
import { when } from "@/lib/format"
import type { MtaItem } from "@/lib/types"
import { ServicePill } from "../service-pill"

const loadMtas = () => api<MtaItem[]>("/api/v1/mta/servers")
const mtaState = (m: MtaItem) => !m.status ? "unread"
  : m.message || m.connectionStatus === "KEY_CHANGED" || m.status.services.some((x) => x.state !== "active") ? "problem" : "ok"
const matchMta = (m: MtaItem, q: string, f: Record<string, string>) =>
  (!f.state || mtaState(m) === f.state) && hasText(q, m.name, m.ip, m.domain)
const MTA_SORT: Record<string, (a: MtaItem, b: MtaItem) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  domain: (a, b) => (a.domain ?? "").localeCompare(b.domain ?? ""),
  checkedAt: (a, b) => (a.checkedAt ?? "").localeCompare(b.checkedAt ?? ""),
}

/** Server management job 5: every server with an MTA, its service states and versions (last read over SSH). */
export default function MtaListPage() {
  const { can } = useSession()
  const toast = useToast()
  const [fresh, setFresh] = useState<Record<string, MtaItem>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [removing, setRemoving] = useState<MtaItem | null>(null)
  const t = useLocalTable<MtaItem>({ load: loadMtas, enabled: can("MTA:VIEW"), match: matchMta, sorters: MTA_SORT })
  const list = t.all
  useEffect(() => { document.title = "MTA list · MasterDB" }, [])

  if (!can("MTA:VIEW")) return <Forbidden module="MTA" />

  async function refresh(items: MtaItem[]) {
    for (const m of items) {
      setBusy(m.serverId)
      try {
        const got = await api<MtaItem>(`/api/v1/mta/servers/${m.serverId}/status`, { method: "POST" })
        setFresh((f) => ({ ...f, [got.serverId]: got }))
      } catch (e) {
        toast(`${m.name}: ${describe(e)}`, "bad")
      }
    }
    setBusy(null)
    setFresh({})
    t.refresh()
  }

  async function remove(m: MtaItem) {
    await api(`/api/v1/mta/servers/${m.serverId}`, { method: "DELETE" })
    toast(`${m.name} removed from the MTA list`)
    t.refresh()
  }

  const columns = (got: Record<string, MtaItem>): Column<MtaItem>[] => [
    { key: "server", header: "Server", sortField: "name", skel: "two", render: (m) => <span className="cell2"><b>{m.name}</b><span className="mono">{m.ip}</span></span> },
    { key: "domain", header: "Domain", sortField: "domain", className: "mono", render: (m) => <>{m.domain ?? "—"}{m.webmail && <span className="muted small"> + webmail</span>}</> },
    { key: "services", header: "Services", skel: "badges", render: (row) => {
      const m = got[row.serverId] ?? row
      return <>{m.status
        ? <span className="row-actions">{m.status.services.map((x) => <ServicePill key={x.name} name={x.name} state={x.state} />)}</span>
        : <span className="muted">Not read yet</span>}
        {m.message && <span className="small text-danger"> {m.message}</span>}
        {m.connectionStatus === "KEY_CHANGED" && <span className="small text-danger"> Blocked: host key changed</span>}</>
    } },
    { key: "versions", header: "Versions", className: "small", render: (row) => {
      const m = got[row.serverId] ?? row
      return m.status ? Object.entries(m.status.versions).map(([k, v]) => <span key={k}><span className="muted">{k}</span> {v} </span>) : "—"
    } },
    { key: "queue", header: "Queue", className: "num", render: (row) => (got[row.serverId] ?? row).status?.queue ?? "—" },
    { key: "read", header: "Read", sortField: "checkedAt", className: "small", skel: "date", render: (row) => when((got[row.serverId] ?? row).checkedAt) },
    { key: "actions", header: "", render: (m) => <span className="row-actions">
      <button className="btn sm icon-only" disabled={!!busy} onClick={() => refresh([m])} aria-label={`Refresh ${m.name}`} title="Refresh"><RefreshCw /></button>
      <Link className="btn sm" href={`/mta/manager?server=${m.serverId}`}><ServerCog />Manage</Link>
      {can("MTA:DELETE") && <button className="btn sm icon-only text-danger" onClick={() => setRemoving(m)} aria-label={`Remove ${m.name}`} title="Remove"><Trash2 /></button>}
    </span> },
  ]

  return (
    <div className="page">
      <div className="page-head">
        <h1>{list ? `${list.length} MTA${list.length === 1 ? "" : "s"}` : "MTA list"}</h1>
        <div className="actions">
          {list && list.length > 0 && <button className="btn" disabled={!!busy} onClick={() => refresh(list)}><RefreshCw />Refresh all</button>}
          {can("MTA:CREATE") && <Link className="btn primary" href="/mta/install"><PackagePlus />Install MTA</Link>}
        </div>
      </div>
      <DataTable table={t} label="MTAs" columns={columns(fresh)} rowKey={(m) => m.serverId}
        rowBusy={(m) => (busy === m.serverId ? { label: "Reading over SSH…" } : null)}
        filters={<SelectField className={`filter ${t.filters.state ? "on" : ""}`} aria-label="State" value={t.filters.state ?? ""} onChange={(e) => t.setFilter("state", e.target.value)}>
          <option value="">State: All</option>
          <option value="ok">State: All services running</option>
          <option value="problem">State: Needs a look</option>
          <option value="unread">State: Not read yet</option>
        </SelectField>}
        search={{ placeholder: "Search by server, IP or domain", label: "Search MTAs" }}
        errorTitle="Couldn't load the MTA list"
        empty={(d) => {
          if (d.totalItems > 0) return null
          if (t.filtered) return <EmptyState icon={<Search />} title="No MTAs match" text="Try another search or clear the filters."
            action={<button className="btn" onClick={t.clearFilters}>Clear filters</button>} />
          return <EmptyState icon={<Mails />} title="No MTA yet" text="Install one on a connected server with a linked domain."
            action={can("MTA:CREATE") && <Link className="btn primary" href="/mta/install"><PackagePlus />Install MTA</Link>} />
        }} />
      {list && list.length > 0 && <Banner tone="blue" title="States are read over SSH" style={{ marginTop: "1rem" }}>
        <p>&quot;Read&quot; is when MasterDB last asked the server; Refresh asks again. Nothing is guessed in between.</p></Banner>}
      <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} danger icon={<Trash2 />}
        title={`Remove ${removing?.name ?? ""} from the MTA list?`}
        text="MasterDB forgets this MTA. Nothing changes on the server: the mail services keep running. Install MTA brings it back."
        confirmLabel="Remove from list" onConfirm={() => removing ? remove(removing) : undefined} />
    </div>
  )
}
