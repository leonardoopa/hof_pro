import { useId } from 'react'
import { TREATMENTS } from './regions'

/** Escolha de um tratamento: um botão por tratamento (cor, nome, unidade). O título é o rótulo do grupo. */
export default function TreatmentPicker({ value, onPick, title }) {
  const titleId = useId()
  return (
    <div className="picker" role="group" aria-labelledby={titleId}>
      <span className="picker-title" id={titleId}>
        {title}
      </span>
      <div className="treatments">
        {TREATMENTS.map((t, i) => (
          <button
            key={t.key}
            type="button"
            className={`treatment ${value === t.key ? 'active' : ''}`}
            style={{ '--c': t.color, '--i': i }}
            aria-pressed={value === t.key}
            onClick={() => onPick(t.key)}
          >
            <i aria-hidden="true" /> <span>{t.label}</span> <small>{t.unit}</small>
          </button>
        ))}
      </div>
    </div>
  )
}
