import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { SessionProvider } from "@/components/md/session"
import { ToastProvider } from "@/components/md/toast"
import ValidationResultsPage from "./page"

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }) }))

function job(id: string, name: string, status: string) {
  return { publicId: id, name, source: "PASTE", status, total: 2, pending: 0, checked: 2, valid: 2, bounce: 0, softBounce: 0,
    reject: 0, catchAll: 0, unknown: 0, duplicates: 0, invalid: 0, retries: 0, servers: [], createdAt: "2026-11-10T09:00:00Z",
    startedAt: "2026-11-10T09:00:00Z" }
}

function backend(permissions: string[]) {
  const calls: { url: string; body?: string }[] = []
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body as string | undefined })
    if (url === "/api/v1/auth/me") {
      return new Response(JSON.stringify({ publicId: "u1", email: "a@example.test", fullName: "Ann Lee", isOwner: false, permissions }))
    }
    if (url.startsWith("/api/v1/validation/jobs?")) {
      return new Response(JSON.stringify({ items: [job("j1", "March leads", "COMPLETED"), job("j2", "Busy one", "RUNNING")],
        page: 0, size: 25, totalItems: 2, totalPages: 1 }))
    }
    if (url === "/api/v1/validation/jobs/delete") {
      return new Response(JSON.stringify({ deleted: 1, skipped: [{ publicId: "j2", name: "Busy one", reason: "It is running: stop it first." }], notFound: [] }))
    }
    return new Response("{}", { status: 404 })
  }))
  return calls
}

const page = () => render(<SessionProvider><ToastProvider><ValidationResultsPage /></ToastProvider></SessionProvider>)

describe("Validation results page", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("searches by name and deletes the selected jobs, listing the ones skipped", async () => {
    const calls = backend(["VALIDATION:VIEW", "VALIDATION:DELETE"])
    page()
    expect(await screen.findByText("March leads")).toBeTruthy()

    fireEvent.change(screen.getByLabelText("Search jobs"), { target: { value: "march" } })
    await waitFor(() => expect(calls.some((c) => c.url.includes("q=march"))).toBe(true))

    // A new search shows skeleton rows until its answer is here.
    fireEvent.click(await screen.findByLabelText("Select March leads"))
    fireEvent.click(screen.getByLabelText("Select Busy one"))
    fireEvent.click(screen.getByRole("button", { name: "Delete selected (2)" }))
    fireEvent.click(await screen.findByRole("button", { name: "Delete 2 jobs" }))
    expect(await screen.findByText("1 job was not deleted")).toBeTruthy()
    expect(screen.getByText(/It is running: stop it first/)).toBeTruthy()
    const del = calls.find((c) => c.url === "/api/v1/validation/jobs/delete")
    expect(JSON.parse(del!.body!)).toEqual({ ids: ["j1", "j2"] })
  })

  it("has no checkboxes without the delete permission", async () => {
    backend(["VALIDATION:VIEW"])
    page()
    expect(await screen.findByText("March leads")).toBeTruthy()
    expect(screen.queryByLabelText("Select March leads")).toBeNull()
  })
})
