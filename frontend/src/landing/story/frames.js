import { createContext, useContext, useLayoutEffect, useRef } from 'react'

/** Onde a história troca as colunas pela pilha: a mesma medida das regras `max-width: 900px` dos estilos. */
export const COMPACT = '(max-width: 900px)'

export const Frames = createContext(null)

/** Chama `callback(frame)` a cada desenho do palco, para o que o CSS não faz: número que corre, linha sobre o rosto. */
export function useFrame(callback) {
  const frames = useContext(Frames)
  const latest = useRef(callback)
  useLayoutEffect(() => {
    latest.current = callback
  })
  useLayoutEffect(() => {
    const run = (frame) => latest.current(frame)
    frames.add(run)
    return () => frames.delete(run)
  }, [frames])
}
