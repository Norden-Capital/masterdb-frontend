"use client"

import { KeyRound, LoaderCircle, Lock, Mail, UserPlus } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { AuthCard, useErrorToast } from "@/components/md/auth-card"
import { rememberReturn } from "@/components/md/session"
import { FieldError, PasswordField } from "@/components/md/ui"
import { api, ApiError, describe, wait } from "@/lib/api"
import type { LoginResponse } from "@/lib/types"

/** Mock 01: email + password, then the 2FA step. */
export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | Error | null>(null)
  const [lockedFor, setLockedFor] = useState(0)
  const [lockEnds, setLockEnds] = useState<number | undefined>(undefined)
  const [missing, setMissing] = useState<"email" | "password" | null>(null)

  useEffect(() => {
    document.title = "Sign in · MasterDB"
    const next = new URLSearchParams(window.location.search).get("next")
    if (next) rememberReturn(next)
  }, [])

  // Live countdown while the account is locked.
  useEffect(() => {
    if (lockedFor <= 0) return
    const t = setInterval(() => setLockedFor((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [lockedFor])

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    // The button stays clickable while fields look empty: browser autofill fills them without onChange, so the
    // values are read from the inputs here. Only a field that is really empty stops the sign-in.
    const form = e.currentTarget
    const field = (id: string) => form.elements.namedItem(id) as HTMLInputElement | null
    const em = field("email")?.value ?? ""
    const pw = field("password")?.value ?? ""
    setEmail(em)
    setPassword(pw)
    const empty = !em.trim() ? "email" : !pw ? "password" : null
    setMissing(empty)
    if (empty) {
      field(empty)?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await api<LoginResponse>("/api/v1/auth/login", { body: { email: em, password: pw } })
      router.push(res.state === "TWO_FACTOR_SETUP_REQUIRED" ? "/login/setup-2fa" : "/login/2fa")
    } catch (err) {
      setError(err as Error)
      if (err instanceof ApiError && err.code === "ACCOUNT_LOCKED") {
        const sec = err.retryAfter ?? 900
        setLockedFor(sec)
        setLockEnds(Date.now() + sec * 1000)
      }
      setPassword("")
      setBusy(false)
    }
  }

  const code = error instanceof ApiError ? error.code : null
  const mmss = `${Math.floor(lockedFor / 60)}:${String(lockedFor % 60).padStart(2, "0")}`

  useErrorToast(error,
    code === "ACCOUNT_LOCKED" ? "Account locked. Try again in {time} or reset your password."
      : code === "RATE_LIMITED" ? `Too many attempts. Wait ${wait((error as ApiError).retryAfter)}, then try again.`
        : error && !["INVALID_CREDENTIALS", "VALIDATION_FAILED"].includes(code ?? "") ? `Couldn't log in. ${describe(error)}`
          : null,
    code === "ACCOUNT_LOCKED" ? lockEnds : undefined)

  return (
    <AuthCard foot={<>No account? <b>Ask an Owner for an invite.</b></>}>
      <h1>Sign in</h1>
      <p className="lead">Access your lists, contacts and validation anytime, with your Norden Capital account.</p>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label className="label" htmlFor="email">Your email</label>
          <div className="input-wrap">
            <Mail />
            <input id="email" className="input" type="email" placeholder="name@nordencapital.ca" autoComplete="username"
              value={email} onChange={(e) => { setEmail(e.target.value); setMissing(null) }} required autoFocus />
          </div>
          {missing === "email" && <FieldError text="Enter your email" />}
        </div>
        <div className="label-row" style={{ height: "1.0625rem", marginBottom: "-1.0625rem", position: "relative", zIndex: 1 }}>
          <span />
          <Link href="/forgot-password">Forgot password?</Link>
        </div>
        <PasswordField id="password" label="Password" value={password} onChange={(v) => { setPassword(v); setMissing(null) }}
          autoComplete="current-password" placeholder="••••••••••••" />
        {missing === "password" && <div style={{ marginTop: "-0.625rem", marginBottom: "0.75rem" }}><FieldError text="Enter your password" /></div>}
        {code === "INVALID_CREDENTIALS" && <div style={{ marginTop: "-0.625rem", marginBottom: "0.75rem" }}><FieldError text="Email or password is incorrect" /></div>}
        <button className="btn primary block" type="submit" disabled={busy || lockedFor > 0}>
          {busy ? <><LoaderCircle className="spin" />Signing in…</> : lockedFor > 0 ? <>Locked · <span className="num">{mmss}</span></> : "Sign in"}
        </button>
      </form>
      <div className="sa-or">secured by</div>
      <ul className="sa-chips" aria-label="How sign-in is protected">
        <li title="Every sign-in needs a code from your authenticator app"><KeyRound />Two-factor</li>
        <li title="Connections and stored secrets are encrypted"><Lock />Encrypted</li>
        <li title="Accounts are created by invitation only"><UserPlus />Invite only</li>
      </ul>
    </AuthCard>
  )
}
