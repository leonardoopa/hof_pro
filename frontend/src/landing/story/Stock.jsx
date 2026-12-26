import { formatAmount } from '../../planning/regions'
import Scene from './Scene'

export default function Stock({ journey }) {
  return (
    <Scene
      id="estoque"
      side="right"
      empty={!journey.length}
      title="O lote certo baixa do estoque."
      text="Ao marcar como aplicado, o saldo muda na hora. Lote vencido ou sem saldo é barrado antes. E, se um lote for recolhido, a lista de quem recebeu já está pronta."
    >
      <ul className="lp-plain">
        {journey.map((j) => (
          <li key={j.key} data-thread={j.key}>
            <span>
              {j.product}, lote {j.lot}, vale até {j.expires}
            </span>
            <b className="num">
              <s>
                <span className="sr-only">Saldo antes: </span>
                {formatAmount(j.balance)}
              </s>{' '}
              <span className="sr-only">Saldo depois: </span>
              {formatAmount(j.left)} {j.unit}
            </b>
          </li>
        ))}
      </ul>
      <p className="lp-note">Lotes e saldos de exemplo.</p>
    </Scene>
  )
}
