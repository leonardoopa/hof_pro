import { useState } from 'react'
import { useMedia } from '../components/useMedia'
import { hhmm } from '../today/dates'
import AppointmentBlock from './AppointmentBlock'
import { dayTitle, firstFree, nowOffset, place, slotAt } from './grid'

/** Um dia na grade de horas. O fundo inteiro é o botão de agendar: vale a meia hora tocada ou, pelo teclado, a primeira livre.
    No toque não há ponteiro para mostrar onde vai cair: o primeiro toque marca a meia hora, o segundo nela abre. */
export default function DayColumn({ day, hours, items, lanes, now, today, onNew, onOpen }) {
  const halves = (hours.to - hours.from) * 2
  const touch = useMedia('(hover: none)')
  const [half, setHalf] = useState(null) // meia hora marcada (sob o ponteiro ou tocada), contada do começo da grade
  const halfAt = (e) => Math.min(halves - 1, Math.max(0, Math.floor((e.nativeEvent.offsetY / e.currentTarget.offsetHeight) * halves)))
  const timeOf = (index) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours.from, index * 30)
  const mark = today ? nowOffset(now, hours) : null
  const title = dayTitle(day, now)

  const onClick = (e) => {
    if (!e.detail) return onNew(firstFree(day, items, now)) // teclado
    const next = halfAt(e)
    if (touch) e.currentTarget.focus({ preventScroll: true }) // o Safari não foca o botão tocado, e a marca só some quando ele perde o foco
    if (touch && next !== half) return setHalf(next)
    setHalf(null)
    onNew(slotAt(timeOf(next), items))
  }
  const mouse = touch ? { onBlur: () => setHalf(null) } : { onPointerMove: (e) => setHalf(halfAt(e)), onPointerLeave: () => setHalf(null) }

  return (
    <section className={`agenda-day ${today ? 'is-today' : ''}`.trim()} aria-label={title}>
      <button type="button" className="agenda-free" aria-label={`Agendar ${title}`} onClick={onClick} {...mouse}>
        {half !== null && (
          <span className={touch ? 'tapped' : ''} style={{ '--top': half / 2 }}>
            {touch && 'Agendar '}
            {hhmm(timeOf(half))}
          </span>
        )}
      </button>
      {items.map((a) => {
        const { top, span } = place(a, hours.from)
        const { lane, lanes: of } = lanes.get(a.id)
        return <AppointmentBlock key={a.id} appointment={a} now={now} onOpen={onOpen} style={{ '--top': top, '--span': span, '--lane': lane, '--lanes': of }} />
      })}
      {mark !== null && <div className="agenda-now" style={{ '--top': mark }} />}
    </section>
  )
}
