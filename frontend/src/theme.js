import { useCallback, useEffect, useState } from 'react'

const KEY = 'hofpro.theme'

function stored() {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null // storage indisponível: segue o sistema
  }
}

const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false

/** Aplica o tema escolhido. A barra do navegador fica da cor da moldura dele, não da cor do tema do sistema (index.html). */
function apply(theme) {
  document.documentElement.dataset.theme = theme
  const frame = getComputedStyle(document.documentElement).getPropertyValue('--frame').trim()
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.content = frame
}

/** Aplica a escolha salva (se houver) antes do primeiro render, evitando flash de tema. */
export function initTheme() {
  const choice = stored()
  if (choice) apply(choice)
}

/** Tema efetivo + alternância. Sem escolha salva, segue o sistema. */
export function useTheme() {
  const [choice, setChoice] = useState(stored)
  const [dark, setDark] = useState(systemDark)

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    if (!mq) return
    const onChange = () => setDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const effective = choice ?? (dark ? 'dark' : 'light')

  const toggle = useCallback(() => {
    const next = effective === 'dark' ? 'light' : 'dark'
    apply(next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      /* ignore */
    }
    setChoice(next)
  }, [effective])

  return { theme: effective, toggle }
}
