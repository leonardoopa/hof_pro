import { Suspense, useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api/client'
import ConfirmModal from '../components/ConfirmModal'
import ErrorList from '../components/ErrorList'
import { rememberPatient } from '../components/quickFind'
import Skeleton from '../components/Skeleton'
import PatientDataModal from './PatientDataModal'
import PatientHeader from './PatientHeader'

/** Visão geral do paciente, relida ao trocar de etapa e quando uma etapa avisa que mudou algo (refresh). */
function useOverview(patientId, pathname, hidden) {
  const [state, setState] = useState({ id: null, overview: null })
  const refresh = useCallback(
    () =>
      api.patients
        .overview(patientId)
        .then((overview) => setState({ id: patientId, overview }))
        .catch(() => {}), // sem ela a ficha funciona; o cabeçalho só não mostra alertas nem estado
    [patientId],
  )
  useEffect(() => {
    refresh()
  }, [refresh, pathname, hidden])
  return [state.id === patientId ? state.overview : null, refresh]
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

  return (
    <>
      <PatientHeader
        patient={patient}
        overview={overview}
        onEdit={() => setEditing(true)}
        onHide={() => setConfirm('anonymize')}
        onReveal={() => change(api.patients.reveal)}
        onArchive={() => setConfirm('archive')}
        onUnarchive={() => change(api.patients.unarchive)}
      />

      <ErrorList error={error} />
      <ErrorList error={notice} kind="warn" />

      <Suspense fallback={<Skeleton />}>
        <Outlet context={{ patient, overview, refreshOverview }} />
      </Suspense>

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
