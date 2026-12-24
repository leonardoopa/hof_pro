import { CircleCheck, RefreshCw, ShieldAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Skeleton from '../components/Skeleton'
import { byPatient, pendingSentence } from './pending'

// Cada código leva à etapa da ficha onde a pendência se resolve (rotas em App.jsx).
const STEP_BY_CODE = {
  sem_anamnese: ['anamnese', 'Abrir anamnese'],
  sem_termo: ['prontuario', 'Abrir prontuário'],
  sem_lote: ['planejamento', 'Abrir planejamento'],
  plano_sem_aplicacao: ['planejamento', 'Abrir planejamento'],
  intercorrencia_aberta: ['intercorrencias', 'Abrir intercorrências'],
}

const GROUPS = [
  { key: 'alta', title: 'Prioridade alta', when: 'Resolva antes do próximo atendimento.', Icon: ShieldAlert },
  { key: 'media', title: 'Prioridade média', when: 'Resolva nos próximos dias.' },
  { key: 'baixa', title: 'Prioridade baixa', when: 'Reveja quando tiver tempo.' },
]

/** Um paciente e tudo o que falta dele nesta prioridade. O servidor já manda "Dados ocultos" no lugar do nome. */
function PatientItem({ patient_id: id, patient_name: name, items }) {
  return (
    <li className="compliance-item">
      <strong className={name === 'Dados ocultos' ? 'hidden-data' : undefined}>{name}</strong>
      <ul>
        {items.map((item) => {
          const [step, label] = STEP_BY_CODE[item.code] ?? ['anamnese', 'Abrir ficha']
          return (
            <li key={`${item.code}-${item.ref.type}-${item.ref.id}`}>
              <p>{item.message}</p>
              <Link className="btn small" to={`/pacientes/${id}/${step}`} aria-label={`${label} de ${name}`}>
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </li>
  )
}

export default function CompliancePage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let stale = false // saiu da tela ou pediu de novo: ignora a resposta antiga
    setLoading(true)
    api.compliance.list()
      .then((r) => { if (!stale) { setData(r); setError(null) } })
      .catch((e) => { if (!stale) setError(e) })
      .finally(() => { if (!stale) setLoading(false) })
    return () => { stale = true }
  }, [tick])

  return (
    <div className="compliance">
      <header className="page-head">
        <div>
          <h1>Pendências</h1>
          <p className="page-says" role="status">{data ? pendingSentence(data.counts) : !error && 'Carregando…'}</p>
        </div>
        <button type="button" className="btn ghost" onClick={() => setTick((n) => n + 1)} disabled={loading}>
          <RefreshCw size={16} aria-hidden="true" /> <span>Atualizar</span>
        </button>
      </header>
      <ErrorList error={error} />
      {!data && !error && <Skeleton rows={4} />}

      {data && !data.items.length && (
        <p className="compliance-clear">
          <CircleCheck size={22} aria-hidden="true" /> Anamneses, termos, lotes e intercorrências dos seus pacientes estão em ordem.
        </p>
      )}

      {GROUPS.map(({ key, title, when, Icon }) => {
        const items = data?.items.filter((i) => i.severity === key) ?? []
        if (!items.length) return null
        return (
          <section key={key} className={`compliance-group ${key}`} aria-labelledby={`prioridade-${key}`}>
            <header>
              <h2 id={`prioridade-${key}`}>
                {Icon && <Icon size={24} strokeWidth={1.75} aria-hidden="true" />} {title}
              </h2>
              <p>{when}</p>
            </header>
            <ul>
              {byPatient(items).map((patient) => <PatientItem key={patient.patient_id} {...patient} />)}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
