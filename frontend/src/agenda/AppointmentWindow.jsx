import { CalendarClock, CalendarX, ChevronRight, MessageCircle, Phone } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Modal from '../components/Modal'
import { telLink, waLink } from '../returns/message'
import { hhmm } from '../today/dates'
import { askLink, nameOf, STATE_ICONS } from './AppointmentBlock'
import { dayTitle, stateOf } from './grid'

const LABEL = { agendado: 'Reabrir', confirmado: 'Já confirmou', realizado: 'Compareceu', faltou: 'Faltou' }
// O que cada situação pede; e, depois de registrada, o que ainda dá para corrigir.
const NEXT = { wait: ['confirmado'], now: ['realizado', 'faltou'], todo: ['realizado', 'faltou'], canceled: ['agendado'] }
const FIX = { done: ['faltou', 'agendado'], off: ['realizado', 'agendado'] }

/** Um agendamento tocado: quem é, quando e o que fazer agora. Os campos só abrem em "Mudar horário ou dados".
    `onStatus(agendamento, situação)` grava e fecha; se falhar, o motivo aparece aqui. */
export default function AppointmentWindow({ appointment: a, now, onClose, onEdit, onStatus }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const state = stateOf(a, now)
  const Icon = STATE_ICONS[state.tone]
  const ask = askLink(a, now)
  const chat = !ask && waLink(a.phone)
  const call = telLink(a.phone)

  const run = async (work) => {
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }
  const convert = () => run(async () => navigate(`/pacientes/${(await api.appointments.convert(a.id)).patient_id}/anamnese`))
  const status = (next) => (
    <button key={next} type="button" className="btn" disabled={busy} onClick={() => run(() => onStatus(a, next))}>
      {LABEL[next]}
    </button>
  )

  return (
    <Modal title={nameOf(a)} className="agenda-window seen" closable onClose={onClose}>
      <p className="agenda-when">
        <span>{`${dayTitle(new Date(a.starts_at), now)}, das ${hhmm(a.starts_at)} às ${hhmm(a.ends_at)}`}</span>
      </p>
      <p className="agenda-what">
        <span className={`agenda-appt ${state.tone}`}>
          {Icon && <Icon size={16} strokeWidth={2.2} aria-hidden="true" />} {state.text}
        </span>
        {a.kind}
      </p>
      {a.notes && <p className="agenda-notes">{a.notes}</p>}
      <ErrorList error={error} />

      <div className="agenda-do">
        {a.patient_id ? (
          <Link className="btn primary" to={`/pacientes/${a.patient_id}`}>
            Abrir ficha
          </Link>
        ) : (
          <button type="button" className="btn primary" disabled={busy} onClick={convert}>
            Cadastrar como paciente
          </button>
        )}
        {ask && (
          <a className="btn" href={ask} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={17} aria-hidden="true" /> Pedir confirmação
          </a>
        )}
        {NEXT[state.tone]?.map(status)}
      </div>

      <ul className="choice-rows">
        <li>
          <button type="button" onClick={() => onEdit(a)}>
            <CalendarClock size={19} strokeWidth={1.75} aria-hidden="true" /> Mudar horário ou dados <ChevronRight size={18} aria-hidden="true" />
          </button>
        </li>
        {chat && (
          <li>
            <a href={chat} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={19} strokeWidth={1.75} aria-hidden="true" /> Conversar no WhatsApp
            </a>
          </li>
        )}
        {call && (
          <li>
            <a href={call}>
              <Phone size={19} strokeWidth={1.75} aria-hidden="true" /> Ligar para {a.phone}
            </a>
          </li>
        )}
        {(a.status === 'agendado' || a.status === 'confirmado') && (
          <li>
            <button type="button" className="danger" disabled={busy} onClick={() => run(() => onStatus(a, 'cancelado'))}>
              <CalendarX size={19} strokeWidth={1.75} aria-hidden="true" /> Cancelar horário
            </button>
          </li>
        )}
      </ul>
      {FIX[state.tone] && (
        <div className="agenda-fix">
          <span>Registrou errado?</span>
          {FIX[state.tone].map(status)}
        </div>
      )}
    </Modal>
  )
}
