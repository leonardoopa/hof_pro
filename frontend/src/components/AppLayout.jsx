import { Suspense, useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { api } from '../api/client'
import { titleFor } from './nav'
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

export default function AppLayout() {
  const { pathname } = useLocation()
  const navigation = useNavigationType()
  const counts = useNavCounts(pathname)

  useEffect(() => {
    document.title = titleFor(pathname)
    if (navigation !== 'POP') window.scrollTo(0, 0) // ao voltar, o navegador devolve a posição
  }, [pathname, navigation])

  return (
    <div className="shell">
      <a className="skip-link" href="#conteudo">
        Ir para o conteúdo
      </a>
      <Rail counts={counts} />
      <header className="topbar">
        <div className="logo">HOF</div>
      </header>
      <main className="main" id="conteudo" tabIndex={-1}>
        <Suspense fallback={<Skeleton />}>
          <Outlet />
        </Suspense>
      </main>
      <TabBar counts={counts} />
    </div>
  )
}
