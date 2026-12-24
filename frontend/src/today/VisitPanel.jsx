import { Check, MessageCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import ClinicalAlerts from '../components/ClinicalAlerts'
import LineFace from '../components/LineFace'
import { faceMapPoints } from '../planning/faceMap'
import { byTreatment, formatAmount } from '../planning/regions'
import { waLink } from '../returns/message'
import { confirmMessage } from './confirm'
import { ddmmyyyy, hhmm } from './dates'
import { checklist, visitState } from './queue'

function Checklist({ visit, now }) {
  const rows = checklist(visit, now)
  if (!rows.length) return null
  return (
    <div className="visit-before">
      <h3 id="antes">Antes de começar</h3>
      <ul aria-labelledby="antes">
        {rows.map((row) => (
          <li key={row.text} className={row.done ? 'done' : 'todo'}>
            {row.done ? <Check size={16} strokeWidth={2.4} aria-hidden="true" /> : <i aria-hidden="true" />}
            <span>{row.text}</span>
            {row.to && <Link to={row.to}>{row.action}</Link>}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Rosto com os pontos do plano. A legenda diz de quando são e quanto de cada produto. */
function FaceMap({ plan }) {
  const points = faceMapPoints(plan)
  const count = `${points.length} ${points.length === 1 ? 'ponto' : 'pontos'}`
  return (
    <figure className="visit-face">
      <LineFace points={points} title={points.length ? `Rosto com ${count} do plano mais recente` : undefined} />
      {points.length > 0 && (
        <figcaption>
          <span>{plan.applied_at ? `Aplicado em ${ddmmyyyy(plan.applied_at)}` : `Plano de ${ddmmyyyy(plan.created_at)}`}</span>
          <ul>
            {byTreatment(plan.points).map((t) => (
              <li key={t.key}>
                <i className="t-dot" style={{ background: t.color }} aria-hidden="true" />
                {t.label} {formatAmount(t.amount)} {t.unit}
              </li>
            ))}
          </ul>
        </figcaption>
      )}
    </figure>
  )
}

/** O atendimento aberto, no campo violeta: quem é, o que não pode passar, o que falta e o rosto com o plano. */
export default function VisitPanel({ visit, now, busy, onStatus, onConvert, onEdit }) {
  const { overview, patient_id: patientId } = visit
  const { tone } = visitState(visit, now)
  const ahead = tone === 'wait' || tone === 'ok'
  const message = tone === 'wait' && !visit.hidden ? waLink(visit.phone, confirmMessage(visit, now)) : ''
  const status = (value, label) => (
    <button type="button" className="btn" disabled={busy} onClick={() => onStatus(visit, value)}>
      {label}
    </button>
  )
  return (
    <section className="visit violet" aria-label={`${visit.name}, ${hhmm(visit.starts_at)}`}>
      <header className="visit-head">
        <p className="figure visit-time">
          {hhmm(visit.starts_at)} <span>até {hhmm(visit.ends_at)}</span>
        </p>
        <h2>{visit.name}</h2>
        <p className="meta">
          {visit.age != null && <span>{visit.age} anos</span>}
          {visit.phone && <span>{visit.phone}</span>}
          {visit.kind && <span className="visit-kind">{visit.kind}</span>}
        </p>
      </header>

      <div className="visit-body">
        {overview && overview.anamnesis !== 'ausente' && <ClinicalAlerts overview={overview} patientId={patientId} />}
        {!patientId && <p className="visit-new">Ainda não tem ficha. Cadastre para preencher a anamnese e planejar.</p>}
        {visit.notes && <p className="visit-notes">{visit.notes}</p>}
        {tone !== 'done' && tone !== 'off' && <Checklist visit={visit} now={now} />}
        <div className="visit-actions">
          {patientId ? (
            <Link className="btn primary" to={`/pacientes/${patientId}/anamnese`}>
              Abrir ficha
            </Link>
          ) : (
            <button type="button" className="btn primary" disabled={busy} onClick={() => onConvert(visit)}>
              Cadastrar como paciente
            </button>
          )}
          {message && (
            <a className="btn" href={message} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={17} aria-hidden="true" /> Pedir confirmação
            </a>
          )}
          {tone === 'wait' && status('confirmado', 'Já confirmou')}
          {(tone === 'now' || tone === 'todo') && status('realizado', 'Compareceu')}
          {(tone === 'now' || tone === 'todo') && status('faltou', 'Faltou')}
          {tone === 'done' && patientId && (
            <Link className="btn" to={`/pacientes/${patientId}/resumo`}>
              Orientações de cuidado
            </Link>
          )}
          {!visit.hidden && (
            <button type="button" className="btn ghost" onClick={() => onEdit(visit)}>
              {ahead ? 'Mudar horário' : 'Editar horário'}
            </button>
          )}
        </div>
      </div>
      <FaceMap plan={overview?.plan} />
    </section>
  )
}
