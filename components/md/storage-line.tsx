"use client"

import { Cloud, ExternalLink } from "lucide-react"
import { useEffect, useState } from "react"

import { api } from "@/lib/api"
import { bytes } from "@/lib/lists"

/** GET /api/v1/storage: database + stored files out of the server's disk. */
export type Storage = { usedBytes: number; totalBytes: number; databaseBytes: number; filesBytes: number; countedAt: string }

/** Where the Owner buys more storage (Contabo object storage); `NEXT_PUBLIC_STORAGE_UPGRADE_URL` overrides it at build time. */
export const STORAGE_UPGRADE_URL = process.env.NEXT_PUBLIC_STORAGE_UPGRADE_URL || "https://contabo.com/en/object-storage/"

const KEEP_MS = 5 * 60 * 1000
let cache: { at: number; value: Storage | null } | null = null

/** The bar's colour: green, amber above 80%, red above 95%. */
export function storageTone(pct: number): "ok" | "warn" | "full" {
  return pct > 95 ? "full" : pct > 80 ? "warn" : "ok"
}

/** "3.2 GB of 80 GB" and the share used (0–100), or null when the numbers are not usable. */
export function storageText(s: Storage | null | undefined): { text: string; pct: number } | null {
  if (!s || !(s.totalBytes > 0) || !(s.usedBytes >= 0)) return null
  return { text: `${bytes(s.usedBytes)} of ${bytes(s.totalBytes)}`, pct: Math.min(100, Math.round((s.usedBytes / s.totalBytes) * 1000) / 10) }
}

/**
 * The storage card at the bottom of the second sidebar (owner's reference): a cloud icon and "Storage", for the
 * Owner an "Upgrade" link to Contabo (new tab) on the right, a thick bar (green, amber above 80%, red above 95%)
 * and "3.2 GB of 80 GB used". Asked once per 5 minutes (the server caches it too); hidden when the server can't
 * say (204) or the call fails.
 */
export function StorageLine({ owner = false }: { owner?: boolean }) {
  const [value, setValue] = useState<Storage | null>(cache?.value ?? null)
  useEffect(() => {
    if (cache && Date.now() - cache.at < KEEP_MS) return
    let live = true
    api<Storage | undefined>("/api/v1/storage").then((v) => {
      cache = { at: Date.now(), value: v ?? null }
      if (live) setValue(v ?? null)
    }, () => {
      cache = { at: Date.now(), value: null }
      if (live) setValue(null)
    })
    return () => { live = false }
  }, [])
  const s = storageText(value)
  if (!s) return null
  return (
    <div className={`storage-card ${storageTone(s.pct)}`} title={`Database ${bytes(value!.databaseBytes)} · files ${bytes(value!.filesBytes)}`}>
      <div className="storage-head">
        <Cloud aria-hidden="true" /><b>Storage</b>
        {owner && (
          <a className="storage-upgrade" href={STORAGE_UPGRADE_URL} target="_blank" rel="noopener noreferrer"
            aria-label="Upgrade storage at Contabo (opens in a new tab)">
            Upgrade<ExternalLink aria-hidden="true" />
          </a>
        )}
      </div>
      <span className="storage-bar" role="meter" aria-label="Storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={s.pct}
        aria-valuetext={`${s.text} used`}>
        <i style={{ width: `${Math.max(s.pct, 2)}%` }} />
      </span>
      <span className="storage-text">{s.text} used</span>
    </div>
  )
}
