// Run with `npm test` (Node's built-in test runner).
import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { busy, scheduleLabel, validTime } from "./backups.ts"

describe("backups", () => {
  it("describes the schedule", () => {
    assert.equal(scheduleLabel({ schedule: "DAILY", time: "03:15", weekday: null }), "Every day at 03:15")
    assert.equal(scheduleLabel({ schedule: "WEEKLY", time: "04:00", weekday: 7 }), "Every Sunday at 04:00")
    assert.equal(scheduleLabel({ schedule: null, time: null, weekday: null }), "Schedule not known yet")
  })

  it("accepts only HH:MM times", () => {
    assert.ok(validTime("03:15"))
    assert.ok(validTime("23:59"))
    assert.ok(!validTime("24:00"))
    assert.ok(!validTime("3:15"))
    assert.ok(!validTime("03:60"))
    assert.ok(!validTime(null))
  })

  it("is busy while an action waits or runs", () => {
    const r = (status: "QUEUED" | "RUNNING" | "DONE" | "FAILED") =>
      ({ id: "1", action: "RUN" as const, backupId: null, status, message: null, createdAt: "", finishedAt: null, by: "" })
    assert.ok(busy([r("DONE"), r("QUEUED")]))
    assert.ok(busy([r("RUNNING")]))
    assert.ok(!busy([r("DONE"), r("FAILED")]))
  })
})
