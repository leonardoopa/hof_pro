import { useEffect, useState } from 'react'
import { api } from '../api/client'
import ErrorList from '../components/ErrorList'
import Modal from '../components/Modal'
import Skeleton from '../components/Skeleton'
import { formatAmount } from '../planning/regions'
import { ddmmyyyy, hhmm } from '../today/dates'
import { count, patientsOf } from './stock'

/** Janela que lê um registro do lote ao abrir e o entrega pronto a `children`. */
function LotWindow({ title, lot, read, onClose, children }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    let live = true
    read(lot.id).then((value) => live && setData(value), (err) => live && setError(err))
    return () => {
      live = false
    }
  }, [read, lot.id])
  return (
    <Modal title={title} onClose={onClose} className="stock-window">
      <ErrorList error={error} />
      {!data && !error && <Skeleton rows={2} />}
      {data && children(data)}
      <div className="modal-actions">
        <button type="button" className="btn" onClick={onClose}>
          Fechar
        </button>
      </div>
    </Modal>
  )
}

const MOVES = { entrada: 'Entrada', ajuste: 'Ajuste', baixa: 'Baixa' }

/** Tudo o que mexeu no saldo do lote, do mais novo ao mais antigo. */
export function HistoryModal({ lot, onClose }) {
  return (
    <LotWindow title={`Histórico do lote ${lot.number}`} lot={lot} read={api.inventory.movements} onClose={onClose}>
      {(moves) => (
        <>
          <p className="muted">{lot.product_label}</p>
          {!moves.length && <p>Nenhuma movimentação registrada neste lote.</p>}
          <ol className="stock-moves">
            {moves.map((m) => (
              <li key={m.id}>
                <strong>
                  {MOVES[m.kind] ?? m.kind} {m.delta > 0 ? '+' : '−'}
                  {formatAmount(Math.abs(m.delta))} {lot.unit}
                </strong>
                <span className="num">
                  saldo {formatAmount(m.balance_after)} {lot.unit}
                </span>
                <span className="meta">
                  <span>
                    {ddmmyyyy(m.created_at)} às {hhmm(m.created_at)}
                  </span>
                  {m.reason && <span>{m.reason}</span>}
                  {m.author && <span>{m.author}</span>}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </LotWindow>
  )
}

/** Quem recebeu o lote, para alerta da Anvisa ou recolhimento do fabricante. */
export function RecallModal({ lot, onClose }) {
  return (
    <LotWindow title={`Pacientes do lote ${lot.number}`} lot={lot} read={api.inventory.recall} onClose={onClose}>
      {({ product, rows }) => {
        const people = patientsOf(rows)
        return (
          <>
            <p className="muted">
              {product}
              {people.length > 0 && `: ${count(people.length, 'paciente', 'pacientes')} e ${count(rows.length, 'aplicação', 'aplicações')}`}
            </p>
            {people.length ? (
              <table className="table stack stock-people">
                <thead>
                  <tr>
                    <th scope="col">Paciente</th>
                    <th scope="col">Telefone</th>
                    <th scope="col">Quando e onde</th>
                    <th scope="col" className="num">
                      Quantidade
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((p) => (
                    <tr key={p.id}>
                      <th scope="row">{p.hidden ? <em>Dados ocultos</em> : p.name}</th>
                      <td>{p.hidden ? null : p.phone || 'Sem telefone'}</td>
                      <td>
                        {p.days.map((day) => (
                          <span key={day.date}>
                            {day.date}: {day.regions}
                            {day.points && <small>{day.points}</small>}
                          </span>
                        ))}
                      </td>
                      <td className="num main-value">
                        {formatAmount(p.total)} {p.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>Nenhum paciente recebeu este lote.</p>
            )}
            <p className="stock-note">A consulta fica registrada na auditoria.</p>
          </>
        )
      }}
    </LotWindow>
  )
}
