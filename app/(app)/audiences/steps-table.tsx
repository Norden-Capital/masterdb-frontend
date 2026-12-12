import { percent, type Step } from "@/lib/audiences"
import { count } from "@/lib/table"

/** The rules in the order they ran: how many each removed and how many were left. */
export function StepsTable({ matched, steps, eligible }: { matched: number; steps: Step[]; eligible: number }) {
  return (
    <table className="t" aria-label="What each rule removed">
      <thead><tr><th>Step</th><th className="num">Removed</th><th className="num">Left</th></tr></thead>
      <tbody>
        <tr><td><b>Linked to the brand and picked by the segments</b></td><td className="num" /><td className="num"><b>{count(matched)}</b></td></tr>
        {steps.map((s) => (
          <tr key={s.rule} className={s.applied ? undefined : "muted"}>
            <td>{s.label}{!s.applied && <span className="pill grey" style={{ marginLeft: "0.5rem" }}>Off</span>}</td>
            <td className="num">{s.applied ? (s.removed ? `−${count(s.removed)}` : "0") : "—"}
              {s.applied && s.removed > 0 && <span className="small muted"> ({percent(s.removed, matched)})</span>}</td>
            <td className="num">{count(s.remaining)}</td>
          </tr>
        ))}
        <tr><td><b>Eligible</b></td><td className="num" /><td className="num"><b>{count(eligible)}</b></td></tr>
      </tbody>
    </table>
  )
}
