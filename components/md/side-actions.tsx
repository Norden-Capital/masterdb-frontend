"use client"

import { createContext, useContext, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"

/**
 * Page actions in the second sidebar (owner, 2026-12-12): pages have no header
 * any more; their buttons (Add contact, Import, Add brand, Export…) go to the
 * top of the second sidebar, under the section's name, and change with the
 * page. A page wraps its buttons in `<SideActions>`; the frame gives the place.
 * On a phone they show in a row under the page chips. Without a place (a page
 * outside the sections) they stay in the page.
 */
type Hosts = { side: HTMLElement | null; phone: HTMLElement | null; setSide: (e: HTMLElement | null) => void;
  setPhone: (e: HTMLElement | null) => void }

const HostContext = createContext<Hosts | null>(null)

export function SideActionsProvider({ children }: { children: React.ReactNode }) {
  const [side, setSide] = useState<HTMLElement | null>(null)
  const [phone, setPhone] = useState<HTMLElement | null>(null)
  return <HostContext.Provider value={{ side, phone, setSide, setPhone }}>{children}</HostContext.Provider>
}

/** Where the second sidebar's actions go (the frame renders it under the section's name). */
export function SideActionsSlot() {
  const hosts = useContext(HostContext)
  return <div className="side-actions" ref={hosts?.setSide} />
}

/** The same place on a phone (under the page chips). */
export function PhoneActionsSlot() {
  const hosts = useContext(HostContext)
  return <div className="phone-actions" ref={hosts?.setPhone} />
}

const PHONE = "(max-width: 767px)"

const hasMedia = () => typeof window !== "undefined" && typeof window.matchMedia === "function"

function subscribe(cb: () => void) {
  if (!hasMedia()) return () => {}
  const mq = window.matchMedia(PHONE)
  mq.addEventListener("change", cb)
  return () => mq.removeEventListener("change", cb)
}

/** The page's actions, shown in the second sidebar (or under the chips on a phone). */
export function SideActions({ children }: { children: React.ReactNode }) {
  const hosts = useContext(HostContext)
  const phone = useSyncExternalStore(subscribe, () => hasMedia() && window.matchMedia(PHONE).matches, () => false)
  const host = phone ? hosts?.phone ?? hosts?.side : hosts?.side ?? hosts?.phone
  if (!hosts) return <div className="page-actions">{children}</div>
  if (!host) return null
  return createPortal(children, host)
}
