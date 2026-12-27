import { useRef } from 'react'
import { useMedia } from '../../components/useMedia'
import { formatAmount } from '../../planning/regions'
import { mix, span } from '../stage/timeline'
import { useFrame } from './frames'
import Scene from './Scene'
import './stock.css'

const running = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** O saldo no instante `t`: parte do valor de antes e para no de depois. */
function balanceAt({ balance, left, unit }, t) {
  const k = span(t, 0.4, 0.75)
  return `${k === 0 ? formatAmount(balance) : k === 1 ? formatAmount(left) : running(mix(balance, left, k))} ${unit}`
}

export default function Stock({ journey }) {
  const list = useRef(null)
  const low = useMedia('(orientation: landscape) and (max-height: 740px)')
  const strips = low || journey.length > 2

  useFrame(({ scene, scenes }) => {
    if (scene !== 'estoque' || !list.current) return
    // Os fios deste quadro já estão desenhados: cada um começa no ponto de onde a etiqueta dele sai.
    const threads = list.current.closest('.lp-stage').querySelectorAll('.lp-face path')
    const labels = [...list.current.children]
    const ways = labels.map((el, i) => {
      const { x, y } = threads[i].getPointAtLength(0)
      return [x - el.offsetLeft - el.offsetWidth / 2, y - el.offsetTop - el.offsetHeight / 2]
    })
    labels.forEach((el, i) => {
      el.style.setProperty('--ox', `${ways[i][0].toFixed(1)}px`)
      el.style.setProperty('--oy', `${ways[i][1].toFixed(1)}px`)
      const now = el.querySelector('.now')
      const text = balanceAt(journey[i], scenes.estoque.t)
      if (now.textContent !== text) now.textContent = text
    })
  })

  return (
    <Scene
      id="estoque"
      side="right"
      className="lp-stock"
      empty={!journey.length}
      title="O lote certo baixa do estoque."
      text="Ao marcar como aplicado, o saldo muda na hora. Lote vencido ou sem saldo é barrado antes. E, se um lote for recolhido, a lista de quem recebeu já está pronta."
    >
      <ul ref={list} className={strips ? 'strips' : undefined}>
        {journey.map((j, i) => (
          <li key={j.key} style={{ '--i': i }}>
            <div className="lp-paper lp-label">
              <p className="product">
                <i style={{ background: `var(--t-${j.key})` }} />
                {j.product}
              </p>
              <p className="lot">
                <span>Lote </span>
                <b>{j.lot}</b>
              </p>
              <p className="until">Vale até {j.expires}</p>
              <span className="bars" aria-hidden="true" />
              <div className="stub">
                <span className="sr-only">
                  Saldo antes: {formatAmount(j.balance)} {j.unit}. Saldo depois: {formatAmount(j.left)} {j.unit}.
                </span>
                <span aria-hidden="true">
                  Saldo <s>{formatAmount(j.balance)}</s>
                </span>
                <b className="now" aria-hidden="true">{`${formatAmount(j.left)} ${j.unit}`}</b>
              </div>
            </div>
            <span className="tie" data-thread={j.key} />
          </li>
        ))}
      </ul>
      <p className="lp-note">Lotes e saldos de exemplo.</p>
    </Scene>
  )
}
