import { redirect } from "next/navigation"

// Old address (403 page links, bookmarks): My account is Settings › Account now.
export default function AccountPage() {
  redirect("/settings/account")
}
