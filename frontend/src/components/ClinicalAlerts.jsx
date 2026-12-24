import { ClipboardList, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'

const MAX = 90
const short = (text) => (text.length > MAX ? `${text.slice(0, MAX).trimEnd()}…` : text)

/**
 * O que a anamnese diz e precisa ser visto antes de aplicar. Anamnese ausente não é "sem alertas": o aviso leva até ela.
 * Enquanto a visão geral não chega (overview nulo), guarda o lugar da linha. full: num documento a resposta sai inteira.
 */
export default function ClinicalAlerts({ overview, patientId, full = false }) {
  if (!overview) return <div className="clinical-alerts" aria-hidden="true" />
  if (overview.anamnesis === 'ausente') {
    return (
      <div className="clinical-alerts">
        <Link className="chip warn" to={`/pacientes/${patientId}/anamnese`}>
          <ClipboardList size={15} /> Anamnese não preenchida
        </Link>
      </div>
    )
  }
  if (!overview.alerts.length) return <p className="clinical-alerts none">Nenhum alerta na anamnese</p>
  return (
    <ul className="clinical-alerts" aria-label="Alertas clínicos">
      {overview.alerts.map((alert) => (
        <li key={alert.key} className={`chip ${alert.level === 'alergia' ? 'danger' : 'warn'}`}>
          <TriangleAlert size={15} aria-hidden="true" />
          <span>
            {alert.label} {alert.detail && <b>{full ? alert.detail : short(alert.detail)}</b>}
          </span>
        </li>
      ))}
    </ul>
  )
}
