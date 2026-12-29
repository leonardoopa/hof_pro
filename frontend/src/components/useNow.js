import { useEffect, useState } from 'react'

/** Relógio da tela: a hora atual, relida a cada `every` milissegundos. */
export function useNow(every = 30_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), every)
    return () => clearInterval(timer)
  }, [every])
  return now
}
