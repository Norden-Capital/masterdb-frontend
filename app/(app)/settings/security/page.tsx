"use client"

import { Check, ChevronLeft, ChevronRight, Copy, Download, KeyRound, LoaderCircle, LogOut, Monitor, ShieldCheck, Smartphone } from "lucide-react"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"

import { useToast } from "@/components/md/toast"
import { Banner, Modal, OtpInput, PasswordField, downloadText } from "@/components/md/ui"
import { api, ApiError, describe } from "@/lib/api"
import { date, device, when } from "@/lib/format"
import { MIN_PASSWORD, tooLong } from "@/lib/password"
import { clearPrefsCookie } from "@/lib/preferences"
import { count } from "@/lib/table"
import type { SessionView } from "@/lib/types"

import { PageHead, Row, Section } from "../parts"

type TwoFactor = { enabled: boolean; enabledAt?: string; recoveryCodesRemaining: number }

const PAGE_SIZE = 10

/**
 * Settings › Security: AtlasWings' look on MasterDB's own rules. Password is
 * changed here with the current one; two-factor is required for everyone (set
 * up at the first login), so there is no turn-off, only new recovery codes;
 * sessions can be ended one by one, all others, or everywhere.
 */
export default function SecurityPage() {
  const router = useRouter()
  const toast = useToast()
  const [twoFactor, setTwoFactor] = useState<TwoFactor | null>(null)
  const [sessions, setSessions] = useState<SessionView[] | null>(null)
  const [page, setPage] = useState(0)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [reload, setReload] = useState(0)

  const [pwOpen, setPwOpen] = useState(false)
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [repeat, setRepeat] = useState("")
  const [tried, setTried] = useState(false)
  const [pwBusy, setPwBusy] = useState(false)
  const [pwError, setPwError] = useState<unknown>(null)

  const [codesOpen, setCodesOpen] = useState(false)
  const [code, setCode] = useState("")
  const [codeError, setCodeError] = useState<unknown>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const [codesBusy, setCodesBusy] = useState(false)
  const [confirmOthers, setConfirmOthers] = useState(false)
  const [confirmAll, setConfirmAll] = useState(false)

  useEffect(() => {
    document.title = "Security · Settings · MasterDB"
    api<TwoFactor>("/api/v1/account/2fa").then(setTwoFactor, setLoadError)
    api<SessionView[]>("/api/v1/account/sessions").then(setSessions, setLoadError)
  }, [reload])
  const refresh = useCallback(() => { setLoadError(null); setReload((r) => r + 1) }, [])

  const short = [...next].length < MIN_PASSWORD
  const mismatch = next !== repeat

  function closePassword() {
    setPwOpen(false)
    setCurrent("")
    setNext("")
    setRepeat("")
    setTried(false)
    setPwError(null)
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    setTried(true)
    if (!current || short || mismatch || tooLong(next)) return
    setPwBusy(true)
    setPwError(null)
    try {
      await api("/api/v1/account/password", { body: { currentPassword: current, newPassword: next } })
      closePassword()
      toast("Password updated. Other devices were logged out.")
      refresh()
    } catch (err) {
      setPwError(err)
    } finally {
      setPwBusy(false)
    }
  }

  async function newCodes(value: string) {
    if (codesBusy) return
    setCodesBusy(true)
    setCodeError(null)
    try {
      const res = await api<{ recoveryCodes: string[] }>("/api/v1/account/2fa/recovery-codes", { body: { code: value } })
      setCodes(res.recoveryCodes)
      refresh()
    } catch (e) {
      setCodeError(e)
      setCode("")
    } finally {
      setCodesBusy(false)
    }
  }

  async function endSession(s: SessionView) {
    try {
      await api(`/api/v1/account/sessions/${s.publicId}`, { method: "DELETE" })
      toast("Session ended")
      refresh()
    } catch (e) {
      toast(describe(e), "bad")
    }
  }

  async function endOthers() {
    setConfirmOthers(false)
    try {
      const res = await api<{ sessionsEnded: number }>("/api/v1/account/sessions/revoke-others", { method: "POST" })
      toast(`Logged out of ${res.sessionsEnded} other session${res.sessionsEnded === 1 ? "" : "s"}`)
      refresh()
    } catch (e) {
      toast(describe(e), "bad")
    }
  }

  async function everywhere() {
    try {
      await api("/api/v1/account/logout-everywhere", { method: "POST" })
    } finally {
      clearPrefsCookie()
      router.replace("/login")
    }
  }

  const pwCode = pwError instanceof ApiError ? pwError.code : null
  const others = (sessions ?? []).filter((s) => !s.current).length
  const total = sessions?.length ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const safePage = Math.min(page, pages - 1)
  const from = safePage * PAGE_SIZE
  const shown = (sessions ?? []).slice(from, from + PAGE_SIZE)
  const closeCodes = () => { setCodesOpen(false); setCodes(null); setCode(""); setCodeError(null) }

  const passwordPanel = pwOpen && (
    <form className="st-panel" onSubmit={changePassword} noValidate>
      {pwError && pwCode !== "CURRENT_PASSWORD_INCORRECT" && !(pwError instanceof ApiError && pwError.field("newPassword"))
        ? <Banner tone="red" title="Couldn't change the password">{describe(pwError)}</Banner> : null}
      <div className="st-pw-grid">
        <PasswordField id="cur" label="Current password" value={current} onChange={setCurrent} icon={false} placeholder="Enter your current password"
          autoComplete="current-password"
          error={pwCode === "CURRENT_PASSWORD_INCORRECT" ? "Current password is incorrect" : tried && !current ? "Enter your current password" : undefined} />
        <PasswordField id="new" label="New password" value={next} onChange={setNext} meter icon={false} placeholder={`At least ${MIN_PASSWORD} characters`}
          error={(pwError instanceof ApiError ? pwError.field("newPassword") : undefined)
            ?? (tried && short ? `Too short. Use at least ${MIN_PASSWORD} characters.` : tooLong(next) ? "Too long (72 bytes at most)." : undefined)} />
        <PasswordField id="rep" label="Repeat new password" value={repeat} onChange={setRepeat} icon={false} placeholder="Type the new password again"
          error={tried && mismatch ? "Passwords don't match" : undefined} />
      </div>
      <div className="st-panel-actions">
        <button className="btn primary" disabled={pwBusy}>{pwBusy ? <><LoaderCircle className="spin" />Saving…</> : "Update password"}</button>
        <button type="button" className="btn" onClick={closePassword} disabled={pwBusy}>Cancel</button>
      </div>
    </form>
  )

  const sessionList = (
    <div>
      <ul className="st-list" aria-label="Your sessions" aria-busy={!sessions || undefined}>
        {!sessions ? [0, 1, 2].map((i) => (
          <li key={i} className="st-list-row" aria-hidden>
            <span className="skel" style={{ width: 16, height: 16 }} />
            <span className="st-list-main"><span className="skel" style={{ width: 140 }} /><span className="skel" style={{ width: 260 }} /></span>
          </li>
        )) : shown.map((s) => {
          const d = device(s.userAgent)
          const Icon = /iphone|android|mobile|ipad/i.test(s.userAgent ?? "") ? Smartphone : Monitor
          return (
            <li key={s.publicId} className="st-list-row">
              <Icon aria-hidden className="st-list-icon" />
              <span className="st-list-main">
                <span className="st-list-t">{d.label}{s.current && <span className="st-chip on"><Check aria-hidden />This device</span>}</span>
                <span className="st-list-s">
                  {s.ip ? <span className="mono">{s.ip}</span> : "No IP"} · Logged in {when(s.createdAt)}{s.current ? " · Active now" : ` · Last used ${when(s.lastSeenAt)}`}
                </span>
              </span>
              {!s.current && (
                <button type="button" className="icon-btn" aria-label={`Log out ${d.label}`} title="Log out" onClick={() => endSession(s)}>
                  <LogOut aria-hidden />
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {total > PAGE_SIZE && (
        <nav className="pager st-pager" aria-label="Pages">
          <span>{count(from + 1)}–{count(Math.min(from + PAGE_SIZE, total))} of {count(total)}</span>
          <button className="round" style={{ width: 32, height: 32 }} aria-label="Previous page" disabled={safePage === 0}
            onClick={() => setPage(safePage - 1)}><ChevronLeft /></button>
          <button className="round" style={{ width: 32, height: 32 }} aria-label="Next page" disabled={safePage + 1 >= pages}
            onClick={() => setPage(safePage + 1)}><ChevronRight /></button>
        </nav>
      )}
    </div>
  )

  return (
    <div className="page st-page">
      <PageHead title="Security" description="How you log in, and where you are logged in." />
      {loadError ? <Banner tone="red" title="Couldn't load your security settings">{describe(loadError)} <button className="link-btn" onClick={refresh}>Try again</button></Banner> : null}

      <Section id="password" title="Password">
        <Row label="Password" help="Enter your current password, then a new one. Your other devices are logged out." below={passwordPanel}>
          {!pwOpen && <button type="button" className="btn" onClick={() => setPwOpen(true)}>Change password</button>}
        </Row>
      </Section>

      <Section id="two-factor" title="Two-factor login"
        aside={twoFactor && <span className={`st-status${twoFactor.enabled ? " on" : ""}`}><ShieldCheck aria-hidden />{twoFactor.enabled ? "On" : "Off"}</span>}>
        <Row label="Two-factor" help={`At each login you enter a code from your authenticator app.${twoFactor?.enabledAt ? ` Added ${date(twoFactor.enabledAt)}.` : ""} New phone? Ask an Owner to reset it, then set it up again at your next login.`}>
          <span className="st-chip">Required for everyone</span>
        </Row>
        <Row label="Recovery codes" help={<>For when you lose your phone. Each code works once. <span className="num">{twoFactor ? `${twoFactor.recoveryCodesRemaining} of 10` : "…"}</span> left; new codes replace the old ones.</>}>
          <button type="button" className="btn" onClick={() => setCodesOpen(true)} disabled={!twoFactor?.enabled}><KeyRound />New recovery codes</button>
        </Row>
      </Section>

      <Section id="sessions" title="Sessions" aside={<span className="count">{sessions?.length ?? "…"}</span>}>
        <Row label="Where you are logged in" help="Lost a phone, or used a shared computer? Log that device out. You stay logged in here." below={sessionList}>
          <span className="st-actions">
            {others > 0 && <button type="button" className="btn" onClick={() => setConfirmOthers(true)}>Log out everywhere else</button>}
            <button type="button" className="btn text-danger" onClick={() => setConfirmAll(true)}><LogOut />Log out everywhere</button>
          </span>
        </Row>
      </Section>

      <Modal open={codesOpen} onClose={closeCodes} locked={!!codes} tone="amber" icon={<KeyRound />} title="New recovery codes"
        text={codes ? "Your old codes no longer work. Save these now: you won't see them again." : "Type the current code from your authenticator app to confirm it's you."}
        footer={codes ? <button className="btn primary" onClick={closeCodes}>I&apos;ve saved them</button> : <>
          <button className="btn" onClick={closeCodes}>Cancel</button>
          <button className="btn primary" disabled={codesBusy || code.length !== 6} onClick={() => newCodes(code)}>
            {codesBusy ? <><LoaderCircle className="spin" />Checking…</> : "Make new codes"}
          </button>
        </>}>
        {codes ? (
          <>
            <div className="codes">{codes.map((c) => <span key={c}>{c}</span>)}</div>
            <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
              <button className="btn" style={{ flex: 1 }} onClick={() => navigator.clipboard.writeText(codes.join("\n")).then(() => toast(`${codes.length} codes copied`))}><Copy />Copy</button>
              <button className="btn" style={{ flex: 1 }} onClick={() => downloadText("masterdb-recovery-codes.txt", `MasterDB recovery codes\n\n${codes.join("\n")}\n`)}><Download />Download .txt</button>
            </div>
          </>
        ) : (
          <>
            <OtpInput value={code} onChange={setCode} onComplete={newCodes} disabled={codesBusy}
              invalid={codeError instanceof ApiError && codeError.code === "INVALID_TWO_FACTOR_CODE"} />
            {codeError ? <p className="err" style={{ justifyContent: "center", marginTop: 10 }} role="alert">{describe(codeError)}</p> : null}
          </>
        )}
      </Modal>
      <Modal open={confirmOthers} onClose={() => setConfirmOthers(false)} size="narrow" tone="red" icon={<LogOut />}
        title="Log out everywhere else?"
        text={`${others} other session${others === 1 ? "" : "s"} end right away. You stay logged in on this device.`}
        footer={<>
          <button className="btn" onClick={() => setConfirmOthers(false)}>Cancel</button>
          <button className="btn danger" onClick={endOthers}>Log out {others} session{others === 1 ? "" : "s"}</button>
        </>} />
      <Modal open={confirmAll} onClose={() => setConfirmAll(false)} size="narrow" tone="red" icon={<LogOut />}
        title="Log out everywhere?"
        text="Every session ends, this one too. You'll need your password and a two-factor code to log in again."
        footer={<>
          <button className="btn" onClick={() => setConfirmAll(false)}>Cancel</button>
          <button className="btn danger" onClick={() => { setConfirmAll(false); void everywhere() }}>Log out everywhere</button>
        </>} />
    </div>
  )
}
