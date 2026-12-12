import { redirect } from "next/navigation"

// Old address: Security is Settings › Security now.
export default function AccountSecurityPage() {
  redirect("/settings/security")
}
