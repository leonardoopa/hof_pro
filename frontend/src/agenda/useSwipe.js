import { useRef } from 'react'

const EDGE = 24 // começar na borda é o gesto de voltar do navegador
const REACH = 56

/** Passar o dedo de lado: onSwipe(1) para adiante (dedo para a esquerda) e onSwipe(-1) para trás. Rolar a página não conta.
    Devolve os eventos do elemento, que também precisa de `touch-action: pan-y`. */
export function useSwipe(onSwipe) {
  const start = useRef(null)
  return {
    onTouchStart: (e) => {
      const { clientX: x, clientY: y } = e.touches[0]
      const inside = x > EDGE && x < window.innerWidth - EDGE
      start.current = e.touches.length === 1 && inside ? { x, y } : null
    },
    onTouchEnd: (e) => {
      if (!start.current) return
      const { clientX, clientY } = e.changedTouches[0]
      const [dx, dy] = [clientX - start.current.x, clientY - start.current.y]
      start.current = null
      if (Math.abs(dx) > REACH && Math.abs(dx) > 2 * Math.abs(dy)) onSwipe(dx < 0 ? 1 : -1)
    },
  }
}
