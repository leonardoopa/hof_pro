import { Check, ChevronDown, CircleAlert, X } from 'lucide-react'
import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import LineFace from '../components/LineFace'
import { faceMapPoints } from '../planning/faceMap'
import { hhmm } from './dates'
import { closedRun, nowPosition, visitState } from './queue'

const ICONS = { done: Check, ok: Check, todo: CircleAlert, off: X }

function Row({ id, open, inline, tone, className = '', children, detail }) {
  return (
    <li id={`fila-${id}`} className={`queue-item ${open ? 'open' : ''}`.trim()}>
      <Link
        to={open && inline ? '?item=nenhum' : `?item=${id}`}
        className={`queue-row ${tone} ${className}`.trim()}
        aria-current={open || undefined}
        aria-expanded={inline ? open : undefined}
      >
        {children}
      </Link>
      {inline && open && detail}
    </li>
  )
}

function State({ state }) {
  const Icon = ICONS[state.tone]
  return (
    <span className="queue-state">
      {Icon && <Icon size={15} strokeWidth={2.2} aria-hidden="true" />}
      {state.text}
    </span>
  )
}

/** Atendimentos do dia em ordem, com a marca do agora entre eles. No celular os encerrados do começo do dia ficam recolhidos. */
export function VisitQueue({ visits, now, selected, inline, detail }) {
  const [showClosed, setShowClosed] = useState(false)
  const mark = nowPosition(visits, now)
  const folded = inline && !showClosed ? closedRun(visits, selected) : 0
  const nowMark = (
    <li className="queue-now">
      <span className="sr-only">Agora são </span>
      {hhmm(now)}
    </li>
  )
  return (
    <ol className="queue" aria-label="Atendimentos de hoje">
      {folded > 0 && (
        <li className="queue-folded">
          <button type="button" className="btn ghost small" onClick={() => setShowClosed(true)}>
            <ChevronDown size={16} aria-hidden="true" /> Mostrar {folded} encerrados
          </button>
        </li>
      )}
      {visits.map((visit, i) => {
        if (i < folded) return null
        const state = visitState(visit, now)
        return (
          <Fragment key={visit.id}>
            {i === mark && nowMark}
            <Row id={visit.id} open={selected === String(visit.id)} inline={inline} tone={state.tone} detail={detail}>
              <span className="figure queue-time">{hhmm(visit.starts_at)}</span>
              <LineFace size="mini" points={faceMapPoints(visit.overview?.plan)} />
              <span className="queue-who">
                <strong>{visit.name}</strong>
                <span className="queue-what">
                  <span>{visit.kind || (visit.patient_id ? 'Sem procedimento' : 'Paciente novo')}</span>
                  <State state={state} />
                </span>
              </span>
            </Row>
          </Fragment>
        )
      })}
      {mark === visits.length && nowMark}
    </ol>
  )
}

/** O que cabe entre um atendimento e outro. */
export function TaskQueue({ tasks, selected, inline, detail }) {
  return (
    <ul className="queue" aria-label="Entre um atendimento e outro">
      {tasks.map((task) => (
        <Row key={task.id} id={task.id} open={selected === task.id} inline={inline} tone="task" detail={detail}>
          <span className="queue-who">
            <strong>{task.title}</strong>
            <span>{task.detail}</span>
          </span>
        </Row>
      ))}
    </ul>
  )
}
