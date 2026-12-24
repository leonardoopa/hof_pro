import { formatAmount } from '../planning/regions'
import { lotState, remains, validity } from './stock'
import { STATE_ICONS } from './ProductSection'

/** O que pede ação primeiro: lote vencido que ainda tem saldo e, depois, o que está para vencer. Some quando não há nada. */
export default function AttentionList({ alerts, onOpen }) {
  const lots = [...alerts.expired, ...alerts.expiring]
  if (!lots.length) return null
  return (
    <section className="stock-attention" aria-labelledby="estoque-atencao">
      <h2 id="estoque-atencao">Precisam de atenção</h2>
      <ul>
        {lots.map((lot) => {
          const { tone } = lotState(lot, alerts.window_days)
          const Icon = STATE_ICONS[tone]
          return (
            <li key={lot.id} className={tone}>
              <Icon size={21} strokeWidth={1.9} aria-hidden="true" />
              <div>
                <strong>{lot.product_label}</strong>
                <span>
                  Lote {lot.number} <b>{validity(lot)}</b>
                </span>
              </div>
              <p>
                {remains(lot.balance)}{' '}
                <span className="figure">
                  {formatAmount(lot.balance)} {lot.unit}
                </span>
              </p>
              {lot.expired && (
                <button type="button" className="btn small" aria-label={`Ajustar saldo do lote ${lot.number}`} onClick={() => onOpen('adjust', lot)}>
                  Ajustar saldo
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
