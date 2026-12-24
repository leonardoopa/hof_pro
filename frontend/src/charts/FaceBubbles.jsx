import LineFace from '../components/LineFace'
import { LINE_FACE_BOX } from '../planning/lineFace'
import { regionLabel, regionOf, treatmentColor, treatmentOf } from '../planning/regions'

const pct = (n, of) => `${(n / of) * 100}%`

/**
 * Onde o mês aconteceu, no rosto: um círculo por região e tratamento, com a área proporcional às aplicações
 * (bubblesOf). lit = região em destaque; over = círculo sob o ponteiro, que mostra o próprio valor.
 */
export default function FaceBubbles({ bubbles, title, lit, over, onOver }) {
  const { width: W, height: H } = LINE_FACE_BOX
  const tip = bubbles.find((b) => b.key === over)
  return (
    <div className="bubbles">
      <LineFace size="large" title={title}>
        {bubbles.map((b) => (
          <g key={b.key} style={{ transform: `translate(${b.x}px, ${b.y}px)` }}>
            <circle
              r={b.r}
              data-region={b.region}
              className={`bubble ${lit && lit !== b.region ? 'quiet' : ''}`.trim()}
              style={{ fill: treatmentColor(b.treatment) }}
              onPointerEnter={() => onOver(b)}
              onPointerLeave={() => onOver(null)}
            />
          </g>
        ))}
      </LineFace>
      {tip && (
        <p className="bubble-tip" style={{ left: pct(tip.x, W), top: pct(tip.y - tip.r, H) }}>
          <strong>
            {tip.count} de {treatmentOf(tip.treatment).key === 'botox' ? 'Botox' : treatmentOf(tip.treatment).label.toLowerCase()}
          </strong>
          {regionLabel(tip.region)}
          {regionOf(tip.region)?.bilateral ? ', nos dois lados' : ''}
        </p>
      )}
    </div>
  )
}
