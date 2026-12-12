import { fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const session = { can: () => true, me: { fullName: "Ann Lee" } }
vi.mock("@/components/md/session", () => ({ useSession: () => session }))
vi.mock("@/components/md/toast", () => ({ useToast: () => vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/contacts/import/i1" }))

import { ImportView } from "./[id]/import-view"

const review = {
  totalLines: 2418, ready: 2267, readyNew: 2071, readyUpdates: 196, invalid: 12, duplicates: 10, unknownBrand: 0, dropped: 22, erased: 0,
  holds: [{ reason: "BLOCKED", held: 41, released: 0, dropped: 0 }, { reason: "NO_CONSENT", held: 88, released: 0, dropped: 0 }],
}
const base = {
  publicId: "i1", fileName: "spring-expo-leads.csv", source: "FILE", upload: { size: 2048, received: 2048 }, createdAt: "2026-12-12T10:00:00Z",
  createdBy: "owner@example.com",
}
const held = [
  { seq: 1, email: "morgan.hale@example.com", firstName: "Morgan", lastName: "Hale", reason: "BLOCKED", detail: "Bounced (list check, 2026-11-30)",
    locked: true, status: "HELD", heldAt: "2026-12-12T10:00:00Z" },
  { seq: 2, email: "kevin.ross@example.com", firstName: "Kevin", lastName: "Ross", reason: "NO_CONSENT", detail: "Opt-in is “no” for Northwind Gear",
    locked: false, status: "HELD", heldAt: "2026-12-12T10:00:00Z" },
]

function backend(item: object, extra: Record<string, object> = {}) {
  const calls: { url: string; body?: string }[] = []
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body as string | undefined })
    if (url === "/api/v1/contacts/imports/i1") return new Response(JSON.stringify(item))
    if (url.startsWith("/api/v1/contacts/imports/i1/held")) {
      return new Response(JSON.stringify({ items: held, page: 0, size: 25, totalItems: 2, totalPages: 1 }))
    }
    for (const [k, v] of Object.entries(extra)) if (url.startsWith(k)) return new Response(JSON.stringify(v))
    return new Response("{}")
  }))
  return calls
}

describe("Contacts import", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("review: counts, Do Not Email rows locked, rows without consent decidable, nothing saved yet", async () => {
    backend({ ...base, status: "REVIEW", review })
    render(<ImportView id="i1" />)
    expect(await screen.findByText("Morgan Hale")).toBeTruthy()
    expect(within(screen.getByRole("group", { name: "Ready to import" })).getByText("2,267")).toBeTruthy()
    expect(screen.getByText("2,071 new · 196 updates")).toBeTruthy()
    expect(screen.getByText("nothing saved yet")).toBeTruthy()
    const locked = screen.getByText("Morgan Hale").closest("tr")!
    expect(within(locked).getByText("Never imported")).toBeTruthy()
    expect(within(locked).queryByRole("button", { name: "Import anyway" })).toBeNull()
    const open = screen.getByText("Kevin Ross").closest("tr")!
    expect(within(open).getByRole("button", { name: "Import anyway" })).toBeTruthy()
    expect(within(open).getByRole("button", { name: "Drop" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Import all 88 without consent" })).toBeTruthy()
    expect(screen.getByRole("button", { name: /Import 2,267 contacts/ })).toBeTruthy()
  })

  const preview = (guess: object) => ({
    "/api/v1/contacts/imports/i1/preview": {
      delimiter: ",", hasHeader: true, columns: ["E-mail", "First", "Brand"], emailsPerColumn: [1, 0, 0],
      rows: [["E-mail", "First", "Brand"], ["jamie.cole@example.com", "Jamie", "Northwind Gear"]], guess,
    },
    "/api/v1/brands/options": [{ publicId: "b1", name: "Northwind Gear", archived: false }, { publicId: "b2", name: "Other", archived: false }],
  })

  it("map: without a brand column or a default brand, the rows can't be checked yet", async () => {
    backend({ ...base, status: "MAPPING" }, preview({ EMAIL: 0, FIRST_NAME: 1 }))
    render(<ImportView id="i1" />)
    expect(await screen.findByText("jamie.cole@example.com")).toBeTruthy()
    expect((screen.getByRole("button", { name: /Check the rows/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/Choose a brand column/)).toBeTruthy()
  })

  it("map: sends the server's guess, fill-empty by default", async () => {
    const calls = backend({ ...base, status: "MAPPING" }, preview({ EMAIL: 0, FIRST_NAME: 1, BRAND: 2 }))
    render(<ImportView id="i1" />)
    expect(await screen.findByText("jamie.cole@example.com")).toBeTruthy()
    expect(screen.getByText("3 of 3 columns used")).toBeTruthy()
    const check = screen.getByRole("button", { name: /Check the rows/ })
    expect((check as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(check)
    await vi.waitFor(() => expect(calls.some((c) => c.url.endsWith("/map"))).toBe(true))
    const body = JSON.parse(calls.find((c) => c.url.endsWith("/map"))!.body!)
    expect(body.columns).toEqual({ EMAIL: 0, FIRST_NAME: 1, BRAND: 2 })
    expect(body.existing).toBe("FILL_EMPTY")
    expect(body.hasHeader).toBe(true)
  })
})
