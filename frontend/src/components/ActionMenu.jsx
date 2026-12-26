import { Ellipsis } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useDismiss } from './useDismiss'

/**
 * Botão de reticências com as ações que não cabem na linha. Escolher uma fecha o menu e devolve o foco ao botão, para onde a
 * janela aberta por ela volta ao fechar. Onde não cabe embaixo, contando a barra do celular, abre para cima.
 */
export default function ActionMenu({ label, buttonRef, className = '', children }) {
  const [open, setOpen] = useState(false)
  const [up, setUp] = useState(false)
  const box = useRef(null)
  const list = useRef(null)
  useDismiss(box, open, () => setOpen(false))

  useLayoutEffect(() => {
    if (!open) return setUp(false)
    const bar = document.querySelector('.tabbar')?.getBoundingClientRect()
    const floor = bar?.height ? bar.top : window.innerHeight
    const { bottom, height } = list.current.getBoundingClientRect()
    setUp(bottom > floor && box.current.getBoundingClientRect().top > height)
  }, [open])

  const choose = () => {
    setOpen(false)
    box.current.querySelector('button').focus({ preventScroll: true })
  }
  return (
    <div ref={box} className={`action-menu ${up ? 'up' : ''} ${className}`.trim()}>
      <button ref={buttonRef} type="button" className="icon-btn" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>
        <Ellipsis size={20} aria-hidden="true" />
      </button>
      {open && (
        <div ref={list} className="action-list" onClick={(e) => e.target.closest('button') && choose()} onChange={choose}>
          {children}
        </div>
      )}
    </div>
  )
}
