import { CalendarDays, CalendarSearch, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Skeleton from '../components/Skeleton'
import { useToast } from '../components/Toast'
import { NARROW, useMedia } from '../components/useMedia'
import { useNow } from '../components/useNow'
import { useRefresh } from '../components/useRefresh'
import { fromDay, hhmm, isSameDay } from '../today/dates'
import AppointmentBlock, { nameOf, STATE_ICONS } from './AppointmentBlock'
import AppointmentForm from './AppointmentForm'
import AppointmentWindow from './AppointmentWindow'
import DayColumn from './DayColumn'
import DayList from './DayList'
import { addDays, agendaSentence, dayTitle, firstFree, hoursOf, lanesOf, nowOffset, weekOf, weekTitle } from './grid'
import { iso, nextSlot, STATUS } from './schedule'
import { useSwipe } from './useSwipe'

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

/** Agendamentos da semana. `items` é nulo enquanto os desta semana não chegam. `load` relê sempre a semana que está na
    tela, mesmo chamada por algo que começou em outra (um "Desfazer" depois de trocar de semana). */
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
  const latest = useRef(load)
  useEffect(() => {
    latest.current = load
    load()
  }, [load])
  const reload = useCallback(() => latest.current(), [])
  return { items: week.from === from ? week.items : null, error, setError, load: reload }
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

/** Ir direto a uma data. O campo do navegador fica por cima do que está escrito, transparente: já vem com teclado e calendário. */
function DateJump({ day, className, onPick, children }) {
  const input = useRef(null)
  const value = iso(day)
  useEffect(() => {
    if (document.activeElement !== input.current) input.current.value = value
  }, [value])
  return (
    <span className={`agenda-jump ${className}`}>
      {children}
      <input ref={input} type="date" aria-label="Ir para a data" defaultValue={value} min="2000-01-01" max="2099-12-31" onChange={(e) => e.target.validity.valid && e.target.value && onPick(e.target.value)} />
    </span>
  )
}

export default function AgendaPage() {
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const narrow = useMedia(NARROW) // sem lugar para sete colunas: listas no lugar da grade
  const [seen, setSeen] = useState(null) // agendamento aberto na janela
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [withCanceled, setWithCanceled] = useState(false)
  const [toast, toastNode] = useToast()

  const asked = params.get('ver')
  const view = asked === 'dia' || asked === 'semana' ? asked : narrow ? 'dia' : 'semana'
  const day = askedDay(params.get('dia'), now)
  const week = weekOf(day)
  const days = view === 'dia' ? [addDays(day, 0)] : week
  const { items, error, setError, load } = useWeek(iso(week[0]), iso(week[6]))

  const go = (next) => ({ ver: view, dia: iso(day), ...next })
  const link = (next) => `?${new URLSearchParams(go(next))}`
  const show = (next) => setParams(go(next), { replace: true })
  const byWeek = narrow || view === 'semana' // no celular os dias já estão na faixa: as setas trocam a semana
  const step = byWeek ? 7 : 1
  const swipeDays = useSwipe((way) => show({ dia: iso(addDays(day, way * (view === 'dia' ? 1 : 7))) }))
  const swipeWeeks = useSwipe((way) => show({ dia: iso(addDays(day, way * 7)) }))

  const active = (items ?? []).filter((a) => a.status !== 'cancelado')
  const inPeriod = (items ?? []).filter((a) => days.some((d) => isSameDay(a.starts_at, d)))
  const canceled = inPeriod.filter((a) => a.status === 'cancelado').length
  const shown = withCanceled ? inPeriod : inPeriod.filter((a) => a.status !== 'cancelado')
  const on = (list, d) => list.filter((a) => isSameDay(a.starts_at, d))
  const hours = hoursOf(shown)
  const lanes = lanesOf(shown)
  const mark = days.some((d) => isSameDay(d, now)) ? nowOffset(now, hours) : null

  const body = useRef(null)
  const ready = items !== null
  const from = iso(days[0])
  // No celular, outro dia começa do alto: quem passa o dedo no fim de um dia cheio cairia no meio do seguinte.
  const shownFrom = useRef(from)
  useEffect(() => {
    if (narrow && shownFrom.current !== from) window.scrollTo(0, 0)
    shownFrom.current = from
  }, [narrow, from])
  // Abre com o agora à vista: no fim do dia a marca fica abaixo da dobra. Rola só o que falta para ela aparecer.
  useEffect(() => {
    const line = ready && body.current?.querySelector('.agenda-now, .queue-now')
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
    if (at && !days.some((d) => isSameDay(at, d))) show({ dia: iso(at) })
    load()
    toast(text, undo && { label: 'Desfazer', run: () => undo().then(load, setError) })
  }
  const setStatus = async (a, status) => {
    await api.appointments.setStatus(a.id, status)
    saved({ text: `${nameOf(a)}: ${STATUS[status].toLowerCase()}`, undo: () => api.appointments.setStatus(a.id, a.status) })
  }
  const register = async (a, status) => {
    setBusy(true)
    await setStatus(a, status).catch(setError)
    setBusy(false)
  }

  const dayLink = (d, current) => <DayLink key={iso(d)} day={d} now={now} to={link({ ver: 'dia', dia: iso(d) })} current={current} count={on(active, d).length} />
  const band = (touch) => (
    <nav className="agenda-band" aria-label="Dias da semana" {...touch}>
      {week.map((d) => dayLink(d, view === 'dia' && isSameDay(d, day)))}
    </nav>
  )
  const arrow = (way, label, Icon) => (
    <Link className="icon-btn" replace to={link({ dia: iso(addDays(day, way * step)) })} aria-label={label}>
      <Icon size={19} aria-hidden="true" />
    </Link>
  )
  const back = arrow(-1, byWeek ? 'Semana anterior' : 'Dia anterior', ChevronLeft)
  const ahead = arrow(1, byWeek ? 'Próxima semana' : 'Próximo dia', ChevronRight)
  const today = (
    <Link className="btn small" replace to={link({ dia: iso(now) })}>
      Hoje
    </Link>
  )
  const views = (
    <div className="yesno" role="group" aria-label="Visão">
      {[['dia', 'Dia'], ['semana', 'Semana']].map(([value, label]) => (
        <button key={value} type="button" aria-pressed={view === value} onClick={() => show({ ver: value })}>
          {label}
        </button>
      ))}
    </div>
  )
  const add = (
    <button type="button" className="btn primary thumb agenda-new" onClick={openNew}>
      <Plus size={17} aria-hidden="true" /> Agendar
    </button>
  )
  const says = <p role="status">{ready ? agendaSentence(inPeriod, now) : !error && 'Carregando…'}</p>
  const canceledFilter = (canceled > 0 || withCanceled) && (
    <button type="button" className="filter agenda-canceled" aria-pressed={withCanceled} onClick={() => setWithCanceled(!withCanceled)}>
      Mostrar {canceled} {canceled === 1 ? 'cancelado' : 'cancelados'}
    </button>
  )
  const jump = (value) => show({ dia: value })

  return (
    <div className={`agenda ${view}`} ref={body}>
      {narrow ? (
        <header className="agenda-top narrow">
          <h1>Agenda</h1>
          {views}
          <div className="agenda-nav">
            {back}
            <DateJump day={day} className="btn" onPick={jump}>
              <CalendarDays size={17} strokeWidth={1.75} aria-hidden="true" />
              <h2>{weekTitle(week, now)}</h2>
            </DateJump>
            {ahead}
            {today}
          </div>
          {add}
        </header>
      ) : (
        <header className="agenda-top">
          <h1>Agenda</h1>
          {add}
          <div className="agenda-nav">
            {back}
            {today}
            {ahead}
          </div>
          <div className="agenda-period">
            <h2>{view === 'dia' ? dayTitle(day, now) : weekTitle(week, now)}</h2>
            {says}
          </div>
          <div className="agenda-tools">
            {canceledFilter}
            <DateJump day={day} className="icon-btn" onPick={jump}>
              <CalendarSearch size={18} strokeWidth={1.75} aria-hidden="true" />
            </DateJump>
            {views}
          </div>
        </header>
      )}
      <ErrorList error={error} />

      {(!narrow || view === 'dia') && band(narrow && swipeWeeks)}
      {narrow && (
        <div className="agenda-says">
          {says}
          {canceledFilter}
        </div>
      )}

      {narrow && view === 'dia' && (
        <DayList key={iso(day)} day={days[0]} items={ready ? shown : null} now={now} busy={busy} onNew={setForm} onOpen={setSeen} onStatus={register} {...swipeDays} />
      )}
      {narrow && view === 'semana' && (
        <ul className="agenda-list" aria-label="Semana" {...swipeDays}>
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
      )}
      {!narrow && (
        <div className="agenda-grid" style={{ '--days': days.length, '--hours': hours.to - hours.from }} aria-busy={!ready}>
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

      {!narrow && view === 'semana' && (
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
