import { formatBRL } from '../../finance/money'
import Scene from './Scene'

export default function Budget({ journey }) {
  return (
    <Scene
      id="orcamento"
      side="right"
      empty={!journey.length}
      title="O orçamento sai preenchido do plano."
      text="Os itens vêm com a sua tabela, por região ou por terço do rosto. Receba em partes e estorne quando precisar, sem apagar nada."
    >
      <ul className="lp-plain">
        {journey.map((j) => (
          <li key={j.key}>
            <span>
              {j.label}, {j.areas.join(', ')}
            </span>
            <b className="num">{formatBRL(j.total)}</b>
          </li>
        ))}
        <li>
          <span>Total</span>
          <b className="num">{formatBRL(journey.reduce((sum, j) => sum + j.total, 0))}</b>
        </li>
      </ul>
      <p className="lp-note">Preços de exemplo. No sistema, valem os seus.</p>
    </Scene>
  )
}
