import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { activeTab, crumbs, isActive, moduleFor, moduleHref, type NavModule, visibleExtra, visibleModules, visibleTabs } from "./nav.ts"

const MODULES: NavModule[] = [
  { key: "dashboard", label: "Dashboard", tabs: [{ label: "Dashboard", href: "/" }] },
  { key: "dns", label: "DNS", tabs: [{ label: "Domains", href: "/dns/domains", perm: "DNS:VIEW" }],
    extra: [{ label: "Add domain", href: "/dns/add-domain", perm: "DNS:CREATE" }] },
  { key: "servers", label: "Servers",
    tabs: [{ label: "Servers", href: "/servers/list", perm: "SERVERS:VIEW" }, { label: "MTA list", href: "/mta/list", perm: "MTA:VIEW" }] },
  { key: "users", label: "Users",
    tabs: [{ label: "Users", href: "/users", perm: "USERS:VIEW" }, { label: "Activity log", href: "/activity", perm: "ACTIVITY_LOG:VIEW" }] },
  { key: "account", label: "My account", hidden: true, tabs: [{ label: "My account", href: "/account" }] },
]

const keys = (list: NavModule[]) => list.map((m) => m.key)

describe("visibleModules", () => {
  it("shows every module to someone who may do everything, but never a hidden one", () => {
    assert.deepEqual(keys(visibleModules(MODULES, () => true)), ["dashboard", "dns", "servers", "users"])
  })

  it("hides a module when no page of it is allowed", () => {
    assert.deepEqual(keys(visibleModules(MODULES, () => false)), ["dashboard"])
  })

  it("keeps a module when only one of its tabs is allowed", () => {
    assert.deepEqual(keys(visibleModules(MODULES, (p) => p === "ACTIVITY_LOG:VIEW")), ["dashboard", "users"])
  })

  it("keeps a module when only its add page is allowed", () => {
    assert.deepEqual(keys(visibleModules(MODULES, (p) => p === "DNS:CREATE")), ["dashboard", "dns"])
  })
})

describe("moduleHref and visibleTabs", () => {
  it("goes to the first allowed tab", () => {
    assert.equal(moduleHref(MODULES[3], (p) => p === "ACTIVITY_LOG:VIEW"), "/activity")
    assert.deepEqual(visibleTabs(MODULES[3], (p) => p === "ACTIVITY_LOG:VIEW").map((t) => t.href), ["/activity"])
  })

  it("falls back to an allowed extra page, else null", () => {
    assert.equal(moduleHref(MODULES[1], (p) => p === "DNS:CREATE"), "/dns/add-domain")
    assert.equal(moduleHref(MODULES[1], () => false), null)
  })
})

describe("moduleFor and activeTab", () => {
  it("finds the module of a tab, a detail page and an extra page", () => {
    assert.equal(moduleFor(MODULES, "/mta/list")?.key, "servers")
    assert.equal(moduleFor(MODULES, "/users/abc/permissions")?.key, "users")
    assert.equal(moduleFor(MODULES, "/dns/add-domain")?.key, "dns")
    assert.equal(moduleFor(MODULES, "/")?.key, "dashboard")
    assert.equal(moduleFor(MODULES, "/nowhere"), undefined)
  })

  it("marks the tab of a detail page, and none for an extra page", () => {
    assert.equal(activeTab(MODULES[3], "/users/abc")?.href, "/users")
    assert.equal(activeTab(MODULES[1], "/dns/add-domain"), undefined)
  })
})

describe("isActive", () => {
  it("matches the dashboard only on /", () => {
    assert.equal(isActive("/", "/"), true)
    assert.equal(isActive("/", "/users"), false)
  })

  it("matches a page and its sub-pages but not a longer name", () => {
    assert.equal(isActive("/users", "/users"), true)
    assert.equal(isActive("/users", "/users/abc/permissions"), true)
    assert.equal(isActive("/users", "/users-archive"), false)
  })
})

const CONTACTS: NavModule = {
  key: "contacts", label: "Contacts",
  tabs: [
    { label: "Import", href: "/contacts/import", perm: "CONTACTS:IMPORT", cta: true },
    { label: "Contacts", href: "/contacts", perm: "CONTACTS:VIEW" },
    { label: "Brands", href: "/contacts/brands", perm: "BRANDS:VIEW" },
  ],
}

describe("an action page first in a section", () => {
  it("is never the landing page while another page is allowed", () => {
    assert.equal(moduleHref(CONTACTS, () => true), "/contacts")
    assert.equal(moduleHref(CONTACTS, (p) => p === "CONTACTS:IMPORT"), "/contacts/import")
  })

  it("is hidden without its permission", () => {
    assert.deepEqual(visibleTabs(CONTACTS, (p) => p !== "CONTACTS:IMPORT").map((t) => t.label), ["Contacts", "Brands"])
  })

  it("wins the longest match for its own pages", () => {
    assert.equal(activeTab(CONTACTS, "/contacts/import/abc")?.label, "Import")
    assert.equal(activeTab(CONTACTS, "/contacts/abc")?.label, "Contacts")
  })
})

describe("visibleExtra", () => {
  it("lists the add pages this user may open", () => {
    assert.deepEqual(visibleExtra(MODULES[1], (p) => p === "DNS:CREATE").map((p) => p.href), ["/dns/add-domain"])
    assert.deepEqual(visibleExtra(MODULES[1], () => false), [])
  })
})

describe("crumbs", () => {
  const all = () => true
  it("names the section and the page, the last part without a link", () => {
    assert.deepEqual(crumbs(MODULES[2], "/mta/list", all), [{ label: "Servers", href: "/servers/list" }, { label: "MTA list" }])
  })

  it("does not repeat a page named like its section", () => {
    assert.deepEqual(crumbs(CONTACTS, "/contacts", all), [{ label: "Contacts" }])
  })

  it("adds what the page says, with links on every earlier part", () => {
    assert.deepEqual(crumbs(CONTACTS, "/contacts/import/abc", all, ["Review"]), [
      { label: "Contacts", href: "/contacts" }, { label: "Import", href: "/contacts/import" }, { label: "Review" },
    ])
    assert.deepEqual(crumbs(CONTACTS, "/contacts/abc", all, ["ann@example.com"]), [
      { label: "Contacts", href: "/contacts" }, { label: "ann@example.com" },
    ])
  })

  it("names an extra page, and nothing outside a section", () => {
    assert.deepEqual(crumbs(MODULES[1], "/dns/add-domain", all), [{ label: "DNS", href: "/dns/domains" }, { label: "Add domain" }])
    assert.deepEqual(crumbs(undefined, "/x", all), [])
  })
})
