/**
 * Workspaces (one per business). The current one is kept by the backend on
 * the sign-in session: the browser sends nothing extra with each call, and the
 * API checks on every request that the user may still use it (backend README,
 * "Workspaces"). These helpers only decide where the website goes.
 */
import type { Me } from "./types"

export const CHOOSE_PATH = "/choose-workspace"

/** Only our own paths, never an absolute URL; anything else is the start page. */
export function safeNext(value: string | null | undefined): string {
  if (value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith(CHOOSE_PATH)) return value
  return "/"
}

/**
 * Where to go right after sign-in (password + 2FA): straight on with exactly
 * one workspace; otherwise the picker (several to choose from, or none yet).
 */
export function afterSignIn(user: Pick<Me, "workspaces"> | undefined, next: string): string {
  const to = safeNext(next)
  if (!user || user.workspaces.length === 1) return to
  return `${CHOOSE_PATH}?next=${encodeURIComponent(to)}`
}

/** The picker's first choice: the workspace used last (the session starts in it), else the first. */
export function preselected(user: Pick<Me, "workspace" | "workspaces">): string | null {
  const last = user.workspace && user.workspaces.find((w) => w.publicId === user.workspace?.publicId)
  return (last ?? user.workspaces[0])?.publicId ?? null
}

/**
 * Pages whose data belongs to one workspace (contacts and brands, lists,
 * validation). Everything else is shared.
 */
export function isWorkspacePage(pathname: string): boolean {
  return pathname.startsWith("/contacts") || pathname.startsWith("/lists") || pathname.startsWith("/validation")
}

const UUID = /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\/|$)/i

/**
 * After a switch, a page about one list or job of the old workspace would only
 * say "not here": go to the module's list page instead (null = stay).
 */
export function pageAfterSwitch(pathname: string): string | null {
  if (!isWorkspacePage(pathname) || !UUID.test(pathname)) return null
  if (pathname.startsWith("/contacts")) return "/contacts"
  if (pathname.startsWith("/lists")) return "/lists/emails"
  if (pathname.startsWith("/validation/results")) return "/validation/results"
  return "/validation/bulk"
}
