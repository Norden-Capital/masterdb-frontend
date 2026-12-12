import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { buildYear, dayText, monthStarts } from "./sign-ins.ts"

describe("buildYear", () => {
  const cells = buildYear(2026, "2026-11-08", "2026-03-10", [{ date: "2026-11-06", ok: 1, failed: 1 }, { date: "2026-05-01", ok: 0, failed: 2 }])

  it("fills whole Monday-first weeks", () => {
    assert.equal(cells.length % 7, 0)
    assert.equal(cells[0].weekday, 0)
    // 1 Jan 2026 is a Thursday: Monday to Wednesday before it are not drawn.
    assert.deepEqual(cells.slice(0, 4).map((c) => c.kind), ["out", "out", "out", "before"])
  })

  it("marks sign-ins, failed-only days, future days and today", () => {
    const at = (key: string) => cells.find((c) => c.key === key)!
    assert.equal(at("2026-11-06").kind, "ok")
    assert.equal(at("2026-05-01").kind, "failed")
    assert.equal(at("2026-11-07").kind, "none")
    assert.equal(at("2026-11-09").kind, "future")
    assert.equal(at("2026-11-08").today, true)
    assert.equal(dayText(at("2026-11-06"), 2026), "Fri 6 Nov 2026 · 1 sign-in · 1 failed try")
  })

  it("labels every month once", () => {
    assert.deepEqual(monthStarts(cells).map((m) => m.month), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  })
})
