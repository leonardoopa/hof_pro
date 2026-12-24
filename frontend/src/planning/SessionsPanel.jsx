import { Layers2, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import LineFace from '../components/LineFace'
import { useDismiss } from '../components/useDismiss'
import { faceMapPoints } from './faceMap'
import { byTreatment, formatAmount } from './regions'
import { sessionDay, sessionState } from './sessions'

const doses = (points) => byTreatment(points).map((t) => `${t.label} ${formatAmount(t.amount)} ${t.unit}`)

/** Sessões anteriores do paciente, por cima do fundo: reaproveitar os pontos ou vê-los por baixo dos de agora. */
export default function SessionsPanel({ sessions, underId, onUnder, onUse, onClose }) {
  const box = useRef(null)
  useDismiss(box, true, onClose, { outside: false })
  useEffect(() => box.current.focus(), [])
  return (
    <section ref={box} className="sessions-panel" aria-label="Sessões anteriores" role="region" tabIndex={-1}>
      <header>
        <h3>Sessões anteriores</h3>
        <button type="button" className="icon-btn plain" onClick={onClose} aria-label="Fechar as sessões anteriores">
          <X size={18} />
        </button>
      </header>
      <ul>
        {sessions.map((session) => (
          <li key={session.id}>
            <div className="session-face violet">
              <LineFace size="small" points={faceMapPoints(session)} />
            </div>
            <div className="session-text">
              <h4 className="figure">{sessionDay(session)}</h4>
              <p className="muted">{sessionState(session)}</p>
              {session.title && <p>{session.title}</p>}
              {doses(session.points).map((dose) => (
                <p key={dose} className="num">
                  {dose}
                </p>
              ))}
            </div>
            <div className="session-actions">
              <button type="button" className="btn small soft" onClick={() => onUse(session)}>
                Usar estes pontos
              </button>
              <button type="button" className="btn small" aria-pressed={underId === session.id} onClick={() => onUnder(session)}>
                <Layers2 size={15} /> Ver por baixo
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
