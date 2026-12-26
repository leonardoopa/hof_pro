import { Link } from 'react-router-dom'
import { iso } from '../agenda/schedule'
import { treatmentLabels } from '../planning/regions'

const fmtDay = (value) => new Date(value).toLocaleDateString('pt-BR')
const fmtWhen = (value) => {
  const at = new Date(value)
  const day = at.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })
  return `${day.replace('.', '')}, ${at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}

/** Próximo horário e última aplicação: o que a profissional pergunta antes de abrir qualquer etapa. O horário leva ao dia dele
    na agenda; sem horário, marca-se dali (`onBook`). Enquanto a visão geral não chega, guarda o lugar. */
export default function PatientFacts({ overview, onBook }) {
  if (!overview) return <div className="patient-facts" aria-hidden="true" />
  const { next_appointment: next, last_application: last } = overview
  return (
    <dl className="patient-facts">
      <div>
        <dt>Próximo horário</dt>
        <dd>
          {next ? (
            <Link className="figure" to={`/agenda?ver=dia&dia=${iso(new Date(next.starts_at))}`}>
              {fmtWhen(next.starts_at)}
            </Link>
          ) : (
            'Sem horário marcado'
          )}
        </dd>
        {next?.kind && <dd>{next.kind}</dd>}
        {!next && onBook && (
          <dd>
            <button type="button" className="btn small" onClick={onBook}>
              Agendar
            </button>
          </dd>
        )}
      </div>
      <div>
        <dt>Última aplicação</dt>
        <dd>{last ? <span className="figure">{fmtDay(last.applied_at)}</span> : 'Nenhuma ainda'}</dd>
        {last && <dd>{treatmentLabels(last.treatments)}</dd>}
      </div>
    </dl>
  )
}
