"use client"

import { Plus, X } from "lucide-react"
import { useEffect, useState } from "react"

import { ModalForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { useSession } from "@/components/md/session"
import { useToast } from "@/components/md/toast"
import { api } from "@/lib/api"
import type { TagRef } from "@/lib/audiences"
import type { ContactDetail } from "@/lib/contacts"

/** This business's tags on the contact; add or take one off (TAGS:EDIT). Changes go on the timeline. */
export function TagsCard({ contact, onChanged }: { contact: ContactDetail; onChanged: (tags: TagRef[], message: string) => void }) {
  const { can } = useSession()
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const editable = can("TAGS:EDIT")

  async function untag(t: TagRef) {
    try {
      onChanged(await api<TagRef[]>(`/api/v1/contacts/${contact.publicId}/tags/${t.publicId}`, { method: "DELETE" }), `${t.name} taken off`)
    } catch {
      toast("Couldn't take the tag off", "bad")
    }
  }

  return (
    <div className="card" style={{ marginBottom: "1rem" }}>
      <div className="card-head">
        <h2>Tags</h2>
        <span className="right small muted">In this business</span>
        {editable && <button className="btn sm" style={{ marginLeft: "0.75rem" }} onClick={() => setAdding(true)}><Plus />Add tag</button>}
      </div>
      <div className="card-pad" style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }} aria-label="Tags of this contact">
        {contact.tags.length === 0 && <span className="muted">No tag.</span>}
        {contact.tags.map((t) => (
          <span key={t.publicId} className="pill blue" style={{ display: "inline-flex", gap: "0.25rem", alignItems: "center" }}>
            {t.name}
            {editable && <button type="button" className="icon-btn" style={{ width: "1rem", height: "1rem", padding: 0 }}
              aria-label={`Remove tag ${t.name}`} onClick={() => untag(t)}><X size={12} /></button>}
          </span>
        ))}
      </div>
      {adding && <AddTag contact={contact} onClose={() => setAdding(false)} onSaved={(tags, name) => onChanged(tags, `Tagged ${name}`)} />}
    </div>
  )
}

function AddTag({ contact, onClose, onSaved }: { contact: ContactDetail; onClose: () => void; onSaved: (t: TagRef[], name: string) => void }) {
  const [options, setOptions] = useState<TagRef[] | null>(null)
  const [tagId, setTagId] = useState("")
  useEffect(() => { api<TagRef[]>("/api/v1/tags/options").then(setOptions, () => setOptions([])) }, [])
  const free = (options ?? []).filter((o) => !contact.tags.some((t) => t.publicId === o.publicId))
  return (
    <ModalForm open onClose={onClose} title="Add a tag" submitLabel="Add tag" canSubmit={!!tagId}
      text="Only this business's registered tags can be used (Contacts → Tags)."
      onSubmit={async () => onSaved(await api<TagRef[]>(`/api/v1/contacts/${contact.publicId}/tags`, { body: { tagId } }),
        free.find((t) => t.publicId === tagId)?.name ?? "")}>
      {options !== null && free.length === 0
        ? <p className="muted" style={{ margin: 0 }}>{options.length ? "It already has every tag." : "No tag yet: add some on Contacts → Tags."}</p>
        : (
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="tag-pick">Tag</label>
            <SelectField id="tag-pick" className="input" value={tagId} onChange={(e) => setTagId(e.target.value)}>
              <option value="">Choose a tag</option>
              {free.map((t) => <option key={t.publicId} value={t.publicId}>{t.name}</option>)}
            </SelectField>
          </div>
        )}
    </ModalForm>
  )
}
