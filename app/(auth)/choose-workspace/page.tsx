"use client"

import { Building2, LoaderCircle } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { AuthCard } from "@/components/md/auth-card"
import { Banner } from "@/components/md/ui"
import { api, ApiError, describe } from "@/lib/api"
import type { Me } from "@/lib/types"
import { preselected, safeNext } from "@/lib/workspaces"

/**
 * After sign-in and 2FA: which business to work in. Shown when the user may
 * use several workspaces (the one used last is preselected) or none yet;
 * with exactly one the sign-in goes straight on. Also where the app sends
 * someone whose workspace was taken away (403 WORKSPACE_REQUIRED).
 */
export default function ChooseWorkspacePage() {
  const router = useRouter()
  const [me, setMe] = useState<Me | null>(null)
  const [pick, setPick] = useState<string | null>(null)
  const [next, setNext] = useState("/")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    document.title = "Choose a workspace · MasterDB"
    api<Me>("/api/v1/auth/me").then((m) => {
      setNext(safeNext(new URLSearchParams(window.location.search).get("next")))
      setMe({ ...m, workspaces: m.workspaces ?? [] })
      setPick(preselected({ ...m, workspaces: m.workspaces ?? [] }))
    }, (e) => {
      if (e instanceof ApiError && e.code === "UNAUTHENTICATED") router.replace("/login")
      else setError(e)
    })
  }, [router])

  async function go(e: React.FormEvent) {
    e.preventDefault()
    if (!pick || busy) return
    setBusy(true)
    setError(null)
    try {
      await api("/api/v1/workspaces/current", { body: { workspaceId: pick } })
      router.replace(next)
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }

  if (!me) {
    return (
      <AuthCard center>
        {error ? <Banner tone="red" title="Couldn't load your workspaces">{describe(error)}</Banner>
          : <p className="muted" aria-busy="true">Loading your workspaces…</p>}
      </AuthCard>
    )
  }

  if (me.workspaces.length === 0) {
    return (
      <AuthCard center>
        <div className="icon-badge orange"><Building2 /></div>
        <h1>No workspace yet</h1>
        <p className="lead">You don&apos;t have access to any business yet, so lists and validation are hidden.</p>
        <Link className="btn primary block" href={next}>Continue</Link>
        <p className="help" style={{ marginTop: "0.875rem" }}>Ask the Owner to give you a workspace. Shared pages, like servers and DNS, still work if you have them.</p>
      </AuthCard>
    )
  }

  return (
    <AuthCard>
      <form onSubmit={go}>
        <h1>Choose a workspace</h1>
        <p className="lead">Each business has its own lists and validation. You can switch later from the top bar.</p>
        {error ? <Banner tone="red" title="Couldn't open this workspace">{describe(error)}</Banner> : null}
        <fieldset className="tpl-list" style={{ marginBottom: "1.5rem" }}>
          <legend className="label">Workspace</legend>
          {me.workspaces.map((w) => (
            <label key={w.publicId} className={pick === w.publicId ? "on" : ""}>
              <input type="radio" name="workspace" value={w.publicId} checked={pick === w.publicId}
                onChange={() => setPick(w.publicId)} />
              <div><b>{w.name}</b>{me.workspace?.publicId === w.publicId && <span> · used last</span>}</div>
            </label>
          ))}
        </fieldset>
        <button className="btn primary block" type="submit" disabled={!pick || busy}>
          {busy ? <><LoaderCircle className="spin" />Opening…</> : "Continue"}
        </button>
      </form>
    </AuthCard>
  )
}
