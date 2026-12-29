import { Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import { downloadCsv } from '../pages/csv'
import { clinicToday } from '../planning/technique'
import { ddmmyyyy, fromDay } from '../today/dates'
import LotsTable from './LotsTable'

const number = (value) => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const daysAgo = (n) => {
  const d = fromDay(clinicToday())
  d.setDate(d.getDate() - n)
  return d.toLocaleDateString('sv-SE')
}

/** Relê quando args muda (uma lista guardada em estado). Na troca, o que está na tela fica até a resposta chegar. */
function useReport(load, args, onError) {
  const [data, setData] = useState(null)
  useEffect(() => {
    let stale = false
    load(...args).then(
      (r) => {
        if (stale) return
        setData(r)
        onError(null)
      },
      (e) => !stale && onError(e),
    )
    return () => {
      stale = true
    }
  }, [load, args, onError])
  return data
}

function Section({ title, sub, filters, onExport, disabled, children }) {
  return (
    <section>
      <header>
        <h2>{title}</h2>
        <p>{sub}</p>
      </header>
      <div className="report-tools">
        {filters}
        <button type="button" className="btn" onClick={onExport} disabled={disabled}>
          <Download size={16} aria-hidden="true" /> Exportar CSV
        </button>
      </div>
      {children}
    </section>
  )
}

export function UsageReport({ onError }) {
  const [from, setFrom] = useState(() => daysAgo(30))
  const [to, setTo] = useState(() => daysAgo(0))
  const [args, setArgs] = useState([from, to]) // o último período válido: data pela metade não vai para a API
  const ask = (nextFrom, nextTo) => {
    setFrom(nextFrom)
    setTo(nextTo)
    if (nextFrom && nextTo && nextFrom <= nextTo) setArgs([nextFrom, nextTo])
  }
  const usage = useReport(api.reports.usage, args, onError)
  return (
    <Section
      title="Uso por lote e produto"
      sub="As aplicações registradas com lote no período escolhido."
      disabled={!usage?.by_lot.length}
      onExport={() =>
        downloadCsv(
          `uso-${usage.date_from}-a-${usage.date_to}.csv`,
          ['Produto', 'Lote', 'Unidade', 'Total', 'Aplicações'],
          usage.by_lot.map((r) => [r.product_label, r.lot_number, r.unit, number(r.total), r.applications]),
        )
      }
      filters={
        <>
          <label className="field">
            <span>De</span>
            <input className="input" type="date" value={from} max={to} onChange={(e) => ask(e.target.value, to)} />
          </label>
          <label className="field">
            <span>Até</span>
            <input className="input" type="date" value={to} min={from} onChange={(e) => ask(from, e.target.value)} />
          </label>
        </>
      }
    >
      {usage && !usage.by_lot.length && <p className="muted">Nenhuma aplicação com lote neste período.</p>}
      {usage?.by_lot.length > 0 && <LotsTable usage={usage} label="Uso por lote e produto" />}
    </Section>
  )
}

export function ReturnsReport({ onError }) {
  const [days, setDays] = useState('90')
  const [args, setArgs] = useState([90])
  const returns = useReport(api.reports.returns, args, onError)
  const patients = returns?.patients ?? []
  return (
    <Section
      title="Retorno de pacientes"
      sub="Quem fez a última aplicação há mais dias do que o número escolhido. Pacientes arquivados ou com dados ocultos ficam de fora."
      disabled={!patients.length}
      onExport={() =>
        downloadCsv(
          `retorno-${returns.days}-dias.csv`,
          ['Paciente', 'Telefone', 'Última aplicação', 'Dias desde a última', 'Tratamentos'],
          patients.map((r) => [r.full_name, r.phone, ddmmyyyy(r.last_applied_at), r.days_since, r.treatments.join(', ')]),
        )
      }
      filters={
        <label className="field">
          <span>Mais de (dias)</span>
          <input
            className="input"
            type="number"
            min={1}
            max={3650}
            value={days}
            onChange={(e) => {
              setDays(e.target.value)
              const n = Number(e.target.value)
              if (Number.isInteger(n) && n >= 1 && n <= 3650) setArgs([n])
            }}
          />
        </label>
      }
    >
      {returns && !patients.length && <p className="muted">Ninguém está há mais de {returns.days} dias sem aplicação.</p>}
      {patients.length > 0 && (
        <table className="table stack" aria-label="Retorno de pacientes">
          <thead>
            <tr>
              <th scope="col">Paciente</th>
              <th scope="col">Telefone</th>
              <th scope="col">Última aplicação</th>
              <th scope="col" className="num">Dias</th>
              <th scope="col">Tratamentos</th>
            </tr>
          </thead>
          <tbody>
            {patients.map((r) => (
              <tr key={r.patient_id}>
                <th scope="row"><Link to={`/pacientes/${r.patient_id}`}>{r.full_name}</Link></th>
                <td>{r.phone || 'Sem telefone'}</td>
                <td data-label="Última aplicação">{ddmmyyyy(r.last_applied_at)}</td>
                <td className="num main-value" data-label="Dias">
                  {r.days_since}
                  <span className="stack-unit"> dias</span>
                </td>
                <td>{r.treatments.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  )
}
