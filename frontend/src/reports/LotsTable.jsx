import { fmtDate } from '../planning/technique'

const quantity = (value, unit) => `${Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${unit}`

/** Uma linha por produto, com o total, e embaixo dela os lotes que saíram. usage: { by_product, by_lot }. */
export default function LotsTable({ usage, label }) {
  return (
    <table className="table stack lots" aria-label={label}>
      <thead>
        <tr>
          <th scope="col">Produto e lote</th>
          <th scope="col">Validade</th>
          <th scope="col" className="num">Usado</th>
          <th scope="col" className="num">Saldo do lote</th>
          <th scope="col" className="num">Aplicações</th>
        </tr>
      </thead>
      {usage.by_product.map((p) => (
        <tbody key={`${p.product_id}-${p.unit}`}>
          <tr className="lots-product">
            <th scope="row">{p.product_label}</th>
            <td />
            <td className="num main-value" data-label="Usado">{quantity(p.total, p.unit)}</td>
            <td />
            <td className="num" data-label="Aplicações">{p.applications}</td>
          </tr>
          {usage.by_lot
            .filter((l) => l.product_id === p.product_id && l.unit === p.unit)
            .map((l) => (
              <tr key={l.lot_id} className="lots-lot">
                <th scope="row">Lote {l.lot_number}</th>
                <td data-label="Validade">{l.expires_on ? fmtDate(l.expires_on) : 'Sem data'}</td>
                <td className="num main-value" data-label="Usado">{quantity(l.total, l.unit)}</td>
                <td className="num" data-label="Saldo do lote">{l.balance == null ? '' : quantity(l.balance, l.unit)}</td>
                <td className="num" data-label="Aplicações">{l.applications}</td>
              </tr>
            ))}
        </tbody>
      ))}
    </table>
  )
}
