"use client"

import { CloudDownload, FileUp, LoaderCircle, Plus, X } from "lucide-react"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"

import { FieldError, Sheet } from "@/components/md/ui"
import { api, ApiError, describe } from "@/lib/api"
import { bytes, driveLinkProblem, isListFile, type ListItem, type ListSource } from "@/lib/lists"
import { Flag } from "@/components/md/flag"
import { SelectField } from "@/components/md/select-field"
import { COUNTRIES } from "@/lib/countries"
import type { BrandOption } from "@/lib/contacts"
import { ImportFlow } from "./import-flow"

/** Most the server takes in one list (APP_LISTS_MAX_FILE_SIZE); the server checks it again. */
const MAX_FILE = 2 * 1024 ** 3

type Form = { name: string; esp: string; otherEsp: string; country: string; driveUrl: string; brandId: string }

const EMPTY: Form = { name: "", esp: "", otherEsp: "", country: "", driveUrl: "", brandId: "" }

/** ESP choices; "Other" asks for the name. */
const ESPS = ["Gmail", "Outlook", "Mixed"]
const OTHER = "Other"

/**
 * Add list as a side sheet over the lists: name, ESP (a choice, or "Other"
 * with a name), country (with its flag), the brand its contacts belong to
 * (preselected when the business has one brand); then the file from the PC or a
 * Google Drive link. Duplicates are not removed and lists are not split: the
 * owner sends lists that are already clean. After "Add list" the same sheet shows the real upload
 * progress, the email column, the import progress and the report. Closing it
 * mid-upload stops the upload; it can be finished later from the list's page.
 */
export function AddListSheet(props: { open: boolean; onClose: () => void; onAdded: () => void }) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState<Form>(EMPTY)
  const [source, setSource] = useState<ListSource>("FILE")
  const [file, setFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState<ListItem | null>(null)
  const [brands, setBrands] = useState<BrandOption[]>([])

  useEffect(() => {
    if (!props.open) return
    api<BrandOption[]>("/api/v1/brands/options").then((all) => {
      const active = all.filter((b) => !b.archived)
      setBrands(active)
      if (active.length === 1) setForm((f) => (f.brandId ? f : { ...f, brandId: active[0].publicId }))
    }, () => setBrands([]))
  }, [props.open])

  function close() {
    if (busy) return
    if (created) props.onAdded()
    setCreated(null)
    setFile(null)
    setForm(EMPTY)
    setErrors({})
    setError(null)
    setSource("FILE")
    props.onClose()
  }

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setErrors((x) => ({ ...x, [k]: "" }))
  }

  function pick(f: File | undefined) {
    if (!f) return
    if (!isListFile(f.name)) {
      setErrors((x) => ({ ...x, file: "Choose a .txt or .csv file." }))
      return
    }
    if (f.size === 0) {
      setErrors((x) => ({ ...x, file: "This file is empty." }))
      return
    }
    if (f.size > MAX_FILE) {
      setErrors((x) => ({ ...x, file: `This file is ${bytes(f.size)}; at most ${bytes(MAX_FILE)} per list.` }))
      return
    }
    setFile(f)
    setErrors((x) => ({ ...x, file: "" }))
    if (!form.name.trim()) setForm((v) => ({ ...v, name: f.name.replace(/\.[^.]+$/, "") }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const errs: Record<string, string> = {}
    if (!form.name.trim()) errs.name = "Give the list a name."
    if (form.esp === OTHER && !form.otherEsp.trim()) errs.otherEsp = "Type the ESP's name."
    if (source === "FILE" && !file) errs.file = "Choose the file."
    if (source === "DRIVE") {
      const problem = driveLinkProblem(form.driveUrl)
      if (problem) errs.driveUrl = problem
    }
    setErrors(errs)
    if (Object.values(errs).some(Boolean)) return
    setBusy(true)
    setError(null)
    try {
      const list = await api<ListItem>("/api/v1/lists", {
        body: {
          name: form.name.trim(), esp: form.esp === OTHER ? form.otherEsp.trim() : form.esp, country: form.country,
          vertical: "", removeDuplicates: false, splitBy: 0, source, ...(form.brandId ? { brandId: form.brandId } : {}),
          ...(source === "FILE" ? { fileName: file!.name, fileSize: file!.size } : { driveUrl: form.driveUrl.trim() }),
        },
      })
      setCreated(list)
    } catch (err) {
      if (err instanceof ApiError && err.fields.length) {
        setErrors(Object.fromEntries(err.fields.map((f) => [f.field === "fileName" || f.field === "fileSize" ? "file" : f.field, f.message])))
      } else {
        setError(err)
      }
    } finally {
      setBusy(false)
    }
  }

  if (created) {
    return (
      <Sheet open={props.open} onClose={close} title={created.name}
        footer={<>
          <button className="btn" type="button" onClick={() => { props.onAdded(); setCreated(null); setFile(null); setForm(EMPTY) }}><Plus />Add another list</button>
          <Link className="btn primary" href={`/lists/emails/${created.publicId}`}>Open the list</Link>
        </>}>
        <ImportFlow listId={created.publicId} file={file} />
      </Sheet>
    )
  }

  return (
    <Sheet open={props.open} onClose={close} title="Add list"
      footer={<>
        <button className="btn" type="button" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn primary" type="submit" form="add-list" disabled={busy}>
          {busy ? <LoaderCircle className="spin" /> : <Plus />}{busy ? "Adding…" : "Add list"}
        </button>
      </>}>
      <form id="add-list" onSubmit={submit} noValidate>
        <div className="field">
          <label className="label" htmlFor="l-name">List name</label>
          <input id="l-name" className={`input ${errors.name ? "invalid" : ""}`} maxLength={255} value={form.name} placeholder="e.g. Expo 2026 attendees" onChange={set("name")} disabled={busy} />
          {errors.name && <FieldError text={errors.name} />}
        </div>
        <div className="grid-2">
          <div className="field">
            <label className="label" htmlFor="l-esp">ESP <span className="muted">(optional)</span></label>
            <SelectField id="l-esp" className="input" value={form.esp} onChange={set("esp")} disabled={busy}>
              <option value="">Not set</option>
              {ESPS.map((e) => <option key={e} value={e}>{e}</option>)}
              <option value={OTHER}>Other</option>
            </SelectField>
          </div>
          <div className="field">
            <label className="label" htmlFor="l-country">Country <span className="muted">(optional)</span></label>
            <SelectField id="l-country" className="input" value={form.country} onChange={set("country")} disabled={busy}>
              <option value="">Not set</option>
              {COUNTRIES.map((c) => <option key={c.code} value={c.name}><Flag code={c.code} />{c.name}</option>)}
            </SelectField>
          </div>
        </div>
        {form.esp === OTHER && (
          <div className="field">
            <label className="label" htmlFor="l-other-esp">Which ESP?</label>
            <input id="l-other-esp" className={`input ${errors.otherEsp ? "invalid" : ""}`} maxLength={255} value={form.otherEsp}
              placeholder="e.g. Zoho, a company mail server" onChange={set("otherEsp")} disabled={busy} autoFocus />
            {errors.otherEsp && <FieldError text={errors.otherEsp} />}
          </div>
        )}

        <div className="field">
          <label className="label" htmlFor="l-brand">Brand <span className="muted">(optional)</span></label>
          <SelectField id="l-brand" className={`input ${errors.brandId ? "invalid" : ""}`} value={form.brandId} onChange={set("brandId")} disabled={busy}>
            <option value="">No brand</option>
            {brands.map((b) => <option key={b.publicId} value={b.publicId}>{b.name}</option>)}
          </SelectField>
          {errors.brandId && <FieldError text={errors.brandId} />}
          <span className="help" style={{ display: "block", marginTop: "0.375rem" }}>Its contacts are linked to this brand and show on the Contacts page. Without one, set it later from the list.</span>
        </div>

        <fieldset className="field" style={{ border: 0, padding: 0, margin: "0.25rem 0 0" }}>
          <legend className="label" style={{ marginBottom: "0.375rem" }}>File</legend>
          <input ref={fileInput} type="file" accept=".txt,.csv,text/plain,text/csv" hidden
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = "" }} />
          <div className="source-pick" role="radiogroup" aria-label="Where the file is">
            <button type="button" role="radio" aria-checked={source === "FILE"} className={`btn ${source === "FILE" ? "primary" : ""}`}
              onClick={() => { setSource("FILE"); fileInput.current?.click() }} disabled={busy}><FileUp />From this PC</button>
            <button type="button" role="radio" aria-checked={source === "DRIVE"} className={`btn ${source === "DRIVE" ? "primary" : ""}`}
              onClick={() => setSource("DRIVE")} disabled={busy}><CloudDownload />Google Drive link</button>
          </div>
          {source === "FILE" ? (
            <>
              {file && (
                <div className="file-chip">
                  <FileUp /><span className="mono">{file.name}</span><span className="muted">{bytes(file.size)}</span>
                  <button type="button" className="x" aria-label="Remove the file" onClick={() => setFile(null)} disabled={busy}><X /></button>
                </div>
              )}
              {errors.file && <FieldError text={errors.file} />}
            </>
          ) : (
            <div>
              <input id="l-drive" className={`input mono ${errors.driveUrl ? "invalid" : ""}`} type="url" aria-label="Google Drive link"
                placeholder="https://drive.google.com/file/d/…/view" value={form.driveUrl} onChange={set("driveUrl")} disabled={busy} spellCheck={false} />
              {errors.driveUrl && <FieldError text={errors.driveUrl} />}
              <span className="help" style={{ display: "block", marginTop: "0.375rem" }}>Share it as “Anyone with the link”. The server downloads it; nothing goes through your browser.</span>
            </div>
          )}
        </fieldset>

        <div className="import-guide">
          <h3>What to upload</h3>
          <p>Only the email addresses, one per line, in a <b>.txt</b> or <b>.csv</b> file (or a Google Sheet), up to 2 GB.
            MasterDB then checks each one.</p>
          <pre className="mono">{["ann@example.com", "bob@example.com", "carla@example.com"].join("\n")}</pre>
          <p className="small" style={{ margin: "0.5rem 0 0" }}>If a CSV has other columns too, you pick the email column after the upload.</p>
        </div>
        {error ? <p className="small text-danger" role="alert" style={{ margin: "0.625rem 0 0" }}>{describe(error)}</p> : null}
      </form>
    </Sheet>
  )
}
