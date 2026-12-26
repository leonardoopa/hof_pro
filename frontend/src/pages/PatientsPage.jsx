import { Archive, Plus, Search, Users } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import LineFace from '../components/LineFace'
import Onboarding from '../components/Onboarding'
import Skeleton from '../components/Skeleton'
import { NARROW, useMedia } from '../components/useMedia'
import { faceMapPoints } from '../planning/faceMap'
import { ageFrom } from './age'
import PatientDataModal from './PatientDataModal'
import { byLetter, patientsSentence } from './patientIndex'

/** O rosto pequeno leva os pontos do plano mais recente: a lista se reconhece pelo que cada paciente fez. */
function PatientRow({ patient }) {
  const age = ageFrom(patient.birth_date)
  const meta = [age != null && `${age} anos`, patient.phone].filter(Boolean)
  return (
    <li>
      <Link to={`/pacientes/${patient.id}`} className="patient-row">
        <LineFace size="mini" points={faceMapPoints(patient.map)} />
        <div>
          <strong>{patient.full_name}</strong>
          <span className="meta">
            {(meta.length ? meta : ['Sem contato']).map((text) => (
              <span key={text}>{text}</span>
            ))}
          </span>
        </div>
        <div className="row-chips">
          {!patient.anamnesis_done && <span className="chip warn">Anamnese pendente</span>}
          <span className="plans">
            {patient.plans_count} {patient.plans_count === 1 ? 'plano' : 'planos'}
          </span>
        </div>
      </Link>
    </li>
  )
}

/** O que a pessoa digitou na busca, já no campo certo do cadastro: com letra é nome, só número é telefone. */
const typedPatient = (text) => (text.includes('@') ? { email: text } : /\p{L}/u.test(text) ? { full_name: text } : { phone: text })

export default function PatientsPage() {
  const navigate = useNavigate()
  const narrow = useMedia(NARROW)
  const [query, setQuery] = useState('')
  const [archived, setArchived] = useState(false)
  const [patients, setPatients] = useState(null)
  const [error, setError] = useState(null)
  const [creating, setCreating] = useState(null) // o que o cadastro já traz preenchido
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
    const timer = setTimeout(() => load(query, archived), query ? 250 : 0) // espera só enquanto a pessoa digita
    return () => clearTimeout(timer)
  }, [query, archived, load])

  const typed = query.trim()
  const show = (next) => {
    setPatients(null) // a lista anterior não pode aparecer como resultado da nova
    setArchived(next)
  }
  const toArchived = (
    <button type="button" className="btn ghost patient-archived" onClick={() => show(true)}>
      <Archive size={16} aria-hidden="true" /> Ver arquivados
    </button>
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Pacientes</h1>
          <p className="page-says" role="status">
            {patients ? patientsSentence(patients, { query: typed, archived }) : !error && 'Carregando…'}
          </p>
        </div>
        <button type="button" className="btn primary thumb" onClick={() => setCreating({})}>
          <Plus size={17} aria-hidden="true" /> Novo paciente
        </button>
      </div>

      <div className="toolbar">
        <label className="search">
          <Search size={17} aria-hidden="true" />
          <input
            className="input"
            placeholder="Buscar por nome, telefone, e-mail ou CPF"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar paciente"
          />
        </label>
        {archived ? (
          <button type="button" className="btn ghost" onClick={() => show(false)}>
            <Users size={16} aria-hidden="true" /> Ver pacientes ativos
          </button>
        ) : (
          !narrow && toArchived
        )}
      </div>

      <ErrorList error={error} />
      {!patients && !error && <Skeleton rows={6} />}

      {patients && patients.length === 0 && !query && !archived && (
        <Onboarding hasProducts={hasProducts} onNewPatient={() => setCreating({})} onDemoLoaded={() => load('', false)} />
      )}

      {patients?.length === 0 && typed && (
        <div className="empty patient-none">
          <p>
            Nenhum paciente {archived && 'arquivado '}com “{typed}”.
          </p>
          <button type="button" className="btn primary" onClick={() => setCreating(typedPatient(typed))}>
            <Plus size={17} aria-hidden="true" /> Cadastrar {typed}
          </button>
          {!archived && (
            <button type="button" className="btn" onClick={() => show(true)}>
              Procurar nos arquivados
            </button>
          )}
        </div>
      )}
      {patients?.length === 0 && !typed && archived && (
        <div className="empty">
          <p>Nenhum paciente arquivado.</p>
        </div>
      )}

      {query ? (
        <ul className="patient-found">
          {patients?.map((p) => (
            <PatientRow key={p.id} patient={p} />
          ))}
        </ul>
      ) : (
        <div className="patient-index">
          {byLetter(patients ?? []).map(([letter, rows]) => (
            <section key={letter} className="patient-letter">
              <h2>{letter}</h2>
              <ul>
                {rows.map((p) => (
                  <PatientRow key={p.id} patient={p} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {narrow && !archived && !typed && patients?.length > 0 && toArchived}

      {creating && (
        <PatientDataModal
          initial={creating}
          onClose={() => setCreating(null)}
          onSaved={(patient) => navigate(`/pacientes/${patient.id}/anamnese`)}
        />
      )}
    </>
  )
}
