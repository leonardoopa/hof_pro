import { CalendarSearch, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Skeleton from '../components/Skeleton'
import { useToast } from '../components/Toast'
import { useMedia } from '../components/useMedia'
import { useNow } from '../components/useNow'
import { useRefresh } from '../components/useRefresh'
import { fromDay, hhmm, isSameDay } from '../today/dates'
import AppointmentBlock, { nameOf, STATE_ICONS } from './AppointmentBlock'
import AppointmentForm from './AppointmentForm'
import AppointmentWindow from './AppointmentWindow'
import DayColumn from './DayColumn'
import { addDays, agendaSentence, dayTitle, firstFree, hoursOf, lanesOf, nowOffset, weekOf, weekTitle } from './grid'
import { iso, nextSlot, STATUS } from './schedule'

const KEY = [
  ['wait', 'A confirmar'],
  ['ok', 'Confirmado'],
  ['todo', 'Falta registrar'],
  ['done', 'Realizado'],
  ['off', 'Faltou'],
]

/** Dia do endereço (?dia=2026-12-24). Sem ele, ou com um valor que não é dia, vale hoje. */
function askedDay(value, now) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? fromDay(value) : null
  return day && !Number.isNaN(+day) ? day : now
}

/** Agendamentos da semana. `items` é nulo enquanto os desta semana não chegam. */
function useWeek(from, to) {
  const [week, setWeek] = useState({})
  const [error, setError] = useState(null)
  const wanted = useRef()
  const load = useRefresh(
    useCallback(() => {
      wanted.current = from // passando rápido pelas semanas, a resposta antiga não vale mais
      const current = (fn) => (value) => {
        if (wanted.current === from) fn(value)
      }
      return api.appointments.list(from, to).then(
        current((items) => {
          setWeek({ from, items })
          setError(null)
        }),
        current(setError),
      )
    }, [from, to]),
  )
  useEffect(() => {
    load()
  }, [load])
  return { items: week.from === from ? week.items : null, error, setError, load }
}

function DayLink({ day, now, to, current, count }) {
  const today = isSameDay(day, now)
  const label = `${dayTitle(day, now)}${today ? ', hoje' : ''}${count ? `, ${count} ${count === 1 ? 'atendimento' : 'atendimentos'}` : ''}`
  return (
    <Link to={to} replace className={`agenda-date ${today ? 'is-today' : ''}`.trim()} aria-label={label} aria-current={current ? 'date' : undefined}>
      <span>{day.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span>
      <span className="figure">{day.getDate()}</span>
      <span className="agenda-dots">{Array.from({ length: Math.min(count, 4) }, (_, i) => <i key={i} />)}</span>
    </Link>
  )
}

/** Ir direto a uma data. O campo do navegador fica por cima do ícone, transparente: já vem com teclado e calendário. */
function DateJump({ day, onPick }) {
  const input = useRef(null)
  const value = iso(day)
  useEffect(() => {
    if (document.activeElement !== input.current) input.current.value = value
  }, [value])
  return (
    <span className="icon-btn agenda-jump">
      <CalendarSearch size={18} strokeWidth={1.75} aria-hidden="true" />
      <input ref={input} type="date" aria-label="Ir para a data" defaultValue={value} min="2000-01-01" max="2099-12-31" onChange={(e) => e.target.validity.valid && e.target.value && onPick(e.target.value)} />
    </span>
  )
}

export default function AgendaPage() {
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const wide = useMedia('(min-width: 720px)') // lugar para sete colunas
  const [seen, setSeen] = useState(null) // agendamento aberto na janela
  const [form, setForm] = useState(null)
  const [withCanceled, setWithCanceled] = useState(false)
  const [toast, toastNode] = useToast()

  const asked = params.get('ver')
  const view = asked === 'dia' || asked === 'semana' ? asked : wide ? 'semana' : 'dia'
  const day = askedDay(params.get('dia'), now)
  const week = weekOf(day)
  const days = view === 'dia' ? [addDays(day, 0)] : week
  const { items, error, setError, load } = useWeek(iso(week[0]), iso(week[6]))

  const go = (next) => ({ ver: view, dia: iso(day), ...next })
  const link = (next) => `?${new URLSearchParams(go(next))}`
  const step = view === 'dia' ? 1 : 7

  const active = (items ?? []).filter((a) => a.status !== 'cancelado')
  const inPeriod = (items ?? []).filter((a) => days.some((d) => isSameDay(a.starts_at, d)))
  const canceled = inPeriod.filter((a) => a.status === 'cancelado').length
  const shown = withCanceled ? inPeriod : inPeriod.filter((a) => a.status !== 'cancelado')
  const on = (list, d) => list.filter((a) => isSameDay(a.starts_at, d))
  const hours = hoursOf(shown)
  const lanes = lanesOf(shown)
  const mark = days.some((d) => isSameDay(d, now)) ? nowOffset(now, hours) : null
  const asList = view === 'semana' && !wide

  // Abre com o agora à vista: no fim do dia a linha fica abaixo da dobra. Rola só o que falta para ela aparecer.
  const grid = useRef(null)
  const ready = items !== null
  const from = iso(days[0])
  useEffect(() => {
    const line = ready && grid.current?.querySelector('.agenda-now')
    const below = line ? line.getBoundingClientRect().top - window.innerHeight * 0.72 : 0
    if (below > 0) window.scrollBy(0, below)
  }, [ready, view, from])

  const openNew = () => {
    const target = view === 'dia' ? days[0] : (days.find((d) => isSameDay(d, now)) ?? days[0])
    const past = target < addDays(now, 0) || (isSameDay(target, now) && now.getHours() >= 20)
    setForm(past ? nextSlot(now) : firstFree(target, active, now))
  }
  /** Fecha as janelas e relê. Se o agendamento foi para outro dia, a agenda vai até ele. */
  const saved = ({ text, at, undo }) => {
    setForm(null)
    setSeen(null)
    if (at && !days.some((d) => isSameDay(at, d))) setParams(go({ dia: iso(at) }), { replace: true })
    load()
    toast(text, undo && { label: 'Desfazer', run: () => undo().then(load, setError) })
  }
  const setStatus = async (a, status) => {
    await api.appointments.setStatus(a.id, status)
    saved({ text: `${nameOf(a)}: ${STATUS[status].toLowerCase()}`, undo: () => api.appointments.setStatus(a.id, a.status) })
  }

  const dayLink = (d, current) => <DayLink key={iso(d)} day={d} now={now} to={link({ ver: 'dia', dia: iso(d) })} current={current} count={on(active, d).length} />
  return (
    <div className={`agenda ${view}`}>
      <header className="agenda-top">
        <h1>Agenda</h1>
        <button type="button" className="btn primary agenda-new" onClick={openNew}>
          <Plus size={17} aria-hidden="true" /> <span>Agendar</span>
        </button>
        <div className="agenda-nav">
          <Link className="icon-btn" replace to={link({ dia: iso(addDays(day, -step)) })} aria-label={view === 'dia' ? 'Dia anterior' : 'Semana anterior'}>
            <ChevronLeft size={19} aria-hidden="true" />
          </Link>
          <Link className="btn small" replace to={link({ dia: iso(now) })}>
            Hoje
          </Link>
          <Link className="icon-btn" replace to={link({ dia: iso(addDays(day, step)) })} aria-label={view === 'dia' ? 'Próximo dia' : 'Próxima semana'}>
            <ChevronRight size={19} aria-hidden="true" />
          </Link>
        </div>
        <div className="agenda-period">
          <h2>{view === 'dia' ? dayTitle(day, now) : weekTitle(week, now)}</h2>
          <p role="status">{ready ? agendaSentence(inPeriod, now) : !error && 'Carregando…'}</p>
        </div>
        <div className="agenda-tools">
          {(canceled > 0 || withCanceled) && (
            <button type="button" className="filter agenda-canceled" aria-pressed={withCanceled} onClick={() => setWithCanceled(!withCanceled)}>
              Mostrar {canceled} {canceled === 1 ? 'cancelado' : 'cancelados'}
            </button>
          )}
          <DateJump day={day} onPick={(value) => setParams(go({ dia: value }), { replace: true })} />
          <div className="yesno" role="group" aria-label="Visão">
            {[['dia', 'Dia'], ['semana', 'Semana']].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={view === value} onClick={() => setParams(go({ ver: value }), { replace: true })}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>
      <ErrorList error={error} />

      {!asList && (
        <nav className="agenda-band" aria-label="Dias da semana">
          {week.map((d) => dayLink(d, view === 'dia' && isSameDay(d, day)))}
        </nav>
      )}

      {asList ? (
        <ul className="agenda-list" aria-label="Semana">
          {week.map((d) => {
            const list = on(shown, d)
            return (
              <li key={iso(d)}>
                {dayLink(d, false)}
                <div>
                  {!ready && <Skeleton rows={1} />}
                  {ready && !list.length && <p>Livre</p>}
                  {list.map((a) => (
                    <AppointmentBlock key={a.id} appointment={a} now={now} onOpen={setSeen} />
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="agenda-grid" ref={grid} style={{ '--days': days.length, '--hours': hours.to - hours.from }} aria-busy={!ready}>
          <div className="agenda-hours" aria-hidden="true">
            {Array.from({ length: hours.to - hours.from }, (_, i) => (
              // a hora cheia dá lugar à do agora quando as duas se encostam
              <span key={i} style={{ '--top': i }} hidden={mark !== null && Math.abs(mark - i) < 0.3}>
                {String(hours.from + i).padStart(2, '0')}:00
              </span>
            ))}
            {mark !== null && (
              <span className="now" style={{ '--top': mark }}>
                {hhmm(now)}
              </span>
            )}
          </div>
          {days.map((d) => (
            <DayColumn key={iso(d)} day={d} hours={hours} items={on(shown, d)} lanes={lanes} now={now} today={isSameDay(d, now)} onNew={setForm} onOpen={setSeen} />
          ))}
        </div>
      )}

      {view === 'semana' && !asList && (
        <ul className="agenda-key" aria-label="Situações">
          {KEY.map(([tone, label]) => {
            const Icon = STATE_ICONS[tone]
            return (
              <li key={tone}>
                <i className={`agenda-appt ${tone}`}>{Icon && <Icon size={13} strokeWidth={2.2} aria-hidden="true" />}</i> {label}
              </li>
            )
          })}
        </ul>
      )}

      {seen && (
        <AppointmentWindow
          appointment={seen}
          now={now}
          onClose={() => setSeen(null)}
          onStatus={setStatus}
          onEdit={(a) => {
            setSeen(null)
            setForm(a)
          }}
        />
      )}
      {form && <AppointmentForm initial={form} now={now} onClose={() => setForm(null)} onSaved={saved} />}
      {toastNode}
    </div>
  )
}
