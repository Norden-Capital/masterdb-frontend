/**
 * Menu logic, kept free of React so `npm test` can check it. The main sidebar
 * is an icon rail of modules (sections); a section's pages are listed in the
 * second sidebar next to it. "Add …" pages are `extra` pages: they still belong
 * to the section and sit under a divider at the bottom of the second sidebar.
 * The entries themselves (labels, icons) live in components/md/app-frame.tsx.
 */

/** `cta`: an action page shown first and set apart (Contacts → Import); it is never the section's landing page. */
export type NavPage = { label: string; href: string; perm?: string; cta?: boolean }

export type NavModule = {
  key: string
  label: string
  /** The section's pages, in order (the second sidebar). */
  tabs: NavPage[]
  /** Pages of the module that are not tabs (add / install pages). */
  extra?: NavPage[]
  /** Not in the sidebar (e.g. My account), but still gives the top bar its title. */
  hidden?: boolean
}

type Can = (permission: string) => boolean

const allowed = (p: NavPage, can: Can) => !p.perm || can(p.perm)

/** "/" only matches itself; any other link also matches the pages under it. */
export function isActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** The pages this user may open. */
export function visibleTabs(m: NavModule, can: Can): NavPage[] {
  return m.tabs.filter((p) => allowed(p, can))
}

/**
 * Where the module's rail icon goes: its first allowed page that is not a `cta`, else the `cta`, else its first
 * allowed extra page; null = no access.
 */
export function moduleHref(m: NavModule, can: Can): string | null {
  const tabs = visibleTabs(m, can)
  return tabs.find((p) => !p.cta)?.href ?? tabs[0]?.href ?? (m.extra ?? []).find((p) => allowed(p, can))?.href ?? null
}

/** The extra (add / install) pages this user may open. */
export function visibleExtra(m: NavModule, can: Can): NavPage[] {
  return (m.extra ?? []).filter((p) => allowed(p, can))
}

/** A part of the top bar's breadcrumb; the last one has no link. */
export type Crumb = { label: string; href?: string }

/**
 * The breadcrumb: section, then its page when it is named differently (Contacts / Brands, but not
 * Lists / Lists), then what the page adds (a contact's address, an import step). Every part but the last links back.
 */
export function crumbs(m: NavModule | undefined, pathname: string, can: Can, extra: string[] = []): Crumb[] {
  if (!m) return []
  const page = activeTab(m, pathname) ?? (m.extra ?? []).find((p) => isActive(p.href, pathname))
  const parts: Crumb[] = [{ label: m.label, href: moduleHref(m, can) ?? undefined }]
  if (page && page.label !== m.label) parts.push({ label: page.label, href: page.href })
  else if (page) parts[0] = { label: m.label, href: page.href }
  for (const e of extra) parts.push({ label: e })
  const last = parts.length - 1
  return parts.map((c, i) => (i === last ? { label: c.label } : c))
}

/** Sidebar items: modules the user can open at least one page of; hidden ones are left out. */
export function visibleModules<T extends NavModule>(modules: readonly T[], can: Can): T[] {
  return modules.filter((m) => !m.hidden && moduleHref(m, can) !== null)
}

/** The module a path belongs to: the longest matching page, so /mta/list is Servers and / only the dashboard. */
export function moduleFor<T extends NavModule>(modules: readonly T[], pathname: string): T | undefined {
  let best: { m: T; len: number } | undefined
  for (const m of modules) {
    for (const p of [...m.tabs, ...(m.extra ?? [])]) {
      if (isActive(p.href, pathname) && (!best || p.href.length > best.len)) best = { m, len: p.href.length }
    }
  }
  return best?.m
}

/** The active tab: the longest tab href that matches (a detail page keeps its list's tab). */
export function activeTab(m: NavModule, pathname: string): NavPage | undefined {
  return m.tabs.filter((p) => isActive(p.href, pathname)).sort((a, b) => b.href.length - a.href.length)[0]
}
