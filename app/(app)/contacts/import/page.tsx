"use client"

import { CloudDownload, FileUp, LoaderCircle, Upload, X } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { type Column, DataTable } from "@/components/md/data-table"
import { useSession } from "@/components/md/session"
import { EmptyState, Forbidden } from "@/components/md/states"
import { FieldError } from "@/components/md/ui"
import { useTableQuery } from "@/components/md/use-table-query"
import { api, ApiError, describe } from "@/lib/api"
import { when } from "@/lib/format"
import { type ImportItem, stepCrumb } from "@/lib/imports"
import { bytes, driveLinkProblem, isListFile, listStatus, type ListSource } from "@/lib/lists"
import { count } from "@/lib/table"
import { chosenFiles, ImportHead, ImportSteps } from "./parts"

/** Most the server takes in one file (APP_LISTS_MAX_FILE_SIZE); the server checks it again. */
const MAX_FILE = 2 * 1024 ** 3

/**
 * Contacts → Import, step 1: the file from the PC (sent in chunks on the next
 * page) or a Google Drive link, then the columns, the review and the import on
 * the import's own page. Below: this business's earlier imports.
 */
export default function ImportPage() {
  const { can } = useSession()
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [source, setSource] = useState<ListSource>("FILE")
  const [file, setFile] = useState<File | null>(null)
  const [drive, setDrive] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const t = useTableQuery<ImportItem>({ path: "/api/v1/contacts/imports", enabled: can("CONTACTS:IMPORT"), size: 10 })

  useEffect(() => { document.title = "Import contacts · MasterDB" }, [])
  if (!can("CONTACTS:IMPORT")) return <Forbidden module="Contacts import" />

  function pick(f: File | undefined) {
    if (!f) return
    if (!isListFile(f.name)) return setError("Choose a .txt or .csv file.")
    if (f.size === 0) return setError("This file is empty.")
    if (f.size > MAX_FILE) return setError(`This file is ${bytes(f.size)}; at most ${bytes(MAX_FILE)}.`)
    setError(null)
    setFile(f)
  }

  async function start() {
    if (busy) return
    if (source === "FILE" && !file) return setError("Choose the file.")
    if (source === "DRIVE") {
      const problem = driveLinkProblem(drive)
      if (problem) return setError(problem)
    }
    setBusy(true)
    setError(null)
    try {
      const created = await api<ImportItem>("/api/v1/contacts/imports", {
        body: source === "FILE" ? { source, fileName: file!.name, fileSize: file!.size } : { source, driveUrl: drive.trim() },
      })
      if (file && source === "FILE") chosenFiles.set(created.publicId, file)
      router.push(`/contacts/import/${created.publicId}`)
    } catch (e) {
      setError(e instanceof ApiError && e.fields.length ? e.fields.map((f) => f.message).join(" ") : describe(e))
      setBusy(false)
    }
  }

  const columns: Column<ImportItem>[] = [
    {
      key: "file", header: "File",
      render: (i) => <Link href={`/contacts/import/${i.publicId}`} style={{ fontWeight: 600, wordBreak: "break-all" }}>{i.fileName}</Link>,
    },
    {
      key: "status", header: "Status",
      render: (i) => {
        const s = i.status === "READY" ? { label: "Imported", tone: "green" } : i.status === "REVIEW" ? { label: "Waiting for review", tone: "amber" }
          : i.status === "MAPPING" ? { label: "Map the columns", tone: "amber" } : listStatus(i.status)
        return <span className={`pill ${s.tone}`} title={stepCrumb(i)}>{s.label}</span>
      },
    },
    {
      key: "result", header: "Contacts", className: "num",
      render: (i) => i.result ? <>{count(i.result.created)} new · {count(i.result.updated)} updated</>
        : i.review ? <span className="muted">{count(i.review.ready)} ready</span> : <span className="muted">—</span>,
    },
    { key: "by", header: "By", render: (i) => i.createdBy ?? <span className="muted">—</span> },
    { key: "at", header: "Started", render: (i) => when(i.createdAt) },
  ]

  return (
    <div className="page">
      <ImportHead meta="Contacts are added only here. Lists are for bounce checks and never add contacts." />
      <ImportSteps step={0} />

      <div className="card" style={{ marginBottom: "1.25rem" }}>
        <div className="card-head"><h2>Upload file</h2></div>
        <div className="card-pad">
          <input ref={input} type="file" accept=".txt,.csv,text/plain,text/csv" hidden
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = "" }} />
          <div className="source-pick" role="radiogroup" aria-label="Where the file is">
            <button type="button" role="radio" aria-checked={source === "FILE"} className={`btn ${source === "FILE" ? "primary" : ""}`}
              onClick={() => { setSource("FILE"); input.current?.click() }} disabled={busy}><FileUp />From this PC</button>
            <button type="button" role="radio" aria-checked={source === "DRIVE"} className={`btn ${source === "DRIVE" ? "primary" : ""}`}
              onClick={() => setSource("DRIVE")} disabled={busy}><CloudDownload />Google Drive link</button>
          </div>
          {source === "FILE" ? (
            file && (
              <div className="file-chip">
                <FileUp /><span className="mono">{file.name}</span><span className="muted">{bytes(file.size)}</span>
                <button type="button" className="x" aria-label="Remove the file" onClick={() => setFile(null)} disabled={busy}><X /></button>
              </div>
            )
          ) : (
            <div className="field" style={{ maxWidth: "40rem" }}>
              <input className={`input mono ${error ? "invalid" : ""}`} type="url" aria-label="Google Drive link" spellCheck={false}
                placeholder="https://drive.google.com/file/d/…/view" value={drive} onChange={(e) => { setDrive(e.target.value); setError(null) }} disabled={busy} />
              <span className="help" style={{ display: "block", marginTop: "0.375rem" }}>Share it as “Anyone with the link”. The server downloads it.</span>
            </div>
          )}
          {error && <FieldError text={error} />}
          <div className="import-guide" style={{ marginTop: "1rem" }}>
            <h3>What to upload</h3>
            <p>A <b>.csv</b> or <b>.txt</b> file (or a Google Sheet), up to 2 GB, with one contact per row: the email address, and if you have
              them first and last name, phone, brand, source and consent (yes / no, date, proof). You match the columns on the next step.</p>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "1rem" }}>
            <button className="btn primary" onClick={start} disabled={busy || (source === "FILE" ? !file : !drive.trim())}>
              {busy ? <LoaderCircle className="spin" /> : <Upload />}{busy ? "Starting…" : source === "FILE" ? "Upload file" : "Download from Drive"}
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head"><h2>Earlier imports</h2></div>
        <DataTable table={t} label="Earlier imports" columns={columns} rowKey={(i) => i.publicId} rowLabel={(i) => i.fileName}
          sizes={[10, 25, 50]} errorTitle="Couldn't load the imports"
          empty={(d) => d.totalItems > 0 ? null : <EmptyState icon={<Upload />} title="No import yet" text="The files you import show here." />} />
      </div>
    </div>
  )
}
