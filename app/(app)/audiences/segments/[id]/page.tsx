import { Suspense } from "react"

import { SegmentDetailView } from "./segment-detail"

export default function SegmentDetailPage() {
  return (
    <Suspense fallback={<div className="page muted">Loading…</div>}>
      <SegmentDetailView />
    </Suspense>
  )
}
