// Run with `npm test` (Node's built-in test runner).
import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { COUNTRIES, countryCode } from "./countries.ts"

describe("countries", () => {
  it("lists countries by English name with their code", () => {
    assert.ok(COUNTRIES.some((c) => c.code === "CA" && c.name === "Canada"))
    assert.ok(COUNTRIES.every((c) => /^[A-Z]{2}$/.test(c.code)))
  })

  it("finds the code from a stored name or code, any case", () => {
    assert.equal(countryCode("Canada"), "CA")
    assert.equal(countryCode(" united states "), "US")
    assert.equal(countryCode("fr"), "FR")
    assert.equal(countryCode("Mars"), null)
    assert.equal(countryCode(""), null)
  })
})
