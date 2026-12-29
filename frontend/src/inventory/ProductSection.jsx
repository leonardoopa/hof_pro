import { Check, ChevronDown, CircleSlash, Clock, TriangleAlert, Users } from 'lucide-react'
import { useId, useState } from 'react'
import ActionMenu from '../components/ActionMenu'
import { KINDS } from '../components/LotFields'
import { useMedia } from '../components/useMedia'
import { formatAmount, treatmentColor } from '../planning/regions'
import { count, level, lotState, validity } from './stock'

export const STATE_ICONS = { ok: Check, soon: Clock, expired: TriangleAlert, spent: CircleSlash }

function LotRow({ lot, soon, narrow, onOpen }) {
  const { tone, text } = lotState(lot, soon)
  const Icon = STATE_ICONS[tone]
  const amount = (value) => `${formatAmount(value)} ${lot.unit}`
  const action = (window, name) => (
    <button type="button" className="btn ghost" aria-label={`${name} do lote ${lot.number}`} onClick={() => onOpen(window, lot)}>
      {name}
    </button>
  )
  return (
    <tr className={tone}>
      <th scope="row">
        Lote <span className="stock-number">{lot.number}</span>
      </th>
      <td className="stock-when">{validity(lot)}</td>
      <td className="stock-state">
        <Icon size={16} strokeWidth={2.2} aria-hidden="true" /> {text}
      </td>
      <td className="stock-level main-value">
        <span className="sr-only">
          Saldo de {amount(lot.balance)}, entrada de {amount(lot.initial_quantity)}
        </span>
        <span aria-hidden="true">
          <i style={{ '--v': level(lot) }} />
          <span>
            {formatAmount(lot.balance)} de {amount(lot.initial_quantity)}
          </span>
        </span>
      </td>
      <td className="stock-actions">
        {!narrow && (
          <button
            type="button"
            className="btn ghost small"
            aria-label={`Pacientes do lote ${lot.number}`}
            title="Pacientes que receberam este lote"
            onClick={() => onOpen('people', lot)}
          >
            <Users size={16} aria-hidden="true" /> Pacientes
          </button>
        )}
        <ActionMenu className="stock-menu" label={`Mais ações do lote ${lot.number}`}>
          {narrow && action('people', 'Pacientes')}
          {action('history', 'Histórico')}
          {action('adjust', 'Ajustar saldo')}
        </ActionMenu>
      </td>
    </tr>
  )
}

/** Um produto: o saldo que dá para usar no alto e um lote por linha. O que já acabou fica recolhido, a não ser que a busca o ache. */
export default function ProductSection({ group, soon, onOpen, onActive }) {
  const { product, label, total, stocked, empty, byLot } = group
  const [withEmpty, setWithEmpty] = useState(false)
  const narrow = useMedia('(max-width: 700px)') // sem lugar para o botão com texto: tudo vai para o menu
  const title = useId()
  const kind = KINDS.find((k) => k.key === product.kind)
  const lots = withEmpty || byLot ? [...stocked, ...empty] : stocked
  const finished = count(empty.length, 'lote sem saldo', 'lotes sem saldo')

  return (
    <section className={`stock-product ${product.active ? '' : 'is-off'}`.trim()} aria-labelledby={title}>
      <header>
        <div>
          <h2 id={title}>{label}</h2>
          <p className="meta">
            {!product.active && <strong>Desativado</strong>}
            <span>
              <i className="t-dot" style={{ '--c': treatmentColor(kind?.treatment) }} /> {kind?.label ?? product.kind}
            </span>
            {product.anvisa_registration && <span>Anvisa {product.anvisa_registration}</span>}
          </p>
        </div>
        <p className={`stock-total ${total ? '' : 'none'}`.trim()}>
          <span>saldo</span>{' '}
          <span className="figure">
            {formatAmount(total)} {product.unit}
          </span>
        </p>
        {product.active ? (
          <ActionMenu className="stock-menu" label={`Mais ações de ${label}`}>
            <button type="button" className="btn ghost" aria-label={`Desativar ${label}`} onClick={() => onActive(product, false)}>
              Desativar
            </button>
          </ActionMenu>
        ) : (
          <button type="button" className="btn small" aria-label={`Reativar ${label}`} onClick={() => onActive(product, true)}>
            Reativar
          </button>
        )}
      </header>

      {lots.length > 0 && (
        <table className="table stack stock-lots" aria-label={`Lotes de ${label}`}>
          <colgroup>
            <col />
            <col className="col-when" />
            <col className="col-state" />
            <col className="col-level" />
            <col className="col-actions" />
          </colgroup>
          <thead className="sr-only">
            <tr>
              <th scope="col">Lote</th>
              <th scope="col">Validade</th>
              <th scope="col">Situação</th>
              <th scope="col">Saldo</th>
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {lots.map((lot) => (
              <LotRow key={lot.id} lot={lot} soon={soon} narrow={narrow} onOpen={onOpen} />
            ))}
          </tbody>
        </table>
      )}
      {!stocked.length && !byLot && (
        <p className="stock-none">{empty.length ? 'Nenhum lote com saldo.' : 'Nenhum lote ainda. Registre o primeiro em Entrada de lote.'}</p>
      )}
      {empty.length > 0 && !byLot && (
        <button type="button" className={`btn ghost small stock-fold ${withEmpty ? 'open' : ''}`.trim()} aria-label={`${withEmpty ? 'Esconder' : 'Mostrar'} ${finished} de ${label}`} onClick={() => setWithEmpty(!withEmpty)}>
          <ChevronDown size={16} aria-hidden="true" /> {withEmpty ? 'Esconder' : 'Mostrar'} {finished}
        </button>
      )}
    </section>
  )
}
