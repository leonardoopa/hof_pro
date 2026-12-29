import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useOutletContext } from 'react-router-dom'
import { NARROW, useMedia } from '../components/useMedia'
import PatientFacts from './PatientFacts'
import { nextStep, stepNotes, STEPS, stepStates } from './patientSteps'

/** Entrada da ficha no celular: quando a pessoa vem, quando veio e as etapas, cada uma com o que falta nela. No computador as
    etapas já estão nas abas do cabeçalho, e a ficha abre na anamnese. */
export default function PatientHome() {
  const { patient, overview, onBook } = useOutletContext()
  const narrow = useMedia(NARROW)
  const [entry] = useState(narrow) // vale a tela de quando a ficha abriu: virar o celular de lado não leva a outro lugar
  if (!entry) return <Navigate to="anamnese" replace />
  const hidden = Boolean(patient.anonymized_at)
  const [states, notes, next] = [stepStates(overview), stepNotes(overview, hidden), nextStep(overview, hidden)]
  return (
    <>
      {narrow && <PatientFacts overview={overview} onBook={onBook} />}
      {/* de lado, as abas do cabeçalho já são as "Etapas do atendimento" */}
      <nav className="step-rows" aria-label={narrow ? 'Etapas do atendimento' : 'O que falta em cada etapa'}>
        {STEPS.map(({ to, label }) => (
          <Link key={to} to={to} className={to === next ? 'next' : undefined}>
            <strong>{label}</strong>{' '}
            <span className={`step-note ${states[to]?.level ?? ''}`.trim()}>
              {to === next && 'Próximo passo: '}
              {notes[to]}
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        ))}
      </nav>
    </>
  )
}
