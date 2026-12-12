"use client"

import { Globe, KeyRound, Pencil, PlugZap, Plus, Search, Trash2 } from "lucide-react"
import { useEffect, useState } from "react"

import { ConfirmDialog, SheetForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { type Column, DataTable } from "@/components/md/data-table"
import { EmptyState, Forbidden } from "@/components/md/states"
import { hasText, useLocalTable } from "@/components/md/use-local-table"
import { useToast } from "@/components/md/toast"
import { FieldError } from "@/components/md/ui"
import { api, ApiError, describe } from "@/lib/api"
import { NAMECHEAP_ERRORS } from "@/lib/activity"
import { when } from "@/lib/format"
import { type AccountInput, canSave, emptyInput, inputFrom, type NamecheapAccountItem } from "@/lib/namecheap"
import type { NamecheapTestResult } from "@/lib/types"

const PATH = "/api/v1/dns/namecheap/accounts"
const loadAccounts = () => api<NamecheapAccountItem[]>(PATH)
const matchAccount = (a: NamecheapAccountItem, q: string, f: Record<string, string>) =>
  (!f.env || a.environment === f.env) && hasText(q, a.label, a.apiUser, a.username, a.clientIp)
const ACCOUNT_SORT: Record<string, (a: NamecheapAccountItem, b: NamecheapAccountItem) => number> = {
  label: (a, b) => a.label.localeCompare(b.label),
  apiUser: (a, b) => a.apiUser.localeCompare(b.apiUser),
  domainCount: (a, b) => a.domainCount - b.domainCount,
}

/**
 * Namecheap accounts (several, as in the old app). Each API key is
 * write-only: it can be set or replaced, never seen. An account that domains
 * use can't be deleted until they are moved or unlinked (on their page).
 */
export default function NamecheapAccountsPage() {
  const { can } = useSession()
  const toast = useToast()
  const [editing, setEditing] = useState<NamecheapAccountItem | "new" | null>(null)
  const [removing, setRemoving] = useState<NamecheapAccountItem | null>(null)
  const [testing, setTesting] = useState<string | null>(null)
  const [results, setResults] = useState<Record<string, NamecheapTestResult>>({})
  const t = useLocalTable<NamecheapAccountItem>({ load: loadAccounts, enabled: can("DNS:VIEW"), match: matchAccount,
    filters: { env: "" }, sorters: ACCOUNT_SORT })
  const accounts = t.all
  const load = t.refresh

  useEffect(() => { document.title = "Namecheap accounts · MasterDB" }, [])

  if (!can("DNS:VIEW")) return <Forbidden module="DNS management" />

  async function runTest(a: NamecheapAccountItem) {
    setTesting(a.publicId)
    try {
      const r = await api<NamecheapTestResult>(`${PATH}/${a.publicId}/test`, { method: "POST" })
      setResults((all) => ({ ...all, [a.publicId]: r }))
      toast(r.ok ? `${a.label}: connected` : `${a.label}: ${NAMECHEAP_ERRORS[r.code ?? ""] ?? "failed"}`, r.ok ? undefined : "bad")
      load()
    } catch (e) {
      toast(describe(e), "bad")
    } finally {
      setTesting(null)
    }
  }

  async function remove(a: NamecheapAccountItem) {
    // A 409 (domains still use it) stays in the dialog with the backend's reason.
    await api(`${PATH}/${a.publicId}`, { method: "DELETE" })
    toast(`${a.label} removed`)
    load()
  }

  const clientIp = accounts?.find((a) => !a.customClientIp)?.clientIp
  const columns: Column<NamecheapAccountItem>[] = [
    { key: "label", header: "Label", sortField: "label", skel: "two", render: (a) => <span className="cell2"><b>{a.label}</b><span><KeyRound size={12} /> key saved, never shown</span></span> },
    { key: "user", header: "API user", sortField: "apiUser", skel: "two", render: (a) => <span className="cell2"><b className="mono">{a.apiUser}</b>{a.username !== a.apiUser && <span className="mono">{a.username}</span>}</span> },
    { key: "env", header: "Environment", skel: "badge", render: (a) => <span className={`pill ${a.environment === "sandbox" ? "amber" : "grey"}`}>{a.environment === "sandbox" ? "Sandbox" : "Production"}</span> },
    { key: "ip", header: "Client IP", skel: "two", render: (a) => <span className="cell2"><b className="mono">{a.clientIp}</b><span>{a.customClientIp ? "own IP" : "server's IP"}</span></span> },
    { key: "domains", header: "Domains", sortField: "domainCount", className: "num", render: (a) => a.domainCount },
    { key: "test", header: "Last test", skel: "badge", render: (a) => {
      const r = results[a.publicId]
      const last = r ? { ok: r.ok, message: r.message, at: undefined } : a.lastTest
      return last ? <span className="row-actions">
        <span className={`pill ${last.ok ? "green" : "red"}`}>{last.ok ? "Connected" : NAMECHEAP_ERRORS[r?.code ?? ""] ?? "Failed"}</span>
        <span className="small muted" title={last.message}>{last.at ? when(last.at) : last.message}</span>
      </span> : <span className="muted">Not tested</span>
    } },
    { key: "actions", header: "", render: (a) => <span className="row-actions">
      {can("DNS:RUN") && (
        <button className="btn sm" onClick={() => runTest(a)} disabled={!!testing} aria-label={`Test ${a.label}`}><PlugZap />Test</button>
      )}
      {can("DNS:EDIT") && <button className="btn sm" onClick={() => setEditing(a)} aria-label={`Edit ${a.label}`}><Pencil />Edit</button>}
      {can("DNS:DELETE") && <button className="btn sm icon-only text-danger" onClick={() => setRemoving(a)} aria-label={`Delete ${a.label}`} title="Delete"><Trash2 /></button>}
    </span> },
  ]
  return (
    <div className="page">
      <div className="page-head">
        <h1>{accounts ? `${accounts.length} Namecheap account${accounts.length === 1 ? "" : "s"}` : "Namecheap accounts"}</h1>
        <div className="actions">
          {can("DNS:EDIT") && <button className="btn primary" onClick={() => setEditing("new")}><Plus />Add account</button>}
        </div>
      </div>

      <DataTable table={t} label="Namecheap accounts" columns={columns} rowKey={(a) => a.publicId}
        rowBusy={(a) => (testing === a.publicId ? { label: "Testing…" } : null)}
        filters={<SelectField className={`filter ${t.filters.env ? "on" : ""}`} aria-label="Environment" value={t.filters.env ?? ""} onChange={(e) => t.setFilter("env", e.target.value)}>
          <option value="">Environment: All</option>
          <option value="production">Environment: Production</option>
          <option value="sandbox">Environment: Sandbox</option>
        </SelectField>}
        search={{ placeholder: "Search by label or API user", label: "Search accounts" }}
        errorTitle="Couldn't load the Namecheap accounts"
        empty={(d) => {
          if (d.totalItems > 0) return null
          if (t.filtered) return <EmptyState icon={<Search />} title="No accounts match" text="Try another search or clear the filters."
            action={<button className="btn" onClick={t.clearFilters}>Clear filters</button>} />
          return <EmptyState icon={<Globe />} title="No Namecheap account yet"
            text={<>Add the API user and API key from Namecheap (Profile → Tools → Namecheap API Access). Turn API access
              on there and whitelist this server&apos;s IP.</>}
            action={can("DNS:EDIT") && <button className="btn primary" onClick={() => setEditing("new")}><Plus />Add account</button>} />
        }} />
      <p className="help" style={{ marginTop: "0.75rem" }}>
        Namecheap only answers calls from whitelisted IPs{clientIp ? <> (this server sends <b className="mono">{clientIp}</b>)</> : null}.
        From a PC the test fails with &quot;IP not whitelisted&quot;; test on the live server after deploy.
      </p>

      {editing && (
        <AccountForm account={editing === "new" ? null : editing} onClose={() => setEditing(null)}
          onSaved={(a, added) => { load(); toast(added ? `${a.label} added` : `${a.label} saved`) }} />
      )}
      <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} danger icon={<Trash2 />}
        title={`Remove ${removing?.label ?? ""}?`}
        text={removing && removing.domainCount > 0
          ? `${removing.domainCount} domain${removing.domainCount === 1 ? " uses" : "s use"} this account. Move them to another account or unlink them on their domain page first.`
          : "Its saved API key is deleted. Domains stay in MasterDB."}
        confirmLabel="Remove account" onConfirm={() => removing ? remove(removing) : undefined} />
    </div>
  )
}

/** Mounted only while open, so every opening starts fresh with an empty key field. */
function AccountForm(props: { account: NamecheapAccountItem | null; onClose: () => void;
  onSaved: (a: NamecheapAccountItem, added: boolean) => void }) {
  const adding = props.account === null
  const [input, setInput] = useState<AccountInput>(() => props.account ? inputFrom(props.account) : emptyInput())
  const [fieldErr, setFieldErr] = useState<ApiError | null>(null)
  const set = (key: keyof AccountInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setInput((v) => ({ ...v, [key]: e.target.value }))

  async function submit() {
    setFieldErr(null)
    try {
      const saved = await api<NamecheapAccountItem>(adding ? PATH : `${PATH}/${props.account!.publicId}`,
        { method: adding ? "POST" : "PUT", body: input })
      props.onSaved(saved, adding)
    } catch (e) {
      if (e instanceof ApiError && e.fields.length) {
        setFieldErr(e)
        return false
      }
      throw e
    }
  }

  const err = (f: string) => fieldErr?.field(f)
  const text = (id: keyof AccountInput, label: React.ReactNode, extra: { placeholder?: string; className?: string } = {}) => (
    <div className="field">
      <label className="label" htmlFor={`nc-${id}`}>{label}</label>
      <input id={`nc-${id}`} className={`input ${extra.className ?? ""} ${err(id) ? "invalid" : ""}`} value={input[id]}
        placeholder={extra.placeholder} autoComplete="off" spellCheck={false} onChange={set(id)} />
      {err(id) && <FieldError text={err(id)!} />}
    </div>
  )

  return (
    <SheetForm open onClose={props.onClose} onSubmit={submit}
      title={adding ? "Add Namecheap account" : `Edit ${props.account!.label}`}
      text={adding ? "From Namecheap: Profile → Tools → Namecheap API Access." : "Leave the key empty to keep the saved one."}
      submitLabel={adding ? "Add account" : "Save"} canSubmit={canSave(input, adding)}>
      {text("label", "Label", { placeholder: "e.g. Main, Client A" })}
      {text("apiUser", "API user", { placeholder: "Namecheap API user" })}
      {text("username", <>Username <span className="muted">(optional, usually the API user)</span></>, { placeholder: "Namecheap username" })}
      <div className="field">
        <label className="label" htmlFor="nc-apiKey">{adding ? "API key" : "New API key (optional)"}</label>
        <input id="nc-apiKey" className={`input mono ${err("apiKey") ? "invalid" : ""}`} type="password" value={input.apiKey}
          autoComplete="new-password" spellCheck={false} onChange={set("apiKey")}
          placeholder={adding ? "" : "Saved key kept unless you paste a new one"} />
        {err("apiKey") ? <FieldError text={err("apiKey")!} /> : <span className="help">Stored encrypted. Nobody can read it back, not even here.</span>}
      </div>
      {text("clientIp", <>Client IP <span className="muted">(optional, empty = this server&apos;s IP)</span></>, { placeholder: "IPv4 whitelisted at Namecheap", className: "mono" })}
      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="nc-environment">Environment</label>
        <SelectField id="nc-environment" value={input.environment} onChange={set("environment")}>
          <option value="production">Production</option>
          <option value="sandbox">Sandbox (api.sandbox.namecheap.com)</option>
        </SelectField>
        {err("environment") && <FieldError text={err("environment")!} />}
      </div>
    </SheetForm>
  )
}
