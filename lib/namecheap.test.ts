import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { canSave, defaultAccount, emptyInput, inputFrom, type NamecheapAccountItem } from "./namecheap.ts"

const ACCOUNT: NamecheapAccountItem = {
  publicId: "a1", label: "Main", apiUser: "u", username: "u", apiKeySet: true, clientIp: "203.0.113.10",
  customClientIp: false, environment: "production", createdAt: "", updatedAt: "", domainCount: 2,
}

describe("account form", () => {
  it("needs a key only when adding", () => {
    const filled = { ...emptyInput(), label: "Main", apiUser: "u" }
    assert.equal(canSave(filled, true), false)
    assert.equal(canSave({ ...filled, apiKey: "k" }, true), true)
    assert.equal(canSave(filled, false), true)
    assert.equal(canSave({ ...filled, label: " " }, false), false)
  })

  it("starts from the saved account with an empty key and only its own client IP", () => {
    assert.deepEqual(inputFrom(ACCOUNT), { label: "Main", apiUser: "u", username: "u", apiKey: "", clientIp: "",
      environment: "production" })
    assert.equal(inputFrom({ ...ACCOUNT, customClientIp: true, clientIp: "198.51.100.2" }).clientIp, "198.51.100.2")
  })
})

describe("pickers", () => {
  it("preselects the only account, never one of several", () => {
    assert.equal(defaultAccount([]), "")
    assert.equal(defaultAccount([{ publicId: "a1" }]), "a1")
    assert.equal(defaultAccount([{ publicId: "a1" }, { publicId: "a2" }]), "")
  })
})
