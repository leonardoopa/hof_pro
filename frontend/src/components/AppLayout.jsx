import { Search } from 'lucide-react'
import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { api } from '../api/client'
import { titleFor } from './nav'
import QuickSearch from './QuickSearch'
import Rail from './Rail'
import Skeleton from './Skeleton'
import TabBar from './TabBar'

/** Números do menu. Relidos ao trocar de tela: resolver uma pendência muda a conta. Sem resposta, o menu fica sem número. */
function useNavCounts(section) {
  const [counts, setCounts] = useState(null)
  useEffect(() => {
    let live = true
    api.nav.counts().then((next) => live && setCounts(next)).catch(() => {})
    return () => {
      live = false
    }
  }, [section])
  return counts
}

/** ⌘K ou Ctrl+K abre a busca de qualquer tela. Com outra janela aberta não: sair dela perderia o que está nela. */
function useQuickSearch() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return
      e.preventDefault()
      setOpen((was) => !was && !document.querySelector('[role="dialog"]'))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return [open, useCallback(() => setOpen(true), []), useCallback(() => setOpen(false), [])]
}

export default function AppLayout() {
  const { pathname } = useLocation()
  const navigation = useNavigationType()
  const counts = useNavCounts(pathname)
  const [searching, openSearch, closeSearch] = useQuickSearch()

  // Só outra tela começa do alto: abrir um item da mesma tela muda a navegação, não o lugar.
  const screen = useRef(pathname)
  useEffect(() => {
    document.title = titleFor(pathname)
    if (screen.current === pathname) return
    screen.current = pathname
    if (navigation !== 'POP') window.scrollTo(0, 0) // ao voltar, o navegador devolve a posição
  }, [pathname, navigation])

  return (
    <div className="shell">
      <a className="skip-link" href="#conteudo">
        Ir para o conteúdo
      </a>
      <Rail counts={counts} onSearch={openSearch} />
      <header className="topbar">
        <div className="logo">HOF</div>
        <button type="button" className="icon-btn plain" onClick={openSearch} aria-label="Buscar">
          <Search size={22} strokeWidth={1.75} />
        </button>
      </header>
      <main className="main" id="conteudo" tabIndex={-1}>
        <Suspense fallback={<Skeleton />}>
          <Outlet />
        </Suspense>
      </main>
      <TabBar counts={counts} />
      {searching && <QuickSearch onClose={closeSearch} />}
    </div>
  )
}
