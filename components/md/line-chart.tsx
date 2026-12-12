"use client"

import { useId, useRef, useState } from "react"

import { count } from "@/lib/table"

export type LinePoint = { x: string; y: number }

const W = 560
const H = 180
const PAD = { top: 14, right: 64, bottom: 26, left: 48 }

/** "Oct 5" for an ISO date (the week's Monday), in UTC so it never shifts a day. */
export function weekLabel(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "UTC" })
}

/** 1,234 → "1.2k"; 2,500,000 → "2.5M" (axis labels only; tooltips and the table show the full number). */
export function short(n: number): string {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`
  if (n >= 10_000) return `${Math.round(n / 1000)}k`
  if (n >= 1_000) return `${+(n / 1000).toFixed(1)}k`
  return String(n)
}

/**
 * A round top for the y axis, at least the largest value, whose half (the middle gridline) is a whole number:
 * counts never get a "2.5" tick. 1, 2, 4, 5, 6, 8 or 10 × a power of ten, the top even (0 → 2).
 */
export function niceMax(max: number): number {
  if (max <= 0) return 2
  const p = 10 ** Math.floor(Math.log10(max))
  for (const m of [1, 2, 4, 5, 6, 8, 10]) if (m * p >= max && (m * p) % 2 === 0) return m * p
  return 10 * p
}

/**
 * One series over time: a 2px line on a light area, a marker and the value at
 * the last point, three recessive gridlines. Hover (or focus + arrow keys)
 * shows a crosshair and the week's value; "Show as table" lists every point.
 * One series per chart (two measures of different size get two charts, never
 * two y axes). `color` is a CSS colour (a design token).
 */
export function LineChart(props: { title: string; unit: string; color: string; points: LinePoint[] }) {
  const { points } = props
  const [active, setActive] = useState<number | null>(null)
  const ref = useRef<SVGSVGElement>(null)
  const id = useId()
  const n = points.length
  if (n === 0) return null
  const top = niceMax(Math.max(...points.map((p) => p.y)))
  const iw = W - PAD.left - PAD.right
  const ih = H - PAD.top - PAD.bottom
  const x = (i: number) => PAD.left + (n === 1 ? iw / 2 : (i / (n - 1)) * iw)
  const y = (v: number) => PAD.top + ih - (v / top) * ih
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join("")
  const area = `${line}L${x(n - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`
  const last = points[n - 1]
  const shown = active ?? null
  const describe = (i: number) => `Week of ${weekLabel(points[i].x)}: ${count(points[i].y)} ${props.unit}`

  function pick(clientX: number) {
    const svg = ref.current
    if (!svg) return
    const r = svg.getBoundingClientRect()
    const sx = ((clientX - r.left) / r.width) * W
    const i = Math.round(((sx - PAD.left) / iw) * (n - 1))
    setActive(Math.max(0, Math.min(n - 1, i)))
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") {
      e.preventDefault()
      const cur = active ?? n - 1
      const next = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : cur + (e.key === "ArrowLeft" ? -1 : 1)
      setActive(Math.max(0, Math.min(n - 1, next)))
    } else if (e.key === "Escape") {
      setActive(null)
    }
  }

  const ticks = [0, top / 2, top]
  const xTicks = n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : points.map((_, i) => i)
  return (
    <figure className="linechart" aria-labelledby={`${id}-t`}>
      <figcaption id={`${id}-t`} className="linechart-title">{props.title}</figcaption>
      <div className="linechart-plot">
        <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="group" tabIndex={0}
          aria-label={`${props.title}. Now ${count(last.y)} ${props.unit}. Use the arrow keys to read each week.`}
          aria-describedby={`${id}-live`}
          onPointerMove={(e) => pick(e.clientX)} onPointerLeave={() => setActive(null)}
          onKeyDown={onKey} onBlur={() => setActive(null)}>
          {ticks.map((t) => (
            <g key={t} className="lc-grid">
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end">{short(t)}</text>
            </g>
          ))}
          {xTicks.map((i) => (
            <text key={i} className="lc-x" x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}>
              {weekLabel(points[i].x)}
            </text>
          ))}
          <path d={area} fill={props.color} opacity={0.08} />
          <path d={line} fill="none" stroke={props.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={x(n - 1)} cy={y(last.y)} r={4} fill={props.color} stroke="var(--card)" strokeWidth={2} />
          <text className="lc-end" x={x(n - 1) + 10} y={y(last.y)} dy="0.32em">{count(last.y)}</text>
          {shown !== null && (
            <g className="lc-cross">
              <line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={PAD.top + ih} />
              <circle cx={x(shown)} cy={y(points[shown].y)} r={4} fill={props.color} stroke="var(--card)" strokeWidth={2} />
            </g>
          )}
        </svg>
        {shown !== null && (
          <div className="lc-tip" role="presentation"
            style={{ left: `${(x(shown) / W) * 100}%`, top: `${(y(points[shown].y) / H) * 100}%` }}>
            <span className="muted">Week of {weekLabel(points[shown].x)}</span>
            <span><b className="num">{count(points[shown].y)}</b> {props.unit}</span>
          </div>
        )}
        <span id={`${id}-live`} className="sr-only" aria-live="polite">{shown !== null ? describe(shown) : ""}</span>
      </div>
      <details className="lc-table">
        <summary>Show as table</summary>
        <table>
          <thead><tr><th scope="col">Week of</th><th scope="col" className="num">{props.unit[0].toUpperCase() + props.unit.slice(1)}</th></tr></thead>
          <tbody>
            {points.map((p) => <tr key={p.x}><td>{weekLabel(p.x)}</td><td className="num">{count(p.y)}</td></tr>)}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
