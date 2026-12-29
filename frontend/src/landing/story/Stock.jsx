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
    list.current.querySelectorAll('.now').forEach((now, i) => {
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
          <li key={j.key} data-fly={j.key} style={{ '--i': i }}>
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
                  <span>Saldo </span>
                  <s>
                    {formatAmount(j.balance)} {j.unit}
                  </s>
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
