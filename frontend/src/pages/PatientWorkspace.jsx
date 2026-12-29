import { ChevronRight } from 'lucide-react'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import AppointmentForm from '../agenda/AppointmentForm'
import { nextSlot } from '../agenda/schedule'
import { api } from '../api/client'
import ConfirmModal from '../components/ConfirmModal'
import ErrorList from '../components/ErrorList'
import { rememberPatient } from '../components/quickFind'
import Skeleton from '../components/Skeleton'
import { useToast } from '../components/Toast'
import { NARROW, useMedia } from '../components/useMedia'
import PatientDataModal from './PatientDataModal'
import PatientHeader from './PatientHeader'
import { STEPS } from './patientSteps'

/** Visão geral do paciente, relida ao trocar de etapa e quando uma etapa avisa que mudou algo (refresh, que devolve a nova). */
function useOverview(patientId, pathname, hidden) {
  const [state, setState] = useState({ id: null, overview: null })
  const refresh = useCallback(
    () =>
      api.patients
        .overview(patientId)
        .then((overview) => {
          setState({ id: patientId, overview })
          return overview
        })
        .catch(() => null), // sem ela a ficha funciona; o cabeçalho só não mostra alertas nem estado
    [patientId],
  )
  useEffect(() => {
    refresh()
  }, [refresh, pathname, hidden])
  return [state.id === patientId ? state.overview : null, refresh]
}

/** No celular não há abas: o fim de cada etapa leva à seguinte. O planejamento ocupa a tela e tem as próprias ações. */
function NextStep({ pathname }) {
  const at = STEPS.findIndex(({ to }) => pathname.endsWith(`/${to}`))
  const next = STEPS[at + 1]
  if (at < 0 || !next || STEPS[at].to === 'planejamento') return null
  return (
    <Link className="next-step" to={next.to}>
      <span>
        Próxima etapa: <strong>{next.label}</strong>
      </span>
      <ChevronRight size={18} aria-hidden="true" />
    </Link>
  )
}

export default function PatientWorkspace() {
  const { patientId } = useParams()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [patient, setPatient] = useState(null)
  const [error, setError] = useState(null)
  const [confirm, setConfirm] = useState(null) // 'archive' | 'anonymize'
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState(null) // avisos da API (ex.: CPF que voltou vazio ao mostrar dados)
  const [booking, setBooking] = useState(null) // { now, initial }: marcar um horário para este paciente
  const [toast, toastNode] = useToast()
  const narrow = useMedia(NARROW)
  const [overview, refreshOverview] = useOverview(patientId, pathname, patient?.anonymized_at)

  useEffect(() => {
    setPatient(null)
    api.patients
      .get(patientId)
      .then((found) => {
        setPatient(found)
        rememberPatient(found.id)
      })
      .catch(setError)
  }, [patientId])

  // Ocultar, mostrar e reativar devolvem o paciente atualizado e a tela continua aberta.
  async function change(action) {
    setError(null)
    setNotice(null)
    try {
      const { warnings = [], ...next } = await action(patient.id)
      setPatient(next)
      if (warnings.length) setNotice({ messages: warnings })
    } catch (err) {
      setError(err)
    }
  }

  async function archive() {
    try {
      await api.patients.archive(patient.id)
      navigate('/pacientes')
    } catch (err) {
      setError(err)
    }
  }

  if (error && !patient) return <ErrorList error={error} />
  if (!patient) {
    return (
      <>
        <div className="patient-band loading" aria-hidden="true" />
        <Skeleton label="Carregando a ficha…" />
      </>
    )
  }

  const { id, full_name: name, phone, anonymized_at: hidden, archived_at: archived } = patient
  const book = () => {
    const now = new Date()
    setBooking({ now, initial: { ...nextSlot(now, id), patient_name: name, phone, map: overview?.plan } })
  }
  const onBook = hidden || archived ? undefined : book

  return (
    <>
      <PatientHeader
        patient={patient}
        overview={overview}
        onBook={onBook}
        onEdit={() => setEditing(true)}
        onHide={() => setConfirm('anonymize')}
        onReveal={() => change(api.patients.reveal)}
        onArchive={() => setConfirm('archive')}
        onUnarchive={() => change(api.patients.unarchive)}
      />

      <ErrorList error={error} />
      <ErrorList error={notice} kind="warn" />

      <Suspense fallback={<Skeleton />}>
        <Outlet context={{ patient, overview, refreshOverview, onBook }} />
      </Suspense>
      {narrow && <NextStep pathname={pathname} />}

      {booking && (
        <AppointmentForm
          {...booking}
          onClose={() => setBooking(null)}
          onSaved={({ text }) => {
            setBooking(null)
            refreshOverview()
            toast(text)
          }}
        />
      )}
      {toastNode}

      {editing && (
        <PatientDataModal
          patient={patient}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            const { warnings: _, ...next } = saved
            setPatient(next)
            setNotice(null)
            setEditing(false)
          }}
        />
      )}
      {confirm === 'archive' && (
        <ConfirmModal
          title="Arquivar paciente"
          message={`${patient.full_name} sai da lista de pacientes. Nada é apagado: em "Ver arquivados" você abre a ficha e pode reativar.`}
          confirmLabel="Arquivar"
          onConfirm={archive}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm === 'anonymize' && (
        <ConfirmModal
          title="Ocultar dados do paciente"
          message={'Nome, nascimento, contato, observações e fotos saem das telas e dos documentos, e o planejamento fica fechado. Nada é apagado: "Mostrar dados" traz tudo de volta. Anamnese, termos assinados e rastreabilidade continuam visíveis.'}
          confirmLabel="Ocultar dados"
          onConfirm={() => change(api.patients.anonymize)}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  )
}
