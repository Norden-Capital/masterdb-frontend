"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import type { Filters, TableState } from "@/components/md/use-table-query"
import { clampPage, nextSort, type Sort } from "@/lib/table"
import type { Page } from "@/lib/types"

/**
 * A <DataTable> for a list the backend sends whole (brands, tags, segments,
 * backups…): loads it with `load`, then searches, filters, sorts and pages it
 * in the browser, so these tables look and behave like the paged ones.
 *
 * `load` must be stable (module level or useCallback); a new `load` fetches
 * again (e.g. a server-side "archived" switch inside it). `match` decides if
 * a row fits the search and the filter values; `sorters` compare rows for the
 * columns that have a `sortField`.
 */
export function useLocalTable<T>(options: {
  /** Fetches the whole list; leave it out when the page already has the rows (`rows`). */
  load?: () => Promise<T[]>
  /** Rows the page loaded itself (part of a bigger answer); null while they load. */
  rows?: T[] | null
  /** With `rows`: what "Try again" / reload does. */
  onReload?: () => void
  enabled?: boolean
  size?: number
  filters?: Filters
  sort?: Sort
  match?: (row: T, q: string, filters: Filters) => boolean
  sorters?: Record<string, (a: T, b: T) => number>
}): TableState<T> & { all: T[] | null } {
  const { load = noLoad as () => Promise<T[]>, enabled = true, match, sorters } = options
  const external = options.rows !== undefined
  const [initialFilters] = useState<Filters>(() => options.filters ?? {})
  const [all, setAll] = useState<T[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [answered, setAnswered] = useState(-1)
  const [askKey, setAskKey] = useState(0)
  const [quietKey, setQuietKey] = useState(0)
  const [q, setQ] = useState("")
  const [filters, setFilters] = useState<Filters>(initialFilters)
  const [page, setPageState] = useState(0)
  const [size, setSizeState] = useState(options.size ?? 25)
  const [sort, setSort] = useState<Sort | null>(options.sort ?? null)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  // A new `load` (other server-side filter) counts as a new request.
  const [loadSeen, setLoadSeen] = useState(() => load)
  if (loadSeen !== load) {
    setLoadSeen(() => load)
    setAskKey((k) => k + 1)
  }

  useEffect(() => {
    if (!enabled || external) return
    let live = true
    load().then(
      (rows) => {
        if (!live) return
        setAll(rows)
        setError(null)
        setSelected(new Set())
        setAnswered(askKey)
      },
      (e) => {
        if (!live) return
        setError(e)
        setAnswered(askKey)
      },
    )
    return () => {
      live = false
    }
  }, [load, enabled, external, askKey, quietKey])

  const query = q.trim().toLowerCase()
  const source = external ? options.rows ?? null : all
  const data: Page<T> | null = useMemo(() => {
    if (!source) return null
    let rows = match ? source.filter((r) => match(r, query, filters)) : source
    const cmp = sort ? sorters?.[sort.field] : undefined
    if (cmp && sort) rows = [...rows].sort((a, b) => (sort.dir === "asc" ? cmp(a, b) : cmp(b, a)))
    const totalPages = Math.ceil(rows.length / size)
    const at = clampPage(page, totalPages)
    return { items: rows.slice(at * size, at * size + size), page: at, size, totalItems: rows.length, totalPages }
  }, [source, match, query, filters, sort, sorters, page, size])

  const onReload = options.onReload
  const reload = useCallback(() => (external ? onReload?.() : setAskKey((k) => k + 1)), [external, onReload])
  const refresh = useCallback(() => (external ? onReload?.() : setQuietKey((k) => k + 1)), [external, onReload])
  const setPage = useCallback((p: number) => {
    setPageState(p)
    setSelected(new Set())
  }, [])
  const setFilter = useCallback((key: string, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }))
    setPage(0)
  }, [setPage])
  const clearFilters = useCallback(() => {
    setFilters(initialFilters)
    setQ("")
    setPage(0)
  }, [initialFilters, setPage])
  const setSize = useCallback((n: number) => {
    setSizeState(n)
    setPage(0)
  }, [setPage])
  const sortBy = useCallback((field: string) => {
    setSort((s) => nextSort(s, field))
    setPage(0)
  }, [setPage])
  const search = useCallback((text: string) => {
    setQ(text)
    setPage(0)
  }, [setPage])

  const filtered = !!query || Object.entries(filters).some(([k, v]) => (initialFilters[k] ?? "") !== v)
  const fetching = external ? false : enabled && answered !== askKey

  return {
    all: source, data, loading: source === null && (external || fetching), fetching, error, reload, refresh,
    q, setQ: search, query, filters, setFilter, clearFilters, filtered,
    page: data?.page ?? page, setPage, size, setSize, sort, sortBy, selected, setSelected,
  }
}

const noLoad = () => Promise.resolve([])

/** Case-insensitive "does any of these texts contain the search". */
export function hasText(q: string, ...texts: (string | null | undefined)[]): boolean {
  return !q || texts.some((t) => t?.toLowerCase().includes(q))
}
