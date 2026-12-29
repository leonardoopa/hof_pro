import { CircleAlert, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Modal from '../components/Modal'
import PatientField from '../components/PatientField'
import { namedPatient } from '../components/quickFind'
import Shortcuts from '../components/Shortcuts'
import { useMedia } from '../components/useMedia'
import { fromDay } from '../today/dates'
import { nameOf } from './AppointmentBlock'
import { addDays, dayTitle, durationText, startsOf } from './grid'
import { hhmm, iso } from './schedule'

const DURATIONS = [15, 20, 30, 40, 45, 60, 75, 90, 105, 120, 150, 180, 240]
const KINDS = ['Avaliação', 'Toxina', 'Preenchimento', 'Revisão', 'Retorno'].map((kind) => [kind, kind])
const DAYS = { min: '2000-01-01', max: '2099-12-31' }

const whoOf = (a) => {
  if (a.patient_id) return { id: a.patient_id, full_name: a.patient_name, phone: a.phone, map: a.map }
  return a.id ? { full_name: a.lead_name, phone: a.lead_phone } : null
}

/** Quem já está na agenda do dia escolhido, sem o próprio agendamento. Nulo enquanto não chega. */
function useBooked(day, ownId) {
  const [found, setFound] = useState({})
  useEffect(() => {
    if (!(day >= DAYS.min && day <= DAYS.max)) return
    let live = true
    api.appointments.list(day, day).then(
      (items) => live && setFound({ day, items: items.filter((a) => a.id !== ownId && a.status !== 'cancelado') }),
      () => {}, // sem ela o formulário funciona: quem confere o conflito é o servidor
    )
    return () => {
      live = false
    }
  }, [day, ownId])
  return found.day === day ? found.items : null
}

/** Criar ou mudar um agendamento. Com `initial.id` é mudança; sem, um horário novo (`patient_id` já escolhido ou não).
    `onSaved` recebe { text, at }: o que dizer na tela e para quando ficou. */
export default function AppointmentForm({ initial, now, onClose, onSaved }) {
  const editing = Boolean(initial.id)
  const start = new Date(initial.starts_at)
  const canBeNew = !initial.patient_id
  const [who, setWho] = useState(() => whoOf(initial))
  const [day, setDay] = useState(iso(start))
  const [from, setFrom] = useState(hhmm(start))
  const [minutes, setMinutes] = useState(Math.round((new Date(initial.ends_at) - start) / 60_000))
  const [kind, setKind] = useState(initial.kind ?? '')
  const [notes, setNotes] = useState(initial.notes ?? '')
  const [withNotes, setWithNotes] = useState(Boolean(initial.notes))
  const [patients, setPatients] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const mouse = useMedia('(hover: hover)') // no toque, abrir já com o teclado esconderia o resto
  const booked = useBooked(day, initial.id)

  useEffect(() => {
    api.patients.list().then(setPatients, (err) => {
      setError(err)
      if (canBeNew) setPatients([]) // sem a lista, ainda dá para agendar quem não tem ficha
    })
  }, [])

  const begins = day && from ? new Date(`${day}T${from}:00`) : null
  const ends = begins && new Date(+begins + minutes * 60_000)
  const clash = begins && booked?.find((a) => new Date(a.starts_at) < ends && new Date(a.ends_at) > begins)
  const free = day && booked ? startsOf(fromDay(day), booked, now, minutes) : []
  const gone = day && addDays(fromDay(day), 1) <= now
  const durations = [...new Set([...DURATIONS, minutes])].sort((a, b) => a - b)

  const submit = async (e) => {
    e.preventDefault()
    const typed = who?.typed?.trim()
    const person = typed ? namedPatient(typed, patients ?? []) : who
    if (!person) {
      const ask = typed ? `Escolha na lista quem é “${typed}”${canBeNew ? ', ou “Paciente novo”' : ''}.` : 'Escolha o paciente, ou digite o nome de quem ainda não tem ficha.'
      return setError({ messages: [ask] })
    }
    if (!person.id && !person.full_name.trim()) return setError({ messages: ['Escreva o nome do paciente novo.'] })
    const body = { starts_at: begins.toISOString(), ends_at: ends.toISOString(), kind }
    if (!initial.hidden) body.notes = notes // com os dados ocultos ela não veio: mandar vazio apagaria a que está guardada
    Object.assign(body, person.id ? { patient_id: person.id } : { patient_id: null, lead_name: person.full_name, lead_phone: person.phone })
    setBusy(true)
    setError(null)
    try {
      const saved = await (editing ? api.appointments.update(initial.id, body) : api.appointments.create(body))
      onSaved({ text: `${editing ? 'Salvo' : 'Agendado'}: ${nameOf(saved)}, ${dayTitle(begins, now)}, às ${from}`, at: begins })
    } catch (err) {
      setError(err)
      setBusy(false)
    }
  }

  return (
    <Modal title={editing ? 'Mudar agendamento' : 'Novo agendamento'} className="agenda-window" closable onClose={onClose}>
      <form className="agenda-form" onSubmit={submit}>
        <ErrorList error={error} />
        <PatientField value={who} onChange={setWho} patients={patients} canBeNew={canBeNew} fixed={initial.hidden} autoFocus={mouse && !editing} />

        <div className="agenda-row when">
          <label className="field">
            <span>Dia</span>
            <input className="input" type="date" value={day} {...DAYS} onChange={(e) => setDay(e.target.value)} required />
          </label>
          <label className="field">
            <span>Início</span>
            <input className="input" type="time" value={from} onChange={(e) => setFrom(e.target.value)} required />
          </label>
          <label className="field">
            <span>Duração</span>
            <select className="input" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
              {durations.map((m) => (
                <option key={m} value={m}>
                  {durationText(m)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="agenda-free-times">
          {free.length > 0 && <Shortcuts label="Horários livres" options={free.map((time) => [time, time])} value={from} onPick={setFrom} />}
          {booked && !free.length && <p className="field-hint">{gone ? 'Esse dia já passou.' : `Sem horário livre de ${durationText(minutes)} neste dia, entre 8h e 20h.`}</p>}
        </div>
        {begins && (
          <p className={`agenda-when ${clash ? 'clash' : ''}`.trim()} role="status">
            {clash && <CircleAlert size={16} strokeWidth={2.2} aria-hidden="true" />}
            <span>{clash ? `Das ${from} às ${hhmm(ends)} já tem ${nameOf(clash)}.` : `${dayTitle(begins, now)}, das ${from} às ${hhmm(ends)}`}</span>
          </p>
        )}

        <label className="field">
          <span>Procedimento</span>
          <input className="input" value={kind} onChange={(e) => setKind(e.target.value)} maxLength={80} autoComplete="off" />
        </label>
        <Shortcuts label="Sugestões" options={KINDS} value={kind} onPick={(next) => setKind(next === kind ? '' : next)} />

        {!initial.hidden &&
          (withNotes ? (
            <label className="field">
              <span>Observações</span>
              <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} autoFocus={!initial.notes} />
            </label>
          ) : (
            <button type="button" className="btn ghost small agenda-more" onClick={() => setWithNotes(true)}>
              <Plus size={16} aria-hidden="true" /> Observações
            </button>
          ))}

        <div className="modal-actions stay">
          <button type="submit" className="btn primary" disabled={busy}>
            {editing ? 'Salvar' : 'Agendar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
