import { Plus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AppointmentForm from '../agenda/AppointmentForm'
import { nextSlot, STATUS } from '../agenda/schedule'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import LineFace from '../components/LineFace'
import Onboarding from '../components/Onboarding'
import Skeleton from '../components/Skeleton'
import { useToast } from '../components/Toast'
import { useMedia } from '../components/useMedia'
import { useNow } from '../components/useNow'
import PatientDataModal from '../pages/PatientDataModal'
import { clinicToday } from '../planning/technique'
import { fromDay } from './dates'
import { daySentence, pickItem, tasksOf } from './queue'
import { TaskQueue, VisitQueue } from './QueueList'
import TaskPanel from './TaskPanel'
import VisitPanel from './VisitPanel'

const STALE = 60_000

/** A fila do dia. Relida ao voltar para a aba e quando o dia vira. */
function useToday(now) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const readAt = useRef(0)
  const load = useCallback(() => {
    readAt.current = Date.now()
    return api
      .today()
      .then((next) => {
        setData(next)
        setError(null)
      })
      .catch(setError)
  }, [])
  useEffect(() => {
    load()
    const onShow = () => document.visibilityState === 'visible' && Date.now() - readAt.current > STALE && load()
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])
  const turned = Boolean(data) && clinicToday(now) > data.date
  useEffect(() => {
    if (turned) load()
  }, [turned, load])
  return { data, error, setError, load }
}

/** Dia sem fila e sem pendência. Quem ainda não tem paciente vê por onde começar. */
function FreeDay({ onReload }) {
  const navigate = useNavigate()
  const [start, setStart] = useState(null) // { hasPatients, hasProducts }
  const [creating, setCreating] = useState(false)
  useEffect(() => {
    let live = true
    Promise.all([api.patients.list(), api.inventory.products()])
      .then(([patients, products]) => live && setStart({ hasPatients: patients.length > 0, hasProducts: products.length > 0 }))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  if (!start) return null
  if (start.hasPatients) {
    return (
      <p className="today-free">
        Nada pendente. Marque um horário, abra a <Link to="/agenda">agenda</Link> ou veja os <Link to="/pacientes">pacientes</Link>.
      </p>
    )
  }
  return (
    <>
      <Onboarding hasProducts={start.hasProducts} onNewPatient={() => setCreating(true)} onDemoLoaded={onReload} />
      {creating && <PatientDataModal onClose={() => setCreating(false)} onSaved={(p) => navigate(`/pacientes/${p.id}/anamnese`)} />}
    </>
  )
}

export default function TodayPage() {
  const now = useNow()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data, error, setError, load } = useToday(now)
  const wide = useMedia('(min-width: 1000px)')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [toast, toastNode] = useToast()

  const asked = params.get('item')
  const visits = data?.visits ?? []
  const tasks = data ? tasksOf(data, now, asked) : []
  const selected = pickItem(asked, visits, tasks, now)
  const visit = visits.find((v) => String(v.id) === selected)
  const task = tasks.find((t) => t.id === selected)

  // No celular o detalhe abre dentro da fila: a linha tocada sobe para o alto e o detalhe cabe na tela.
  const shown = useRef(asked)
  useEffect(() => {
    if (!data || shown.current === asked) return
    shown.current = asked
    if (!wide) document.getElementById(`fila-${asked}`)?.scrollIntoView({ block: 'start' })
  }, [asked, data, wide])

  const run = async (work) => {
    setBusy(true)
    try {
      await work()
    } catch (err) {
      setError(err)
    }
    setBusy(false)
  }

  const setStatus = (target, status, undo = true) =>
    run(async () => {
      await api.appointments.setStatus(target.id, status)
      if (selected) setParams({ item: selected }, { replace: true }) // o painel continua em quem acabou de mudar
      await load()
      if (undo) toast(`${target.name}: ${STATUS[status].toLowerCase()}`, { label: 'Desfazer', run: () => setStatus(target, target.status, false) })
    })

  const convert = (target) =>
    run(async () => {
      const { patient_id: id } = await api.appointments.convert(target.id)
      navigate(`/pacientes/${id}/anamnese`)
    })

  const edit = (v) => setForm({ ...v, lead_name: v.patient_id ? '' : v.name, lead_phone: v.patient_id ? '' : v.phone })
  const book = ({ patient_id }) => setForm({ ...nextSlot(now, patient_id), kind: 'Revisão' })

  const detail = visit ? (
    <VisitPanel key={wide ? 'visit' : visit.id} visit={visit} now={now} busy={busy} onStatus={setStatus} onConvert={convert} onEdit={edit} />
  ) : task ? (
    <TaskPanel task={task} data={data} now={now} busy={busy} onStatus={setStatus} onBook={book} />
  ) : null

  const title = data ? fromDay(data.date) : now
  const queue = { now, selected, inline: !wide, detail }
  return (
    <div className="today">
      <div className="today-day">
        <header className="today-head">
          <h1>
            <span>{title.toLocaleDateString('pt-BR', { weekday: 'long' })},</span> <span>{title.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</span>
          </h1>
          {data && <p>{daySentence(visits, now)}</p>}
          <button type="button" className="btn primary" onClick={() => setForm(nextSlot(now))}>
            <Plus size={17} aria-hidden="true" /> <span>Novo agendamento</span>
          </button>
        </header>
        <ErrorList error={error} />
        {!data && !error && <Skeleton rows={5} />}
        {visits.length > 0 && <VisitQueue visits={visits} {...queue} />}
        {tasks.length > 0 && (
          <>
            <h2>{visits.length ? 'Entre um atendimento e outro' : 'Para hoje'}</h2>
            <TaskQueue tasks={tasks} {...queue} />
          </>
        )}
        {data && !visits.length && !tasks.length && <FreeDay onReload={load} />}
      </div>
      {wide && (
        <div className="today-detail">
          {detail ?? (
            <div className="visit violet idle">
              <LineFace size="large" />
            </div>
          )}
        </div>
      )}
      {form && (
        <AppointmentForm
          initial={form}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null)
            load()
          }}
        />
      )}
      {toastNode}
    </div>
  )
}
