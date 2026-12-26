import { useEffect, useState } from 'react'
import LineFace from '../components/LineFace'
import { LINE_FACE_BOX } from '../planning/lineFace'
import { formatAmount, treatmentColor } from '../planning/regions'
import { NARROW, useMedia } from '../components/useMedia'
import { OPTIONS, SPOTS, nearest } from './journey'

const { width: W, height: H } = LINE_FACE_BOX
// Onde a linha de chamada termina e a etiqueta começa, em fração do desenho.
const EDGE = 0.87
// Cabelo, sobrancelhas, base do nariz e queixo: os limites dos terços.
const THIRDS = [0.228, 0.43, 0.655, 0.876]

/** Uma chamada por tratamento, saindo do ponto mais à direita dele, espaçadas para as etiquetas não se tocarem. */
function callouts(journey, points, narrow) {
  const rows = journey
    .map((item) => ({ item, from: points.filter((p) => p.treatment === item.key).reduce((a, b) => (b.x > a.x ? b : a)) }))
    .sort((a, b) => a.from.y - b.from.y)
  const gap = narrow ? 0.19 : 0.115 // no celular o rosto é menor, e a letra não
  let floor = narrow ? 0.16 : 0.24
  return rows.map((row, i) => {
    const y = Math.min(Math.max(row.from.y, floor), 0.86 - (rows.length - 1 - i) * gap)
    floor = y + gap
    return { ...row, y }
  })
}

/** O rosto tocável, preso ao lado da folha. `step` é a etapa à vista: muda o enquadramento e o que as etiquetas dizem. */
export default function FaceStage({ step, points, journey, tag, treatment, onTreatment, onMark }) {
  const narrow = useMedia(NARROW)
  const [drawing, setDrawing] = useState(true)
  const [said, setSaid] = useState('')
  const last = points.at(-1)
  const labels = tag ? callouts(journey, points, narrow) : []

  useEffect(() => {
    const timer = setTimeout(() => setDrawing(false), 2400)
    return () => clearTimeout(timer)
  }, [])

  function mark(spot) {
    const now = points.find((p) => p.id === spot.id)
    const option = OPTIONS.find((o) => o.key === treatment)
    setSaid(now?.treatment === treatment ? `${spot.name}: ponto retirado` : `${spot.name}: ${option.label}, ${formatAmount(option.initial)} ${option.unit}`)
    onMark(spot.id)
  }

  function tap(e) {
    if (e.target.closest('button')) return
    const box = e.currentTarget.getBoundingClientRect()
    const spot = nearest((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height)
    if (spot) mark(spot)
  }

  return (
    <div className="lp-stage violet" data-step={step}>
      <div className="lp-portrait" style={{ '--px': `${(last?.x ?? 0.5) * 100}%`, '--py': `${(last?.y ?? 0.5) * 100}%` }} onClick={tap}>
        <LineFace size={narrow ? 'medium' : 'large'} draw={drawing}>
          <g className="lp-thirds">
            {THIRDS.map((y) => (
              <path key={y} d={`M96 ${y * H}H652`} />
            ))}
          </g>
          {SPOTS.filter((s) => !points.some((p) => p.id === s.id)).map((s) => (
            <circle key={s.id} className="lp-spot" cx={s.x * W} cy={s.y * H} r={narrow ? 11 : 8} />
          ))}
          <g className="lp-leads">
            {labels.map(({ item, from, y }) => (
              <path key={item.key} d={`M${from.x * W} ${from.y * H}L${(EDGE - 0.07) * W} ${y * H}H${(EDGE - 0.012) * W}`} />
            ))}
          </g>
          {points.map((p) => (
            <circle key={p.id} className="lf-point" r={narrow ? 17 : 11} style={{ transform: `translate(${p.x * W}px, ${p.y * H}px)`, fill: treatmentColor(p.treatment), '--i': 0 }} />
          ))}
        </LineFace>
        <div className="lp-hits" role="group" aria-label="Pontos do rosto">
          {SPOTS.map((s) => {
            const point = points.find((p) => p.id === s.id)
            return (
              <button
                key={s.id}
                type="button"
                style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}
                aria-pressed={Boolean(point)}
                aria-label={point ? `${s.name}, ${point.label}` : s.name}
                onClick={() => mark(s)}
              />
            )
          })}
        </div>
        {labels.map(({ item, y }) => (
          <p key={item.key} className="lp-tag" style={{ left: `${EDGE * 100}%`, top: `${y * 100}%` }}>
            <span>{item.label}</span>
            {tag(item)}
          </p>
        ))}
      </div>

      <div className="lp-tray">
        <p className="lp-said" aria-live="polite">
          {said || 'Toque no rosto para marcar um ponto'}
        </p>
        <div className="lp-options" role="group" aria-label="Tratamento do próximo ponto">
          {OPTIONS.map((o) => (
            <button key={o.key} type="button" aria-pressed={treatment === o.key} onClick={() => onTreatment(o.key)}>
              <i style={{ background: o.color }} />
              {o.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
