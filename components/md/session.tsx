"use client"

import { useRouter } from "next/navigation"
import { createContext, useCallback, useContext, useEffect, useState } from "react"

import { PreferencesProvider } from "@/components/md/preferences"
import { api, ApiError, SESSION_LOST_EVENT, WORKSPACE_REQUIRED_EVENT } from "@/lib/api"
import { clearPrefsCookie } from "@/lib/preferences"
import type { Me } from "@/lib/types"
import { CHOOSE_PATH } from "@/lib/workspaces"

type Session = {
  me: Me
  /** True when the user holds MODULE:ACTION (always for the Owner). Only hides UI: the API checks again. */
  can: (permission: string) => boolean
  refresh: () => Promise<void>
  logout: () => Promise<void>
  /**
   * Moves this sign-in to another workspace (the backend keeps it on the
   * session and checks access on every call), then reloads /me.
   */
  switchWorkspace: (publicId: string) => Promise<void>
}

const SessionContext = createContext<Session | null>(null)

/** An older backend (or a test) may leave `workspaces` out: treat that as none. */
function withWorkspaces(m: Me): Me {
  return { ...m, workspaces: m.workspaces ?? [] }
}

export function useSession(): Session {
  const s = useContext(SessionContext)
  if (!s) throw new Error("useSession outside SessionProvider")
  return s
}

/** The session, or null outside the signed-in app (e.g. a page shown before it loads, or a test). */
export function useOptionalSession(): Session | null {
  return useContext(SessionContext)
}

/** Remembers where to go back after signing in again. */
export function rememberReturn(path: string) {
  try {
    sessionStorage.setItem("md-return", path)
  } catch {
    // private mode: start page instead
  }
}

export function takeReturn(): string {
  try {
    const v = sessionStorage.getItem("md-return")
    sessionStorage.removeItem("md-return")
    // Only our own paths, never an absolute URL.
    if (v && v.startsWith("/") && !v.startsWith("//")) return v
  } catch {
    // ignore
  }
  return "/"
}

/**
 * Loads /api/v1/auth/me for every page behind the login. No session → /login;
 * a session that ends while the page is open (idle, revoked) → /session-expired.
 */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [me, setMe] = useState<Me | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setMe(withWorkspaces(await api<Me>("/api/v1/auth/me")))
      setFailed(null)
    } catch (e) {
      if (e instanceof ApiError && e.code === "UNAUTHENTICATED") return // handled by the event below
      setFailed(e instanceof ApiError ? e.detail : "The server cannot be reached.")
    }
  }, [])

  useEffect(() => {
    api<Me>("/api/v1/auth/me").then((m) => setMe(withWorkspaces(m)), (e) => {
      if (!(e instanceof ApiError && e.code === "UNAUTHENTICATED")) {
        setFailed(e instanceof ApiError ? e.detail : "The server cannot be reached.")
      }
    })
  }, [])

  useEffect(() => {
    const lost = () => {
      rememberReturn(window.location.pathname + window.location.search)
      router.replace(me ? "/session-expired" : "/login")
    }
    window.addEventListener(SESSION_LOST_EVENT, lost)
    return () => window.removeEventListener(SESSION_LOST_EVENT, lost)
  }, [router, me])

  // No usable workspace any more (taken away by the Owner, or never chosen): choose one.
  useEffect(() => {
    const required = () => {
      const here = window.location.pathname + window.location.search
      router.replace(`${CHOOSE_PATH}?next=${encodeURIComponent(here)}`)
    }
    window.addEventListener(WORKSPACE_REQUIRED_EVENT, required)
    return () => window.removeEventListener(WORKSPACE_REQUIRED_EVENT, required)
  }, [router])

  const switchWorkspace = useCallback(async (publicId: string) => {
    await api("/api/v1/workspaces/current", { body: { workspaceId: publicId } })
    setMe(withWorkspaces(await api<Me>("/api/v1/auth/me")))
  }, [])

  const can = useCallback(
    (permission: string) => !!me && (me.isOwner || me.permissions.includes(permission)),
    [me],
  )

  const logout = useCallback(async () => {
    try {
      await api("/api/v1/auth/logout", { method: "POST" })
    } catch {
      // the session may already be gone; go to login either way
    }
    // The next person on this computer starts from the default look.
    clearPrefsCookie()
    // A full page load on purpose (as in the AtlasWings back office): it drops every cached page of the old session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load on purpose (see above)
    window.location.assign("/login")
    // Stay pending ("Logging out…") until the login page shows.
    await new Promise(() => {})
  }, [])

  if (failed) {
    return (
      <div className="full-center">
        <div className="card" style={{ width: "min(28.75rem, 100%)" }}>
          <div className="empty">
            <h3>MasterDB can&apos;t load right now</h3>
            <p>{failed}</p>
            <button className="btn primary" onClick={load}>Try again</button>
          </div>
        </div>
      </div>
    )
  }
  if (!me) {
    return (
      <div className="full-center" aria-busy="true">
        <span className="muted">Loading MasterDB…</span>
      </div>
    )
  }
  return (
    <SessionContext.Provider value={{ me, can, refresh: load, logout, switchWorkspace }}>
      <PreferencesProvider initial={me.preferences}>{children}</PreferencesProvider>
    </SessionContext.Provider>
  )
}
