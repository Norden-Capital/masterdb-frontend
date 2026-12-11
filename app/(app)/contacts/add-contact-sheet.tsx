"use client"

import Link from "next/link"
import { useState } from "react"

import { SheetForm } from "@/components/md/dialogs"
import { SelectField } from "@/components/md/select-field"
import { FieldError } from "@/components/md/ui"
import { api, ApiError } from "@/lib/api"
import type { BrandOption, ContactDetail } from "@/lib/contacts"

type Form = { email: string; brandId: string; firstName: string; lastName: string; phone: string }

/**
 * Add a contact by hand, for one brand of this workspace. An address already
 * in MasterDB is reused (only its empty fields are filled) and linked to the
 * brand; an erased address is refused.
 */
export function AddContactSheet(props: { brands: BrandOption[]; onClose: () => void; onAdded: (id: string, created: boolean) => void }) {
  const active = props.brands.filter((b) => !b.archived)
  const [v, setV] = useState<Form>({ email: "", brandId: active.length === 1 ? active[0].publicId : "", firstName: "", lastName: "", phone: "" })
  const [errors, setErrors] = useState<Record<string, string>>({})

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setV((x) => ({ ...x, [k]: e.target.value }))
    setErrors((x) => ({ ...x, [k]: "" }))
  }

  async function submit() {
    try {
      const res = await api<{ created: boolean; contact: ContactDetail }>("/api/v1/contacts", { body: v })
      props.onAdded(res.contact.publicId, res.created)
    } catch (e) {
      if (e instanceof ApiError && e.fields.length) {
        setErrors(Object.fromEntries(e.fields.map((f) => [f.field, f.message])))
        return false
      }
      if (e instanceof ApiError && e.code === "CONTACT_ERASED") {
        setErrors({ email: "This address was erased on request and can't be added again." })
        return false
      }
      throw e
    }
  }

  const text = (k: "email" | "firstName" | "lastName" | "phone", label: string, opts: { type?: string; optional?: boolean } = {}) => (
    <div className="field">
      <label className="label" htmlFor={`c-${k}`}>{label}{opts.optional && <span className="muted"> (optional)</span>}</label>
      <input id={`c-${k}`} type={opts.type ?? "text"} className={`input ${errors[k] ? "invalid" : ""}`} value={v[k]}
        maxLength={k === "email" ? 254 : k === "phone" ? 40 : 100} autoComplete="off" spellCheck={false}
        autoFocus={k === "email"} onChange={set(k)} />
      {errors[k] && <FieldError text={errors[k]} />}
    </div>
  )

  return (
    <SheetForm open onClose={props.onClose} onSubmit={submit} title="Add contact"
      text="If the address is already in MasterDB, the same contact is linked to the brand: nothing it already has is overwritten."
      submitLabel="Add contact" canSubmit={!!v.email.trim() && !!v.brandId}>
      {text("email", "Email", { type: "email" })}
      <div className="field">
        <label className="label" htmlFor="c-brand">Brand</label>
        {active.length === 0
          ? <p className="small muted" style={{ margin: 0 }}>This business has no active brand yet. <Link href="/contacts/brands">Add one first</Link>.</p>
          : <SelectField id="c-brand" className={`input ${errors.brandId ? "invalid" : ""}`} value={v.brandId} onChange={set("brandId")}>
              <option value="">Choose a brand</option>
              {active.map((b) => <option key={b.publicId} value={b.publicId}>{b.name}</option>)}
            </SelectField>}
        {errors.brandId && <FieldError text={errors.brandId} />}
      </div>
      <div className="grid-2">
        {text("firstName", "First name", { optional: true })}
        {text("lastName", "Last name", { optional: true })}
      </div>
      {text("phone", "Phone", { type: "tel", optional: true })}
    </SheetForm>
  )
}
