import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { assign, fieldOf, heldOf, mappingProblem, stepCrumb, stepOf, stillHeld, type ImportReview } from "./imports.ts"

const review: ImportReview = {
  totalLines: 10, ready: 6, readyNew: 4, readyUpdates: 2, invalid: 1, duplicates: 1, unknownBrand: 0, dropped: 2, erased: 0,
  holds: [{ reason: "BLOCKED", held: 1, released: 0, dropped: 0 }, { reason: "NO_CONSENT", held: 2, released: 1, dropped: 1 }],
}

describe("stepOf and stepCrumb", () => {
  it("follows the import from upload to done", () => {
    assert.deepEqual(stepOf({ status: "UPLOADING" }), { step: 0, done: false })
    assert.deepEqual(stepOf({ status: "MAPPING" }), { step: 1, done: false })
    assert.deepEqual(stepOf({ status: "IMPORTING" }), { step: 1, done: false })
    assert.deepEqual(stepOf({ status: "REVIEW", review }), { step: 2, done: false })
    assert.deepEqual(stepOf({ status: "IMPORTING", review: { ...review, reviewedAt: "2026-12-12T10:00:00Z" } }), { step: 3, done: false })
    assert.deepEqual(stepOf({ status: "READY", review }), { step: 3, done: true })
  })

  it("names the step for the breadcrumb", () => {
    assert.equal(stepCrumb({ status: "MAPPING" }), "Map columns")
    assert.equal(stepCrumb({ status: "QUEUED" }), "Checking")
    assert.equal(stepCrumb({ status: "REVIEW", review }), "Review")
    assert.equal(stepCrumb({ status: "READY", review }), "Imported")
    assert.equal(stepCrumb({ status: "FAILED" }), "Failed")
  })
})

describe("held counts", () => {
  it("adds the rows still held, per reason too", () => {
    assert.equal(stillHeld(review), 3)
    assert.equal(heldOf(review, "NO_CONSENT"), 2)
    assert.equal(stillHeld(undefined), 0)
  })
})

describe("the column mapping", () => {
  it("keeps one field per column and one column per field", () => {
    let m = assign({}, 0, "EMAIL")
    m = assign(m, 1, "FIRST_NAME")
    assert.deepEqual(m, { EMAIL: 0, FIRST_NAME: 1 })
    m = assign(m, 2, "FIRST_NAME")
    assert.deepEqual(m, { EMAIL: 0, FIRST_NAME: 2 })
    m = assign(m, 0, "PHONE")
    assert.deepEqual(m, { FIRST_NAME: 2, PHONE: 0 })
    m = assign(m, 2, "")
    assert.deepEqual(m, { PHONE: 0 })
    assert.equal(fieldOf(m, 0), "PHONE")
    assert.equal(fieldOf(m, 1), "")
  })

  it("needs an email column and a brand", () => {
    assert.match(mappingProblem({}, "b1") ?? "", /email/)
    assert.match(mappingProblem({ EMAIL: 0 }, "") ?? "", /brand/)
    assert.equal(mappingProblem({ EMAIL: 0 }, "b1"), null)
    assert.equal(mappingProblem({ EMAIL: 0, BRAND: 3 }, ""), null)
  })
})
