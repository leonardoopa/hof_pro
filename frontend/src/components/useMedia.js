import { useSyncExternalStore } from 'react'

/** Tela de celular: a mesma medida das regras `max-width: 700px` dos estilos. */
export const NARROW = '(max-width: 700px)'

/** Verdadeiro enquanto a media query vale: para quando o lugar de um conteúdo na página muda, e não só o estilo dele. */
export function useMedia(query) {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', notify)
      return () => media.removeEventListener('change', notify)
    },
    () => window.matchMedia(query).matches,
  )
}
