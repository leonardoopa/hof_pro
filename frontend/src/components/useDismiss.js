import { useEffect, useRef } from 'react'

/** Fecha um menu ou painel aberto com Esc; com toque fora dele também, quando `outside`. O Esc não chega a quem está por trás. */
export function useDismiss(ref, open, onClose, { outside = true } = {}) {
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key !== 'Escape' || document.querySelector('.overlay')) return // janela aberta por cima fica com a tecla
      e.stopPropagation()
      close.current()
    }
    const onPointer = (e) => {
      if (!ref.current?.contains(e.target)) close.current()
    }
    document.addEventListener('keydown', onKey)
    if (outside) document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [ref, open, outside])
}
