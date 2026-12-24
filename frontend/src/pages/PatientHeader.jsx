import { Archive, ArchiveRestore, Check, ChevronLeft, Ellipsis, Eye, EyeOff, FileText, UserPen } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import ClinicalAlerts from '../components/ClinicalAlerts'
import LineFace from '../components/LineFace'
import { faceMapPoints } from '../planning/faceMap'
import { treatmentLabels } from '../planning/regions'
import { ageFrom } from './age'
import { formatCpf } from './cpf'
import { STEPS, stepStates } from './patientSteps'

const fmtDay = (iso) => new Date(iso).toLocaleDateString('pt-BR')
const fmtWhen = (iso) => {
  const at = new Date(iso)
  const day = at.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })
  return `${day.replace('.', '')}, ${at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}

/** Próximo horário e última aplicação: o que a profissional pergunta antes de abrir qualquer etapa. */
function Facts({ overview }) {
  const { next_appointment: next, last_application: last } = overview
  return (
    <dl className="patient-facts">
      <div>
        <dt>Próximo horário</dt>
        <dd>{next ? <span className="figure">{fmtWhen(next.starts_at)}</span> : 'Sem horário marcado'}</dd>
        {next?.kind && <dd>{next.kind}</dd>}
      </div>
      <div>
        <dt>Última aplicação</dt>
        <dd>{last ? <span className="figure">{fmtDay(last.applied_at)}</span> : 'Nenhuma ainda'}</dd>
        {last && <dd>{treatmentLabels(last.treatments)}</dd>}
      </div>
    </dl>
  )
}

/** Etapas numa linha só. No celular a linha rola e a etapa aberta é trazida para a vista. */
function Steps({ overview }) {
  const { pathname } = useLocation()
  const nav = useRef(null)
  const states = stepStates(overview)
  useEffect(() => {
    const active = nav.current?.querySelector('.active')
    if (active) nav.current.scrollLeft = active.offsetLeft - (nav.current.clientWidth - active.offsetWidth) / 2
  }, [pathname, overview])
  return (
    <nav ref={nav} className="steps" aria-label="Etapas do atendimento">
      {STEPS.map(({ to, label }) => {
        const state = states[to]
        return (
          <NavLink key={to} to={to} title={state && `${label}: ${state.text}`}>
            {label}
            {state && (
              <span className={`step-state ${state.level}`}>
                {state.level === 'done' && <Check size={14} strokeWidth={2.6} aria-hidden="true" />}
                <span className="sr-only">{state.text}</span>
              </span>
            )}
          </NavLink>
        )
      })}
    </nav>
  )
}

/** Alto da ficha, no campo violeta. No planejamento ele encolhe: ali o rosto grande é o da própria tela. */
export default function PatientHeader({ patient, overview, onEdit, onHide, onReveal, onArchive, onUnarchive }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const compact = pathname.endsWith('/planejamento')
  const [menu, setMenu] = useState(false)
  const actions = useRef(null)
  const age = ageFrom(patient.birth_date)
  const contact = [age != null && `${age} anos`, patient.cpf && `CPF ${formatCpf(patient.cpf)}`, patient.phone, patient.email].filter(Boolean)
  const points = faceMapPoints(overview?.plan)

  useEffect(() => {
    if (!menu) return
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !actions.current?.contains(e.target)) setMenu(false)
    }
    document.addEventListener('keydown', close)
    document.addEventListener('pointerdown', close)
    return () => {
      document.removeEventListener('keydown', close)
      document.removeEventListener('pointerdown', close)
    }
  }, [menu])

  return (
    <header className={`patient-band ${compact ? 'compact' : ''}`.trim()}>
      <div className="patient-head violet">
        <button className="icon-btn back" onClick={() => navigate('/pacientes')} aria-label="Voltar para pacientes">
          <ChevronLeft size={20} />
        </button>
        <div className="patient-id">
          <h1>{patient.full_name}</h1>
          {(contact.length > 0 || patient.archived_at) && (
            <p className="meta">
              {contact.map((text) => (
                <span key={text}>{text}</span>
              ))}
              {patient.archived_at && <span className="chip warn">Arquivado</span>}
            </p>
          )}
        </div>
        <div ref={actions} className={`patient-actions ${menu ? 'open' : ''}`.trim()}>
          <button className="icon-btn more" aria-expanded={menu} aria-label="Mais opções" onClick={() => setMenu(!menu)}>
            <Ellipsis size={20} />
          </button>
          <div className="patient-menu" onClick={() => setMenu(false)}>
            <Link className="btn ghost small" to={`/pacientes/${patient.id}/ficha`} state={{ from: pathname }}>
              <FileText size={16} /> Ficha completa
            </Link>
            {!patient.anonymized_at && (
              <button className="btn ghost small" onClick={onEdit}>
                <UserPen size={16} /> Editar dados
              </button>
            )}
            {patient.anonymized_at ? (
              <button className="btn ghost small" onClick={onReveal}>
                <Eye size={16} /> Mostrar dados
              </button>
            ) : (
              <button className="btn ghost small" onClick={onHide}>
                <EyeOff size={16} /> Ocultar dados
              </button>
            )}
            {patient.archived_at ? (
              <button className="btn ghost small" onClick={onUnarchive}>
                <ArchiveRestore size={16} /> Reativar
              </button>
            ) : (
              <button className="btn ghost small" onClick={onArchive}>
                <Archive size={16} /> Arquivar
              </button>
            )}
          </div>
        </div>
        <ClinicalAlerts overview={overview} patientId={patient.id} />
        {!compact && (overview ? <Facts overview={overview} /> : <div className="patient-facts" aria-hidden="true" />)}
        {!compact && (
          <LineFace
            className="patient-face"
            points={points}
            title={points.length ? `Rosto com os pontos do plano mais recente: ${points.length}` : undefined}
          />
        )}
      </div>
      <Steps overview={overview} />
    </header>
  )
}
