import { CalendarPlus, ChevronDown, Copy, MessageCircle, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppointmentForm from '../agenda/AppointmentForm'
import { nextSlot } from '../agenda/schedule'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Skeleton from '../components/Skeleton'
import { useToast } from '../components/Toast'
import { ddmmyyyy } from '../today/dates'
import { defaultsText, dueParts, returnsSentence } from './due'
import { HIDDEN_NAME, waLink } from './message'

const WITHIN_DAYS = 30
const KIND_LABEL = { toxina: 'Toxina', bioestimulador: 'Bioestimulador', preenchedor: 'Preenchedor', skinbooster: 'Skinbooster', outro: 'Outro produto' }
const FILTERS = [['todos', 'Todos'], ['vencido', 'Vencidos'], ['proximo', `Próximos ${WITHIN_DAYS} dias`]]

const kindLabel = (kind) => KIND_LABEL[kind] ?? kind

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

function ReturnRow({ item, onCopy, onBook }) {
  const link = waLink(item.phone, item.message)
  const hidden = item.patient_name === HIDDEN_NAME
  const [word, amount] = dueParts(item.days_overdue)
  return (
    <li className="ret-row">
      <strong className={`ret-name ${hidden ? 'hidden-data' : ''}`.trim()}>
        <Link to={`/pacientes/${item.patient_id}`}>{item.patient_name}</Link>
      </strong>
      <p className={`ret-due ${item.status}`}>
        <span>{word}</span> <span className="figure">{amount}</span>
      </p>
      <p className="ret-text">
        <span>{kindLabel(item.kind)}, última aplicação em {ddmmyyyy(item.last_applied_at)}</span> {item.phone && <span>{item.phone}</span>}
      </p>
      <div className="ret-actions">
        {link ? (
          <a className="btn small" href={link} target="_blank" rel="noopener noreferrer" aria-label={`Abrir WhatsApp com ${item.patient_name}`}>
            <MessageCircle size={16} aria-hidden="true" /> WhatsApp
          </a>
        ) : (
          <span>{item.phone ? 'Telefone incompleto' : 'Sem telefone'}</span>
        )}
        {!hidden && (
          <button type="button" className="btn small" onClick={() => onBook(item)} aria-label={`Agendar retorno de ${item.patient_name}`}>
            <CalendarPlus size={16} aria-hidden="true" /> Agendar
          </button>
        )}
        <button type="button" className="icon-btn plain" onClick={() => onCopy(item, link)} title="Copiar mensagem" aria-label={`Copiar mensagem para ${item.patient_name}`}>
          <Copy size={17} aria-hidden="true" />
        </button>
      </div>
    </li>
  )
}

/** De quanto em quanto tempo cada produto pede retorno, e o que esse prazo é e não é. */
function Intervals({ defaults }) {
  const [products, setProducts] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let stale = false
    api.inventory.products().then((r) => !stale && setProducts(r), () => !stale && setFailed(true))
    return () => {
      stale = true
    }
  }, [])

  const from = (p) =>
    p.return_interval_days != null ? ['do produto', `${p.return_interval_days} dias`]
    : defaults[p.kind] != null ? ['padrão do tipo', `${defaults[p.kind]} dias`]
    : ['sem prazo', 'Não lembra']

  return (
    <section className="ret-intervals">
      <h2>Intervalos por produto</h2>
      <p role="note">Os prazos são lembretes de atendimento, não recomendação clínica. Quem decide o retorno é você.</p>
      <details>
        <summary>
          Ver os intervalos <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <p>
          O produto com intervalo próprio usa o dele. Os outros usam o padrão do tipo: {defaultsText(defaults)}. O intervalo próprio
          ainda não pode ser mudado por aqui.
        </p>
        {failed && <p>Não foi possível carregar os produtos. Recarregue a página para tentar de novo.</p>}
        {products?.length === 0 && <p>Nenhum produto cadastrado no estoque.</p>}
        {products?.length > 0 && (
          <table className="table stack" aria-label="Intervalos por produto">
            <thead>
              <tr>
                <th scope="col">Produto</th>
                <th scope="col">Tipo</th>
                <th scope="col">De onde vem o prazo</th>
                <th scope="col" className="num">Retorno em</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const [origin, interval] = from(p)
                return (
                  <tr key={p.id}>
                    <th scope="row">{p.brand} {p.name}{!p.active && ', inativo'}</th>
                    <td>{kindLabel(p.kind)}</td>
                    <td>{origin}</td>
                    <td className="num main-value">{interval}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </details>
    </section>
  )
}

export default function ReturnsPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('todos')
  const [booking, setBooking] = useState(null) // { now, initial }: marcar o retorno de quem está na linha
  const [toast, toastNode] = useToast()

  const load = useCallback(() => {
    setLoading(true)
    return api.returns.list(WITHIN_DAYS)
      .then((r) => { setData(r); setError(null) })
      .catch((e) => setError(e))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  const copy = async (item, link) => {
    const failed = `Não foi possível copiar. ${link ? 'Use o botão WhatsApp.' : 'Tente de novo.'}`
    toast((await copyText(item.message)) ? 'Mensagem copiada' : failed)
  }

  const book = (item) => {
    const now = new Date()
    setBooking({ now, initial: { ...nextSlot(now, item.patient_id), patient_name: item.patient_name, phone: item.phone, kind: 'Retorno' } })
  }

  const items = data?.items ?? []
  const mixed = new Set(items.map((i) => i.status)).size > 1 // com um tipo só não há o que filtrar
  const shown = mixed && filter !== 'todos' ? items.filter((i) => i.status === filter) : items

  return (
    <div className="returns">
      <header className="page-head">
        <div>
          <h1>Retornos</h1>
          <p className="page-says" role="status">{data ? returnsSentence(items, WITHIN_DAYS) : !error && 'Carregando…'}</p>
        </div>
        <button type="button" className="btn ghost" onClick={load} disabled={loading}>
          <RefreshCw size={16} aria-hidden="true" /> <span>Atualizar</span>
        </button>
      </header>
      <ErrorList error={error} />
      {!data && !error && <Skeleton rows={4} />}

      {mixed && (
        <div className="filters scroll" role="group" aria-label="Filtrar retornos">
          {FILTERS.map(([key, label]) => (
            <button key={key} type="button" className="filter" aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label}
            </button>
          ))}
        </div>
      )}
      {shown.length > 0 && (
        <ul className="ret-list" aria-label="Pacientes para retorno">
          {shown.map((item) => <ReturnRow key={`${item.patient_id}-${item.kind}`} item={item} onCopy={copy} onBook={book} />)}
        </ul>
      )}
      {data && !items.length && (
        <div className="ret-none">
          <p>
            Quando você marca um plano como aplicado, o prazo do tratamento começa a contar, e o paciente aparece aqui {WITHIN_DAYS} dias
            antes de ele vencer. Quem já tem horário marcado não entra na lista.
          </p>
          <Link className="btn" to="/pacientes">Abrir pacientes</Link>
        </div>
      )}
      {data && <Intervals defaults={data.defaults} />}
      {booking && (
        <AppointmentForm
          {...booking}
          onClose={() => setBooking(null)}
          onSaved={({ text }) => {
            setBooking(null)
            load() // com horário marcado, o paciente sai da lista
            toast(text)
          }}
        />
      )}
      {toastNode}
    </div>
  )
}
