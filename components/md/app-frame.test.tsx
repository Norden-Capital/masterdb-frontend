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

  it("puts Import first in Contacts, but Contacts stays the section's landing page", () => {
    owner()
    nav.pathname = "/contacts/brands"
    render(<AppFrame><div className="page">x</div></AppFrame>)
    const sub = subnav()
    expect(within(sub).getAllByRole("link")[0].textContent).toBe("Import")
    expect(within(rail()).getByRole("link", { name: "Contacts" }).getAttribute("href")).toBe("/contacts")
    expect(screen.getByRole("link", { name: "Import contacts" }).getAttribute("href")).toBe("/contacts/import")
  })

  it("hides pages the Admin may not open, and the Import button without CONTACTS:IMPORT", () => {
    admin(["CONTACTS:VIEW", "TAGS:VIEW", "USERS:VIEW"])
    nav.pathname = "/contacts"
    render(<AppFrame><div className="page">x</div></AppFrame>)
    const sub = subnav()
    expect(within(sub).getAllByRole("link").map((a) => a.textContent)).toEqual(["Contacts", "Tags"])
    expect(screen.queryByRole("link", { name: "Import contacts" })).toBeNull()
  })

  it("shows no second sidebar for a section with one page", () => {
    admin(["USERS:VIEW"])
    nav.pathname = "/users"
    render(<AppFrame><div className="page">x</div></AppFrame>)
    expect(document.querySelector("nav.subnav")).toBeNull()
  })

  it("lists the add pages under the section's pages", () => {
    owner()
    nav.pathname = "/servers/list"
    render(<AppFrame><div className="page">x</div></AppFrame>)
    const sub = subnav()
    expect(within(sub).getAllByRole("link").map((a) => a.textContent)).toEqual(["Servers", "MTA list", "MTA manager", "Add VPS server", "Install MTA"])
  })

  it("folds to icons with its button or the [ key, and remembers it", () => {
    owner()
    nav.pathname = "/audiences"
    render(<AppFrame><div className="page">x</div></AppFrame>)
    const sub = subnav()
    expect(sub.className).not.toContain("mini")
    fireEvent.click(screen.getByRole("button", { name: "Fold the Audiences pages to icons" }))
    expect(sub.className).toContain("mini")
    expect(window.localStorage.getItem("md.subnav")).toBe("folded")
    fireEvent.keyDown(document, { key: "[" })
    expect(sub.className).not.toContain("mini")
    expect(window.localStorage.getItem("md.subnav")).toBe("open")
  })

  it("folds by itself in a narrow window, unless the user unfolded it", () => {
    owner()
    setWidth(true)
    nav.pathname = "/audiences"
    const { unmount } = render(<AppFrame><div className="page">x</div></AppFrame>)
    expect(subnav().className).toContain("mini")
    unmount()
    window.localStorage.setItem("md.subnav", "open")
    render(<AppFrame><div className="page">x</div></AppFrame>)
    expect(subnav().className).not.toContain("mini")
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
})
