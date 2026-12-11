import { render, screen } from "@testing-library/react"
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
})
