import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { Me } from "@/lib/types"

const session: { me: Me; switchWorkspace: () => Promise<void> } = {
  me: { publicId: "u1", email: "a@example.test", fullName: "Ann Lee", isOwner: false, permissions: [], workspaces: [] },
  switchWorkspace: vi.fn(async () => {}),
}

vi.mock("@/components/md/session", () => ({ useSession: () => session }))
vi.mock("@/components/md/toast", () => ({ useToast: () => vi.fn() }))
vi.mock("next/navigation", () => ({ usePathname: () => "/lists/emails", useRouter: () => ({ push: vi.fn() }) }))

import { WorkspaceSwitcher } from "./workspace-switcher"

const loans = { publicId: "11111111-1111-4111-8111-111111111111", name: "Loans" }
const travel = { publicId: "22222222-2222-4222-8222-222222222222", name: "Travel" }

describe("workspace switcher", () => {
  it("says so when the Admin has no workspace", () => {
    session.me = { ...session.me, isOwner: false, workspace: undefined, workspaces: [] }
    render(<WorkspaceSwitcher />)
    expect(screen.getByText("No workspace")).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("is a plain label for an Admin with one workspace", () => {
    session.me = { ...session.me, isOwner: false, workspace: loans, workspaces: [loans] }
    render(<WorkspaceSwitcher />)
    expect(screen.getByText("Loans")).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })

  it("is a menu button naming the current workspace when there are several", () => {
    session.me = { ...session.me, isOwner: false, workspace: travel, workspaces: [loans, travel] }
    render(<WorkspaceSwitcher />)
    const button = screen.getByRole("button", { name: /Workspace: Travel/ })
    expect(button.textContent).toContain("Travel")
  })

  it("shows a coloured initial tile per workspace, or its logo", () => {
    session.me = { ...session.me, isOwner: false, workspace: loans, workspaces: [loans, { ...travel, logoUrl: "/logo.png" }] }
    render(<WorkspaceSwitcher />)
    const tile = screen.getByRole("button", { name: /Workspace: Loans/ }).querySelector(".ws-tile")!
    expect(tile.textContent).toBe("L")
    expect(tile.getAttribute("data-tone")).toBe("0")
    fireEvent.click(screen.getByRole("button", { name: /Workspace: Loans/ }))
    const menu = screen.getByRole("menu")
    const items = within(menu).getAllByRole("menuitem")
    expect(items.map((i) => i.textContent)).toEqual(["LLoans", "Travel"])
    expect(items[0].getAttribute("aria-current")).toBe("true")
    expect(items[0].querySelector(".ws-check")).toBeTruthy()
    expect(items[1].querySelector(".ws-tile.logo")).toBeTruthy()
    expect(within(menu).queryByText("Add a new workspace")).toBeNull()
  })

  it("gives the Owner \"Add a new workspace\", opening the add form", () => {
    session.me = { ...session.me, isOwner: true, workspace: loans, workspaces: [loans] }
    render(<WorkspaceSwitcher />)
    fireEvent.click(screen.getByRole("button", { name: /Workspace: Loans/ }))
    const add = within(screen.getByRole("menu")).getByRole("menuitem", { name: "Add a new workspace" })
    expect(add.getAttribute("href")).toBe("/workspaces?add=1")
  })
})
