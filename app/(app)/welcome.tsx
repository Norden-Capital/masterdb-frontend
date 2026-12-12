"use client"

import { LayoutDashboard } from "lucide-react"
import Link from "next/link"

import { useSession } from "@/components/md/session"

/** Start page for someone without DASHBOARD:VIEW: no numbers, just where to go. */
export function Welcome() {
  const { me, can } = useSession()
  return (
    <div className="card">
      <div className="empty">
        <div className="ic"><LayoutDashboard /></div>
        <h3>Welcome, {me.fullName.split(" ")[0]}</h3>
        <p>Your permissions don&apos;t include the dashboard numbers. You can manage your account
          {can("USERS:VIEW") ? ", the team" : ""}{can("ACTIVITY_LOG:VIEW") ? " and the activity log" : ""}.</p>
        <div style={{ display: "flex", gap: "0.625rem", flexWrap: "wrap", justifyContent: "center", marginTop: "0.625rem" }}>
          <Link className="btn" href="/settings/security">My security</Link>
          {can("USERS:VIEW") && <Link className="btn primary" href="/users">Users & permissions</Link>}
        </div>
      </div>
    </div>
  )
}
