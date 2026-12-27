import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { START, journeyOf, pointsOf, toggle } from './journey'
import Close from './sections/Close'
import Day from './sections/Day'
import Faq from './sections/Faq'
import Occlusion from './sections/Occlusion'
import Price from './sections/Price'
import Safety from './sections/Safety'
import Voices from './sections/Voices'
import Story from './story/Story'
import '../styles/landing.css'

const PLACE = 'hofpro.landing'

/**
 * Na abertura o cabeçalho é só texto sobre o violeta, sem o "Criar conta", que ali é o dela. Quando ela sai, vira um
 * painel solto. A história começa no alto da página, e a cena de abertura dura uma tela.
 */
function useOpening(ref) {
  useLayoutEffect(() => {
    const read = () => ref.current.classList.toggle('violet', window.scrollY < window.innerHeight * 0.72)
    window.addEventListener('scroll', read, { passive: true })
    window.addEventListener('resize', read)
    read()
    return () => {
      window.removeEventListener('scroll', read)
      window.removeEventListener('resize', read)
    }
  }, [ref])
}

/**
 * Quem recarrega volta para onde estava, e quem chega com âncora vai até ela. A página monta depois de o navegador
 * desistir de fazer isso sozinho, porque o código dela é baixado à parte.
 */
function usePlace() {
  useLayoutEffect(() => {
    const saved = Number(sessionStorage.getItem(PLACE))
    sessionStorage.removeItem(PLACE)
    const [entry] = performance.getEntriesByType('navigation')
    if (window.scrollY === 0) {
      if (saved && entry?.type !== 'navigate') window.scrollTo(0, saved)
      else if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView()
    }
    const keep = () => sessionStorage.setItem(PLACE, window.scrollY)
    window.addEventListener('pagehide', keep)
    return () => window.removeEventListener('pagehide', keep)
  }, [])
}

function Header() {
  const top = useRef(null)
  useOpening(top)
  return (
    <header className="lp-top" ref={top}>
      <span className="logo">HOF</span>
      <nav aria-label="Página">
        <a href="#dia">O dia</a>
        <a href="#seguranca">Segurança</a>
        <a href="#preco">Preço</a>
        <a href="#duvidas">Dúvidas</a>
      </nav>
      <Link to="/cadastro" className="btn primary">
        Criar conta
      </Link>
      <Link to="/entrar" className="lp-enter">
        Entrar
      </Link>
    </header>
  )
}

export default function LandingPage() {
  const [marks, setMarks] = useState(START)
  const [treatment, setTreatment] = useState('botox')
  const points = useMemo(() => pointsOf(marks), [marks])
  const journey = useMemo(() => journeyOf(points, new Date()), [points])
  usePlace()

  useEffect(() => {
    document.title = 'HOF PRO | Prontuário para harmonização facial'
  }, [])

  return (
    <div className="lp">
      <a className="lp-skip" href="#conteudo">
        Ir para o conteúdo
      </a>
      <Header />

      <main id="conteudo" tabIndex={-1}>
        <Story
          points={points}
          journey={journey}
          treatment={treatment}
          onTreatment={setTreatment}
          onMark={(id) => setMarks((now) => toggle(now, id, treatment))}
        />
        <Day />
        <Occlusion />
        <Safety />
        <Voices />
        <Price />
        <Faq />
        <Close points={points} />
      </main>

      <footer className="lp-foot">
        <div className="lp-wrap">
          <span className="logo">HOF</span>
          <p>HOF PRO, prontuário e planejamento facial para cirurgiões-dentistas.</p>
          <Link to="/entrar">Entrar</Link>
          <Link to="/cadastro">Criar conta</Link>
        </div>
      </footer>
    </div>
  )
}
