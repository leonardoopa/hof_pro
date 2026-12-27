import { TriangleAlert } from 'lucide-react'
import { useMedia } from '../../components/useMedia'
import { describeTotals, formatAmount, totalsOf } from '../../planning/regions'
import { rowsOf } from '../journey'
import { scanAt } from '../stage/storyline'
import Scene from './Scene'
import './plan.css'

/** `fresh` são os pontos marcados com o plano à vista: a linha deles já entra acesa. */
export default function Plan({ points, fresh }) {
  const short = useMedia('(max-height: 760px), (max-width: 900px) and (max-height: 1240px)')
  // Ficam os últimos marcados, na ordem em que a malha desce. Os quatro pontos da chegada cabem sempre, linha por linha.
  const { shown, more } = rowsOf([...points].reverse(), short ? 4 : 6)
  const rows = shown.map((p) => ({ ...p, at: scanAt(p) })).sort((a, b) => a.at - b.at)
  const totals = totalsOf(points)
  const risky = points.findLast((p) => p.risk)
  return (
    <Scene
      id="plano"
      className="lp-plan"
      empty={!points.length}
      title="Toque no rosto e o ponto está marcado."
      text="O ponto guarda região, tratamento e quantidade. Técnica, profundidade e lote entram no mesmo lugar."
    >
      <ul>
        {rows.map((p) => (
          <li key={p.id} style={{ '--at': fresh.includes(p.id) ? -1 : p.at.toFixed(3) }}>
            <i style={{ background: `var(--t-${p.treatment})` }} />
            <span>{p.name}</span>
            <span>{p.label}</span>
            <b className="num">
              {formatAmount(p.amount)} {p.unit}
            </b>
          </li>
        ))}
        {more > 0 && <li className="more">e mais {more} pontos</li>}
      </ul>
      <p className="lp-sum">
        {describeTotals(totals)} em {totals.areas} {totals.areas === 1 ? 'região' : 'regiões'}
      </p>
      {risky && (
        <p className="lp-risk">
          <TriangleAlert size={18} aria-hidden="true" />
          <span>
            <b>
              <i>Risco: </i>
              {risky.name}.
            </b>{' '}
            <span>{risky.risk}</span>
          </span>
        </p>
      )}
    </Scene>
  )
}
