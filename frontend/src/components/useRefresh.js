import { useCallback, useEffect, useRef } from 'react'

const STALE = 60_000

/** Leitura que se refaz sozinha ao voltar para a aba, se a última tem mais de um minuto. Devolve `load` para usar na tela. */
export function useRefresh(load) {
  const readAt = useRef(0)
  const read = useCallback(() => {
    readAt.current = Date.now()
    return load()
  }, [load])
  useEffect(() => {
    const onShow = () => document.visibilityState === 'visible' && Date.now() - readAt.current > STALE && read()
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [read])
  return read
}
