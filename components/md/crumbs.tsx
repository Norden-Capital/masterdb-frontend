"use client"

import { createContext, useContext, useEffect, useState } from "react"

type Setter = (parts: string[]) => void

const CrumbContext = createContext<{ extra: string[]; set: Setter }>({ extra: [], set: () => {} })

/** Holds what the current page adds to the top bar's breadcrumb (a contact's address, an import step). */
export function CrumbProvider({ children }: { children: React.ReactNode }) {
  const [extra, set] = useState<string[]>([])
  return <CrumbContext.Provider value={{ extra, set }}>{children}</CrumbContext.Provider>
}

/** The parts the page added, for the top bar. */
export function usePageCrumbs(): string[] {
  return useContext(CrumbContext).extra
}

/**
 * A page adds these parts after "Section / Page" in the breadcrumb (e.g. `useCrumbs(["Review"])` on an import);
 * they are cleared when the page goes away. Empty strings are left out.
 */
export function useCrumbs(parts: (string | null | undefined)[]) {
  const { set } = useContext(CrumbContext)
  const key = parts.filter(Boolean).join("\u0000")
  useEffect(() => {
    set(key ? key.split("\u0000") : [])
    return () => set([])
  }, [key, set])
}
