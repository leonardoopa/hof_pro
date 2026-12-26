import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]'
const open = [] // janelas abertas, a de cima por último: Esc e Tab só valem para ela

/** Janela sobre a tela. Recebe o foco ao abrir, prende o Tab, fecha com Esc e devolve o foco a quem a abriu.
    `closable` põe um X ao lado do título, para a janela que não tem outro botão de sair. */
export default function Modal({ title, onClose, className = '', closable = false, children }) {
  const box = useRef(null)
  const titleId = useId()
  const close = useRef(onClose)
  const [opener] = useState(() => document.activeElement) // antes do autoFocus de dentro da janela

  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    const node = box.current
    open.push(node)
    if (!node.contains(document.activeElement)) node.focus()

    const onKey = (e) => {
      if (open.at(-1) !== node) return
      if (e.key === 'Escape') return close.current()
      if (e.key !== 'Tab') return
      const items = [...node.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null)
      if (!items.length) return e.preventDefault()
      const edge = e.shiftKey ? items[0] : items.at(-1)
      if (document.activeElement !== edge && node.contains(document.activeElement) && document.activeElement !== node) return
      e.preventDefault()
      ;(e.shiftKey ? items.at(-1) : items[0]).focus()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      open.splice(open.indexOf(node), 1)
      setTimeout(() => {
        if (!node.isConnected) opener?.focus?.({ preventScroll: true })
      })
    }
  }, [opener])

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className={`modal ${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <h2 id={titleId}>{title}</h2>
        {closable && (
          <button type="button" className="icon-btn plain modal-close" aria-label="Fechar" onClick={onClose}>
            <X size={20} />
          </button>
        )}
        {children}
      </div>
    </div>
  )
}
