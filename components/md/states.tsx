"use client"

import { Building2, ChevronLeft, CloudAlert, CloudOff, House, LockKeyhole, LogOut, MapPinOff, RefreshCw, ShieldX } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { AuthCard } from "@/components/md/auth-card"
import { useOptionalSession } from "@/components/md/session"
import { Banner } from "@/components/md/ui"
import { ApiError, describe } from "@/lib/api"

/**
 * 403: the whole window becomes the message (AtlasWings no-access page): no
 * sidebar, no top bar, no page header. Everything behind it is made inert so
 * the keyboard and screen readers stay on it.
 */
export function Forbidden({ module }: { module: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const session = useOptionalSession()
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const changed: Element[] = []
    for (let at: Element | null = node; at && at !== document.body; at = at.parentElement) {
      for (const sibling of Array.from(at.parentElement?.children ?? [])) {
        if (sibling === at || sibling.hasAttribute("inert") || sibling.tagName === "SCRIPT") continue
        sibling.setAttribute("inert", "")
        changed.push(sibling)
      }
    }
    return () => changed.forEach((el) => el.removeAttribute("inert"))
  }, [])
  return (
    <div ref={ref} className="full-screen error-screen" data-state="forbidden">
      <title>{`No access · ${module}`}</title>
      <div className="es-body">
        <ShieldX className="es-ic" aria-hidden="true" />
        <p className="es-code">Error 403</p>
        <h1>You don&apos;t have access to this page</h1>
        <p className="es-text">Your permissions don&apos;t include {module}. Ask the Owner if you need it.</p>
        <div className="es-actions">
          <Link className="btn primary sm" href="/"><House />Go to dashboard</Link>
          {session && session.me.workspaces.length > 1 && (
            <Link className="btn ghost sm" href={`/choose-workspace?next=${encodeURIComponent("/")}`}><Building2 />Switch workspace</Link>
          )}
          {session && (
            <button type="button" className="btn ghost sm" disabled={leaving}
              onClick={() => { setLeaving(true); void session.logout() }}><LogOut />{leaving ? "Logging out…" : "Log out"}</button>
          )}
        </div>
      </div>
    </div>
  )
}

/** 404: the same full screen. */
export function NotFoundBody() {
  const router = useRouter()
  return (
    <AuthCard center>
      <div className="icon-badge orange"><MapPinOff /></div>
      <h1>Page not found</h1>
      <p className="lead">This page doesn&apos;t exist or was moved.</p>
      <Link className="btn primary block" href="/">Go to dashboard</Link>
      <p className="help" style={{ marginTop: "0.875rem" }}>
        <button className="link-btn go-back" onClick={() => router.back()}><ChevronLeft />Go back</button>
      </p>
    </AuthCard>
  )
}

/** Skeleton rows for a loading table (mock 07/12). */
export function SkeletonRows({ cols, rows = 3 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r}>
          {Array.from({ length: cols }, (_, c) => (
            <td key={c}><span className="skel" style={{ width: c === 0 ? 16 : 80 + ((r * 37 + c * 23) % 90) }} /></td>
          ))}
        </tr>
      ))}
    </>
  )
}

/**
 * "Nothing here" block in the AtlasWings error-page look: a grey icon (no
 * tile), a title, one short sentence and one action, centred.
 */
export function EmptyState(props: { icon: React.ReactNode; title: string; text?: React.ReactNode; action?: React.ReactNode; code?: string }) {
  return (
    <div className="empty state-view">
      <div className="ic">{props.icon}</div>
      {props.code && <p className="sv-code">{props.code}</p>}
      <h3>{props.title}</h3>
      {props.text && <p>{props.text}</p>}
      {props.action && <div className="sv-actions">{props.action}</div>}
    </div>
  )
}

/** A failed load: red banner with the backend's reason and "Try again". */
export function ErrorState(props: { title: string; error: unknown; onRetry?: () => void; style?: React.CSSProperties }) {
  return (
    <Banner tone="red" title={props.title} style={props.style}>
      {describe(props.error)}{" "}
      {props.onRetry && <button className="link-btn" onClick={props.onRetry}>Try again</button>}
    </Banner>
  )
}

/**
 * A failed load where a table would be: a red cloud, "Error 500" (or the
 * kind of failure), the backend's reason and "Try again", centred.
 */
export function ErrorBlock(props: { title: string; error: unknown; onRetry?: () => void }) {
  const e = props.error
  const offline = e instanceof ApiError && (e.code === "NETWORK" || e.code === "SERVICE_UNAVAILABLE")
  const code = e instanceof ApiError && e.status >= 400 ? `Error ${e.status}` : offline ? "No connection" : "Error"
  return (
    <div className="empty state-view err-state" role="alert">
      <div className="ic">{offline ? <CloudOff /> : <CloudAlert />}</div>
      <p className="sv-code">{code}</p>
      <h3>{props.title}</h3>
      <p>{describe(e)}</p>
      {props.onRetry && <div className="sv-actions"><button className="btn primary sm" onClick={props.onRetry}><RefreshCw />Try again</button></div>}
    </div>
  )
}

/** True when a failed call means "you may not see this" (the table then becomes the full 403 page). */
export function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.code !== "WORKSPACE_REQUIRED"
}

/** Placeholder lines while a block (not a table) loads. */
export function LoadingState({ lines = 3, label = "Loading" }: { lines?: number; label?: string }) {
  return (
    <div className="loading-block" role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: lines }, (_, i) => <span key={i} className="skel" style={{ width: `${90 - i * 17}%` }} />)}
    </div>
  )
}

/**
 * A list or job asked for by link that is not in the current workspace: 403
 * when the user may not use its workspace at all, 404 "another workspace"
 * when they may (switch from the top bar). Null for any other error.
 */
export function OtherWorkspaceState(props: { error: unknown; what: string; back: string; backLabel: string }) {
  const e = props.error
  if (!(e instanceof ApiError)) return null
  const elsewhere = e.code === "NOT_FOUND" && e.detail.includes("another workspace")
  if (e.code !== "FORBIDDEN" && !elsewhere) return null
  return (
    <div className="card">
      <EmptyState icon={<LockKeyhole />}
        title={elsewhere ? `This ${props.what} is in another workspace` : `This ${props.what} isn't in your workspaces`}
        text={elsewhere ? "Switch workspace from the top bar to open it."
          : "It belongs to a business you don't have access to. Ask the Owner if you need it."}
        action={<Link className="btn" href={props.back}>{props.backLabel}</Link>} />
    </div>
  )
}
