"use client"

import { FileDown, Info, LoaderCircle, Users } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { useSession } from "@/components/md/session"
import { SelectField } from "@/components/md/select-field"
import { EmptyState, ErrorState, Forbidden } from "@/components/md/states"
import { useToast } from "@/components/md/toast"
import { Banner } from "@/components/md/ui"
import { api } from "@/lib/api"
import { type AudienceExport, type AudiencePreview, describeRules, FROM_LABELS, type SegmentOption } from "@/lib/audiences"
import type { BrandOption } from "@/lib/contacts"
import { count } from "@/lib/table"
import { Chips } from "./segments/segment-editor"
import { download } from "./download"
import { StepsTable } from "./steps-table"

/**
 * Audience Builder: a brand + segments to include and exclude, the brand's
 * Sending Rules applied in order (shown with what each removed), exported as a
 * CSV. Nothing is sent and nothing goes to any sending software.
 */
export default function AudienceBuilderPage() {
  const { can } = useSession()
  const toast = useToast()
  const [brands, setBrands] = useState<BrandOption[]>([])
  const [segments, setSegments] = useState<SegmentOption[] | null>(null)
  const [brandId, setBrandId] = useState("")
  const [include, setInclude] = useState<string[]>([])
  const [exclude, setExclude] = useState<string[]>([])
  const [preview, setPreview] = useState<{ result?: AudiencePreview; error?: unknown; busy: boolean }>({ busy: false })
  const [exporting, setExporting] = useState(false)
  const [last, setLast] = useState<AudienceExport | null>(null)

  useEffect(() => { document.title = "Audience builder · MasterDB" }, [])
  useEffect(() => {
    if (!can("AUDIENCES:VIEW")) return
    api<BrandOption[]>("/api/v1/brands/options").then((b) => {
      const active = b.filter((x) => !x.archived)
      setBrands(active)
      if (active.length === 1) setBrandId(active[0].publicId)
    }, () => setBrands([]))
    api<SegmentOption[]>("/api/v1/segments/options").then(setSegments, () => setSegments([]))
  }, [can])

  const ready = !!brandId && include.length > 0
  const key = JSON.stringify({ brandId, include, exclude })
  useEffect(() => {
    if (!ready) return
    const ctl = new AbortController()
    const timer = setTimeout(() => {
      setPreview((p) => ({ ...p, busy: true }))
      api<AudiencePreview>("/api/v1/audiences/preview", { body: JSON.parse(key), signal: ctl.signal })
        .then((result) => setPreview({ result, busy: false }), (error) => { if (!ctl.signal.aborted) setPreview({ error, busy: false }) })
    }, 300)
    return () => { clearTimeout(timer); ctl.abort() }
  }, [key, ready])

  if (!can("AUDIENCES:VIEW")) return <Forbidden module="Audience builder" />

  const options = (segments ?? []).map((s) => ({ value: s.publicId, label: `${s.name} (v${s.version})` }))
  const p = ready ? preview.result : undefined

  async function exportCsv() {
    setExporting(true)
    try {
      const made = await api<AudienceExport>("/api/v1/audiences/exports", { body: { brandId, include, exclude } })
      setLast(made)
      download(`/api/v1/audiences/exports/${made.publicId}/download`)
      toast(`Exported ${count(made.eligible)} contact${made.eligible === 1 ? "" : "s"}`)
    } catch {
      toast("Couldn't export the audience", "bad")
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Audience builder</h1>
        <div className="actions">
          {can("AUDIENCES:EXPORT") && (
            <button className="btn primary" disabled={!p || exporting || p.eligible === 0} onClick={exportCsv}>
              {exporting ? <LoaderCircle className="spin" /> : <FileDown />}Export CSV{p ? ` (${count(p.eligible)})` : ""}
            </button>
          )}
        </div>
      </div>
      <Banner tone="blue" icon={<Info />} title="This only makes a file">
        Nothing is sent and nothing goes to any sending software. Each export is logged (who, when, counts, segment versions)
        and can be downloaded again for 7 days from <Link href="/audiences/exports">Exports</Link>.
      </Banner>
      {last && (
        <Banner tone="green" title={`Export ready: ${count(last.eligible)} contacts`}>
          The download has started. <Link href="/audiences/exports">See all exports</Link>
        </Banner>
      )}

      <div className="grid-2" style={{ gap: "1rem", alignItems: "start", marginTop: "1rem" }}>
        <div className="card">
          <div className="card-head"><h2>Who</h2></div>
          <div className="card-pad">
            <div className="field">
              <label className="label" htmlFor="a-brand">Brand</label>
              <SelectField id="a-brand" className="input" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
                <option value="">Choose a brand</option>
                {brands.map((b) => <option key={b.publicId} value={b.publicId}>{b.name}</option>)}
              </SelectField>
            </div>
            {segments && segments.length === 0 ? (
              <EmptyState icon={<Users />} title="No segment yet" text="Save a segment first: the builder combines segments."
                action={can("SEGMENTS:CREATE") && <Link className="btn" href="/audiences/segments">Go to segments</Link>} />
            ) : (
              <>
                <Chips label="Include anyone in" options={options} value={include}
                  onChange={(v) => { setInclude(v); setExclude((x) => x.filter((id) => !v.includes(id))) }} />
                <Chips label="But not anyone in" options={options.filter((o) => !include.includes(o.value))} value={exclude} onChange={setExclude} />
              </>
            )}
            <p className="small muted" style={{ margin: 0 }}>Only contacts linked to the brand count. Each export records the segment versions it used.</p>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Result</h2>
            {preview.busy && ready && <LoaderCircle className="spin" size={16} style={{ marginLeft: "0.5rem" }} aria-label="Counting" />}
            {p && <span className="right small muted">{FROM_LABELS[p.rules.from]}{can("SENDING_RULES:VIEW") && <> · <Link href="/audiences/rules">Rules</Link></>}</span>}
          </div>
          <div className="card-pad" aria-live="polite">
            {!ready && <p className="muted" style={{ margin: 0 }}>Choose a brand and at least one segment to include.</p>}
            {ready && preview.error && !preview.busy ? <ErrorState title="Couldn't count this audience" error={preview.error} /> : null}
            {p && (
              <>
                <div style={{ display: "flex", alignItems: "baseline", gap: "0.5rem", marginBottom: "0.75rem" }}>
                  <b style={{ fontSize: "1.875rem" }}>{count(p.eligible)}</b>
                  <span className="muted">eligible for {p.brand.name} of {count(p.matched)} picked</span>
                </div>
                <div className="tbl-scroll"><StepsTable matched={p.matched} steps={p.steps} eligible={p.eligible} /></div>
                <p className="small muted" style={{ margin: "0.75rem 0 0" }}>{describeRules(p.rules.rules).join(" · ")}</p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
