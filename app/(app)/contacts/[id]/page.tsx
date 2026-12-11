import { Suspense } from "react"

import { ContactDetailView } from "./contact-detail"

export default function ContactDetailPage() {
  return (
    <Suspense fallback={<div className="page muted">Loading…</div>}>
      <ContactDetailView />
    </Suspense>
  )
}
