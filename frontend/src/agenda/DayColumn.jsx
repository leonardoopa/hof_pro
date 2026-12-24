import { useState } from 'react'
import { hhmm } from '../today/dates'
import AppointmentBlock from './AppointmentBlock'
import { dayTitle, firstFree, nowOffset, place, slotAt } from './grid'

/** Um dia na grade de horas. O fundo inteiro é o botão de agendar: vale a meia hora tocada ou, pelo teclado, a primeira livre. */
export default function DayColumn({ day, hours, items, lanes, now, today, onNew, onOpen }) {
  const halves = (hours.to - hours.from) * 2
  const [half, setHalf] = useState(null) // meia hora sob o ponteiro, contada do começo da grade
  const halfAt = (e) => Math.min(halves - 1, Math.max(0, Math.floor((e.nativeEvent.offsetY / e.currentTarget.offsetHeight) * halves)))
  const timeOf = (index) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours.from, index * 30)
  const mark = today ? nowOffset(now, hours) : null
  const title = dayTitle(day, now)
  return (
    <section className={`agenda-day ${today ? 'is-today' : ''}`.trim()} aria-label={title}>
      <button
        type="button"
        className="agenda-free"
        aria-label={`Agendar ${title}`}
        onPointerMove={(e) => setHalf(halfAt(e))}
        onPointerLeave={() => setHalf(null)}
        onClick={(e) => onNew(e.detail ? slotAt(timeOf(halfAt(e)), items) : firstFree(day, items, now))}
      >
        {half !== null && <span style={{ '--top': half / 2 }}>{hhmm(timeOf(half))}</span>}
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
