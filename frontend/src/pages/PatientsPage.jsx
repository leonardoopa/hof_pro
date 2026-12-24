import { Archive, Plus, Search } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Onboarding from '../components/Onboarding'
import PatientDataModal from './PatientDataModal'

const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')

export function ageFrom(birthDate) {
  if (!birthDate) return null
  const born = new Date(birthDate)
  const now = new Date()
  let age = now.getFullYear() - born.getFullYear()
  if (now < new Date(now.getFullYear(), born.getMonth(), born.getDate())) age -= 1
  return age
}

export default function PatientsPage() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [archived, setArchived] = useState(false)
  const [patients, setPatients] = useState(null)
  const [error, setError] = useState(null)
  const [creating, setCreating] = useState(false)
  const [hasProducts, setHasProducts] = useState(false)

  const load = useCallback(
    (q, showArchived) =>
      api.patients
        .list(q, showArchived)
        .then((rows) => {
          setPatients(rows)
          setError(null)
        })
        .catch(setError),
    [],
  )

  useEffect(() => {
    api.inventory.products().then((rows) => setHasProducts(rows.length > 0)).catch(() => {})
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => load(query, archived), 250)
    return () => clearTimeout(timer)
  }, [query, archived, load])

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Pacientes</h1>
          <p>Prontuários, anamnese e planejamentos de cada paciente.</p>
        </div>
        <button className="btn primary" onClick={() => setCreating(true)}>
          <Plus size={17} /> Novo paciente
        </button>
      </div>

      <div className="toolbar">
        <label className="search">
          <Search size={17} />
          <input
            className="input"
            placeholder="Buscar por nome, telefone, e-mail ou CPF"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar paciente"
          />
        </label>
        <button
          className="btn ghost"
          onClick={() => {
            setPatients(null) // a lista anterior não pode aparecer como resultado da nova
            setArchived(!archived)
          }}
        >
          <Archive size={16} /> {archived ? 'Ver pacientes ativos' : 'Ver arquivados'}
        </button>
      </div>

      <ErrorList error={error} />

      {patients && patients.length === 0 && !query && !archived && (
        <Onboarding hasProducts={hasProducts} onNewPatient={() => setCreating(true)} onDemoLoaded={() => load('', false)} />
      )}

      {patients && patients.length === 0 && (query || archived) && (
        <div className="card empty">
          <p>{query ? 'Nenhum paciente encontrado.' : 'Nenhum paciente arquivado.'}</p>
        </div>
      )}

      <div className="patient-list">
        {patients?.map((p) => {
          const age = ageFrom(p.birth_date)
          return (
            <Link key={p.id} to={`/pacientes/${p.id}`} className="patient-row">
              <div className="avatar">{initials(p.full_name)}</div>
              <div>
                <strong>{p.full_name}</strong>
                <span className="meta">{[age != null && `${age} anos`, p.phone].filter(Boolean).join(' · ') || 'Sem contato'}</span>
              </div>
              <div className="row-chips">
                <span className={`chip ${p.anamnesis_done ? 'ok' : 'warn'}`}>Anamnese {p.anamnesis_done ? 'concluída' : 'pendente'}</span>
                <span className="chip">{p.plans_count} {p.plans_count === 1 ? 'plano' : 'planos'}</span>
              </div>
            </Link>
          )
        })}
      </div>

      {creating && (
        <PatientDataModal
          onClose={() => setCreating(false)}
          onSaved={(patient) => navigate(`/pacientes/${patient.id}/anamnese`)}
        />
      )}
    </>
  )
}
