import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { storageText, storageTone } from "./storage-line"

describe("storage line", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

  it("says what is used out of the disk, and nothing when the numbers are not usable", () => {
    expect(storageText({ usedBytes: 3.2 * 1024 ** 3, totalBytes: 80 * 1024 ** 3, databaseBytes: 0, filesBytes: 0, countedAt: "" }))
      .toEqual({ text: "3.2 GB of 80 GB", pct: 4 })
    expect(storageText(null)).toBeNull()
    expect(storageText({ usedBytes: 1, totalBytes: 0, databaseBytes: 0, filesBytes: 0, countedAt: "" })).toBeNull()
  })

  it("colours the bar green, amber above 80%, red above 95%", () => {
    expect(storageTone(4)).toBe("ok")
    expect(storageTone(80)).toBe("ok")
    expect(storageTone(80.1)).toBe("warn")
    expect(storageTone(95)).toBe("warn")
    expect(storageTone(95.1)).toBe("full")
  })

  it("shows the bar and the text from the server", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      usedBytes: 3.2 * 1024 ** 3, totalBytes: 80 * 1024 ** 3, databaseBytes: 3 * 1024 ** 3, filesBytes: 0.2 * 1024 ** 3, countedAt: "2026-12-12T10:00:00Z",
    }))))
    const { StorageLine } = await import("./storage-line")
    render(<StorageLine />)
    expect(await screen.findByText("3.2 GB of 80 GB used")).toBeTruthy()
    expect(screen.getByText("Storage")).toBeTruthy()
    expect(screen.getByRole("meter", { name: "Storage used" }).getAttribute("aria-valuenow")).toBe("4")
    // Admins see the card without the Upgrade link.
    expect(screen.queryByRole("link", { name: /Upgrade/ })).toBeNull()
  })

  it("gives the Owner an Upgrade link to Contabo in a new tab", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      usedBytes: 1024 ** 3, totalBytes: 80 * 1024 ** 3, databaseBytes: 1024 ** 3, filesBytes: 0, countedAt: "2026-12-12T10:00:00Z",
    }))))
    const { StorageLine, STORAGE_UPGRADE_URL } = await import("./storage-line")
    render(<StorageLine owner />)
    const link = await screen.findByRole("link", { name: /Upgrade storage/ })
    expect(STORAGE_UPGRADE_URL).toBe("https://contabo.com/en/object-storage/")
    expect(link.getAttribute("href")).toBe(STORAGE_UPGRADE_URL)
    expect(link.getAttribute("target")).toBe("_blank")
    expect(link.getAttribute("rel")).toBe("noopener noreferrer")
  })

  it("hides itself when the server can't say (204)", async () => {
    const f = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal("fetch", f)
    const { StorageLine } = await import("./storage-line")
    const { container } = render(<StorageLine />)
    await vi.waitFor(() => expect(f).toHaveBeenCalled())
    expect(container.textContent).toBe("")
  })
})
