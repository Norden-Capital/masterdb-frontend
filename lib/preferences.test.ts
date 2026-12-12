import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { DEFAULT_PREFS, normalizeCustomAccents, normalizePrefs, parseHex, prefAttributes, PREFS_SCRIPT } from "./preferences.ts"

describe("normalizePrefs", () => {
  it("gives today's MasterDB look for nothing or junk", () => {
    assert.deepEqual(normalizePrefs(undefined), DEFAULT_PREFS)
    assert.deepEqual(normalizePrefs("x"), DEFAULT_PREFS)
    assert.equal(DEFAULT_PREFS.theme, "light")
    assert.equal(DEFAULT_PREFS.template, "masterdb")
    assert.equal(DEFAULT_PREFS.shape, "medium")
  })

  it("keeps allowed values and drops unknown ones", () => {
    const p = normalizePrefs({ theme: "dark", template: "atlas", font: "dm-sans", stickyHeaders: false, accent: "#B44", sidebar: "lined" })
    assert.equal(p.theme, "dark")
    assert.equal(p.template, "masterdb")
    assert.equal(p.font, "dm-sans")
    assert.equal(p.stickyHeaders, false)
    assert.equal(p.accent, "#bb4444")
    assert.equal("sidebar" in p, false)
  })
})

describe("colours", () => {
  it("reads 3 or 6 hex digits, with or without #", () => {
    assert.equal(parseHex("b4461f"), "#b4461f")
    assert.equal(parseHex(" #ABC "), "#aabbcc")
    assert.equal(parseHex("orange"), null)
  })

  it("keeps at most 8 saved colours, no doubles", () => {
    const list = normalizeCustomAccents(["#111", "#111111", "zz", "#222", "#333", "#444", "#555", "#666", "#777", "#888", "#999"])
    assert.equal(list.length, 8)
    assert.deepEqual(list.slice(0, 2), ["#111111", "#222222"])
  })
})

describe("prefAttributes", () => {
  it("leaves the default template and accent off <html>", () => {
    const a = prefAttributes(DEFAULT_PREFS, false)
    assert.equal(a["data-template"], null)
    assert.equal(a["data-accent"], null)
    assert.equal(a["data-theme"], "light")
    assert.equal(a["data-shape"], "medium")
  })

  it("marks a dark look and a saved colour", () => {
    const a = prefAttributes({ ...DEFAULT_PREFS, theme: "dark", template: "claude", accent: "#123456" }, true)
    assert.equal(a["data-theme"], "dark")
    assert.equal(a["data-template"], "claude")
    assert.equal(a["data-accent"], "custom")
  })
})

describe("PREFS_SCRIPT", () => {
  function run(path: string, cookie: string) {
    const attrs: Record<string, string> = {}
    const style: Record<string, string> = {}
    const documentElement = {
      style: { setProperty: (k: string, v: string) => { style[k] = v }, removeProperty: (k: string) => { delete style[k] } },
      setAttribute: (k: string, v: string) => { attrs[k] = v },
      removeAttribute: (k: string) => { delete attrs[k] },
    }
    const fn = new Function("document", "location", "window", PREFS_SCRIPT)
    fn({ documentElement, cookie }, { pathname: path }, { matchMedia: () => ({ matches: false }) })
    return attrs
  }
  const cookie = `md_prefs=${encodeURIComponent(JSON.stringify({ theme: "dark", template: "supabase" }))}`

  it("paints the user's saved look behind the login", () => {
    const a = run("/contacts", cookie)
    assert.equal(a["data-theme"], "dark")
    assert.equal(a["data-template"], "supabase")
  })

  it("uses the default look on the sign-in pages", () => {
    const a = run("/login", cookie)
    assert.equal(a["data-theme"], "light")
    assert.equal(a["data-template"], undefined)
  })
})
