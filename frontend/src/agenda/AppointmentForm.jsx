import { MessageCircle } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Modal from '../components/Modal'
import { daysBetween } from '../today/dates'
import { askLink, nameOf, STATE_ICONS } from './AppointmentBlock'
import { stateOf } from './grid'
import { hhmm, iso, STATUS } from './schedule'

// O que se pode registrar a partir de cada situação. Comparecer e faltar só valem no dia ou depois dele.
const MOVES = {
  agendado: ['confirmado', 'realizado', 'faltou'],
  confirmado: ['realizado', 'faltou'],
  realizado: ['faltou', 'agendado'],
  faltou: ['realizado', 'agendado'],
  cancelado: ['agendado'],
}
const MOVE_LABEL = { agendado: 'Reabrir', confirmado: 'Já confirmou', realizado: 'Compareceu', faltou: 'Faltou' }

const at = (day, time) => new Date(`${day}T${time}:00`)

/** Situação do agendamento aberto e o que fazer com ele, antes dos campos. */
function Situation({ appointment: a, now, busy, onMove, onConvert }) {
  const state = stateOf(a, now)
  const Icon = STATE_ICONS[state.tone]
  const ask = askLink(a, now)
  const due = daysBetween(now, new Date(a.starts_at)) <= 0
  const moves = MOVES[a.status].filter((next) => due || (next !== 'realizado' && next !== 'faltou'))
  return (
    <div className="agenda-situation">
      <p className={`agenda-appt ${state.tone}`}>
        {Icon && <Icon size={16} strokeWidth={2.2} aria-hidden="true" />} {state.text}
      </p>
      <div>
        {ask && (
          <a className="btn small" href={ask} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={16} aria-hidden="true" /> Pedir confirmação
          </a>
        )}
        {moves.map((next) => (
          <button key={next} type="button" className="btn small" disabled={busy} onClick={() => onMove(next)}>
            {MOVE_LABEL[next]}
          </button>
        ))}
        {a.patient_id ? (
          <Link className="btn small" to={`/pacientes/${a.patient_id}/anamnese`}>
            Abrir ficha
          </Link>
        ) : (
          <button type="button" className="btn small" disabled={busy} onClick={onConvert}>
            Cadastrar como paciente
          </button>
        )}
      </div>
    </div>
  )
}

/** Criar ou mudar um agendamento. Com `initial.id` é edição; sem, um horário novo (`patient_id` já escolhido ou não).
    `onSaved` recebe { text, undo } quando mudou a situação, para a tela oferecer "Desfazer". */
export default function AppointmentForm({ initial, now, onClose, onSaved }) {
  const navigate = useNavigate()
  const patientField = useId()
  const editing = Boolean(initial.id)
  const start = new Date(initial.starts_at)
  const [mode, setMode] = useState(initial.patient_id || !editing ? 'patient' : 'lead')
  const [patientId, setPatientId] = useState(initial.patient_id ?? '')
  const [leadName, setLeadName] = useState(initial.lead_name ?? '')
  const [leadPhone, setLeadPhone] = useState(initial.lead_phone ?? '')
  const [day, setDay] = useState(iso(start))
  const [from, setFrom] = useState(hhmm(start))
  const [to, setTo] = useState(hhmm(new Date(initial.ends_at)))
  const [kind, setKind] = useState(initial.kind ?? '')
  const [notes, setNotes] = useState(initial.notes ?? '')
  const [patients, setPatients] = useState([])
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.patients.list().then(setPatients).catch(setError)
  }, [])

  // A lista só traz quem está ativo: o paciente arquivado deste agendamento continua como opção.
  const missing = initial.patient_id && initial.patient_name && !patients.some((p) => p.id === initial.patient_id)
  const options = missing ? [{ id: initial.patient_id, full_name: initial.patient_name }, ...patients] : patients

  const run = async (work) => {
    setBusy(true)
    try {
      onSaved(await work())
    } catch (e) {
      setError(e)
      setBusy(false)
    }
  }

  const submit = (e) => {
    e.preventDefault()
    const body = { starts_at: at(day, from).toISOString(), ends_at: at(day, to).toISOString(), kind }
    if (!initial.hidden) body.notes = notes // com os dados ocultos ela não veio: mandar vazio apagaria a que está guardada
    if (mode === 'patient') {
      if (!patientId) return setError({ messages: ['Escolha um paciente.'] })
      body.patient_id = Number(patientId)
    } else {
      body.patient_id = null
      body.lead_name = leadName
      body.lead_phone = leadPhone
    }
    run(async () => {
      await (editing ? api.appointments.update(initial.id, body) : api.appointments.create(body))
    })
  }

  const move = (status) =>
    run(async () => {
      await api.appointments.setStatus(initial.id, status)
      return { text: `${nameOf(initial)}: ${STATUS[status].toLowerCase()}`, undo: () => api.appointments.setStatus(initial.id, initial.status) }
    })

  const convert = async () => {
    setBusy(true)
    try {
      const { patient_id: id } = await api.appointments.convert(initial.id)
      navigate(`/pacientes/${id}/anamnese`)
    } catch (e) {
      setError(e)
      setBusy(false)
    }
  }

  return (
    <Modal title={editing ? 'Agendamento' : 'Novo agendamento'} onClose={onClose}>
      <form className="agenda-form" onSubmit={submit}>
        <ErrorList error={error} />
        {editing && <Situation appointment={initial} now={now} busy={busy} onMove={move} onConvert={convert} />}
        {!initial.patient_id && (
          <div className="yesno" role="group" aria-label="Para quem">
            <button type="button" aria-pressed={mode === 'patient'} onClick={() => setMode('patient')}>
              Paciente cadastrado
            </button>
            <button type="button" aria-pressed={mode === 'lead'} onClick={() => setMode('lead')}>
              Paciente novo
            </button>
          </div>
        )}
        {mode === 'patient' ? (
          <div className="field">
            <label htmlFor={patientField}>Paciente</label>
            <select id={patientField} className="input" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
              <option value="">Selecione…</option>
              {options.map((p) => (
                <option key={p.id} value={p.id}>{p.full_name}</option>
              ))}
            </select>
          </div>
        ) : (
          <div className="agenda-row">
            <label className="field">
              <span>Nome</span>
              <input className="input" value={leadName} onChange={(e) => setLeadName(e.target.value)} maxLength={150} autoComplete="off" />
            </label>
            <label className="field">
              <span>Telefone</span>
              <input className="input" type="tel" value={leadPhone} onChange={(e) => setLeadPhone(e.target.value)} maxLength={30} autoComplete="off" />
            </label>
          </div>
        )}
        <div className="agenda-row when">
          <label className="field"><span>Dia</span><input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value)} required /></label>
          <label className="field"><span>Início</span><input className="input" type="time" value={from} onChange={(e) => setFrom(e.target.value)} required /></label>
          <label className="field"><span>Fim</span><input className="input" type="time" value={to} onChange={(e) => setTo(e.target.value)} required /></label>
        </div>
        <label className="field">
          <span>Procedimento</span>
          <input className="input" value={kind} onChange={(e) => setKind(e.target.value)} maxLength={80} placeholder="Ex.: avaliação, retorno" />
        </label>
        {!initial.hidden && (
          <label className="field">
            <span>Observações</span>
            <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
        )}
        <div className="modal-actions">
          {editing && (initial.status === 'agendado' || initial.status === 'confirmado') && (
            <button type="button" className="btn ghost danger agenda-cancel" disabled={busy} onClick={() => move('cancelado')}>
              Cancelar horário
            </button>
          )}
          <button type="button" className="btn ghost" onClick={onClose}>Fechar</button>
          <button type="submit" className="btn primary" disabled={busy}>Salvar</button>
        </div>
      </form>
    </Modal>
  )
}
