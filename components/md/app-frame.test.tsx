import { fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { Me } from "@/lib/types"

const loans = { publicId: "11111111-1111-4111-8111-111111111111", name: "Loans" }
const nav = { pathname: "/audiences" }
const session: { me: Me; can: (p: string) => boolean; logout: () => void; switchWorkspace: () => Promise<void> } = {
  me: { publicId: "u1", email: "a@example.test", fullName: "Ann Lee", isOwner: true, permissions: [], workspace: loans, workspaces: [loans] },
  can: () => true,
  logout: vi.fn(),
  switchWorkspace: vi.fn(async () => {}),
}

vi.mock("@/components/md/session", () => ({ useSession: () => session }))
vi.mock("@/components/md/toast", () => ({ useToast: () => vi.fn() }))
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname, useRouter: () => ({ push: vi.fn() }) }))

import { AppFrame } from "./app-frame"
import { useCrumbs } from "./crumbs"
import { SideActions } from "./side-actions"

function setWidth(narrow: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: narrow && q.includes("max-width"), media: q, addEventListener: () => {}, removeEventListener: () => {},
  }))
}

const owner = () => { session.me = { ...session.me, isOwner: true }; session.can = () => true }
const admin = (perms: string[]) => { session.me = { ...session.me, isOwner: false }; session.can = (p) => perms.includes(p) }

/** The second sidebar (the phone chips carry the same name; CSS shows one or the other). */
const subnav = () => document.querySelector("nav.subnav") as HTMLElement
const rail = () => document.querySelector("nav.sidebar") as HTMLElement

function Review() {
  useCrumbs(["Review"])
  return <div className="page">page</div>
}

describe("app frame: icon rail + second sidebar", () => {
  beforeEach(() => { window.localStorage.clear(); setWidth(false) })
  afterEach(() => vi.unstubAllGlobals())

  it("lists the section's pages in the owner's order and marks the open one", () => {
    owner()
    nav.pathname = "/audiences"
    render(<AppFrame><div className="page">x</div></AppFrame>)
    const sub = subnav()
    const links = within(sub).getAllByRole("link").map((a) => a.textContent)
    expect(links).toEqual(["Segments", "Audience builder", "Exports", "Sending rules"])
    expect(within(sub).getByRole("link", { name: "Audience builder" }).getAttribute("aria-current")).toBe("page")
    // Users moved into Administration: no rail item of its own.
    expect(within(rail()).queryByRole("link", { name: "Users" })).toBeNull()
    expect(within(rail()).getByRole("link", { name: "Administration" }).getAttribute("href")).toBe("/users")
    expect(within(rail()).getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("/settings/general")
  })

  it("Import leads the Contacts list (set apart by a line), not the top bar; Contacts stays the landing page", () => {
    owner()
    nav.pathname = "/contacts/brands"
    render(<AppFrame><div className="page">x</div></AppFrame>)
    const sub = subnav()
    expect(within(sub).getAllByRole("link").map((a) => a.textContent)).toEqual(["Import", "Contacts", "Brands", "Consent", "Do Not Email", "Tags"])
    expect(within(sub).getByRole("link", { name: "Import" }).className).toContain("cta")
    expect(sub.querySelector("hr.sub-sep")).toBeTruthy()
    expect(within(rail()).getByRole("link", { name: "Contacts" }).getAttribute("href")).toBe("/contacts")
    expect(within(document.querySelector(".topbar") as HTMLElement).queryByRole("link", { name: /import/i })).toBeNull()
  })

  it("hides pages the Admin may not open, Import too without CONTACTS:IMPORT", () => {
    admin(["CONTACTS:VIEW", "TAGS:VIEW", "USERS:VIEW"])
    nav.pathname = "/contacts"
    render(<AppFrame><div className="page">x</div></AppFrame>)
    const sub = subnav()
    expect(within(sub).getAllByRole("link").map((a) => a.textContent)).toEqual(["Contacts", "Tags"])
    expect(sub.querySelector("hr.sub-sep")).toBeNull()
  })

  it("keeps the second sidebar for a one-page section: its actions and the storage line live there", () => {
    admin(["USERS:VIEW"])
    nav.pathname = "/users"
    render(<AppFrame><div className="page">x</div></AppFrame>)
    expect(within(subnav()).getAllByRole("link").map((a) => a.textContent)).toEqual(["Users & permissions"])
    expect(document.querySelector("nav.subnav-chips")).toBeNull()
  })

  it("lists the section's pages; add pages open from their page's action, not from the list", () => {
    owner()
    nav.pathname = "/servers/list"
    render(<AppFrame><div className="page">x</div></AppFrame>)
    expect(within(subnav()).getAllByRole("link").map((a) => a.textContent)).toEqual(["Servers", "MTA list", "MTA manager"])
  })

  it("shows the page's actions at the top of the second sidebar", () => {
    owner()
    nav.pathname = "/contacts/brands"
    render(<AppFrame><div className="page"><SideActions><button className="btn primary">Add brand</button></SideActions>x</div></AppFrame>)
    const slot = subnav().querySelector(".side-actions")!
    expect(within(slot as HTMLElement).getByRole("button", { name: "Add brand" })).toBeTruthy()
    expect(document.querySelector("main div.page")!.textContent).toBe("x")
  })

  it("stays open at every desktop width: no fold button, no remembered state", () => {
    owner()
    setWidth(true)
    nav.pathname = "/audiences"
    render(<AppFrame><div className="page">x</div></AppFrame>)
    expect(subnav().className).not.toContain("mini")
    expect(screen.queryByRole("button", { name: /fold/i })).toBeNull()
    fireEvent.keyDown(document, { key: "[" })
    expect(subnav().className).not.toContain("mini")
    expect(window.localStorage.getItem("md.subnav")).toBeNull()
  })

  it("shows a breadcrumb instead of a title, every part but the last a link", () => {
    owner()
    nav.pathname = "/contacts/import/abc"
    render(<AppFrame><Review /></AppFrame>)
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" })
    expect(within(crumbs).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Contacts", "Import", "Review"])
    expect(within(crumbs).getByRole("link", { name: "Import" }).getAttribute("href")).toBe("/contacts/import")
    expect(within(crumbs).getByText("Review").getAttribute("aria-current")).toBe("page")
    expect(screen.queryByText("MasterDB")).toBeNull()
  })

  it("puts the logo at the top of the rail and the workspace switcher at the top of the second sidebar", () => {
    owner()
    nav.pathname = "/contacts"
    render(<AppFrame><div className="page">x</div></AppFrame>)
    expect(within(rail()).getByRole("link", { name: "MasterDB home" }).getAttribute("href")).toBe("/")
    const ws = subnav().querySelector(".subnav-ws")!
    expect((ws as HTMLElement).textContent).toContain("Loans")
    // The top bar keeps a copy only for pages without a second sidebar and for phones (CSS hides it otherwise).
    expect(document.querySelector(".topbar .tb-ws-slot")).toBeTruthy()
  })
})
