import assert from "node:assert/strict"
import { test } from "node:test"

import { describeEvent, fullName, sourceText } from "./contacts.ts"

test("a name only when one is known", () => {
  assert.equal(fullName({ firstName: "Ann", lastName: "Lee" }), "Ann Lee")
  assert.equal(fullName({ lastName: "Lee" }), "Lee")
  assert.equal(fullName({}), null)
})

test("first sources read as a list or by hand", () => {
  assert.equal(sourceText({ sourceType: "LIST_IMPORT", sourceLabel: "June leads" }), "List: June leads")
  assert.equal(sourceText({ sourceType: "MANUAL", sourceLabel: "Added by hand" }), "Added by hand")
  assert.equal(sourceText({ sourceType: "CONTACT_IMPORT", sourceLabel: "Spring Expo" }), "Import: Spring Expo")
})

test("timeline entries in words", () => {
  const brand = { publicId: "b", name: "Quick Loans" }
  assert.deepEqual(describeEvent({ type: "CREATED", details: { via: "LIST_IMPORT" } }),
    { title: "Contact created", lines: ["From a list import"] })
  assert.deepEqual(describeEvent({ type: "ADDED_TO_LIST", details: { listName: "June leads" }, brand }),
    { title: "Added to list June leads", lines: ["Brand: Quick Loans"] })
  assert.deepEqual(describeEvent({ type: "BRAND_LINKED", details: { source: "LIST_IMPORT", listName: "June leads" }, brand }),
    { title: "Linked to Quick Loans", lines: ["First source: list June leads"] })
  assert.deepEqual(describeEvent({ type: "CREATED", details: { via: "CONTACT_IMPORT", importName: "expo.csv" } }),
    { title: "Contact created", lines: ["Imported from expo.csv"] })
  assert.deepEqual(describeEvent({ type: "BRAND_LINKED", details: { source: "CONTACT_IMPORT", sourceLabel: "Fair", importName: "expo.csv" }, brand }),
    { title: "Linked to Quick Loans", lines: ["First source: Fair (import expo.csv)"] })
  assert.deepEqual(describeEvent({ type: "BRAND_LINKED", details: { source: "MANUAL", brandName: "Trips" } }),
    { title: "Linked to Trips", lines: ["Added by hand"] })
  assert.deepEqual(describeEvent({ type: "EDITED", details: { phone: "— → 555-0100" } }),
    { title: "Details edited", lines: ["Phone: — → 555-0100"] })
  assert.equal(describeEvent({ type: "MERGED", details: { merged: "a@b.test" } }).title, "Merged with a@b.test")
  assert.deepEqual(describeEvent({ type: "VALIDATED", details: { category: "SOFT_BOUNCE", jobName: "June check" } }),
    { title: "Validated: soft bounce", lines: ["Job: June check"] })
})
