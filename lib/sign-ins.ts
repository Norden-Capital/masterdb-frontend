// Sign-in activity (Settings › Account heatmap):
// GET /api/v1/account/sign-ins?from=YYYY-01-01&to=YYYY-12-31, days in America/Toronto.

export type SignInDay = { date: string; ok: number; failed: number }
export type SignIns = {
  from: string
  to: string
  /** Only days with something. */
  days: SignInDay[]
  totals: { daysWithSignIn: number; signIns: number; failed: number }
  /** The latest sign-in ever (null: none yet). */
  last: { at: string; userAgent: string | null; ip: string | null } | null
  joinedAt: string
}

export const SIGN_INS_PATH = "/api/v1/account/sign-ins"
export const yearRange = (year: number) => `from=${year}-01-01&to=${year}-12-31`

const ZONE = "America/Toronto"
const keyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE })
/** "2026-12-02": the day in Toronto. */
export const dayKey = (d: Date) => keyFmt.format(d)

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

export type CellKind = "out" | "future" | "before" | "none" | "ok" | "failed"
export type Cell = { key: string; month: number; day: number; weekday: number; kind: CellKind; ok: number; failed: number; today: boolean }

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d))
const isoOf = (d: Date) => d.toISOString().slice(0, 10)

/**
 * One calendar year in Monday-first weeks (columns of 7). Days outside the year
 * are "out" (not drawn); after today "future"; before joining "before".
 */
export function buildYear(year: number, today: string, joined: string | null, days: SignInDay[] | null): Cell[] {
  const byDay = new Map((days ?? []).map((d) => [d.date, d]))
  const jan1 = utc(year, 0, 1)
  const start = utc(year, 0, 1 - ((jan1.getUTCDay() + 6) % 7))
  const dec31 = utc(year, 11, 31)
  const end = utc(year, 11, 31 + (6 - ((dec31.getUTCDay() + 6) % 7)))
  const cells: Cell[] = []
  for (let d = start; d <= end; d = utc(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)) {
    const key = isoOf(d)
    const hit = byDay.get(key)
    const ok = hit?.ok ?? 0
    const failed = hit?.failed ?? 0
    const kind: CellKind = d.getUTCFullYear() !== year ? "out"
      : key > today ? "future"
      : joined && key < joined ? "before"
      : ok ? "ok" : failed ? "failed" : "none"
    cells.push({ key, month: d.getUTCMonth(), day: d.getUTCDate(), weekday: (d.getUTCDay() + 6) % 7, kind, ok, failed, today: key === today })
  }
  return cells
}

/** The first week (column) of each month, for the labels over the grid. */
export function monthStarts(cells: Cell[]): { month: number; week: number }[] {
  const out: { month: number; week: number }[] = []
  for (let w = 0; w * 7 < cells.length; w++) {
    const week = cells.slice(w * 7, w * 7 + 7)
    const first = week.find((c) => c.kind !== "out" && c.day === 1)
    if (first) out.push({ month: first.month, week: w })
    else if (w === 0) {
      const c = week.find((x) => x.kind !== "out")
      if (c) out.push({ month: c.month, week: 0 })
    }
  }
  return out
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
export const signInsText = (n: number) => plural(n, "sign-in", "sign-ins")
export const failedText = (n: number) => plural(n, "failed try", "failed tries")

/** "Tue 20 Oct 2026". */
export const longDay = (c: Cell, year: number) => `${WEEKDAYS[c.weekday]} ${c.day} ${MONTHS[c.month]} ${year}`

/** What a day's tooltip says. */
export function dayText(c: Cell, year: number): string {
  const day = longDay(c, year)
  if (c.kind === "future") return `${day} · Not yet`
  if (c.kind === "before") return `${day} · Before you joined`
  if (!c.ok && !c.failed) return `${day} · No sign-in`
  return [day, c.ok ? signInsText(c.ok) : "", c.failed ? failedText(c.failed) : ""].filter(Boolean).join(" · ")
}
