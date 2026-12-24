import { Archive, ArchiveRestore, ChevronLeft, Eye, EyeOff, UserPen } from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api/client'
import ConfirmModal from '../components/ConfirmModal'
import ErrorList from '../components/ErrorList'
import Skeleton from '../components/Skeleton'
import { formatCpf } from './cpf'
import PatientDataModal from './PatientDataModal'
import { ageFrom } from './PatientsPage'

const STEPS = [
  { to: 'anamnese', label: 'Anamnese' },
  { to: 'prontuario', label: 'Prontuário / Termos' },
  { to: 'planejamento', label: 'Planejamento' },
  { to: 'evolucao', label: 'Evolução' },
  { to: 'resumo', label: 'Resumo e Orientações' },
  { to: 'intercorrencias', label: 'Intercorrências' },
  { to: 'historico', label: 'Histórico' },
]

export default function PatientWorkspace() {
  const { patientId } = useParams()
  const navigate = useNavigate()
  const [patient, setPatient] = useState(null)
  const [error, setError] = useState(null)
  const [confirm, setConfirm] = useState(null) // 'archive' | 'anonymize'
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState(null) // avisos da API (ex.: CPF que voltou vazio ao mostrar dados)

  useEffect(() => {
    setPatient(null)
    api.patients.get(patientId).then(setPatient).catch(setError)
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
  if (!patient) return <div className="boot">Carregando…</div>

  const age = ageFrom(patient.birth_date)

  return (
    <>
      <div className="patient-head">
        <button className="icon-btn" onClick={() => navigate('/pacientes')} aria-label="Voltar para pacientes">
          <ChevronLeft size={18} />
        </button>
        <div>
          <h1>{patient.full_name}</h1>
          <span className="meta">
            {[age != null && `${age} anos`, patient.cpf && `CPF ${formatCpf(patient.cpf)}`, patient.phone, patient.email]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
        {patient.archived_at && <span className="chip warn">Arquivado</span>}
        <span className="spacer" />
        <div className="patient-actions">
          {!patient.anonymized_at && (
            <button className="btn ghost small" onClick={() => setEditing(true)}>
              <UserPen size={15} /> Editar dados
            </button>
          )}
          {patient.anonymized_at ? (
            <button className="btn ghost small" onClick={() => change(api.patients.reveal)}>
              <Eye size={15} /> Mostrar dados
            </button>
          ) : (
            <button className="btn ghost small" onClick={() => setConfirm('anonymize')}>
              <EyeOff size={15} /> Ocultar dados
            </button>
          )}
          {patient.archived_at ? (
            <button className="btn ghost small" onClick={() => change(api.patients.unarchive)}>
              <ArchiveRestore size={15} /> Reativar
            </button>
          ) : (
            <button className="btn ghost small" onClick={() => setConfirm('archive')}>
              <Archive size={15} /> Arquivar
            </button>
          )}
        </div>
      </div>

      <ErrorList error={error} />
      <ErrorList error={notice} kind="warn" />

      <nav className="stepper" aria-label="Etapas do atendimento">
        {STEPS.map((step, i) => (
          <NavLink key={step.to} to={step.to} className="step">
            <span className="num">{i + 1}</span>
            {step.label}
          </NavLink>
        ))}
      </nav>

      <Suspense fallback={<Skeleton />}>
        <Outlet context={{ patient }} />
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
