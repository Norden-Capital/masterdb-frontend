"use client"

import { ChevronLeft, ChevronRight, Crown } from "lucide-react"
import { useEffect, useMemo, useState } from "react"

import { PermissionSummary } from "@/components/md/permission-grid"
import { useSession } from "@/components/md/session"
import { api, describe } from "@/lib/api"
import { device } from "@/lib/format"
import {
  buildYear, dayKey, dayText, failedText, MONTHS, monthStarts, SIGN_INS_PATH, signInsText, yearRange, type SignIns,
} from "@/lib/sign-ins"
import type { Catalogue } from "@/lib/types"

import { LockNote, PageHead, Row, Section } from "../parts"

type Load = { s: "loading" } | { s: "ok"; data: SignIns } | { s: "error"; message: string }

const timeFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hour: "2-digit", minute: "2-digit", hour12: false })
const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Toronto", day: "numeric", month: "short", year: "numeric" })

/** Settings › Account: your details, what you may do, and your year of sign-ins. */
export default function AccountSettingsPage() {
  const { me } = useSession()
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null)
  const today = useMemo(() => dayKey(new Date()), [])
  const thisYear = Number(today.slice(0, 4))
  const [year, setYear] = useState(thisYear)
  const [retry, setRetry] = useState(0)
  // The answer for one year (and try): another year shows "loading" until its answer comes.
  const asked = `${year}:${retry}`
  const [result, setResult] = useState<{ asked: string; load: Load } | null>(null)
  const load: Load = result?.asked === asked ? result.load : { s: "loading" }

  useEffect(() => {
    document.title = "Account · Settings · MasterDB"
    api<Catalogue>("/api/v1/permissions/catalogue").then(setCatalogue, () => {})
  }, [])
  useEffect(() => {
    let live = true
    api<SignIns>(`${SIGN_INS_PATH}?${yearRange(year)}`).then(
      (data) => live && setResult({ asked, load: { s: "ok", data } }),
      (e) => live && setResult({ asked, load: { s: "error", message: describe(e) } }),
    )
    return () => { live = false }
  }, [year, asked])

  const ask = me.isOwner ? "Can't be changed here" : "Ask the Owner to change this"
  const data = load.s === "ok" ? load.data : null
  const joined = data ? dayKey(new Date(data.joinedAt)) : null

  return (
    <div className="page st-page">
      <PageHead title="Account" description="Your details in MasterDB, and when you signed in." />

      <Section id="details" title="Your details">
        <Row label="Name" help="Shown in the app and in the activity log.">
          <span className="st-value-side"><span className="st-value">{me.fullName}</span><LockNote text={ask} /></span>
        </Row>
        <Row label="Email" help="You log in with it. We send links to it.">
          <span className="st-value-side"><span className="st-value">{me.email}</span><LockNote text={ask} /></span>
        </Row>
        <Row label="Role" help="What you can open and do.">
          <span className="st-value-side">
            <span className="st-chip">{me.isOwner ? <><Crown aria-hidden />Owner</> : "Admin"}</span>
            <LockNote text={me.isOwner ? "The Owner role stays the same" : "Only the Owner can change this"} />
          </span>
        </Row>
      </Section>

      <Section id="permissions" title="What I can do" aside={!me.isOwner && <span className="count">{me.permissions.length}</span>}>
        <div className="st-row-wrap">
          {me.isOwner ? <p className="st-help st-plain">The Owner can do everything in MasterDB.</p>
            : catalogue ? <PermissionSummary catalogue={catalogue} perms={new Set(me.permissions)} />
            : <span className="skel" style={{ width: "60%" }} />}
          {!me.isOwner && <p className="st-help st-plain">Need more? Ask the Owner or someone who manages users.</p>}
        </div>
      </Section>

      <Glance load={load} onRetry={() => setRetry((r) => r + 1)} />

      <Section id="activity" title="Sign-in activity" aside={
        <span className="st-year" role="group" aria-label="Year">
          <button type="button" className="icon-btn" aria-label={`Show ${year - 1}`} disabled={load.s === "loading" || !joined || year <= Number(joined.slice(0, 4))}
            onClick={() => setYear(year - 1)}><ChevronLeft aria-hidden /></button>
          <b className="num">{year}</b>
          <button type="button" className="icon-btn" aria-label={`Show ${year + 1}`} disabled={load.s === "loading" || year >= thisYear}
            onClick={() => setYear(year + 1)}><ChevronRight aria-hidden /></button>
        </span>
      }>
        <div className="st-row-wrap">
          <Heatmap year={year} today={today} joined={joined} data={data} loading={load.s === "loading"} />
        </div>
      </Section>
    </div>
  )
}

function Glance({ load, onRetry }: { load: Load; onRetry: () => void }) {
  if (load.s === "error") {
    return (
      <Section id="glance" title="At a glance">
        <div className="st-row-wrap" role="alert">
          <p className="err">Couldn&apos;t load your sign-ins. {load.message}</p>
          <button type="button" className="btn sm" onClick={onRetry} style={{ marginTop: 10 }}>Try again</button>
        </div>
      </Section>
    )
  }
  const d = load.s === "ok" ? load.data : null
  const last = d?.last ?? null
  const cells = [
    { label: "Days with a sign-in", value: d ? String(d.totals.daysWithSignIn) : null, sub: "this year" },
    { label: "Sign-ins", value: d ? String(d.totals.signIns) : null, sub: "this year" },
    { label: "Last sign-in", value: d ? (last ? `${dayFmt.format(new Date(last.at))}, ${timeFmt.format(new Date(last.at))}` : "Not yet") : null,
      sub: last ? [device(last.userAgent).label, last.ip].filter(Boolean).join(" · ") : "" },
    { label: "Failed tries", value: d ? String(d.totals.failed) : null, sub: "wrong password or code", bad: (d?.totals.failed ?? 0) > 0 },
  ]
  return (
    <Section id="glance" title="At a glance">
      <dl className="st-glance">
        {cells.map((c) => (
          <div key={c.label} className="st-glance-cell">
            <dt>{c.label}</dt>
            <dd className={c.bad ? "bad" : undefined}>{c.value ?? <span className="skel" style={{ width: 60 }} />}</dd>
            {c.sub && <span className="st-glance-sub">{c.sub}</span>}
          </div>
        ))}
      </dl>
      {d && <p className="st-help st-plain">Member since {dayFmt.format(new Date(d.joinedAt))}. Days are in Toronto time.</p>}
    </Section>
  )
}

function Heatmap({ year, today, joined, data, loading }: {
  year: number; today: string; joined: string | null; data: SignIns | null; loading: boolean
}) {
  const cells = useMemo(() => buildYear(year, today, joined, data?.days ?? null), [year, today, joined, data])
  const months = useMemo(() => monthStarts(cells), [cells])
  const weeks = cells.length / 7
  return (
    <div className="st-hm">
      <div className="st-hm-scroll">
        <div className="st-hm-months" style={{ gridTemplateColumns: `repeat(${weeks}, var(--cell))` }} aria-hidden>
          {months.map((m) => <span key={m.month} style={{ gridColumn: m.week + 1 }}>{MONTHS[m.month]}</span>)}
        </div>
        <div className="st-hm-body">
          <div className="st-hm-days" aria-hidden><span /><span>Mon</span><span /><span>Wed</span><span /><span>Fri</span><span /></div>
          <div className="st-hm-grid" role="img"
            aria-label={data ? `${year}: ${signInsText(data.totals.signIns)} on ${data.totals.daysWithSignIn} days, ${failedText(data.totals.failed)}` : `Sign-ins in ${year}, loading`}>
            {cells.map((c) => (
              <span key={c.key} className="st-hm-c" data-k={loading && c.kind !== "out" && c.kind !== "future" ? "bone" : c.kind}
                data-today={c.today || undefined} title={c.kind === "out" || loading ? undefined : dayText(c, year)} />
            ))}
          </div>
        </div>
      </div>
      <div className="st-hm-legend">
        <span><i className="st-hm-lg" data-k="ok" />Signed in</span>
        <span><i className="st-hm-lg" data-k="failed" />Only failed tries</span>
        <span><i className="st-hm-lg" data-k="none" />No sign-in</span>
        <span><i className="st-hm-lg" data-k="today" />Today</span>
      </div>
    </div>
  )
}
