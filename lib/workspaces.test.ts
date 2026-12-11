import assert from "node:assert/strict"
import { test } from "node:test"

import { afterSignIn, isWorkspacePage, pageAfterSwitch, preselected, safeNext } from "./workspaces.ts"

const loans = { publicId: "11111111-1111-4111-8111-111111111111", name: "Loans" }
const travel = { publicId: "22222222-2222-4222-8222-222222222222", name: "Travel" }

test("one workspace skips the picker, several or none show it", () => {
  assert.equal(afterSignIn({ workspaces: [loans] }, "/lists/emails"), "/lists/emails")
  assert.equal(afterSignIn({ workspaces: [loans, travel] }, "/lists/emails"), "/choose-workspace?next=%2Flists%2Femails")
  assert.equal(afterSignIn({ workspaces: [] }, "/"), "/choose-workspace?next=%2F")
  assert.equal(afterSignIn(undefined, "/servers/list"), "/servers/list")
})

test("next is only ever one of our own paths", () => {
  assert.equal(safeNext("https://evil.example/x"), "/")
  assert.equal(safeNext("//evil.example"), "/")
  assert.equal(safeNext("/choose-workspace?next=/"), "/")
  assert.equal(safeNext(null), "/")
  assert.equal(safeNext("/users?q=a"), "/users?q=a")
})

test("the picker preselects the workspace used last", () => {
  assert.equal(preselected({ workspace: travel, workspaces: [loans, travel] }), travel.publicId)
  assert.equal(preselected({ workspaces: [loans, travel] }), loans.publicId)
  assert.equal(preselected({ workspace: travel, workspaces: [loans] }), loans.publicId)
  assert.equal(preselected({ workspaces: [] }), null)
})

test("contacts, lists and validation are per workspace; a detail page goes back to its list after a switch", () => {
  assert.ok(isWorkspacePage("/contacts"))
  assert.ok(isWorkspacePage("/contacts/brands"))
  assert.ok(isWorkspacePage("/contacts/consent"))
  assert.ok(isWorkspacePage("/contacts/do-not-email"))
  assert.ok(isWorkspacePage("/lists/emails"))
  assert.ok(isWorkspacePage("/validation/check"))
  assert.ok(!isWorkspacePage("/servers/list"))
  assert.equal(pageAfterSwitch(`/lists/emails/${loans.publicId}`), "/lists/emails")
  assert.equal(pageAfterSwitch(`/validation/results/${loans.publicId}`), "/validation/results")
  assert.equal(pageAfterSwitch(`/contacts/${loans.publicId}`), "/contacts")
  assert.equal(pageAfterSwitch("/lists/emails"), null)
  assert.equal(pageAfterSwitch(`/servers/list/${loans.publicId}`), null)
})
