"use client"

import { Building2, Check, ChevronsUpDown, Plus } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState } from "react"

import { useSession } from "@/components/md/session"
import { useToast } from "@/components/md/toast"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { describe } from "@/lib/api"
import type { WorkspaceItem } from "@/lib/types"
import { pageAfterSwitch } from "@/lib/workspaces"

/** Tile colours for workspaces without a logo (md.css `.ws-tile[data-tone]`). */
const TONES = 6

/**
 * The workspace's logo, or a coloured tile with its initial. The colour comes
 * from its place in the user's list, so each workspace they see gets its own.
 */
export function WorkspaceTile({ workspace, index }: { workspace: WorkspaceItem; index: number }) {
  if (workspace.logoUrl) {
    return <span className="ws-tile logo" aria-hidden style={{ backgroundImage: `url("${encodeURI(workspace.logoUrl)}")` }} />
  }
  const initial = workspace.name.trim().charAt(0).toUpperCase() || "?"
  return <span className="ws-tile" data-tone={index % TONES} aria-hidden>{initial}</span>
}

/**
 * The business this sign-in works in (top of the second sidebar; in the top bar
 * on pages without one and on phones), and a menu to switch without logging
 * out (owner's reference, 2026-12-13): logo tile + name + ⇅; in the menu the
 * current one is highlighted with a dark check. Only the workspaces the user
 * may use are listed. The Owner also gets "Add a new workspace". With a single
 * workspace an Admin sees just a label; with none it says so.
 */
export function WorkspaceSwitcher() {
  const { me, switchWorkspace } = useSession()
  const toast = useToast()
  const router = useRouter()
  const pathname = usePathname()
  const [busy, setBusy] = useState(false)
  const current = me.workspace
  const at = Math.max(0, me.workspaces.findIndex((w) => w.publicId === current?.publicId))

  async function choose(publicId: string, name: string) {
    if (busy || publicId === current?.publicId) return
    setBusy(true)
    try {
      await switchWorkspace(publicId)
      const to = pageAfterSwitch(pathname)
      if (to) router.push(to)
      toast(`Now working in ${name}`)
    } catch (e) {
      toast(describe(e), "bad")
    } finally {
      setBusy(false)
    }
  }

  if (me.workspaces.length === 0) {
    return <span className="tb-ws static" title="Ask the Owner to give you a workspace"><Building2 /><span>No workspace</span></span>
  }
  if (me.workspaces.length === 1 && !me.isOwner) {
    const only = me.workspaces[0]
    return <span className="tb-ws static" title="Your workspace"><WorkspaceTile workspace={only} index={0} /><span>{only.name}</span></span>
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<button type="button" className="tb-ws" aria-label={`Workspace: ${current?.name ?? "none"}. Switch workspace`} disabled={busy} />}>
        {current ? <WorkspaceTile workspace={current} index={at} /> : <Building2 />}
        <span>{current?.name ?? "Choose a workspace"}</span><ChevronsUpDown className="chev" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" sideOffset={6} className="md-menu ws-menu">
        <DropdownMenuGroup aria-label="Workspaces">
          {me.workspaces.map((w, i) => {
            const on = w.publicId === current?.publicId
            return (
              <DropdownMenuItem key={w.publicId} className="ws-item" onClick={() => choose(w.publicId, w.name)}
                aria-current={on ? "true" : undefined}>
                <WorkspaceTile workspace={w} index={i} />
                <span className="ws-name">{w.name}</span>
                {on && <span className="ws-check" aria-hidden><Check /></span>}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuGroup>
        {me.isOwner && (
          <DropdownMenuItem className="ws-item ws-add" render={<Link href="/workspaces?add=1" />}>
            <span className="ws-plus" aria-hidden><Plus /></span>Add a new workspace
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
