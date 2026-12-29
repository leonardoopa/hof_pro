import { Link } from 'react-router-dom'
import { barShare } from './scale'

/**
 * Tabela que também é gráfico: os meses nas colunas e, em cada linha, uma medida com a própria escala, a barra em cima do
 * número. columns: [{ key, short, name, to, note }]; rows: [{ key, label, values, format }].
 */
export default function Columns({ columns, rows, current, label }) {
  return (
    <table className="columns" aria-label={label} style={{ '--n': columns.length }}>
      <thead>
        <tr>
          <td />
          {columns.map((c) => (
            <th key={c.key} scope="col" className={c.key === current ? 'is-current' : ''}>
              <Link to={c.to} replace aria-label={c.name} aria-current={c.key === current ? 'true' : undefined}>
                {c.short}
                {c.note && <small>{c.note}</small>}
              </Link>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const max = Math.max(0, ...row.values)
          return (
            <tr key={row.key}>
              <th scope="row">{row.label}</th>
              {columns.map((c, i) => (
                <td key={c.key} className={c.key === current ? 'is-current' : ''}>
                  <i style={{ '--h': barShare(row.values[i], max) }} />
                  <span className="figure" title={row.title?.(row.values[i])}>
                    {row.format(row.values[i])}
                  </span>
                </td>
              ))}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
