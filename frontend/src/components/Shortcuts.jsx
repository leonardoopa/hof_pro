import { useEffect, useRef } from 'react'

/** Atalhos de um campo: tocar preenche o que está logo acima. `options`: [[valor, texto]]. No celular correm numa linha
    só, com o escolhido à vista. */
export default function Shortcuts({ label, options, value, onPick }) {
  const row = useRef(null)
  const key = options.map(([v]) => v).join()
  useEffect(() => {
    const on = row.current.querySelector('[aria-pressed="true"]')
    if (on) row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2
  }, [value, key])
  return (
    <div ref={row} className="shortcuts" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" className="filter" aria-pressed={v === value} onClick={() => onPick(v)}>
          {text}
        </button>
      ))}
    </div>
  )
}
