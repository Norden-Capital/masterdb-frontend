import assert from "node:assert/strict"
import { test } from "node:test"

import { describeEvent } from "./contacts.ts"
import { blockText, canRemove, proofText, reasonsFor, scopeText, wordingLabel } from "./donotemail.ts"

test("each scope offers only the reasons the backend takes", () => {
  assert.deepEqual(reasonsFor("GLOBAL"), ["HARD_BOUNCE", "COMPLAINT", "SPAM_TRAP", "MANUAL"])
  assert.deepEqual(reasonsFor("BRAND"), ["UNSUBSCRIBE", "MANUAL"])
  assert.deepEqual(reasonsFor("WORKSPACE"), ["UNSUBSCRIBE", "MANUAL"])
})

test("blocks in words", () => {
  assert.equal(scopeText({ scope: "GLOBAL" }), "All businesses")
  assert.equal(scopeText({ scope: "BRAND", brand: { name: "Quick Loans" } }), "Brand: Quick Loans")
  assert.equal(blockText({ scope: "WORKSPACE", reason: "UNSUBSCRIBE" }), "Unsubscribed · This business")
  assert.equal(blockText({ scope: "GLOBAL", reason: "HARD_BOUNCE" }), "Hard bounce · All businesses")
})

test("only the Owner removes a global block", () => {
  const admin = (p: string) => p === "DO_NOT_EMAIL:DELETE"
  const owner = () => true
  assert.equal(canRemove({ scope: "GLOBAL", active: true }, admin), false)
  assert.equal(canRemove({ scope: "GLOBAL", active: true }, owner), true)
  assert.equal(canRemove({ scope: "BRAND", active: true }, admin), true)
  assert.equal(canRemove({ scope: "BRAND", active: false }, owner), false)
  assert.equal(canRemove({ scope: "WORKSPACE", active: true }, () => false), false)
})

test("consent proof and wording labels", () => {
  assert.equal(wordingLabel({ version: 2, title: "Sign-up form" }), "v2 · Sign-up form")
  assert.equal(proofText({ source: "Website", ip: "203.0.113.7", form: "quickloans.test/apply" }),
    "Website · IP 203.0.113.7 · quickloans.test/apply")
  assert.equal(proofText({ source: "Phone", form: "Call script A" }), "Phone · Call script A")
})

test("consent and block timeline entries", () => {
  const brand = { publicId: "b", name: "Quick Loans" }
  assert.deepEqual(describeEvent({ type: "CONSENT_GIVEN", brand, details: { version: 2, title: "Sign-up form",
    consentType: "IMPLIED", source: "Website", ip: "203.0.113.7", expiresAt: "2028-11-01T00:00:00Z" } }), {
    title: "Consent given to Quick Loans",
    lines: ["Implied consent, wording v2 (Sign-up form)", "Source: Website · IP 203.0.113.7", "Ends 2028-11-01"],
  })
  assert.deepEqual(describeEvent({ type: "BLOCKED", details: { scope: "GLOBAL", reason: "HARD_BOUNCE",
    source: "VALIDATION", jobName: "June check" } }), {
    title: "Blocked: Hard bounce · All businesses",
    lines: ["Our SMTP check found no such mailbox (job June check)"],
  })
  assert.deepEqual(describeEvent({ type: "UNBLOCKED", brand, details: { scope: "BRAND", reason: "UNSUBSCRIBE",
    note: "Opted back in" } }), { title: "Unblocked: Unsubscribed · Brand: Quick Loans", lines: ["Reason: Opted back in"] })
})
