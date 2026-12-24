import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { monthTitle, shiftMonth } from './months'

/** Mês anterior, o nome do mês e o próximo. to(mês) devolve o endereço; depois do mês atual não há para onde ir. */
export default function MonthNav({ month, current, to }) {
  return (
    <div className="month-nav">
      <Link className="icon-btn" replace to={to(shiftMonth(month, -1))} aria-label="Mês anterior">
        <ChevronLeft size={19} aria-hidden="true" />
      </Link>
      <h2>{monthTitle(month)}</h2>
      {month < current ? (
        <Link className="icon-btn" replace to={to(shiftMonth(month, 1))} aria-label="Próximo mês">
          <ChevronRight size={19} aria-hidden="true" />
        </Link>
      ) : (
        <span className="icon-btn is-off" aria-hidden="true">
          <ChevronRight size={19} />
        </span>
      )}
      {month !== current && (
        <Link className="btn small" replace to={to(current)}>
          Mês atual
        </Link>
      )}
    </div>
  )
}
