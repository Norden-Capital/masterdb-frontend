"use client"

import { Tag as TagIcon } from "lucide-react"
import { useState } from "react"

import { ModalForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { api } from "@/lib/api"
import type { TagRef } from "@/lib/audiences"
import { count } from "@/lib/table"

/** Ticked rows (up to 1,000) or every contact the current filters show. */
export type BulkTarget =
  | { kind: "selection"; ids: string[]; action: "ADD" | "REMOVE" }
  | { kind: "filter"; filter: Record<string, string>; total: number }

type Result = { tag: string; action: "ADD" | "REMOVE"; changed: number }

/** Tag or untag many contacts in one go (POST /api/v1/contacts/tags/bulk); each change goes on the timelines. */
export function BulkTagDialog({ target, tags, onClose, onDone }: {
  target: BulkTarget; tags: TagRef[]; onClose: () => void; onDone: (message: string) => void
}) {
  const [tagId, setTagId] = useState("")
  const [action, setAction] = useState<"ADD" | "REMOVE">(target.kind === "selection" ? target.action : "ADD")
  const who = target.kind === "selection"
    ? `${count(target.ids.length)} selected contact${target.ids.length === 1 ? "" : "s"}`
    : `all ${count(target.total)} contact${target.total === 1 ? "" : "s"} matching the filters`
  return (
    <ModalForm open onClose={onClose} icon={<TagIcon />} canSubmit={!!tagId}
      title={action === "ADD" ? "Tag contacts" : "Untag contacts"} submitLabel={action === "ADD" ? "Tag them" : "Untag them"}
      text={<>For {who}. Each contact that changes gets a timeline entry.</>}
      onSubmit={async () => {
        const filter = target.kind === "filter"
          ? Object.fromEntries(Object.entries(target.filter).filter(([, v]) => v)) : undefined
        const r = await api<Result>("/api/v1/contacts/tags/bulk", { body: {
          tagId, action, contactIds: target.kind === "selection" ? target.ids : undefined, filter,
        } })
        onDone(r.changed === 0 ? `Nothing to change: they ${action === "ADD" ? "already had" : "didn't have"} ${r.tag}`
          : `${r.tag} ${action === "ADD" ? "put on" : "taken off"} ${count(r.changed)} contact${r.changed === 1 ? "" : "s"}`)
      }}>
      {target.kind === "filter" && (
        <div className="field">
          <label className="label" htmlFor="bulk-action">Action</label>
          <SelectField id="bulk-action" className="input" value={action} onChange={(e) => setAction(e.target.value as "ADD" | "REMOVE")}>
            <option value="ADD">Put the tag on</option>
            <option value="REMOVE">Take the tag off</option>
          </SelectField>
        </div>
      )}
      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="bulk-tag">Tag</label>
        <SelectField id="bulk-tag" className="input" value={tagId} onChange={(e) => setTagId(e.target.value)}>
          <option value="">Choose a tag</option>
          {tags.map((t) => <option key={t.publicId} value={t.publicId}>{t.name}</option>)}
        </SelectField>
      </div>
    </ModalForm>
  )
}
