import {
  CalendarDays, Camera, CircleDot, ClipboardCheck, ClipboardList, FileSignature, History, Receipt, ShieldAlert, Syringe, Wallet,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import { monthTitle } from '../components/months'
import Skeleton from '../components/Skeleton'
import { ddmm, fromDay } from '../today/dates'
import { askedKind, groupByDay, groupByMonth, historySentence, itemPath, kindFilters, timeOf } from './timeline'

const FIRST_PAGE = 100
const MAX_LIMIT = 300 // teto da rota

const ICONS = {
  plano: ClipboardList,
  aplicacao: Syringe,
  termo: FileSignature,
  intercorrencia: ShieldAlert,
  agendamento: CalendarDays,
  foto: Camera,
  anamnese: ClipboardCheck,
  orcamento: Receipt,
  pagamento: Wallet,
}

/** Um registro. A linha inteira abre a etapa de onde ele veio. */
function Row({ item, patientId }) {
  const Icon = ICONS[item.kind] ?? CircleDot
  const path = itemPath(item, patientId)
  const Line = path ? Link : 'div'
  return (
    <li>
      <Line className={`tl-row ${item.kind}`} to={path ?? undefined}>
        <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
        <span className="tl-text">
          <strong>{item.title}</strong>
          {item.detail && <span>{item.detail}</span>}
        </span>
        <time className={item.upcoming ? 'figure' : 'num'} dateTime={item.at}>
          {timeOf(item.at)}
        </time>
      </Line>
    </li>
  )
}

/** O dia à esquerda, uma vez, e à direita o que houve nele. dated: fora do título de um mês, o número leva o mês junto. */
function Days({ days, patientId, dated = false }) {
  return (
    <ol className="tl-days">
      {days.map(({ key, items }) => {
        const day = fromDay(key)
        return (
          <li key={key} className="tl-day">
            <h3 aria-label={day.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}>
              <span className="figure">{dated ? ddmm(day) : day.getDate()}</span>
              <span>{day.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span>
            </h3>
            <ul>
              {items.map((item, i) => (
                <Row key={`${item.ref.type}-${item.ref.id}-${i}`} item={item} patientId={patientId} />
              ))}
            </ul>
          </li>
        )
      })}
    </ol>
  )
}

/** Tipos numa linha só. No celular a linha rola, e o escolhido (que pode vir do endereço) é trazido para a vista. */
function KindFilter({ filters, value, onChange }) {
  const box = useRef(null)
  useEffect(() => {
    const on = box.current.querySelector('[aria-pressed="true"]')
    box.current.scrollLeft = on.offsetLeft - (box.current.clientWidth - on.offsetWidth) / 2
  }, [value])
  return (
    <div ref={box} className="filters scroll tl-filters" role="group" aria-label="Mostrar">
      {[['', 'Tudo'], ...filters].map(([key, name]) => (
        <button key={key} type="button" className="filter" aria-pressed={value === key} onClick={() => onChange(key)}>
          {name}
        </button>
      ))}
    </div>
  )
}

export default function TimelineStep() {
  const { patient } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const hidden = Boolean(patient.anonymized_at)
  const [limit, setLimit] = useState(FIRST_PAGE)
  const [attempt, setAttempt] = useState(0)
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)

  // Ocultar ou mostrar os dados muda o que a rota devolve: sem isto o nome antigo ficaria na tela até a resposta chegar.
  useEffect(() => {
    setItems(null)
  }, [patient.id, hidden])

  useEffect(() => {
    let stale = false
    setError(null)
    api.timeline.get(patient.id, limit)
      .then((out) => !stale && setItems(out.items))
      .catch((err) => !stale && setError(err))
    return () => {
      stale = true
    }
  }, [patient.id, hidden, limit, attempt])

  const all = items ?? []
  const filters = kindFilters(all)
  const kind = askedKind(params.get('tipo'), all)
  const shown = kind ? all.filter((item) => item.kind === kind) : all
  const next = shown.filter((item) => item.upcoming).reverse() // do mais próximo ao mais distante
  const past = shown.filter((item) => !item.upcoming)
  const cut = all.length >= limit

  return (
    <div className="timeline">
      {hidden && <p className="alert info">Dados ocultos: nomes, textos livres e fotos ficam de fora deste histórico.</p>}

      <ErrorList error={error} />
      {error && (
        <button type="button" className="btn small" onClick={() => setAttempt((n) => n + 1)}>
          Tentar de novo
        </button>
      )}
      {!items && !error && <Skeleton rows={5} label="Carregando o histórico…" />}

      {items && !items.length && (
        <div className="empty-state">
          <History size={24} aria-hidden="true" />
          <h2>Nada registrado ainda</h2>
          <p>Anamnese, planos, aplicações, termos, fotos, agendamentos e intercorrências deste paciente aparecem aqui, do mais recente ao mais antigo.</p>
          <Link className="btn" to={`/pacientes/${patient.id}/anamnese`}>
            Começar pela anamnese
          </Link>
        </div>
      )}

      {all.length > 0 && <p className="tl-says">{historySentence(past, cut)} Toque numa linha para abrir a etapa.</p>}
      {filters.length > 0 && <KindFilter filters={filters} value={kind} onChange={(key) => setParams(key ? { tipo: key } : {}, { replace: true })} />}

      {next.length > 0 && (
        <section className="tl-next" aria-labelledby="tl-next">
          <h2 id="tl-next">Ainda vai acontecer</h2>
          <Days days={groupByDay(next)} patientId={patient.id} dated />
        </section>
      )}
      {groupByMonth(past).map(({ key, days }) => (
        <section key={key} aria-labelledby={`tl-${key}`}>
          <h2 id={`tl-${key}`}>{monthTitle(key)}</h2>
          <Days days={days} patientId={patient.id} />
        </section>
      ))}

      {cut && limit < MAX_LIMIT && (
        <button type="button" className="btn tl-more" onClick={() => setLimit(MAX_LIMIT)}>
          Mostrar registros mais antigos
        </button>
      )}
      {cut && limit >= MAX_LIMIT && <p className="tl-more muted">A lista para nos {MAX_LIMIT} registros mais recentes.</p>}
    </div>
  )
}
