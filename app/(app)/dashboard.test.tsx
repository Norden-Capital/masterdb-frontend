import { fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SessionProvider } from "@/components/md/session"
import { Dashboard } from "./dashboard"

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }) }))

const SUMMARY = {
  generatedAt: "2026-11-07T22:00:03Z",
  users: { total: 5, active: 2, invited: 2, disabled: 1 },
  openSessions: 3,
  activity: { last24Hours: 1234, last7Days: 2000 },
}

const weeks = Array.from({ length: 12 }, (_, i) => ({
  weekStart: `2026-09-${String(7 + i).padStart(2, "0")}`, contacts: 100 * i, blocks: 10 * i,
}))

const FULL = {
  workspacePublicId: "w1", workspaceName: "Loans", computedAt: "2026-11-07T22:00:00Z", cacheSeconds: 120,
  contacts: {
    total: 412345, newLast7Days: 1200, newLast30Days: 5300,
    byBrand: [{ publicId: "b1", name: "Quick Loans", archived: false, contacts: 300000 }],
    bySourceType: [{ type: "LIST_IMPORT", contacts: 400000 }, { type: "MANUAL", contacts: 12345 }],
    topSources: [{ type: "LIST_IMPORT", label: "Spring list", contacts: 250000 }],
  },
  health: { fresh: 300000, stale: 100000, never: 12345, freshMonths: 6,
    categories: { VALID: 350000, CATCH_ALL: 40000, BOUNCE: 8000, SOFT_BOUNCE: 1000, REJECT: 1000, NONE: 12345 } },
  doNotEmail: { global: 9000, business: 800, unsubscribes: 700, addedLast7Days: 40,
    recent: [{ email: "x@blocked.test", scope: "GLOBAL", reason: "HARD_BOUNCE", createdAt: "2026-11-07T20:00:00Z" }] },
  consent: [{ publicId: "b1", name: "Quick Loans", consentRequired: true, contacts: 10, valid: 4, expired: 3, withdrawn: 2, none: 1 }],
  imports: { recent: [], listsInReview: 1, heldRows: 17, reviewLists: [{ publicId: "l1", name: "Held list", status: "REVIEW", held: 17 }],
    duplicatesRefused30Days: 2, duplicatesRefused: 3, canReview: true },
  validation: { running: [], recent: [], jobsLast7Days: 4, recheck: { enabled: false, dailyCap: 500 } },
  audiences: { exportsLast7Days: 2, eligibleLast7Days: 5000, recent: [] },
  trend: { weeks },
}

function backend(permissions: string[], overview: object | null = FULL) {
  const calls: string[] = []
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    calls.push(url)
    if (url === "/api/v1/auth/me") {
      return new Response(JSON.stringify({ publicId: "u1", email: "a@example.test", fullName: "Ann Lee", isOwner: false,
        permissions }))
    }
    if (url === "/api/v1/dashboard/summary") return new Response(JSON.stringify(SUMMARY))
    if (url.startsWith("/api/v1/dashboard/overview")) {
      return overview ? new Response(JSON.stringify(overview))
        : new Response(JSON.stringify({ code: "WORKSPACE_REQUIRED", detail: "Choose a workspace first." }), { status: 403 })
    }
    return new Response("{}", { status: 404 })
  }))
  return calls
}

const value = (label: string) => within(screen.getAllByRole("group", { name: label })[0]).getByText(/^[\d,—]+$/).textContent

describe("Dashboard", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("shows exactly the server's numbers", async () => {
    backend(["DASHBOARD:VIEW"])
    render(<SessionProvider><Dashboard /></SessionProvider>)
    expect(await screen.findByRole("group", { name: "Accounts" })).toBeTruthy()
    expect(value("Accounts")).toBe("5")
    expect(value("Active")).toBe("2")
    expect(value("Invited")).toBe("2")
    expect(value("Disabled")).toBe("1")
    expect(value("Signed in now")).toBe("3")
    expect(value("Last 24 hours")).toBe("1,234")
    expect(value("Last 7 days")).toBe("2,000")
  })

  it("shows one card per module the server sent, with its numbers", async () => {
    backend(["DASHBOARD:VIEW", "CONTACTS:VIEW"])
    render(<SessionProvider><Dashboard /></SessionProvider>)
    expect(await screen.findByRole("heading", { name: "Contacts" })).toBeTruthy()
    for (const h of ["Data health", "Do Not Email", "Consent", "Imports", "Validation", "Audiences", "Last 12 weeks"]) {
      expect(screen.getByRole("heading", { name: h })).toBeTruthy()
    }
    expect(value("Contacts")).toBe("412,345")
    expect(value("Held rows waiting")).toBe("17")
    expect(value("Withdrawn")).toBe("2")
    expect(screen.getByRole("link", { name: "Held list" }).getAttribute("href")).toBe("/lists/emails/l1")
    expect(screen.getAllByRole("figure")).toHaveLength(2)
    expect(screen.queryByText(/opens|clicks|revenue/i)).toBeNull()
  })

  it("leaves out the cards the server left out", async () => {
    backend(["DASHBOARD:VIEW", "LISTS:VIEW"], {
      workspacePublicId: "w1", workspaceName: "Loans", computedAt: "2026-11-07T22:00:00Z", cacheSeconds: 120,
      imports: { ...FULL.imports, canReview: false },
    })
    render(<SessionProvider><Dashboard /></SessionProvider>)
    expect(await screen.findByRole("heading", { name: "Imports" })).toBeTruthy()
    for (const h of ["Contacts", "Data health", "Do Not Email", "Consent", "Validation", "Audiences", "Last 12 weeks"]) {
      expect(screen.queryByRole("heading", { name: h })).toBeNull()
    }
    expect(screen.queryByRole("link", { name: "Held list" })).toBeNull()
    expect(screen.getByText("Held list")).toBeTruthy()
  })

  it("the refresh button asks the server to count again", async () => {
    const calls = backend(["DASHBOARD:VIEW"])
    render(<SessionProvider><Dashboard /></SessionProvider>)
    await screen.findByRole("heading", { name: "Contacts" })
    fireEvent.click(screen.getByRole("button", { name: "Count again" }))
    await vi.waitFor(() => expect(calls).toContain("/api/v1/dashboard/overview?refresh=true"))
  })

  it("still shows the team when the business's numbers can't be loaded", async () => {
    backend(["DASHBOARD:VIEW"], null)
    render(<SessionProvider><Dashboard /></SessionProvider>)
    expect(await screen.findByText("Couldn't load this business's numbers")).toBeTruthy()
    expect(value("Accounts")).toBe("5")
  })

  it("without the permission: a welcome card and no call for numbers", async () => {
    const calls = backend(["USERS:VIEW"])
    render(<SessionProvider><Dashboard /></SessionProvider>)
    expect(await screen.findByText("Welcome, Ann")).toBeTruthy()
    expect(calls).not.toContain("/api/v1/dashboard/summary")
    expect(calls.some((c) => c.startsWith("/api/v1/dashboard/overview"))).toBe(false)
    expect(screen.queryByRole("group", { name: "Accounts" })).toBeNull()
  })
})
