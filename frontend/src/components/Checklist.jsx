import { Check } from 'lucide-react'
import { useId } from 'react'
import { Link } from 'react-router-dom'

/** O que já está certo e o que falta, com o caminho ao lado. rows: { text, done, action, to | onAction }. */
export default function Checklist({ title, rows }) {
  const id = useId()
  if (!rows.length) return null
  return (
    <div className="checklist">
      <h3 id={id}>{title}</h3>
      <ul aria-labelledby={id}>
        {rows.map((row) => (
          <li key={row.text} className={row.done ? 'done' : 'todo'}>
            {row.done ? <Check size={16} strokeWidth={2.4} aria-hidden="true" /> : <i aria-hidden="true" />}
            <span>{row.text}</span>
            {row.to && <Link to={row.to}>{row.action}</Link>}
            {row.onAction && (
              <button type="button" onClick={row.onAction}>
                {row.action}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
