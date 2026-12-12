"use client"

import { LoaderCircle, Mail, MailCheck } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { AuthCard, BackToLogin, useErrorToast } from "@/components/md/auth-card"
import { FieldError } from "@/components/md/ui"
import { useToast } from "@/components/md/toast"
import { api, describe } from "@/lib/api"

/** Mock 04. The answer is the same whether the email has an account (the backend never says). */
export default function ForgotPasswordPage() {
  const toast = useToast()
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  // Set when "Send reset link" is pressed without an email address (the button is never greyed out for that).
  const [bad, setBad] = useState(false)
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    document.title = "Reset password · MasterDB"
  }, [])

  async function send(again = false, to = email) {
    setBusy(true)
    setError(null)
    try {
      await api("/api/v1/auth/password/forgot", { body: { email: to } })
      setSent(true)
      if (again) toast("Link sent again")
    } catch (e) {
      if (again) toast(describe(e), "bad")
      else setError(e)
    } finally {
      setBusy(false)
    }
  }

  useErrorToast(error, error ? `Couldn't send the email. ${describe(error)}` : null)

  if (sent) {
    return (
      <AuthCard center>
        <div className="icon-badge green"><MailCheck /></div>
        <h1>Check your email</h1>
        <p className="lead">We sent a link to <b style={{ color: "var(--fg)" }}>{email}</b></p>
        <Link className="btn block" href="/login">Go back</Link>
        <p className="help" style={{ marginTop: "1rem" }}>
          Only if that email has an account. The link expires in 30 minutes. Nothing after 5 minutes? Check spam, or{" "}
          <button className="link-btn" onClick={() => send(true)} disabled={busy}>send it again</button>.
        </p>
      </AuthCard>
    )
  }
  return (
    <AuthCard foot={<BackToLogin />}>
      <h1>Reset your password</h1>
      <p className="lead">We&apos;ll email you a link to set a new one.</p>
      <form onSubmit={(e) => {
        e.preventDefault()
        // Read from the input: browser autofill can fill it without onChange.
        const input = e.currentTarget.elements.namedItem("email") as HTMLInputElement | null
        const to = input?.value ?? email
        setEmail(to)
        setBad(!to.includes("@"))
        if (to.includes("@")) send(false, to)
        else input?.focus()
      }}>
        <div className="field">
          <label className="label" htmlFor="email">Email</label>
          <div className="input-wrap"><Mail />
            <input id="email" className="input" type="email" placeholder="name@nordencapital.ca" autoComplete="username"
              value={email} onChange={(e) => { setEmail(e.target.value); setBad(false) }} autoFocus />
          </div>
          {bad && <FieldError text="Enter your email address" />}
        </div>
        <button className="btn primary block" disabled={busy}>
          {busy ? <><LoaderCircle className="spin" />Sending…</> : "Send reset link"}
        </button>
      </form>
    </AuthCard>
  )
}
