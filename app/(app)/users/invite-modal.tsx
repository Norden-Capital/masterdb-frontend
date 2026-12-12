"use client"

import { ChevronLeft, ChevronRight, LoaderCircle, Send } from "lucide-react"
import { useState } from "react"

import { PermissionGrid, allPermissions, withoutOwnerOnly } from "@/components/md/permission-grid"
import { useSession } from "@/components/md/session"
import { useToast } from "@/components/md/toast"
import { Banner, FieldError, Sheet, Stepper } from "@/components/md/ui"
import { api, ApiError, describe } from "@/lib/api"
import type { Catalogue, UserItem } from "@/lib/types"

/** "Choose permissions": start with nothing ticked, next to the server's "Full access" shortcut. */
const NONE = "NONE"

/**
 * Invite as a two-step side sheet over the users list. Everyone invited is an
 * Admin (the Owner is the only other role):
 * 1. first name, last name, email, a start (Full access or choose), and for the
 *    Owner the workspaces (businesses) they may use;
 * 2. the permissions, starting from that choice.
 * The backend keeps one full name, so first and last are joined when sent.
 */
export function InviteModal(props: { open: boolean; onClose: () => void; onSent: () => void; catalogue: Catalogue | null }) {
  const { me, can } = useSession()
  const toast = useToast()
  const [step, setStep] = useState<0 | 1>(0)
  const [first, setFirst] = useState("")
  const [last, setLast] = useState("")
  const [email, setEmail] = useState("")
  const [emailCheck, setEmailCheck] = useState<string | null>(null)
  const [template, setTemplate] = useState(NONE)
  const [perms, setPerms] = useState<Set<string> | null>(null)
  const [spaces, setSpaces] = useState<Set<string>>(() => new Set(me.workspace ? [me.workspace.publicId] : []))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const catalogue = props.catalogue
  const tpl = catalogue?.templates.find((t) => t.key === template)
  const value = perms ?? new Set(template === NONE ? [] : withoutOwnerOnly(tpl?.permissions ?? []))
  const total = catalogue ? allPermissions(catalogue).length : 0
  const notMine = [...value].filter((p) => !can(p))
  const fullName = [first.trim(), last.trim()].filter(Boolean).join(" ")

  function close() {
    if (busy) return
    setStep(0)
    setFirst("")
    setLast("")
    setEmail("")
    setEmailCheck(null)
    setPerms(null)
    setTemplate(NONE)
    setSpaces(new Set(me.workspace ? [me.workspace.publicId] : []))
    setError(null)
    props.onClose()
  }

  function pick(key: string) {
    setTemplate(key)
    setPerms(null)
  }

  function next(e?: React.FormEvent) {
    e?.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setEmailCheck("Enter an email like name@nordencapital.ca.")
      return
    }
    setError(null)
    setStep(1)
  }

  async function send() {
    setBusy(true)
    setError(null)
    try {
      const invited = await api<UserItem>("/api/v1/users/invites", { body: { email: email.trim(), fullName: fullName || null, permissions: [...value] } })
      if (me.isOwner) {
        try {
          await api(`/api/v1/users/${invited.publicId}/workspaces`, { method: "PUT", body: { workspaceIds: [...spaces] } })
        } catch (e) {
          toast(`Invite sent, but the workspaces weren't saved: ${describe(e)} Set them on the user's page.`, "bad")
          props.onSent()
          setBusy(false)
          close()
          return
        }
      }
      toast(`Invite sent to ${email.trim()}`)
      props.onSent()
      setBusy(false)
      close()
    } catch (e) {
      setError(e)
      setBusy(false)
      // Email problems are fixed on the first step.
      if (e instanceof ApiError && (e.code === "CONFLICT" || e.field("email"))) setStep(0)
    }
  }

  const conflict = error instanceof ApiError && error.code === "CONFLICT"
  const emailError = error instanceof ApiError ? error.field("email") : undefined
  const choices = [
    ...(catalogue?.templates ?? []).map((t) => ({ key: t.key, label: t.label, description: t.description })),
    { key: NONE, label: "Choose permissions", description: "Start with nothing ticked" },
  ]

  return (
    <Sheet open={props.open} onClose={close} title="Invite user"
      footer={step === 0 ? <>
        <button className="btn" type="button" onClick={close}>Cancel</button>
        <button className="btn primary" type="submit" form="invite-1">Next<ChevronRight /></button>
      </> : <>
        <button className="btn" type="button" onClick={() => setStep(0)} disabled={busy}><ChevronLeft />Back</button>
        <button className="btn primary" type="button" onClick={send} disabled={busy || notMine.length > 0}>
          {busy ? <><LoaderCircle className="spin" />Sending…</> : <><Send />Send invite</>}
        </button>
      </>}>
      <Stepper label="Invite steps" steps={["Details", "Permissions"]} current={step} />

      {step === 0 ? (
        <form id="invite-1" onSubmit={next} noValidate>
          <p className="muted" style={{ margin: "0 0 1.125rem" }}>They get an email to set a password and two-factor. The invite expires in 72 hours.</p>
          {conflict && <Banner tone="red" title="This email can't be invited">{(error as ApiError).detail}</Banner>}
          <div className="grid-2">
            <div className="field">
              <label className="label" htmlFor="inv-first">First name</label>
              <input id="inv-first" className="input" placeholder="e.g. Sam" value={first} autoFocus
                onChange={(e) => setFirst(e.target.value)} maxLength={100} autoComplete="off" />
            </div>
            <div className="field">
              <label className="label" htmlFor="inv-last">Last name</label>
              <input id="inv-last" className="input" placeholder="e.g. Taylor" value={last}
                onChange={(e) => setLast(e.target.value)} maxLength={100} autoComplete="off" />
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="inv-email">Email</label>
            <input id="inv-email" className={`input ${conflict || emailError || emailCheck ? "invalid" : ""}`} type="email"
              placeholder="name@nordencapital.ca" value={email} autoComplete="off"
              onChange={(e) => { setEmail(e.target.value); setEmailCheck(null) }} />
            {conflict && <FieldError text="Already in use" />}
            {emailError && <FieldError text={emailError} />}
            {emailCheck && <FieldError text={emailCheck} />}
          </div>
          <p className="help" style={{ margin: "0 0 0.875rem" }}>They join as an <b>Admin</b>: they get only the modules you tick.</p>
          <fieldset className="tpl-list">
            <legend className="label">Permissions</legend>
            {choices.map((c) => (
              <label key={c.key} className={template === c.key ? "on" : ""}>
                <input type="radio" name="tpl" value={c.key} checked={template === c.key} onChange={() => pick(c.key)} />
                <div>
                  <b>{c.label}</b>
                  <span title={c.description}>{c.description}</span>
                </div>
              </label>
            ))}
          </fieldset>
          {me.isOwner && (
            <fieldset className="tpl-list" style={{ marginTop: "1.125rem" }}>
              <legend className="label">Workspaces they can use</legend>
              {me.workspaces.map((w) => (
                <label key={w.publicId} className={spaces.has(w.publicId) ? "on" : ""}>
                  <input type="checkbox" checked={spaces.has(w.publicId)} onChange={() => setSpaces((s) => {
                    const n = new Set(s)
                    if (n.has(w.publicId)) n.delete(w.publicId)
                    else n.add(w.publicId)
                    return n
                  })} />
                  <div><b>{w.name}</b></div>
                </label>
              ))}
              {spaces.size === 0 && <span className="help">None: they can use shared pages only, until you give one.</span>}
            </fieldset>
          )}
        </form>
      ) : (
        <>
          <p className="muted" style={{ margin: "0 0 1.125rem" }}>
            {template === NONE ? `Tick what ${fullName || email.trim()} may do.` : `${fullName || email.trim()} starts with ${choices.find((c) => c.key === template)?.label ?? "the shortcut"}.`}
            Tick or untick anything. <b className="num" style={{ color: "var(--fg)" }}>{value.size}</b> of {total} selected.
          </p>
          {error && !conflict && !emailError ? <Banner tone="red" title="Couldn't send the invite">{describe(error)}</Banner> : null}
          {notMine.length > 0 && (
            <Banner tone="amber" title="You can only grant permissions you have yourself">
              Untick: {notMine.join(", ")}.
            </Banner>
          )}
          {catalogue && <PermissionGrid catalogue={catalogue} value={value} onChange={setPerms} grantable={can} />}
        </>
      )}
    </Sheet>
  )
}
