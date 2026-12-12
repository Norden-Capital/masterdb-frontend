"use client"

import {
  Activity, Ban, Building2, ChevronRight, FileUp, HeartPulse, LineChart as LineChartIcon, RefreshCw,
  ScrollText, ShieldCheck, Signature, Target, Users,
} from "lucide-react"
import Link from "next/link"
import { useCallback, useRef } from "react"

import { LineChart } from "@/components/md/line-chart"
import { LiveStatus } from "@/components/md/progress"
import { useSession } from "@/components/md/session"
import { ErrorState, LoadingState } from "@/components/md/states"
import { usePoll } from "@/components/md/use-poll"
import { api } from "@/lib/api"
import { relative, when } from "@/lib/format"
import { count } from "@/lib/table"
import type { DashboardJob, DashboardOverview, DashboardSummary } from "@/lib/types"
import { Welcome } from "./welcome"

type Data = { summary: DashboardSummary; overview: DashboardOverview | null; overviewError: unknown }

const pct = (n: number, total: number) => (total > 0 ? (n / total) * 100 : 0)
const share = (n: number, total: number) => `${pct(n, total).toFixed(pct(n, total) < 10 && n > 0 ? 1 : 0)}%`

/**
 * Start page: the current business's numbers, one card per module the person
 * may see (the server leaves the others out), then the team and the activity
 * log. Counted on the server set-based and cached a few minutes; the refresh
 * button asks for a recount. No sending numbers: MasterDB doesn't send.
 */
export function Dashboard() {
  const { can } = useSession()
  const allowed = can("DASHBOARD:VIEW")
  const force = useRef(false)
  const fetcher = useCallback(async (signal: AbortSignal): Promise<Data> => {
    const refresh = force.current
    force.current = false
    const [summary, overview] = await Promise.all([
      api<DashboardSummary>("/api/v1/dashboard/summary", { signal }),
      api<DashboardOverview>(`/api/v1/dashboard/overview${refresh ? "?refresh=true" : ""}`, { signal })
        .then((o) => ({ o, e: null as unknown }), (e: unknown) => {
          if (signal.aborted) throw e
          return { o: null, e }
        }),
    ])
    return { summary, overview: overview.o, overviewError: overview.e }
  }, [])
  const p = usePoll(fetcher, { interval: 60_000, enabled: allowed })

  if (!allowed) return <Welcome />
  const recount = () => { force.current = true; p.refresh() }
  const o = p.data?.overview ?? null
  const head = (
    <div className="page-head">
      <h1>Dashboard</h1>
      {o && <span className="meta">{o.workspaceName}</span>}
      <span className="meta"><LiveStatus status={p.status} updatedAt={p.updatedAt} failures={p.failures} /></span>
      <div className="actions">
        {o && <span className="muted small" title={when(o.computedAt)}>Counted {relative(o.computedAt)}</span>}
        <button className="btn icon-only" onClick={recount} title="Count again" aria-label="Count again"><RefreshCw /></button>
      </div>
    </div>
  )
  if (p.error && !p.data) return <>{head}<ErrorState title="Couldn't load the numbers" error={p.error} onRetry={p.refresh} /></>
  if (!p.data) return <>{head}<div className="card"><LoadingState label="Loading dashboard numbers" /></div></>
  const s = p.data.summary
  const contactsTrend = o?.trend?.weeks.filter((w) => w.contacts != null).map((w) => ({ x: w.weekStart, y: w.contacts! })) ?? []
  const blocksTrend = o?.trend?.weeks.filter((w) => w.blocks != null).map((w) => ({ x: w.weekStart, y: w.blocks! })) ?? []

  return (
    <>
      {head}
      {o && <Kpis o={o} />}
      {!o && p.data.overviewError != null && (
        <ErrorState title="Couldn't load this business's numbers" error={p.data.overviewError} onRetry={recount}
          style={{ marginBottom: "1.25rem" }} />
      )}
      {o?.allBusinesses && <AllBusinesses all={o.allBusinesses} current={o.workspacePublicId} />}
      {o && (
        <div className="grid-2 dash-grid">
          {o.contacts && <ContactsCard c={o.contacts} canOpen={can("CONTACTS:VIEW")} />}
          {o.health && <HealthCard h={o.health} />}
          {o.doNotEmail && <DneCard d={o.doNotEmail} />}
          {o.consent && <ConsentCard brands={o.consent} />}
          {o.imports && <ImportsCard i={o.imports} />}
          {o.validation && <ValidationCard v={o.validation} />}
          {o.audiences && <AudiencesCard a={o.audiences} />}
        </div>
      )}
      {(contactsTrend.length > 0 || blocksTrend.length > 0) && (
        <section className="card dash-wide" aria-labelledby="dash-trend">
          <div className="card-head"><LineChartIcon /><h2 id="dash-trend">Last 12 weeks</h2>
            <span className="muted small">End of each week (UTC); this week so far</span></div>
          <div className="card-pad dash-charts">
            {contactsTrend.length > 0 && <LineChart title="Contacts in this business" unit="contacts"
              color="var(--series-contacts)" points={contactsTrend} />}
            {blocksTrend.length > 0 && <LineChart title="Active blocks that apply here" unit="blocks"
              color="var(--series-blocks)" points={blocksTrend} />}
          </div>
        </section>
      )}
      <TeamAndActivity s={s} />
    </>
  )
}

/** The strip of big numbers: only those the person may see. */
function Kpis({ o }: { o: DashboardOverview }) {
  const items: React.ReactNode[] = []
  if (o.contacts) {
    items.push(<Kpi key="c" icon={<Users />} label="Contacts" value={o.contacts.total} meta={`${count(o.contacts.newLast30Days)} new in 30 days`} />)
    items.push(<Kpi key="n" icon={<Activity />} label="New this week" value={o.contacts.newLast7Days} meta="First linked in the last 7 days" />)
  }
  if (o.health) {
    const total = o.health.fresh + o.health.stale + o.health.never
    items.push(<Kpi key="f" icon={<HeartPulse />} label="Fresh results" value={o.health.fresh}
      meta={`${share(o.health.fresh, total)} checked in ${o.health.freshMonths} months`} />)
  }
  if (o.doNotEmail) {
    items.push(<Kpi key="b" icon={<Ban />} label="Blocked" value={o.doNotEmail.global + o.doNotEmail.business}
      meta={`${count(o.doNotEmail.global)} global · ${count(o.doNotEmail.business)} this business`} />)
  }
  if (o.imports && items.length < 4) {
    items.push(<Kpi key="h" icon={<FileUp />} label="Held rows" value={o.imports.heldRows} meta="Waiting for review" />)
  }
  if (items.length === 0) return null
  return <div className="kpis">{items.slice(0, 4)}</div>
}

function AllBusinesses({ all, current }: { all: NonNullable<DashboardOverview["allBusinesses"]>; current: string }) {
  return (
    <section className="card" aria-labelledby="dash-all" style={{ marginBottom: "1.5rem" }}>
      <div className="card-head"><Building2 /><h2 id="dash-all">All businesses</h2><span className="muted small">Owner only</span></div>
      <div className="card-pad dash-numbers">
        <Num label="Contacts, all businesses" value={all.contacts} meta="A contact in two businesses counts once" />
        <Num label="Global blocks" value={all.globalBlocks} />
        {all.workspaces.map((w) => (
          <Num key={w.publicId} label={w.name} value={w.contacts}
            meta={`${count(w.businessBlocks)} business blocks${w.publicId === current ? " · current" : ""}`} />
        ))}
      </div>
    </section>
  )
}

function ContactsCard({ c, canOpen }: { c: NonNullable<DashboardOverview["contacts"]>; canOpen: boolean }) {
  const max = Math.max(1, ...c.byBrand.map((b) => b.contacts))
  const imported = c.bySourceType.find((t) => t.type === "CONTACT_IMPORT")?.contacts ?? 0
  const fromLists = c.bySourceType.find((t) => t.type === "LIST_IMPORT")?.contacts ?? 0
  const manual = c.bySourceType.find((t) => t.type === "MANUAL")?.contacts ?? 0
  return (
    <Card id="dash-contacts" icon={<Users />} title="Contacts" link={canOpen ? { href: "/contacts", label: "Open contacts" } : undefined}>
      <div className="dash-numbers">
        <Num label="Total" value={c.total} />
        <Num label="New, last 7 days" value={c.newLast7Days} />
        <Num label="New, last 30 days" value={c.newLast30Days} />
      </div>
      <h3 className="dash-sub">By brand</h3>
      {c.byBrand.length === 0 ? <p className="muted small">No brands yet.</p> : (
        <ul className="dash-bars">
          {c.byBrand.map((b) => (
            <li key={b.publicId} role="group" aria-label={`${b.name}: ${count(b.contacts)} contacts`}>
              <span className="dash-bar-l">{b.name}{b.archived && <span className="muted"> (archived)</span>}</span>
              <span className="dash-bar"><i style={{ width: `${pct(b.contacts, max)}%` }} /></span>
              <b className="num">{count(b.contacts)}</b>
            </li>
          ))}
        </ul>
      )}
      <h3 className="dash-sub">By first source</h3>
      <Split label="First source" parts={[
        { label: "Import", value: imported, color: "var(--series-contacts)" },
        ...(fromLists ? [{ label: "List (before imports)", value: fromLists, color: "var(--amber-bd)" }] : []),
        { label: "Added by hand", value: manual, color: "var(--grey-bd)" },
      ]} />
      {c.topSources.length > 0 && (
        <ol className="dash-list">
          {c.topSources.map((t) => (
            <li key={`${t.type}:${t.label}`}><span className="truncate">{t.label}</span><b className="num">{count(t.contacts)}</b></li>
          ))}
        </ol>
      )}
    </Card>
  )
}

const CATEGORY_LABEL: Record<string, string> = {
  VALID: "Valid", CATCH_ALL: "Catch-all", BOUNCE: "Bounce", SOFT_BOUNCE: "Soft bounce", REJECT: "Reject", NONE: "Never checked",
}

function HealthCard({ h }: { h: NonNullable<DashboardOverview["health"]> }) {
  const total = h.fresh + h.stale + h.never
  const checked = total - h.categories.NONE
  return (
    <Card id="dash-health" icon={<HeartPulse />} title="Data health">
      <Split label="Freshness" parts={[
        { label: `Fresh (under ${h.freshMonths} months)`, value: h.fresh, color: "var(--success)" },
        { label: "Stale", value: h.stale, color: "var(--amber-bd)" },
        { label: "Never checked", value: h.never, color: "var(--grey-bd)" },
      ]} />
      <h3 className="dash-sub">Last result</h3>
      <ul className="dash-list">
        {(Object.keys(CATEGORY_LABEL) as (keyof typeof h.categories)[]).map((k) => (
          <li key={k} role="group" aria-label={CATEGORY_LABEL[k]}>
            <span>{CATEGORY_LABEL[k]}</span><b className="num">{count(h.categories[k])}</b>
          </li>
        ))}
      </ul>
      <p className="muted small" style={{ marginTop: "0.625rem" }}>
        Catch-all share: <b className="num">{share(h.categories.CATCH_ALL, checked)}</b> of checked contacts
      </p>
    </Card>
  )
}

const SCOPE_LABEL = { GLOBAL: "Global", WORKSPACE: "This business", BRAND: "Brand" } as const

function DneCard({ d }: { d: NonNullable<DashboardOverview["doNotEmail"]> }) {
  return (
    <Card id="dash-dne" icon={<Ban />} title="Do Not Email" link={{ href: "/contacts/do-not-email", label: "Open list" }}>
      <div className="dash-numbers">
        <Num label="Global blocks" value={d.global} meta="Every business" />
        <Num label="This business" value={d.business} meta={`${count(d.unsubscribes)} unsubscribes`} />
        <Num label="Added, last 7 days" value={d.addedLast7Days} />
      </div>
      <h3 className="dash-sub">Recent additions</h3>
      {d.recent.length === 0 ? <p className="muted small">No blocks yet.</p> : (
        <ul className="dash-list">
          {d.recent.map((b, i) => (
            <li key={`${b.email}:${i}`}>
              <span className="truncate">{b.email}</span>
              <span className="muted small">{b.scope === "BRAND" && b.brandName ? b.brandName : SCOPE_LABEL[b.scope]} · {reasonLabel(b.reason)} · {relative(b.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function reasonLabel(r: string) {
  return r.charAt(0) + r.slice(1).toLowerCase().replace("_", " ")
}

function ConsentCard({ brands }: { brands: NonNullable<DashboardOverview["consent"]> }) {
  return (
    <Card id="dash-consent" icon={<Signature />} title="Consent" link={{ href: "/contacts/consent", label: "Open consent" }}>
      {brands.length === 0 ? <p className="muted small">No active brands yet.</p> : brands.map((b) => (
        <div key={b.publicId} className="dash-brand">
          <div className="dash-brand-h">
            <b>{b.name}</b>
            {b.consentRequired && <span className="pill orange">Consent required</span>}
            <span className="muted small num" style={{ marginLeft: "auto" }}>{count(b.contacts)} contacts</span>
          </div>
          <Split label={`Consent for ${b.name}`} parts={[
            { label: "Valid", value: b.valid, color: "var(--success)" },
            { label: "Expired", value: b.expired, color: "var(--amber-bd)" },
            { label: "Withdrawn", value: b.withdrawn, color: "var(--destructive)" },
            { label: "None", value: b.none, color: "var(--grey-bd)" },
          ]} />
        </div>
      ))}
    </Card>
  )
}

const LIST_STATUS: Record<string, string> = { READY: "green", REVIEW: "amber", FAILED: "red" }

function ImportsCard({ i }: { i: NonNullable<DashboardOverview["imports"]> }) {
  return (
    <Card id="dash-imports" icon={<FileUp />} title="Contacts imports" link={{ href: "/contacts/import", label: "Open Import" }}>
      <div className="dash-numbers">
        <Num label="Held rows waiting" value={i.heldRows} meta={`${count(i.listsInReview)} file${i.listsInReview === 1 ? "" : "s"} in review`} />
        <Num label="Duplicate files refused" value={i.duplicatesRefused30Days} meta={`Last 30 days · ${count(i.duplicatesRefused)} in all`} />
      </div>
      {i.reviewLists.length > 0 && (
        <>
          <h3 className="dash-sub">Waiting for review</h3>
          <ul className="dash-list">
            {i.reviewLists.map((l) => (
              <li key={l.publicId}>
                <Link className="link truncate" href={`/contacts/import/${l.publicId}`}>{l.name}</Link>
                <span className="muted small num">{count(l.held)} held{l.status === "REVIEW" ? " · not imported yet" : ""}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="dash-sub">Recent imports</h3>
      {i.recent.length === 0 ? <p className="muted small">No import yet.</p> : (
        <ul className="dash-list">
          {i.recent.map((l) => (
            <li key={l.publicId}>
              <Link className="link truncate" href={`/contacts/import/${l.publicId}`}>{l.name}</Link>
              <span className="muted small num">{count(l.records)} contacts · {relative(l.createdAt)}</span>
              <span className={`pill ${LIST_STATUS[l.status] ?? "grey"}`}>{l.status.charAt(0) + l.status.slice(1).toLowerCase()}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function JobRow({ j }: { j: DashboardJob }) {
  const done = j.total - j.pending
  return (
    <li>
      <Link className="link truncate" href={`/validation/results/${j.publicId}`}>{j.name}</Link>
      <span className="muted small num">
        {j.status === "RUNNING" ? `${count(done)} of ${count(j.total)} checked` : `${count(j.total)} addresses · ${relative(j.finishedAt ?? j.createdAt)}`}
      </span>
      <span className={`pill ${j.status === "RUNNING" ? "blue" : j.status === "COMPLETED" ? "green" : "grey"}`}>
        {j.source === "RECHECK" ? "Re-check" : j.status.charAt(0) + j.status.slice(1).toLowerCase()}
      </span>
    </li>
  )
}

function ValidationCard({ v }: { v: NonNullable<DashboardOverview["validation"]> }) {
  const r = v.recheck
  return (
    <Card id="dash-validation" icon={<ShieldCheck />} title="Validation" link={{ href: "/validation/status", label: "Open jobs" }}>
      <div className="dash-numbers">
        <Num label="Running now" value={v.running.length} />
        <Num label="Jobs, last 7 days" value={v.jobsLast7Days} />
      </div>
      {v.running.length > 0 && <><h3 className="dash-sub">Running</h3><ul className="dash-list">{v.running.map((j) => <JobRow key={j.publicId} j={j} />)}</ul></>}
      <h3 className="dash-sub">Recent</h3>
      {v.recent.length === 0 ? <p className="muted small">No finished jobs yet.</p> : <ul className="dash-list">{v.recent.map((j) => <JobRow key={j.publicId} j={j} />)}</ul>}
      <h3 className="dash-sub">Nightly re-check</h3>
      <p className="small" role="group" aria-label="Nightly re-check">
        <span className={`pill ${r.enabled ? "green" : "grey"}`}>{r.enabled ? "On" : "Off"}</span>{" "}
        {r.enabled ? <>Up to <b className="num">{count(r.dailyCap)}</b> a night{r.nextRunAt && <> · next {when(r.nextRunAt)}</>}</> : "Stale addresses are not re-checked automatically."}
        {r.lastRunAt && <span className="muted"> · last run {relative(r.lastRunAt)}{r.lastQueued != null && `, ${count(r.lastQueued)} queued`}</span>}
      </p>
    </Card>
  )
}

function AudiencesCard({ a }: { a: NonNullable<DashboardOverview["audiences"]> }) {
  return (
    <Card id="dash-audiences" icon={<Target />} title="Audiences" link={{ href: "/audiences/exports", label: "Open exports" }}>
      <div className="dash-numbers">
        <Num label="Exports, last 7 days" value={a.exportsLast7Days} />
        <Num label="Addresses exported" value={a.eligibleLast7Days} meta="Last 7 days" />
      </div>
      <h3 className="dash-sub">Recent exports</h3>
      {a.recent.length === 0 ? <p className="muted small">No exports yet.</p> : (
        <ul className="dash-list">
          {a.recent.map((e) => (
            <li key={e.publicId}>
              <span className="truncate">{e.brandName}</span>
              <span className="muted small num">{count(e.eligible)} addresses · {relative(e.createdAt)}</span>
              {e.expired && <span className="pill grey">Expired</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function TeamAndActivity({ s }: { s: DashboardSummary }) {
  const { can } = useSession()
  const u = s.users
  const w = (n: number) => `${pct(n, u.total)}%`
  return (
    <div className="grid-2" style={{ marginTop: "1.5rem" }}>
      <section className="card" aria-labelledby="dash-users">
        <div className="card-head">
          <Users /><h2 id="dash-users">Team</h2>
          {can("USERS:VIEW") && <Link className="link" href="/users">Users &amp; permissions<ChevronRight /></Link>}
        </div>
        <div className="card-pad">
          <div className="dash-numbers" style={{ marginBottom: "1rem" }}>
            <Num label="Accounts" value={u.total} meta="Owner included" />
            <Num label="Signed in now" value={s.openSessions} meta="Open sessions" />
          </div>
          <div className="sharebar" role="img" aria-label={`${u.active} active, ${u.invited} invited, ${u.disabled} disabled`}>
            <span style={{ width: w(u.active), background: "var(--success)" }} />
            <span style={{ width: w(u.invited), background: "var(--info)" }} />
            <span style={{ width: w(u.disabled), background: "var(--grey-bd)" }} />
          </div>
          <div className="legend">
            <LegendItem label="Active" value={u.active} color="var(--success)" />
            <LegendItem label="Invited" value={u.invited} color="var(--info)" />
            <LegendItem label="Disabled" value={u.disabled} color="var(--grey-bd)" />
          </div>
        </div>
      </section>
      <section className="card" aria-labelledby="dash-activity">
        <div className="card-head">
          <ScrollText /><h2 id="dash-activity">Activity log</h2>
          {can("OWNER") && <Link className="link" href="/activity">Open log<ChevronRight /></Link>}
        </div>
        <div className="card-pad dash-numbers">
          <Num label="Last 24 hours" value={s.activity.last24Hours} />
          <Num label="Last 7 days" value={s.activity.last7Days} />
        </div>
      </section>
    </div>
  )
}

// ---------------------------------------------------------------- pieces

function Card(props: { id: string; icon: React.ReactNode; title: string; link?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <section className="card" aria-labelledby={props.id}>
      <div className="card-head">
        {props.icon}<h2 id={props.id}>{props.title}</h2>
        {props.link && <Link className="link" href={props.link.href}>{props.link.label}<ChevronRight /></Link>}
      </div>
      <div className="card-pad">{props.children}</div>
    </section>
  )
}

/** A share bar (2px gaps between parts) with a legend that names every part, its number and share. */
function Split(props: { label: string; parts: { label: string; value: number; color: string }[] }) {
  const total = props.parts.reduce((a, p) => a + p.value, 0)
  return (
    <div>
      <div className="sharebar" role="img"
        aria-label={`${props.label}: ${props.parts.map((p) => `${p.label} ${count(p.value)}`).join(", ")}`}>
        {props.parts.filter((p) => p.value > 0).map((p) => <span key={p.label} style={{ width: `${pct(p.value, total)}%`, background: p.color }} />)}
      </div>
      <div className="legend">
        {props.parts.map((p) => (
          <span key={p.label} role="group" aria-label={p.label}>
            <i style={{ background: p.color }} />{p.label} <b className="num">{count(p.value)}</b>
            <span className="muted small">{share(p.value, total)}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

/** One number of the strip at the top: icon + label, big number, small grey line. No box (design direction 4.13). */
function Kpi(props: { icon: React.ReactNode; label: string; value: number; meta: string }) {
  return (
    <div className="kpi" role="group" aria-label={props.label}>
      <span className="kpi-l">{props.icon}{props.label}</span>
      <span className="kpi-v num">{count(props.value)}</span>
      <span className="kpi-m">{props.meta}</span>
    </div>
  )
}

function Num(props: { label: string; value: number; meta?: string }) {
  return (
    <div role="group" aria-label={props.label}>
      <div className="muted small">{props.label}</div>
      <div className="dash-num num">{count(props.value)}</div>
      {props.meta && <div className="muted small">{props.meta}</div>}
    </div>
  )
}

function LegendItem(props: { label: string; value: number; color: string }) {
  return (
    <span role="group" aria-label={props.label}>
      <i style={{ background: props.color }} />{props.label} <b className="num">{count(props.value)}</b>
    </span>
  )
}

