import { Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import Columns from '../charts/Columns'
import ErrorList from '../components/ErrorList'
import MonthNav from '../components/MonthNav'
import { askedMonth, monthShort, monthTitle } from '../components/months'
import Skeleton from '../components/Skeleton'
import { useMedia } from '../components/useMedia'
import { compactBRL, formatBRL } from '../finance/money'
import { downloadCsv } from '../pages/csv'
import { treatmentOf } from '../planning/regions'
import { clinicToday, fmtDate } from '../planning/technique'
import { ddmmyyyy } from '../today/dates'
import LotsTable from './LotsTable'
import { monthSentence, regionRows } from './month'
import MonthMap from './MonthMap'
import { ReturnsReport, UsageReport } from './PeriodReports'

const number = (value) => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 2 })

/** O relatório do mês. Na troca de mês o anterior continua na tela, apagado, até o novo chegar. */
function useMonth(month) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    let stale = false
    Promise.all([api.reports.monthly(month), api.reports.overview(month)]).then(
      ([monthly, overview]) => {
        if (stale) return
        setData({ ...monthly, ...overview, received_cents: overview.months.at(-1).received_cents })
        setError(null)
      },
      (e) => !stale && setError(e),
    )
    return () => {
      stale = true
    }
  }, [month])
  return { data, error, setError }
}

/** Um arquivo com quatro blocos, cada um com o próprio cabeçalho, separados por uma linha em branco. */
function exportMonth(data) {
  downloadCsv(`mensal-${data.month}.csv`, ['Paciente', 'Última aplicação', 'Aplicações'], [
    ...data.patients.map((p) => [p.full_name, ddmmyyyy(p.last_applied_at), p.applications]),
    [],
    ['Região', 'Tratamento', 'Aplicações'],
    ...regionRows(data.regions).flatMap((row) =>
      data.regions.filter((r) => r.region === row.region).map((r) => [row.label, treatmentOf(r.treatment).label, r.applications]),
    ),
    [],
    ['Produto', 'Total usado', 'Aplicações'],
    ...data.by_product.map((r) => [r.product_label, `${number(r.total)} ${r.unit}`, r.applications]),
    [],
    ['Produto', 'Lote', 'Validade', 'Total usado', 'Aplicações', 'Saldo'],
    ...data.by_lot.map((r) => [
      r.product_label, r.lot_number, r.expires_on ? fmtDate(r.expires_on) : '', `${number(r.total)} ${r.unit}`, r.applications,
      r.balance == null ? '' : `${number(r.balance)} ${r.unit}`,
    ]),
  ])
}

export default function ReportsPage() {
  const [params] = useSearchParams()
  const wide = useMedia('(min-width: 1280px)') // cabe o valor com centavos em cada coluna
  const current = clinicToday().slice(0, 7)
  const month = askedMonth(params.get('mes'), current)
  const { data, error, setError } = useMonth(month)
  const to = (m) => (m === current ? '?' : `?mes=${m}`)
  const late = Boolean(data) && data.month !== month && !error

  const sentence = data
    ? monthSentence({
        month: data.month, current, patients: data.patients_count, applications: data.applications_count,
        newPatients: data.new_patients_count, receivedCents: data.received_cents,
      })
    : error ? '' : 'Carregando…'

  return (
    <div className="reports">
      <header className="reports-head">
        <h1>Relatórios</h1>
        <MonthNav month={month} current={current} to={to} />
        <button type="button" className="btn" disabled={!data || late || !(data.applications_count || data.by_lot.length)} onClick={() => exportMonth(data)}>
          <Download size={16} aria-hidden="true" /> <span>Exportar o mês</span>
        </button>
      </header>
      <ErrorList error={error} />

      <div className={`reports-month ${late ? 'is-late' : ''}`.trim()} aria-busy={!data || late}>
        <MonthMap key={data?.month} sentence={sentence} regions={data?.regions ?? []} empty={data?.applications_count === 0} />
        {!data && !error && <Skeleton rows={3} />}
        {data && (
          <>
            <section>
              <h2>Seis meses</h2>
              <Columns
                label="Seis meses"
                current={data.month}
                columns={data.months.map(({ month: key }) => ({
                  key, short: monthShort(key), name: monthTitle(key), to: to(key), note: key === current ? 'até hoje' : '',
                }))}
                rows={[
                  { key: 'patients', label: 'Pacientes', values: data.months.map((m) => m.patients), format: String },
                  { key: 'applications', label: 'Aplicações', values: data.months.map((m) => m.applications), format: String },
                  { key: 'received', label: 'Recebido', values: data.months.map((m) => m.received_cents), format: wide ? formatBRL : compactBRL, title: formatBRL },
                ]}
              />
            </section>
            <section>
              <h2>Pacientes do mês</h2>
              {data.patients.length === 0 ? (
                <p className="muted">Ninguém atendido neste mês. Um atendimento entra aqui quando o plano é marcado como aplicado.</p>
              ) : (
                <table className="table month-patients" aria-label="Pacientes do mês">
                  <thead>
                    <tr>
                      <th scope="col">Paciente</th>
                      <th scope="col">Última aplicação</th>
                      <th scope="col" className="num">Aplicações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.patients.map((p) => (
                      <tr key={p.patient_id}>
                        <th scope="row"><Link to={`/pacientes/${p.patient_id}`}>{p.full_name}</Link></th>
                        <td>{ddmmyyyy(p.last_applied_at)}</td>
                        <td className="num">{p.applications}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <section>
              <h2>Produtos e lotes do mês</h2>
              {data.by_lot.length === 0 ? <p className="muted">Nenhum lote usado neste mês.</p> : <LotsTable usage={data} label="Produtos e lotes do mês" />}
              <p className="report-note">
                {data.without_lot > 0 && (data.without_lot === 1 ? '1 ponto aplicado sem lote não entra nesta conta. ' : `${data.without_lot} pontos aplicados sem lote não entram nesta conta. `)}
                {data.by_lot.length > 0 && 'O consumo de pacientes com dados ocultos entra aqui, porque é estoque, mas não na lista de pacientes nem no rosto.'}
              </p>
            </section>
          </>
        )}
      </div>

      <div className="reports-period">
        <UsageReport onError={setError} />
        <ReturnsReport onError={setError} />
      </div>
    </div>
  )
}
