import { ExternalLink } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Modal from '../components/Modal'
import { hhmm, iso, STATUS } from './schedule'

const at = (day, time) => new Date(`${day}T${time}:00`)

/** Criar ou mudar um agendamento. Com `initial.id` é edição; sem, um horário novo (`patient_id` já escolhido ou não). */
export default function AppointmentForm({ initial, onClose, onSaved }) {
  const navigate = useNavigate()
  const patientField = useId()
  const editing = Boolean(initial.id)
  const start = initial.starts_at ? new Date(initial.starts_at) : null
  const end = initial.ends_at ? new Date(initial.ends_at) : null
  const [mode, setMode] = useState(initial.patient_id || !editing ? 'patient' : 'lead')
  const [patientId, setPatientId] = useState(initial.patient_id ?? '')
  const [leadName, setLeadName] = useState(initial.lead_name ?? '')
  const [leadPhone, setLeadPhone] = useState(initial.lead_phone ?? '')
  const [day, setDay] = useState(iso(start))
  const [from, setFrom] = useState(hhmm(start))
  const [to, setTo] = useState(hhmm(end))
  const [kind, setKind] = useState(initial.kind ?? '')
  const [notes, setNotes] = useState(initial.notes ?? '')
  const [patients, setPatients] = useState([])
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.patients.list().then(setPatients).catch(setError)
  }, [])

  const run = async (fn) => {
    setBusy(true)
    try {
      await fn()
      onSaved()
    } catch (e) {
      setError(e)
      setBusy(false)
    }
  }

  const submit = (e) => {
    e.preventDefault()
    const body = {
      starts_at: at(day, from).toISOString(),
      ends_at: at(day, to).toISOString(),
      kind,
      notes,
    }
    if (mode === 'patient') {
      if (!patientId) return setError({ messages: ['Escolha um paciente.'] })
      body.patient_id = Number(patientId)
    } else {
      body.patient_id = null
      body.lead_name = leadName
      body.lead_phone = leadPhone
    }
    run(() => (editing ? api.appointments.update(initial.id, body) : api.appointments.create(body)))
  }

  return (
    <Modal title={editing ? 'Agendamento' : 'Novo agendamento'} onClose={onClose}>
      <form className="agenda-form" onSubmit={submit}>
        <ErrorList error={error} />
        {(!editing || !initial.patient_id) && (
          <div className="agenda-row">
            <button type="button" className={`btn small ${mode === 'patient' ? 'primary' : ''}`} onClick={() => setMode('patient')}>
              Paciente cadastrado
            </button>
            <button type="button" className={`btn small ${mode === 'lead' ? 'primary' : ''}`} onClick={() => setMode('lead')}>
              Novo paciente
            </button>
          </div>
        )}
        {mode === 'patient' ? (
          <div className="field">
            <label htmlFor={patientField}>Paciente</label>
            <select id={patientField} className="input" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
              <option value="">Selecione…</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>{p.full_name}</option>
              ))}
            </select>
          </div>
        ) : (
          <div className="agenda-row">
            <label className="field">
              <span>Nome</span>
              <input className="input" value={leadName} onChange={(e) => setLeadName(e.target.value)} maxLength={150} />
            </label>
            <label className="field">
              <span>Telefone</span>
              <input className="input" value={leadPhone} onChange={(e) => setLeadPhone(e.target.value)} maxLength={30} />
            </label>
          </div>
        )}
        <div className="agenda-row">
          <label className="field"><span>Dia</span><input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value)} required /></label>
          <label className="field"><span>Início</span><input className="input" type="time" value={from} onChange={(e) => setFrom(e.target.value)} required /></label>
          <label className="field"><span>Fim</span><input className="input" type="time" value={to} onChange={(e) => setTo(e.target.value)} required /></label>
        </div>
        <label className="field">
          <span>Procedimento</span>
          <input className="input" value={kind} onChange={(e) => setKind(e.target.value)} maxLength={80} placeholder="Ex.: avaliação, retorno" />
        </label>
        <label className="field">
          <span>Observações</span>
          <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>

        {editing && (
          <div className="agenda-actions">
            {initial.patient_id && (
              <Link className="btn small" to={`/pacientes/${initial.patient_id}`}>
                <ExternalLink size={14} /> Abrir ficha
              </Link>
            )}
            {!initial.patient_id && (
              <button type="button" className="btn small" disabled={busy} onClick={() => run(async () => { const r = await api.appointments.convert(initial.id); navigate(`/pacientes/${r.patient_id}`) })}>
                Cadastrar como paciente
              </button>
            )}
            {['confirmado', 'realizado', 'faltou', 'cancelado'].filter((s) => s !== initial.status).map((s) => (
              <button type="button" key={s} className={`btn small ${s === 'cancelado' ? 'danger' : ''}`} disabled={busy} onClick={() => run(() => api.appointments.setStatus(initial.id, s))}>
                {STATUS[s]}
              </button>
            ))}
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Fechar</button>
          <button type="submit" className="btn primary" disabled={busy}>Salvar</button>
        </div>
      </form>
    </Modal>
  )
}
