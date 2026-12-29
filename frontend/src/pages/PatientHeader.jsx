import { Archive, ArchiveRestore, Check, ChevronLeft, Ellipsis, Eye, EyeOff, FileText, UserPen } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import ClinicalAlerts from '../components/ClinicalAlerts'
import LineFace from '../components/LineFace'
import { NARROW, useMedia } from '../components/useMedia'
import { faceMapPoints } from '../planning/faceMap'
import { ageFrom } from './age'
import { formatCpf } from './cpf'
import PatientFacts from './PatientFacts'
import { STEPS, stepStates } from './patientSteps'

/** Etapas numa linha só. Em tela média a linha rola e a etapa aberta é trazida para a vista. */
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

/** Alto da ficha, no campo violeta. No planejamento ele encolhe: ali o rosto grande é o da própria tela. No celular é sempre
    curto: quem é, em que etapa se está e os alertas. As etapas ficam na entrada da ficha (PatientHome). */
export default function PatientHeader({ patient, overview, onBook, onEdit, onHide, onReveal, onArchive, onUnarchive }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const narrow = useMedia(NARROW)
  const step = STEPS.find(({ to }) => pathname.endsWith(`/${to}`))
  const inStep = narrow && step
  const compact = narrow || step?.to === 'planejamento'
  const [menu, setMenu] = useState(false)
  const actions = useRef(null)
  const age = ageFrom(patient.birth_date)
  const contact = [age != null && `${age} anos`, patient.cpf && `CPF ${formatCpf(patient.cpf)}`, patient.phone, patient.email].filter(Boolean)
  const points = faceMapPoints(overview?.plan)
  const face = points.length ? `Rosto com os pontos do plano mais recente: ${points.length}` : undefined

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
    <header className={`patient-band ${compact ? 'compact' : ''} ${narrow ? 'narrow' : ''}`.trim()}>
      <div className="patient-head violet">
        <button
          className="icon-btn back"
          onClick={() => navigate(inStep ? `/pacientes/${patient.id}` : '/pacientes')}
          aria-label={inStep ? 'Voltar para a ficha' : 'Voltar para pacientes'}
        >
          <ChevronLeft size={20} />
        </button>
        {narrow && !step && <LineFace className="patient-mini" size="small" points={points} title={face} />}
        <div className="patient-id">
          <h1>{patient.full_name}</h1>
          {inStep && <p className="patient-step">{step.label}</p>}
          {!inStep && (contact.length > 0 || patient.archived_at) && (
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
        {!compact && <PatientFacts overview={overview} onBook={onBook} />}
        {!compact && <LineFace className="patient-face" points={points} title={face} />}
      </div>
      {!narrow && <Steps overview={overview} />}
    </header>
  )
}
