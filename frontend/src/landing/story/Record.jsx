import { formatBRL } from '../../finance/money'
import Scene from './Scene'

export default function Record({ points, journey }) {
  const count = `${points.length} ${points.length === 1 ? 'ponto' : 'pontos'}`
  return (
    <Scene
      id="ficha"
      side="center"
      title={points.length ? `Tudo isso saiu de ${count} no rosto.` : 'Marque um ponto no rosto e a ficha se monta aqui.'}
    >
      {points.length > 0 && (
        <p>
          {journey.map((j) => `Lote ${j.lot}`).join(', ')}, termo assinado e orçamento de {formatBRL(journey.reduce((sum, j) => sum + j.total, 0))}.
        </p>
      )}
    </Scene>
  )
}
