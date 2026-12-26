import { Check, Plus, X } from 'lucide-react'
import Skeleton from '../components/Skeleton'
import { hhmm } from '../today/dates'
import AppointmentBlock, { nameOf } from './AppointmentBlock'
import { dayRows, dayTitle, slotAt, stateOf } from './grid'

/** O dia em lista, para a tela estreita: quem vem, a marca do agora e o tempo livre, que se toca para agendar. `items` nulo
    enquanto o dia não chega. */
export default function DayList({ day, items, now, busy, onNew, onOpen, onStatus, ...touch }) {
  const rows = items ? dayRows(day, items, now) : []
  const status = (a, next, text, Icon) => (
    <button type="button" className="btn small" disabled={busy} aria-label={`${nameOf(a)} ${text.toLowerCase()}`} onClick={() => onStatus(a, next)}>
      <Icon size={16} strokeWidth={2.2} aria-hidden="true" /> {text}
    </button>
  )
  return (
    <ol className="agenda-rows" aria-label={`Dia: ${dayTitle(day, now)}`} aria-busy={!items} {...touch}>
      {!items && (
        <li>
          <Skeleton rows={4} />
        </li>
      )}
      {items && rows.every((row) => row.kind === 'now') && <li className="agenda-none">Nenhum atendimento neste dia.</li>}
      {rows.map((row) => {
        if (row.kind === 'now') {
          return (
            <li key="now" className="queue-now">
              <span className="sr-only">Agora são </span>
              {hhmm(now)}
            </li>
          )
        }
        if (row.kind === 'free') {
          return (
            <li key={+row.from}>
              <button type="button" className="agenda-gap" onClick={() => onNew(slotAt(row.from, items))}>
                Livre das {hhmm(row.from)} às {hhmm(row.to)} <Plus size={18} aria-hidden="true" />
              </button>
            </li>
          )
        }
        const a = row.item
        return (
          <li key={a.id}>
            <AppointmentBlock appointment={a} now={now} onOpen={onOpen}>
              {stateOf(a, now).tone === 'todo' && (
                <div className="agenda-quick">
                  {status(a, 'realizado', 'Compareceu', Check)}
                  {status(a, 'faltou', 'Faltou', X)}
                </div>
              )}
            </AppointmentBlock>
          </li>
        )
      })}
    </ol>
  )
}
