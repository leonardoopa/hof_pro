import { Ellipsis } from 'lucide-react'
import { useRef, useState } from 'react'
import { useDismiss } from './useDismiss'

/** Botão de reticências com as ações que não cabem na barra. Escolher uma ação fecha o menu; mexer num campo dentro dele, não. */
export default function ActionMenu({ label, buttonRef, children }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useDismiss(box, open, () => setOpen(false))
  return (
    <div ref={box} className="action-menu">
      <button ref={buttonRef} type="button" className="icon-btn" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>
        <Ellipsis size={20} />
      </button>
      {open && (
        <div
          className="action-list"
          onClick={(e) => e.target.closest('button') && setOpen(false)}
          onChange={() => setOpen(false)}
        >
          {children}
        </div>
      )}
    </div>
  )
}
