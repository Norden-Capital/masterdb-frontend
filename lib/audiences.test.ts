import assert from "node:assert/strict"
import { test } from "node:test"

import { cleanDefinition, describeDefinition, describeRules, parseDomains, percent } from "./audiences.ts"
import { describeEvent } from "./contacts.ts"

test("an empty filter means every contact", () => {
  assert.deepEqual(cleanDefinition({ tags: [], firstSource: null, domains: [] }), {})
  assert.deepEqual(describeDefinition({}, {}), ["Every contact of this business"])
})

test("a filter reads as one line per condition, deleted names marked", () => {
  const lines = describeDefinition({
    brands: ["b1"], tags: ["t1", "t2"], withoutTags: ["gone"], freshness: ["FRESH"], validation: ["VALID", "NONE"],
    consent: "VALID", doNotEmail: "NOT_BLOCKED", domains: ["gmail.com"],
  }, { b1: "Quick Loans", t1: "VIP", t2: "Hot", gone: null })
  assert.deepEqual(lines, [
    "Brand is Quick Loans", "Has tag VIP or Hot", "Doesn't have tag (deleted)", "Domain is gmail.com",
    "Validation is fresh", "Last result: valid or no result yet", "Has valid consent", "Not on Do Not Email",
  ])
})

test("rules read as phrases", () => {
  assert.deepEqual(describeRules({ requireConsent: false, requireFresh: true, freshMonths: 6, excludeCatchAll: true,
    excludeUnknown: true, maxEmailsPerWeek: 2 }), [
    "Consent only where the brand requires it", "Validated in the last 6 months", "No conclusive result: left out",
    "Catch-all: left out", "At most 2 emails a week (for the sending software)",
  ])
  assert.equal(describeRules({ requireConsent: true, requireFresh: false, freshMonths: 1, excludeCatchAll: false,
    excludeUnknown: false })[4], "No frequency cap")
})

test("percent and domains", () => {
  assert.equal(percent(0, 0), "0%")
  assert.equal(percent(1, 30), "3.3%")
  assert.equal(percent(15, 30), "50%")
  assert.deepEqual(parseDomains(" @Gmail.com, yahoo.ca;gmail.com  "), ["gmail.com", "yahoo.ca"])
})

test("tagging shows on the timeline", () => {
  assert.deepEqual(describeEvent({ type: "TAGGED", details: { tag: "VIP", via: "BULK" } }),
    { title: "Tagged VIP", lines: ["With many contacts at once"] })
  assert.deepEqual(describeEvent({ type: "UNTAGGED", details: { tag: "VIP", via: "SINGLE" } }),
    { title: "Untagged VIP", lines: [] })
})
