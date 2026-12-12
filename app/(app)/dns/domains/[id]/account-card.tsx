"use client"

import { Link2, Link2Off, LoaderCircle } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { ConfirmDialog } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { useToast } from "@/components/md/toast"
import { Banner } from "@/components/md/ui"
import { api, describe } from "@/lib/api"
import type { NamecheapAccountItem, WithAccount } from "@/lib/namecheap"
import type { DomainItem } from "@/lib/types"

type Domain = DomainItem & WithAccount

/**
 * The Namecheap account this domain's records are read and written through.
 * Link (a domain added by hand), move to another account, or unlink. The
 * backend checks that the account really lists the domain.
 */
export function AccountCard({ domain, onChanged }: { domain: Domain; onChanged: (d: Domain) => void }) {
  const { can } = useSession()
  const toast = useToast()
  const [accounts, setAccounts] = useState<NamecheapAccountItem[] | null>(null)
  const [choice, setChoice] = useState(domain.namecheapAccount?.publicId ?? "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [unlinking, setUnlinking] = useState(false)
  const current = domain.namecheapAccount

  useEffect(() => {
    api<NamecheapAccountItem[]>("/api/v1/dns/namecheap/accounts").then(setAccounts, () => setAccounts([]))
  }, [])

  async function save(accountId: string | null) {
    setBusy(true)
    setError(null)
    try {
      const d = await api<Domain>(`/api/v1/dns/domains/${domain.publicId}/account`, { method: "PUT", body: { accountId } })
      onChanged(d)
      setChoice(d.namecheapAccount?.publicId ?? "")
      toast(accountId ? `${domain.name} now uses ${d.namecheapAccount?.label ?? "that account"}` : `${domain.name} unlinked`)
    } catch (e) {
      setError(e)
      if (accountId === null) throw e
    } finally {
      setBusy(false)
    }
  }

  const editable = can("DNS:EDIT") && accounts !== null && accounts.length > 0
  return (
    <div className="card" style={{ marginTop: "1rem" }}>
      <div className="card-head"><h2>Namecheap account</h2></div>
      <div className="card-pad">
        <p style={{ marginBottom: "0.75rem" }}>
          {current
            ? <>Records are read and written through <b>{current.label}</b>.</>
            : <>Not linked: its records can&apos;t be written. DNS health still works.</>}
        </p>
        {error ? <Banner tone="red" title="That didn't work" style={{ marginBottom: "0.75rem" }}>{describe(error)}</Banner> : null}
        {editable && (
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
            <SelectField aria-label="Namecheap account" value={choice} onChange={(e) => setChoice(e.target.value)} disabled={busy}
              style={{ minWidth: "13.75rem" }}>
              <option value="">Choose an account</option>
              {accounts!.map((a) => <option key={a.publicId} value={a.publicId}>{a.label} · {a.apiUser}</option>)}
            </SelectField>
            <button className="btn" disabled={busy || !choice || choice === current?.publicId} onClick={() => save(choice)}>
              {busy ? <LoaderCircle className="spin" /> : <Link2 />}{current ? "Move" : "Link"}
            </button>
            {current && (
              <button className="btn text-danger" disabled={busy} onClick={() => setUnlinking(true)}><Link2Off />Unlink</button>
            )}
          </div>
        )}
        {can("DNS:EDIT") && accounts?.length === 0 && (
          <p className="muted small">No Namecheap account yet. <Link href="/dns/namecheap">Add one</Link> to link this domain.</p>
        )}
      </div>
      <ConfirmDialog open={unlinking} onClose={() => setUnlinking(false)} icon={<Link2Off />}
        title={`Unlink ${domain.name}?`}
        text={`Its records can't be written until it is linked again. Nothing changes at Namecheap.${current ? ` Needed before ${current.label} can be removed.` : ""}`}
        confirmLabel="Unlink" onConfirm={() => save(null)} />
    </div>
  )
}
