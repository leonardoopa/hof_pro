import { useMemo, useState } from 'react'
import FaceBubbles from '../charts/FaceBubbles'
import { bubblesOf } from '../charts/regionBubbles'
import { treatmentColor, TREATMENTS } from '../planning/regions'
import { regionRows } from './month'

const FOLD = 8 // linhas à mostra; o resto abre no botão

/** O mês no rosto: a frase, onde se aplicou e quanto. Passar por uma linha acende os círculos da região, e o contrário. */
export default function MonthMap({ sentence, regions, empty }) {
  const [lit, setLit] = useState(null)
  const [over, setOver] = useState(null)
  const [all, setAll] = useState(false)
  const rows = useMemo(() => regionRows(regions), [regions])
  const bubbles = useMemo(() => bubblesOf(regions), [regions])
  const shown = all || rows.length <= FOLD + 1 ? rows : rows.slice(0, FOLD)
  const legend = TREATMENTS.filter((t) => regions.some((r) => r.treatment === t.key))

  return (
    <section className="month-map violet" aria-label="Onde você aplicou">
      <p className="month-says" role="status">
        {sentence.replaceAll('R$ ', 'R$\u00a0')}
        {empty && <small>As regiões aparecem neste rosto quando um plano é marcado como aplicado.</small>}
      </p>
      <figure>
        <FaceBubbles
          bubbles={bubbles}
          title={rows.length ? 'Rosto com as regiões aplicadas no mês; os números estão na tabela' : undefined}
          lit={lit}
          over={over}
          onOver={(bubble) => {
            setOver(bubble?.key ?? null)
            setLit(bubble?.region ?? null)
          }}
        />
        {legend.length > 0 && (
          <figcaption>
            <ul>
              {legend.map((t) => (
                <li key={t.key}>
                  <i className="t-dot" style={{ '--c': t.color }} /> {t.label}
                </li>
              ))}
            </ul>
            {bubbles.some((b) => b.side !== 'C') && <p>Nas regiões dos dois lados, a conta está dividida por igual.</p>}
          </figcaption>
        )}
      </figure>
      {rows.length > 0 && (
        <div className="month-regions">
          <table aria-label="Aplicações por região">
            <thead className="sr-only">
              <tr>
                <th scope="col">Região</th>
                <th scope="col">Aplicações</th>
              </tr>
            </thead>
            <tbody onPointerLeave={() => setLit(null)}>
              {shown.map((r) => (
                <tr key={r.region} className={lit === r.region ? 'is-lit' : ''} onPointerEnter={() => setLit(r.region)}>
                  <th scope="row">
                    <strong>{r.label}</strong>
                    {r.parts.map((part) => (
                      <small key={part.treatment}>
                        <i className="t-dot" style={{ '--c': treatmentColor(part.treatment) }} /> {part.text}
                      </small>
                    ))}
                  </th>
                  <td className="figure">{r.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length < rows.length && (
            <button type="button" className="btn small" onClick={() => setAll(true)}>
              Mostrar as {rows.length} regiões
            </button>
          )}
        </div>
      )}
    </section>
  )
}
