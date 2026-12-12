"use client"

import { ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronsUpDown, ChevronUp, GripVertical, LoaderCircle, Search, SlidersHorizontal, X } from "lucide-react"
import { Children, Fragment, isValidElement, useEffect, useState } from "react"

import { ErrorBlock, Forbidden, isForbidden } from "@/components/md/states"
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { TableState } from "@/components/md/use-table-query"
import { applyOrder, ariaSort, count, moveColumn, pageList, pageRange, selectionState, sortArrow, toggleAll, toggleOne } from "@/lib/table"
import type { Page } from "@/lib/types"
import { SelectField } from "@/components/md/select-field"

/** The shape of a column's loading placeholder (its skeleton cell). */
export type SkelKind = "text" | "two" | "mono" | "badge" | "badges" | "num" | "date" | "actions" | "avatar" | "bar"

export type Column<T> = {
  key: string
  header: React.ReactNode
  /** Backend sort field; the header becomes a sort button. */
  sortField?: string
  render: (row: T) => React.ReactNode
  className?: string
  width?: number | string
  /** Stays where it is (no drag handle); an "actions" column always does. */
  fixed?: boolean
  /** What its loading placeholder looks like; by default "actions" for the actions column, "num" for numbers, else a text bar. */
  skel?: SkelKind
}

/** A row that is working (validating, restoring…): its status shows in the row and its actions are off. */
export type RowBusy = { label: string; /** 0–100 when known. */ progress?: number }

/**
 * The one table of the app (owner review 2026-12-12): every list page uses
 * it, so all tables look and behave the same.
 *
 * - Filter bar above the table, apart from it and without a border: the
 *   select filters on the left, the search and the column chooser on the right.
 * - The table: sortable, movable columns (six-dot handle, order kept per table
 *   in this browser), lines between the columns, cells cut with "…".
 * - Footer: rows per page, "1–25 of 1,234", and the pages between the
 *   previous / next buttons, with first / last and "…" (1 2 … 9 10).
 * - States: the first load shows this table's own skeleton (its columns,
 *   filter bar and footer); a new page, search, filter or sort shows skeleton
 *   rows; an error, an empty answer and no results drop the filter bar and the
 *   table and show only the message, centred (the page header stays);
 *   a 403 makes the whole window the no-access page.
 * - Ticked rows show a bar with the count, the bulk actions and Clear; a busy
 *   row shows its status and its actions are off.
 */
export function DataTable<T>(props: {
  table: TableState<T>
  columns: Column<T>[]
  rowKey: (row: T) => string
  /** Accessible name of the table, e.g. "Users". Also names the module on the 403 page. */
  label: string
  /** Name of a row for its checkbox ("Select Ann Lee"). */
  rowLabel?: (row: T) => string
  /** Rows that may be ticked; without it there is no checkbox column. */
  selectable?: (row: T) => boolean
  /** Buttons in the bulk bar for the ticked rows of this page. */
  bulkActions?: (chosen: T[]) => React.ReactNode
  search?: { placeholder: string; label: string }
  /** Select filters (and tabs), on the left of the filter bar. */
  filters?: React.ReactNode
  /**
   * The count at the start of the filter bar, small ("1,234 contacts"): the nouns for one and for several. The
   * pages have no header any more (owner, 2026-12-12), so this is where the number shows.
   */
  count?: [one: string, many: string]
  /** The number for the count when it is not the total (e.g. the users list leaves yourself out). */
  countOf?: (data: Page<T>) => number
  sizes?: number[]
  /** What to show instead of the table, or null to show the table (e.g. no rows). */
  empty: (data: Page<T>) => React.ReactNode | null
  errorTitle: string
  rowClassName?: (row: T) => string | undefined
  /** Rows to leave out of the table (e.g. yourself in the users list). */
  hideRow?: (row: T) => boolean
  /** A row that is working right now, or null. */
  rowBusy?: (row: T) => RowBusy | null
}) {
  const { table: t, columns, rowKey, selectable } = props
  const busy = t.loading || t.fetching
  const items = (t.data?.items ?? []).filter((r) => !props.hideRow?.(r))
  const selectableIds = selectable ? items.filter((r) => selectable(r) && !props.rowBusy?.(r)).map(rowKey) : []
  const all = selectionState(selectableIds, t.selected)
  const chosen = items.filter((r) => t.selected.has(rowKey(r)))
  const order = useColumnOrder(props.label, columns.map((c) => c.key))
  const hidden = useHiddenColumns(props.label)
  const shown = order.keys.map((k) => columns.find((c) => c.key === k)!).filter((c) => c && !hidden.has(c.key))
  const choosable = order.keys.map((k) => columns.find((c) => c.key === k)!).filter((c) => c && c.key !== "actions")
  const [drag, setDrag] = useState<{ from: string; over?: string } | null>(null)
  const sizes = props.sizes ?? [10, 25, 50, 100]

  if (t.error && !busy && isForbidden(t.error)) return <Forbidden module={props.label} />
  if (!t.data && (busy || !t.error)) {
    return <TableSkeleton label={props.label} columns={shown} selectable={!!selectable} filters={countFilters(props.filters)}
      search={!!props.search} chooser={choosable.length > 1} rows={Math.min(t.size, 12)} />
  }
  if (t.error && !busy) {
    return <div className="state-page"><ErrorBlock title={props.errorTitle} error={t.error} onRetry={t.reload} /></div>
  }
  const emptyNode = t.data && !busy ? props.empty(t.data) : null
  if (emptyNode) return <div className="state-page">{emptyNode}</div>

  const range = t.data ? pageRange(t.data) : null
  const totalPages = Math.max(1, t.data?.totalPages ?? 1)
  return (
    <>
      <FilterBar left={<>
        {props.count && t.data && (() => {
          const n = props.countOf ? props.countOf(t.data) : t.data.totalItems
          return <span className="fb-count" aria-live="polite">{count(n)} {n === 1 ? props.count[0] : props.count[1]}{t.filtered ? " matching" : ""}</span>
        })()}
        {props.filters}
      </>} right={<>
        {props.search && (
          <div className="input-wrap fb-search"><Search />
            <input className="input" type="search" placeholder={props.search.placeholder} value={t.q}
              onChange={(e) => t.setQ(e.target.value)} aria-label={props.search.label} />
          </div>
        )}
        {choosable.length > 1 && (
          <DropdownMenu>
            <DropdownMenuTrigger render={<button type="button" className="btn icon-only sm" title="Columns" aria-label="Choose columns" />}>
              <SlidersHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="md-menu">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Columns</DropdownMenuLabel>
                {choosable.map((c) => (
                  <DropdownMenuCheckboxItem key={c.key} checked={!hidden.has(c.key)} closeOnClick={false}
                    disabled={!hidden.has(c.key) && shown.filter((x) => x.key !== "actions").length <= 1}
                    onCheckedChange={(on) => hidden.set(c.key, !on)}>
                    {typeof c.header === "string" ? c.header : c.key}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </>} />
      <div className="table-card">
        <div className="tbl-scroll" data-s={busy ? "loading" : undefined}>
          <table className="t" aria-label={props.label} aria-busy={busy}>
            <thead>
              <tr>
                {selectable && (
                  <th className="w-cb">
                    {selectableIds.length > 0 && !busy && (
                      <input type="checkbox" className="cb" aria-label="Select all on this page"
                        checked={all === "all"}
                        ref={(el) => {
                          if (el) el.indeterminate = all === "some"
                        }}
                        onChange={() => t.setSelected(toggleAll(selectableIds, t.selected))} />
                    )}
                  </th>
                )}
                {shown.map((c) => {
                  const fixed = c.fixed || c.key === "actions"
                  const dir = c.sortField ? sortArrow(t.sort, c.sortField) : null
                  const Sort = dir === "asc" ? ChevronUp : dir === "desc" ? ChevronDown : ChevronsUpDown
                  const cls = [fixed ? "" : "movable", drag?.from === c.key ? "dragging" : "",
                    drag?.over === c.key && drag.from !== c.key
                      ? (order.keys.indexOf(c.key) < order.keys.indexOf(drag.from) ? "drop-before" : "drop-after") : "",
                    c.className?.includes("num") ? "num" : ""]
                  return (
                    <th key={c.key} style={c.width ? { width: c.width } : undefined} className={cls.join(" ").trim() || undefined}
                      aria-sort={c.sortField ? ariaSort(t.sort, c.sortField) : undefined} draggable={!fixed}
                      title={fixed ? undefined : "Drag to move this column"}
                      onDragStart={(e) => { if (fixed) return; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.key); setDrag({ from: c.key }) }}
                      onDragOver={(e) => { if (!drag || fixed) return; e.preventDefault(); if (drag.over !== c.key) setDrag({ ...drag, over: c.key }) }}
                      onDrop={(e) => { e.preventDefault(); if (drag) order.move(drag.from, c.key); setDrag(null) }}
                      onDragEnd={() => setDrag(null)}>
                      {!fixed && <GripVertical className="grip" aria-hidden="true" />}
                      {c.key === "actions" && !c.header ? <span className="sr-only">Actions</span> : c.sortField ? (
                        <button className="sorter" onClick={() => t.sortBy(c.sortField!)}>
                          {c.header}<Sort className="sort-ic" aria-hidden="true" />
                        </button>
                      ) : c.header}
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {busy ? <SkeletonBody columns={shown} selectable={!!selectable} rows={Math.min(Math.max(items.length, 5), t.size, 12)} /> : items.map((row) => {
                const id = rowKey(row)
                const on = t.selected.has(id)
                const working = props.rowBusy?.(row) ?? null
                const statusAt = shown.some((c) => c.key === "actions") ? "actions" : shown[shown.length - 1]?.key
                return (
                  <tr key={id} aria-busy={working ? true : undefined}
                    className={[on ? "sel" : "", working ? "busy" : "", props.rowClassName?.(row) ?? ""].join(" ").trim() || undefined}>
                    {selectable && (
                      <td>
                        {selectable(row) && (
                          <input type="checkbox" className="cb" checked={on} disabled={!!working}
                            aria-label={props.rowLabel ? `Select ${props.rowLabel(row)}` : "Select row"}
                            onChange={(e) => t.setSelected(toggleOne(t.selected, id, e.target.checked))} />
                        )}
                      </td>
                    )}
                    {shown.map((c) => (
                      <td key={c.key} className={c.className} onMouseEnter={showFullText}>
                        {working && c.key === statusAt ? <BusyCell busy={working}>{c.key === "actions" ? c.render(row) : null}</BusyCell>
                          : working && c.key === "actions" ? <span className="busy-off" inert>{c.render(row)}</span> : c.render(row)}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <Pager page={t.page} totalPages={totalPages} size={t.size} sizes={sizes} disabled={busy}
          range={range ? `${count(range.from)}–${count(range.to)} of ${count(range.total)}` : `0 of ${count(t.data?.totalItems ?? 0)}`}
          onPage={t.setPage} onSize={t.setSize} />
      </div>
      {chosen.length > 0 && props.bulkActions && (
        <div className="bulkbar" role="toolbar" aria-label="Bulk actions">
          <b>{count(chosen.length)} selected</b>
          <span className="vr" />
          {props.bulkActions(chosen)}
          <span className="vr" />
          <button className="btn sm" onClick={() => t.setSelected(new Set())}><X />Clear</button>
        </div>
      )}
    </>
  )
}

/** The filter bar above a table: selects on the left; search and the column chooser on the right. No border, not joined to the table. */
export function FilterBar({ left, right }: { left?: React.ReactNode; right?: React.ReactNode }) {
  if (!left && !hasContent(right)) return null
  return (
    <div className="filter-bar">
      <div className="fb-left">{left}</div>
      <div className="fb-right">{right}</div>
    </div>
  )
}

/** Footer of a table: rows per page, the range, and first / previous / pages / next / last. */
export function Pager(props: {
  /** Counted from 0. */
  page: number
  totalPages: number
  size: number
  sizes: number[]
  range: React.ReactNode
  disabled?: boolean
  onPage: (page: number) => void
  onSize: (size: number) => void
}) {
  const { page, totalPages, disabled } = props
  const first = page === 0
  const last = page + 1 >= totalPages
  return (
    <nav className="pager" aria-label="Pages">
      <span className="rows-per-page">Rows per page
        <SelectField className="filter" value={props.size} aria-label="Rows per page" onChange={(e) => props.onSize(Number(e.target.value))}>
          {props.sizes.map((n) => <option key={n} value={n}>{n}</option>)}
        </SelectField>
      </span>
      <span className="vr" aria-hidden="true" />
      <span className="pager-range" aria-live="polite">{props.range}</span>
      <span className="pages">
        <button type="button" className="pg" aria-label="First page" title="First page" disabled={disabled || first} onClick={() => props.onPage(0)}><ChevronsLeft /></button>
        <button type="button" className="pg" aria-label="Previous page" title="Previous page" disabled={disabled || first} onClick={() => props.onPage(page - 1)}><ChevronLeft /></button>
        {pageList(page + 1, totalPages).map((p, i) => p === "…"
          ? <span key={`gap-${i}`} className="pg-gap" aria-hidden="true">…</span>
          : <button type="button" key={p} className="pg num" aria-label={`Page ${p}`} aria-current={p === page + 1 ? "page" : undefined}
              disabled={disabled} onClick={() => props.onPage(p - 1)}>{count(p)}</button>)}
        <button type="button" className="pg" aria-label="Next page" title="Next page" disabled={disabled || last} onClick={() => props.onPage(page + 1)}><ChevronRight /></button>
        <button type="button" className="pg" aria-label="Last page" title="Last page" disabled={disabled || last} onClick={() => props.onPage(totalPages - 1)}><ChevronsRight /></button>
      </span>
    </nav>
  )
}

/** A badge (AtlasWings label look): tinted background, coloured text, small radius, no dot. */
export function Badge({ tone = "grey", children, title }: { tone?: BadgeTone; children: React.ReactNode; title?: string }) {
  return <span className={`pill ${tone}`} title={title}>{children}</span>
}
export type BadgeTone = "grey" | "green" | "red" | "amber" | "blue" | "purple" | "teal" | "orange"

/** A busy row's status (spinner, text, optional progress), with its actions turned off. */
function BusyCell({ busy, children }: { busy: RowBusy; children?: React.ReactNode }) {
  return (
    <span className="row-busy">
      <span className="rb-status" role="status">
        <LoaderCircle className="spin" aria-hidden="true" />{busy.label}
        {busy.progress != null && (
          <span className="rb-bar" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, busy.progress))}%` }} /></span>
        )}
      </span>
      {children && <span className="busy-off" inert>{children}</span>}
    </span>
  )
}

/**
 * The first load of one table: its own filter bar, its real column headers,
 * placeholder cells shaped like its columns, and its footer.
 */
export function TableSkeleton(props: {
  label: string
  columns: Pick<Column<unknown>, "key" | "header" | "className" | "width" | "skel">[]
  selectable?: boolean
  filters?: number
  search?: boolean
  chooser?: boolean
  rows?: number
}) {
  const rows = props.rows ?? 10
  return (
    <>
      {(!!props.filters || props.search || props.chooser) && (
        <div className="filter-bar" aria-hidden="true">
          <div className="fb-left">
            {Array.from({ length: props.filters ?? 0 }, (_, i) => <span key={i} className="skel skel-ctl" style={{ width: `${6.5 + ((i * 3) % 4)}rem` }} />)}
          </div>
          <div className="fb-right">
            {props.search && <span className="skel skel-ctl" style={{ width: "15rem" }} />}
            {props.chooser && <span className="skel skel-ctl" style={{ width: "2rem" }} />}
          </div>
        </div>
      )}
      <div className="table-card">
        <div className="tbl-scroll" data-s="loading">
          <table className="t" aria-label={props.label} aria-busy="true">
            <thead>
              <tr>
                {props.selectable && <th className="w-cb" />}
                {props.columns.map((c) => (
                  <th key={c.key} style={c.width ? { width: c.width } : undefined} className={c.className?.includes("num") ? "num" : undefined}>
                    {c.key === "actions" && !c.header ? <span className="sr-only">Actions</span> : c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <SkeletonBody columns={props.columns} selectable={props.selectable} rows={rows} />
            </tbody>
          </table>
        </div>
        <div className="pager" aria-hidden="true">
          <span className="rows-per-page">Rows per page <span className="skel skel-ctl" style={{ width: "3.5rem" }} /></span>
          <span className="vr" />
          <span className="skel" style={{ width: "6.5rem" }} />
          <span className="pages">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => <span key={i} className="skel skel-pg" />)}
          </span>
        </div>
      </div>
    </>
  )
}

function SkeletonBody({ columns, selectable, rows }: {
  columns: Pick<Column<unknown>, "key" | "className" | "skel">[]
  selectable?: boolean
  rows: number
}) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} className="skel-row">
          {selectable && <td><span className="skel skel-cb" /></td>}
          {columns.map((c, i) => <td key={c.key} className={c.className?.includes("num") ? "num" : undefined}><SkelCell kind={kindOf(c)} seed={r * 7 + i * 3} /></td>)}
        </tr>
      ))}
    </>
  )
}

function kindOf(c: Pick<Column<unknown>, "key" | "className" | "skel">): SkelKind {
  if (c.skel) return c.skel
  if (c.key === "actions") return "actions"
  if (c.className?.includes("num")) return "num"
  if (c.className?.includes("cell2")) return "two"
  if (/^(brands|tags)$/.test(c.key)) return "badges"
  if (/status|result|category|health|connection|source|fresh|dne|scope|renew|reason$|role|permissions/i.test(c.key)) return "badge"
  if (/created|expires|firstSeen|removed|added|changed|login|^at$|^time$|^read$|date/i.test(c.key)) return "date"
  if (c.key === "user") return "avatar"
  if (c.className?.includes("mono") || /email|^ip$|domain/.test(c.key)) return "mono"
  return "text"
}

function SkelCell({ kind, seed }: { kind: SkelKind; seed: number }) {
  const vary = (min: number, spread: number) => `${min + ((seed * 37) % spread)}px`
  switch (kind) {
    case "two":
      return <span className="skel-two"><span className="skel" style={{ width: vary(90, 70) }} /><span className="skel thin" style={{ width: vary(60, 50) }} /></span>
    case "mono":
      return <span className="skel" style={{ width: vary(120, 70) }} />
    case "badge":
      return <span className="skel skel-badge" style={{ width: vary(52, 30) }} />
    case "badges":
      return <span className="skel-row-in"><span className="skel skel-badge" style={{ width: vary(46, 24) }} /><span className="skel skel-badge" style={{ width: vary(38, 20) }} /></span>
    case "num":
      return <span className="skel skel-num" style={{ width: vary(28, 26) }} />
    case "date":
      return <span className="skel" style={{ width: vary(72, 22) }} />
    case "actions":
      return <span className="skel-row-in"><span className="skel skel-btn" /><span className="skel skel-btn" /></span>
    case "avatar":
      return <span className="skel-row-in"><span className="skel skel-av" /><span className="skel" style={{ width: vary(80, 60) }} /></span>
    case "bar":
      return <span className="skel" style={{ width: "100%", maxWidth: "8rem", height: "0.375rem" }} />
    default:
      return <span className="skel" style={{ width: vary(64, 80) }} />
  }
}

/** How many filter controls a `filters` node holds (fragments and arrays opened), for the skeleton. */
function countFilters(node: React.ReactNode): number {
  return Children.toArray(node).reduce<number>((n, c) => {
    if (isValidElement(c) && c.type === Fragment) return n + countFilters((c.props as { children?: React.ReactNode }).children)
    return n + (c ? 1 : 0)
  }, 0)
}

function hasContent(node: React.ReactNode): boolean {
  return Children.toArray(node).some((c) => isValidElement(c) && c.type === Fragment
    ? hasContent((c.props as { children?: React.ReactNode }).children) : !!c)
}

/** A cell cut with "…": hovering it shows the whole text as a tooltip. */
function showFullText(e: React.MouseEvent<HTMLTableCellElement>) {
  const el = e.currentTarget
  const cut = el.scrollWidth > el.clientWidth || [...el.querySelectorAll<HTMLElement>("*")].some((c) => c.scrollWidth > c.clientWidth)
  if (cut) el.title = el.innerText.split(/\s*\n\s*/).join(" · ")
  else el.removeAttribute("title")
}

/** Columns the user hid in one table, kept in this browser (localStorage). */
function useHiddenColumns(table: string) {
  const storageKey = `mdb-hidden:${table}`
  const [keys, setKeys] = useState<string[]>([])
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount (no storage on the server)
      setKeys(raw ? (JSON.parse(raw) as string[]) : [])
    } catch {
      setKeys([])
    }
  }, [storageKey])
  return {
    has: (key: string) => keys.includes(key),
    set(key: string, hide: boolean) {
      const next = hide ? [...new Set([...keys, key])] : keys.filter((k) => k !== key)
      setKeys(next)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        // not remembered, still hidden
      }
    },
  }
}

/** The user's column order for one table, kept in this browser (localStorage). */
function useColumnOrder(table: string, keys: string[]) {
  const storageKey = `mdb-cols:${table}`
  const [saved, setSaved] = useState<string[] | null>(null)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount (no storage on the server)
      setSaved(raw ? (JSON.parse(raw) as string[]) : null)
    } catch {
      setSaved(null)
    }
  }, [storageKey])
  const current = applyOrder(keys, saved)
  return {
    keys: current,
    move(from: string, to: string) {
      const next = moveColumn(current, from, to)
      setSaved(next)
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        // not remembered, still moved
      }
    },
  }
}
