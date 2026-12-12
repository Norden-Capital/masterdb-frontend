"use client"

import { Building2, Check, ChevronDown, Settings2 } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState } from "react"

import { useSession } from "@/components/md/session"
import { useToast } from "@/components/md/toast"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { describe } from "@/lib/api"
import { pageAfterSwitch } from "@/lib/workspaces"

/**
 * Top bar: the business this sign-in works in, and a menu to switch without
 * logging out. With a single workspace it is just a label; with none it says
 * so. The Owner also gets "Manage workspaces".
 */
export function WorkspaceSwitcher() {
  const { me, switchWorkspace } = useSession()
  const toast = useToast()
  const router = useRouter()
  const pathname = usePathname()
  const [busy, setBusy] = useState(false)
  const current = me.workspace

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
    return <span className="tb-ws static" title="Your workspace"><Building2 /><span>{current?.name ?? me.workspaces[0].name}</span></span>
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<button type="button" className="tb-ws" aria-label={`Workspace: ${current?.name ?? "none"}. Switch workspace`} disabled={busy} />}>
        <Building2 /><span>{current?.name ?? "Choose a workspace"}</span><ChevronDown className="chev" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="md-menu" style={{ minWidth: "13.75rem" }}>
        <DropdownMenuGroup>
          <DropdownMenuLabel>Workspace</DropdownMenuLabel>
          {me.workspaces.map((w) => (
            <DropdownMenuItem key={w.publicId} onClick={() => choose(w.publicId, w.name)}
              aria-current={w.publicId === current?.publicId ? "true" : undefined}>
              <Check style={{ visibility: w.publicId === current?.publicId ? "visible" : "hidden" }} />{w.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        {me.isOwner && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href="/workspaces" />}><Settings2 />Manage workspaces</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
