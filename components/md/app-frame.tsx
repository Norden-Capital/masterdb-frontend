"use client"

import { Building2, Database, Ellipsis, PanelLeftClose, PanelLeftOpen, Upload, UserRound } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"

import {
  AdminIcon, AudiencesIcon, ContactsIcon, DashboardIcon, DnsIcon, HelpIcon, ListsIcon, PAGE_ICONS as I, ServersIcon, SettingsIcon,
  ValidationIcon,
} from "@/components/md/rail-icons"
import { CrumbProvider, usePageCrumbs } from "@/components/md/crumbs"
import { PhoneActionsSlot, SideActionsProvider, SideActionsSlot } from "@/components/md/side-actions"
import { StorageLine } from "@/components/md/storage-line"
import { useSession } from "@/components/md/session"
import { LogoutDialog, LogoutIcon } from "@/components/md/logout"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { initials } from "@/lib/format"
import {
  activeTab, crumbs, moduleFor, moduleHref, type NavModule, type NavPage, visibleModules, visibleTabs,
} from "@/lib/nav"
import { CHOOSE_PATH, isWorkspacePage } from "@/lib/workspaces"
import { WorkspaceSwitcher } from "@/components/md/workspace-switcher"
import { EmptyState } from "@/components/md/states"

type Icon = React.ComponentType<React.SVGProps<SVGSVGElement>>
type Page = NavPage & { icon: Icon }
type Module = NavModule & { icon: Icon; tabs: Page[]; extra?: Page[] }

/**
 * The menu (design/dual-sidebar, variant A): sections in the icon rail; the
 * second sidebar next to it holds the section's name, the open page's actions
 * (`<SideActions>`: Add contact, Import, Add brand…), the section's pages and,
 * at the bottom, the storage line. Pages have no header of their own (owner,
 * 2026-12-12). Pages the user may not open are hidden (the API checks again).
 * "Add …" pages (`extra`) belong to the section but are reached from their
 * page's action button, not listed.
 */
const MODULES: Module[] = [
  { key: "dashboard", label: "Dashboard", icon: DashboardIcon, tabs: [{ label: "Dashboard", href: "/", icon: DashboardIcon }] },
  { key: "contacts", label: "Contacts", icon: ContactsIcon,
    tabs: [
      { label: "Import", href: "/contacts/import", perm: "CONTACTS:IMPORT", cta: true, icon: I.import },
      { label: "Contacts", href: "/contacts", perm: "CONTACTS:VIEW", icon: I.contacts },
      { label: "Brands", href: "/contacts/brands", perm: "BRANDS:VIEW", icon: I.brands },
      { label: "Consent", href: "/contacts/consent", perm: "CONSENT:VIEW", icon: I.consent },
      { label: "Do Not Email", href: "/contacts/do-not-email", perm: "DO_NOT_EMAIL:VIEW", icon: I.doNotEmail },
      { label: "Tags", href: "/contacts/tags", perm: "TAGS:VIEW", icon: I.tags },
    ] },
  { key: "audiences", label: "Audiences", icon: AudiencesIcon,
    tabs: [
      { label: "Segments", href: "/audiences/segments", perm: "SEGMENTS:VIEW", icon: I.segments },
      { label: "Audience builder", href: "/audiences", perm: "AUDIENCES:VIEW", icon: I.audienceBuilder },
      { label: "Exports", href: "/audiences/exports", perm: "AUDIENCES:VIEW", icon: I.exports },
      { label: "Sending rules", href: "/audiences/rules", perm: "SENDING_RULES:VIEW", icon: I.sendingRules },
    ] },
  { key: "lists", label: "Lists", icon: ListsIcon,
    tabs: [{ label: "Lists", href: "/lists/emails", perm: "LISTS:VIEW", icon: I.lists }],
    extra: [{ label: "Upload list to check", href: "/lists/add", perm: "LISTS:CREATE", icon: I.import }] },
  { key: "validation", label: "Validation", icon: ValidationIcon, tabs: [
    { label: "Check one email", href: "/validation/check", perm: "VALIDATION:VIEW", icon: I.checkOne },
    { label: "Bulk validation", href: "/validation/bulk", perm: "VALIDATION:VIEW", icon: I.bulkValidation },
    { label: "Results", href: "/validation/results", perm: "VALIDATION:VIEW", icon: I.results },
    { label: "List status", href: "/validation/status", perm: "VALIDATION:VIEW", icon: I.listStatus },
  ] },
  { key: "dns", label: "DNS", icon: DnsIcon,
    tabs: [
      { label: "Domains", href: "/dns/domains", perm: "DNS:VIEW", icon: I.domains },
      { label: "Namecheap accounts", href: "/dns/namecheap", perm: "DNS:VIEW", icon: I.namecheap },
    ],
    extra: [{ label: "Add domain", href: "/dns/add-domain", perm: "DNS:CREATE", icon: I.add }] },
  { key: "servers", label: "Servers", icon: ServersIcon,
    tabs: [
      { label: "Servers", href: "/servers/list", perm: "SERVERS:VIEW", icon: I.servers },
      { label: "MTA list", href: "/mta/list", perm: "MTA:VIEW", icon: I.mtaList },
      { label: "MTA manager", href: "/mta/manager", perm: "MTA:VIEW", icon: I.mtaManager },
    ],
    extra: [
      { label: "Add VPS server", href: "/servers/add", perm: "SERVERS:CREATE", icon: I.add },
      { label: "Install MTA", href: "/mta/install", perm: "MTA:CREATE", icon: I.installMta },
    ] },
  // "OWNER" is no real permission: only the owner passes `can`; the API checks again.
  { key: "admin", label: "Administration", icon: AdminIcon,
    tabs: [
      { label: "Users & permissions", href: "/users", perm: "USERS:VIEW", icon: I.users },
      { label: "Activity log", href: "/activity", perm: "OWNER", icon: I.activityLog },
      { label: "Backups", href: "/backups", perm: "OWNER", icon: I.backups },
      { label: "Workspaces", href: "/workspaces", perm: "OWNER", icon: I.workspaces },
    ] },
  // Every user's own settings (rail bottom, not in the module list): General = their own look.
  { key: "settings", label: "Settings", icon: SettingsIcon, hidden: true, tabs: [
    { label: "General", href: "/settings/general", icon: I.general },
    { label: "Account", href: "/settings/account", icon: I.account },
    { label: "Security", href: "/settings/security", icon: I.security },
  ] },
  { key: "dev", label: "Components", icon: DashboardIcon, hidden: true, tabs: [{ label: "Components", href: "/dev/components", icon: I.dev }] },
]

/** Phone bottom bar: these four, then "More" for the rest. */
const BOTTOM = ["dashboard", "lists", "validation", "servers"]

/** The second sidebar's fold choice (remembered for every section); none = open, folded by itself under 1280 px. */
const FOLD_KEY = "md.subnav"
type Fold = "open" | "folded" | null

const NARROW = "(max-width: 1279px)"

function subscribeNarrow(cb: () => void) {
  const mq = window.matchMedia(NARROW)
  mq.addEventListener("change", cb)
  return () => mq.removeEventListener("change", cb)
}

/** Under 1280 px the second sidebar folds by itself (unless the user unfolded it). */
function useNarrow(): boolean {
  return useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => false)
}

const foldListeners = new Set<() => void>()

function subscribeFold(cb: () => void) {
  foldListeners.add(cb)
  window.addEventListener("storage", cb)
  return () => {
    foldListeners.delete(cb)
    window.removeEventListener("storage", cb)
  }
}

function readFold(): Fold {
  const v = window.localStorage.getItem(FOLD_KEY)
  return v === "open" || v === "folded" ? v : null
}

function saveFold(v: Fold) {
  if (v) window.localStorage.setItem(FOLD_KEY, v)
  foldListeners.forEach((cb) => cb())
}

export function AppFrame({ children }: { children: React.ReactNode }) {
  return <CrumbProvider><SideActionsProvider><Frame>{children}</Frame></SideActionsProvider></CrumbProvider>
}

function Frame({ children }: { children: React.ReactNode }) {
  const { me, can } = useSession()
  const pathname = usePathname()
  const pageCrumbs = usePageCrumbs()
  const [more, setMore] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const fold = useSyncExternalStore(subscribeFold, readFold, () => null)
  const narrow = useNarrow()
  const moreRef = useRef<HTMLDivElement>(null)

  const folded = fold === "folded" || (fold === null && narrow)
  const toggleFold = useCallback(() => saveFold(folded ? "open" : "folded"), [folded])

  // "[" folds or unfolds the second sidebar (not while typing).
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "[" || e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return
      toggleFold()
    }
    document.addEventListener("keydown", key)
    return () => document.removeEventListener("keydown", key)
  }, [toggleFold])

  useEffect(() => {
    if (!more) return
    const close = (e: MouseEvent) => { if (!moreRef.current?.contains(e.target as Node)) setMore(false) }
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMore(false)
    document.addEventListener("mousedown", close)
    document.addEventListener("keydown", esc)
    return () => {
      document.removeEventListener("mousedown", close)
      document.removeEventListener("keydown", esc)
    }
  }, [more])

  const modules = visibleModules(MODULES, can)
  const current = moduleFor(MODULES, pathname)
  const tabs = (current ? visibleTabs(current, can) : []) as Page[]
  const tab = current ? activeTab(current, pathname) : undefined
  // Hidden sections (Settings) are not in the rail list but still show their pages.
  // Every section has it now (its page actions and the storage line live there), Settings too.
  const showSubnav = !!current && (!current.hidden || tabs.length > 1)
  const trail = crumbs(current, pathname, can, pageCrumbs)
  const bottom = BOTTOM.map((k) => modules.find((m) => m.key === k)).filter((m): m is Module => !!m)
  const rest = modules.filter((m) => !BOTTOM.includes(m.key))
  const pages = tabs.filter((t) => !t.cta)

  const item = (p: Page, kind: "page") => {
    const Icon = p.icon
    const active = tab?.href === p.href
    const link = (
      <Link key={p.href} href={p.href} className={`sub-item ${kind} ${active ? "active" : ""}`}
        aria-current={active ? "page" : undefined} aria-label={folded ? p.label : undefined}>
        <Icon /><span className="lbl">{p.label}</span>
      </Link>
    )
    return folded ? <RailTip key={p.href} label={p.label}>{link}</RailTip> : link
  }

  return (
    <div className={`app collapsed ${showSubnav ? "has-subnav" : ""}`}>
      <header className="topbar">
        {/* The switcher lives at the top of the second sidebar; this copy shows only on pages without one and on phones. */}
        <span className="tb-ws-slot"><WorkspaceSwitcher /><span className="tb-div hide-sm" /></span>
        <nav className="tb-crumbs" aria-label="Breadcrumb">
          <ol>
            {trail.map((c, i) => (
              <li key={i}>
                {c.href ? <Link href={c.href}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
              </li>
            ))}
          </ol>
        </nav>
        <span className="tb-spacer" />
        {can("CONTACTS:IMPORT") && (
          <Link className="btn primary tb-import squircle" href="/contacts/import" aria-label="Import contacts">
            <Upload /><span>Import</span>
          </Link>
        )}
        <Link className="tb-user squircle" href="/settings/account" title="My account">
          <span className="avatar squircle">{initials(me.fullName)}</span>
          <div><b>{me.fullName}</b><span>{me.isOwner ? "Owner" : "Admin"}</span></div>
        </Link>
      </header>

      <TooltipProvider delay={150}>
      <nav className="sidebar" aria-label="Main">
        <div className="rail-top">
          <RailTip label="MasterDB">
            <Link className="rail-logo squircle" href="/" aria-label="MasterDB home"><Database /></Link>
          </RailTip>
        </div>
        {modules.map((m) => {
          const Icon = m.icon
          const href = moduleHref(m, can) ?? "/"
          const active = current?.key === m.key
          return (
            <RailTip key={m.key} label={m.label}>
              <Link className={`nav-item ${active ? "active" : ""}`} href={href} aria-label={m.label}
                aria-current={active ? "page" : undefined}>
                <Icon /><span>{m.label}</span>
              </Link>
            </RailTip>
          )
        })}
        <span className="spacer" />
        {/* What Help does is still to be decided by the owner; it does nothing yet. */}
        <RailTip label="Help"><button type="button" className="nav-item" aria-label="Help"><HelpIcon /><span>Help</span></button></RailTip>
        <RailTip label="Settings">
          <Link className={`nav-item ${current?.key === "settings" ? "active" : ""}`} href="/settings/general" aria-label="Settings"
            aria-current={current?.key === "settings" ? "page" : undefined}>
            <SettingsIcon /><span>Settings</span>
          </Link>
        </RailTip>
        <RailTip label="Log out">
          <button type="button" className="nav-item nav-logout" aria-label="Log out" aria-haspopup="dialog"
            onClick={() => setConfirmLogout(true)}>
            <LogoutIcon /><span>Log out</span>
          </button>
        </RailTip>
      </nav>

      {showSubnav && current && (
        <nav className={`subnav ${folded ? "mini" : ""}`} aria-label={`${current.label} pages`}>
          <div className="subnav-ws"><WorkspaceSwitcher /></div>
          <div className="subnav-head">
            <h2>{current.label}</h2>
            <RailTip label={folded ? "Show page names ( [ )" : "Fold to icons ( [ )"}>
              <button type="button" className="subnav-fold" onClick={toggleFold} aria-expanded={!folded}
                aria-label={folded ? `Show the ${current.label} page names` : `Fold the ${current.label} pages to icons`}>
                {folded ? <PanelLeftOpen /> : <PanelLeftClose />}
              </button>
            </RailTip>
          </div>
          <SideActionsSlot />
          {pages.map((p) => item(p, "page"))}
          <StorageLine />
        </nav>
      )}
      </TooltipProvider>

      <main className="main">
        {showSubnav && pages.length > 1 && (
          <nav className="subnav-chips" aria-label={`${current?.label} pages`}>
            {pages.map((p) => {
              const Icon = p.icon
              const on = tab?.href === p.href
              return (
                <Link key={p.href} href={p.href} className={`${p.cta ? "cta" : ""} ${on ? "on" : ""}`} aria-current={on ? "page" : undefined}>
                  <Icon />{p.label}
                </Link>
              )
            })}
          </nav>
        )}
        <PhoneActionsSlot />
        {/* A new workspace remounts the page, so every list and number is fetched again for it. */}
        <Fragment key={me.workspace?.publicId ?? "none"}>
          {!me.workspace && isWorkspacePage(pathname) ? <NoWorkspace hasAny={me.workspaces.length > 0} /> : children}
        </Fragment>
      </main>
      <nav className="bottombar" aria-label="Main">
        {bottom.map((m) => {
          const Icon = m.icon
          return (
            <Link key={m.key} href={moduleHref(m, can) ?? "/"} className={current?.key === m.key ? "on" : ""}
              aria-current={current?.key === m.key ? "page" : undefined}>
              <Icon />{m.label}
            </Link>
          )
        })}
        <div ref={moreRef} style={{ display: "contents" }}>
          <button className={current && !BOTTOM.includes(current.key) ? "on" : ""} aria-haspopup="menu" aria-expanded={more}
            onClick={() => setMore(!more)}>
            <Ellipsis />More
          </button>
          {more && (
            <div className="more-sheet" role="menu">
              {rest.map((m) => {
                const Icon = m.icon
                return <Link key={m.key} role="menuitem" href={moduleHref(m, can) ?? "/"} onClick={() => setMore(false)}><Icon />{m.label}</Link>
              })}
              <hr />
              <Link role="menuitem" href="/settings/general" onClick={() => setMore(false)}><UserRound />Settings</Link>
              <button role="menuitem" className="more-logout" onClick={() => { setMore(false); setConfirmLogout(true) }}>
                <LogoutIcon />Log out
              </button>
            </div>
          )}
        </div>
      </nav>

      <LogoutDialog open={confirmLogout} onOpenChange={setConfirmLogout} />
    </div>
  )
}

/**
 * Lists and validation belong to a workspace: without one, say why the page is
 * empty instead of calling the API (which would answer 403 WORKSPACE_REQUIRED).
 */
function NoWorkspace({ hasAny }: { hasAny: boolean }) {
  return (
    <div className="page">
      <div className="card">
        <EmptyState icon={<Building2 />} title={hasAny ? "Choose a workspace" : "No workspace yet"}
          text={hasAny ? "Lists and validation belong to a business. Choose which one to work in."
            : "Lists and validation belong to a business, and you don't have one yet. Ask the Owner to give you a workspace."}
          action={hasAny ? <Link className="btn primary" href={`${CHOOSE_PATH}?next=${encodeURIComponent("/")}`}>Choose a workspace</Link> : undefined} />
      </div>
    </div>
  )
}

/** shadcn tooltip to the right of a rail icon. */
function RailTip({ label, children }: { label: string; children: React.ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent className="rail-tip" side="right" sideOffset={10}>{label}</TooltipContent>
    </Tooltip>
  )
}
