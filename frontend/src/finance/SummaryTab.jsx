import { useId } from 'react'
import ErrorList from '../components/ErrorList'
import MonthNav from '../components/MonthNav'
import Skeleton from '../components/Skeleton'
import { ddmm, fromDay } from '../today/dates'
import { METHOD_LABEL } from './BudgetModal'
import { formatBRL } from './money'
import { barRows, monthSentence } from './month'

/** "ter, 08/12" */
const dayLabel = (day) => `${fromDay(day).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}, ${ddmm(fromDay(day))}`

/** Uma por linha quando as duas não cabem lado a lado. O ponto de milhar não tem espaço depois. */
const sentences = (text) => text.replaceAll('. ', '.\n').split('\n')

/** Uma medida por linha: o nome, a barra fina na proporção da maior linha e o valor escrito. */
function Bars({ title, rows, className = '' }) {
  const id = useId()
  if (!rows.length) return null
  return (
    <section className={`money-bars ${className}`.trim()}>
      <h2 id={id}>{title}</h2>
      <ul aria-labelledby={id}>
        {barRows(rows).map((r) => (
          <li key={r.key} className={r.back ? 'is-back' : undefined}>
            <span>{r.label}</span>
            <i aria-hidden="true" style={{ '--size': r.size }} />
            <span className="figure">{formatBRL(r.cents)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** O mês escolhido: a frase e de onde saem os números dela. Na troca de mês o anterior fica na tela, apagado, até o novo chegar. */
export default function SummaryTab({ month, current, to, summary: { data, late, error, retry } }) {
  const methods = data
    ? Object.entries(data.by_method)
        .filter(([, cents]) => cents !== 0)
        .map(([key, cents]) => ({ key, cents, label: METHOD_LABEL[key] ?? key }))
        .sort((a, b) => b.cents - a.cents)
    : []
  const days = data ? data.by_day.map((d) => ({ key: d.date, cents: d.received_cents, label: dayLabel(d.date) })) : []
  const some = Boolean(data) && (data.approved_budgets > 0 || days.length > 0)

  return (
    <>
      <MonthNav month={month} current={current} to={to} />
      <ErrorList error={error} />
      {error && (
        <button type="button" className="btn" onClick={retry}>
          Tentar de novo
        </button>
      )}
      {!data && !error && <Skeleton rows={3} />}
      {data && !(error && late) && (
        <div className={`fin-month ${late ? 'is-late' : ''}`.trim()} aria-busy={late}>
          <p className="fin-says" role="status">
            {sentences(monthSentence(data, current)).map((s) => (
              <span key={s}>{s} </span>
            ))}
          </p>
          <div className="fin-bars">
            {some && (
              <Bars
                title="Orçamentos e pagamentos"
                rows={[
                  { key: 'billed', cents: data.billed_cents, label: 'Aprovado no mês' },
                  { key: 'received', cents: data.received_cents, label: 'Recebido no mês' },
                  { key: 'open', cents: data.open_cents, label: 'Em aberto hoje' },
                ]}
              />
            )}
            <Bars title="Forma de pagamento" rows={methods} />
            <Bars title="Por dia" rows={days} className="by-day" />
          </div>
        </div>
      )}
    </>
  )
}
