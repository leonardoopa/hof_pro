import { Ban, Check, CheckCheck, CircleAlert, Clock, MessageCircle, X } from 'lucide-react'
import LineFace from '../components/LineFace'
import { faceMapPoints } from '../planning/faceMap'
import { waLink } from '../returns/message'
import { confirmMessage } from '../today/confirm'
import { hhmm } from '../today/dates'
import { stateOf } from './grid'

export const STATE_ICONS = { ok: Check, now: Clock, todo: CircleAlert, done: CheckCheck, off: X, canceled: Ban }

export const nameOf = (a) => a.patient_name || a.lead_name

/** Link do WhatsApp com o pedido de confirmação. Vazio se já respondeu, se não há telefone ou se os dados estão ocultos. */
export const askLink = (a, now) =>
  stateOf(a, now).tone === 'wait' ? waLink(a.phone, confirmMessage({ name: nameOf(a), starts_at: a.starts_at }, now)) : ''

/** Um agendamento na grade ou na lista. O que aparece dele depende do espaço: a semana mostra hora e nome; o dia, tudo.
    children: o que se resolve ali mesmo, sem abrir a janela. */
export default function AppointmentBlock({ appointment: a, now, style, onOpen, children }) {
  const state = stateOf(a, now)
  const Icon = STATE_ICONS[state.tone]
  const name = nameOf(a)
  const ask = askLink(a, now)
  const kind = [a.kind, !a.patient_id && (a.kind ? 'paciente novo' : 'Paciente novo')].filter(Boolean).join(', ')
  return (
    <div className={`agenda-appt ${state.tone}`} style={style}>
      <button type="button" className="agenda-open" title={`${name}, ${state.text.toLowerCase()}`} onClick={() => onOpen(a)}>
        <LineFace size="mini" points={faceMapPoints(a.map)} />
        <span className="agenda-time">
          {hhmm(a.starts_at)}
          <span> às {hhmm(a.ends_at)}</span>
        </span>{' '}
        <strong>{name}</strong> <span className="agenda-kind">{kind}</span>{' '}
        <span className="agenda-state">
          {Icon && <Icon size={14} strokeWidth={2.2} aria-hidden="true" />}
          <span>{state.text}</span>
        </span>
      </button>
      {ask && (
        <a className="btn small agenda-ask" href={ask} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp: pedir confirmação a ${name}`}>
          <MessageCircle size={17} aria-hidden="true" /> <span>Pedir confirmação</span>
        </a>
      )}
      {children}
    </div>
  )
}
