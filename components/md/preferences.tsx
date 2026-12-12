"use client"

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import { api } from "@/lib/api"
import {
  applyPrefs, DEFAULT_PREFS, normalizePrefs, PREFS_CHANNEL, writePrefsCookie, type Preferences,
} from "@/lib/preferences"

export const PREFS_PATH = "/api/v1/account/preferences"

export type PrefField = Exclude<keyof Preferences, "version">

type PrefsContext = {
  /** The user's SAVED look: what the whole app uses. */
  prefs: Preferences
  /** Settings › General's choices (saved + not saved yet). Not applied to the app until saved. */
  draft: Preferences
  /** Fields whose choice differs from the saved value. */
  changed: PrefField[]
  setPref: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void
  setPrefs: (patch: Partial<Preferences>) => void
  /** "Reset to defaults": choices only, like any change (saved colours stay). */
  reset: () => void
  /** Choices back to the saved values (also when Settings › General closes). */
  discard: () => void
  /** ONE PUT with the choices, then the app takes them. Throws on error (the page shows it). */
  commit: () => Promise<void>
}

const canonical = (p: Preferences) => {
  const n = normalizePrefs(p)
  return { ...n, customAccents: [...n.customAccents].sort() }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

const Context = createContext<PrefsContext>({
  prefs: DEFAULT_PREFS, draft: DEFAULT_PREFS, changed: [], setPref: () => {}, setPrefs: () => {}, reset: () => {},
  discard: () => {}, commit: async () => {},
})

export const usePrefs = () => useContext(Context)

/**
 * Holds the signed-in user's own look. On Settings › General a choice only
 * changes the DRAFT; the app keeps the saved look until "Save changes" sends
 * one PUT and applies it (this tab, the cookie copy, the user's other tabs).
 */
export function PreferencesProvider({ initial, children }: { initial: unknown; children: React.ReactNode }) {
  // The account's values as loaded with /me. Later changes come from this tab's
  // own save or from the user's other tabs (below), so they are read once.
  const [start] = useState(() => normalizePrefs(initial))
  const [saved, setSaved] = useState(start)
  const [draft, setDraft] = useState(start)
  const latest = useRef(start)
  const savedRef = useRef(start)
  const channel = useRef<BroadcastChannel | null>(null)

  // The account's values win on load (even if this browser's copy is old or missing).
  useLayoutEffect(() => applyPrefs(start), [start])
  useEffect(() => writePrefsCookie(start), [start])

  // "System" follows the device while the page is open.
  useEffect(() => {
    if (saved.theme !== "system") return
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const follow = () => applyPrefs(savedRef.current)
    mq.addEventListener("change", follow)
    return () => mq.removeEventListener("change", follow)
  }, [saved.theme])

  // Another tab of this user saved: follow it.
  useEffect(() => {
    if (!("BroadcastChannel" in window)) return
    const ch = new BroadcastChannel(PREFS_CHANNEL)
    channel.current = ch
    ch.onmessage = (event) => {
      const next = normalizePrefs(event.data)
      applyPrefs(next)
      savedRef.current = next
      latest.current = next
      setSaved(next)
      setDraft(next)
    }
    return () => {
      ch.close()
      channel.current = null
    }
  }, [])

  const select = useCallback((next: Preferences) => {
    latest.current = next
    setDraft(next)
  }, [])
  const setPref = useCallback<PrefsContext["setPref"]>((key, value) => select({ ...latest.current, [key]: value }), [select])
  const setPrefs = useCallback<PrefsContext["setPrefs"]>((patch) => select({ ...latest.current, ...patch }), [select])
  const reset = useCallback(() => select({ ...DEFAULT_PREFS, customAccents: latest.current.customAccents }), [select])
  const discard = useCallback(() => select(savedRef.current), [select])

  const commit = useCallback(async () => {
    const body = latest.current
    const next = normalizePrefs(await api<Preferences>(PREFS_PATH, { method: "PUT", body: { ...body, version: 1 } }))
    savedRef.current = next
    setSaved(next)
    applyPrefs(next)
    writePrefsCookie(next)
    channel.current?.postMessage(next)
    if (same(latest.current, body)) select(next)
  }, [select])

  const changed = useMemo(() => {
    const a = canonical(draft)
    const b = canonical(saved)
    return (Object.keys(a) as (keyof Preferences)[]).filter((k) => k !== "version" && !same(a[k], b[k])) as PrefField[]
  }, [draft, saved])

  const value = useMemo(
    () => ({ prefs: saved, draft, changed, setPref, setPrefs, reset, discard, commit }),
    [saved, draft, changed, setPref, setPrefs, reset, discard, commit],
  )
  return <Context.Provider value={value}>{children}</Context.Provider>
}
