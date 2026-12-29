import { Lock } from 'lucide-react'
import { byTreatment, formatAmount, totalsOf } from './regions'

const Total = ({ value, unit, title }) => (
  <span title={title} className={value ? '' : 'zero'}>
    {formatAmount(value)} {unit}
  </span>
)

/** Quanto o plano soma, em número grande, e se está salvo. A cor de cada tratamento só precisa de legenda quando há mais de um. */
export default function PlanSum({ points, status, applied, dirty }) {
  const { units, ml, areas } = totalsOf(points)
  const treatments = byTreatment(points)
  return (
    <div className="plan-sum">
      <h2 className="sr-only">Planejamento facial</h2>
      <p className={`totals figure ${areas ? '' : 'empty'}`.trim()}>
        <Total value={units} unit="U" title="Total de unidades (toxina)" />
        <Total value={ml} unit="ml" title="Total de ml (preenchimento e demais)" />
        <Total value={areas} unit={areas === 1 ? 'área' : 'áreas'} title="Número de áreas" />
      </p>
      <p className={`planner-status ${dirty ? 'dirty' : ''}`.trim()}>
        {applied && <Lock size={13} aria-hidden="true" />}
        <span>
          {status}
          {applied && <span className="locked-note">. Plano travado.</span>}
        </span>
      </p>
      {treatments.length > 1 && (
        <ul className="plan-legend">
          {treatments.map(({ key, label, color, unit, amount }) => (
            <li key={key}>
              <i className="t-dot" style={{ '--c': color }} aria-hidden="true" /> {label} <b>{formatAmount(amount)} {unit}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
