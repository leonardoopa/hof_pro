import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigationType } from 'react-router-dom'
import { journeyOf, marksFrom, pointsOf, toggle } from './journey'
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
const STAGES = '.lp-story, .lp-today, .lp-occlusion, .lp-finale'
// As partes da página e, nas que não têm palco, cada linha.
const LINES = `main > *, main > :not(${STAGES}) :is(h2, p, dt, dd, li, figure, summary):not(details > p), .lp-foot`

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

let arrived = false // a página já abriu neste documento

/** O lugar e os pontos de quem volta, recarregando ou pelo botão do navegador. Quem abre o endereço começa do começo. */
function lastVisit(navigation) {
  const [entry] = performance.getEntriesByType('navigation')
  if (navigation !== 'POP' || (!arrived && entry?.type === 'navigate')) return null
  try {
    return JSON.parse(sessionStorage.getItem(PLACE))
  } catch {
    return null
  }
}

/**
 * Quem volta fica onde estava, e quem chega com âncora vai até ela. A página monta depois de o navegador desistir de
 * fazer isso sozinho, porque o código dela é baixado à parte.
 */
function usePlace(last, marks) {
  const now = useRef(marks)
  useLayoutEffect(() => {
    now.current = marks
  })
  useLayoutEffect(() => {
    arrived = true
    // Ao voltar, o navegador ainda rolaria até a âncora do endereço, por cima do lugar guardado.
    const free = () => {
      window.history.scrollRestoration = 'auto'
    }
    if (last) window.history.scrollRestoration = 'manual'
    const frame = requestAnimationFrame(free)
    if (Number.isFinite(last?.y)) window.scrollTo(0, last.y)
    else if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView()
    const keep = () => sessionStorage.setItem(PLACE, JSON.stringify({ y: window.scrollY, marks: now.current }))
    window.addEventListener('pagehide', keep)
    return () => {
      keep()
      free()
      cancelAnimationFrame(frame)
      window.removeEventListener('pagehide', keep)
    }
  }, [last])
}

/**
 * Girar o aparelho muda a altura de tudo o que está acima, e a mesma rolagem em px seria outra seção. Enquanto enche a
 * tela, cada palco se acerta sozinho (useStage); no resto da página, a linha que estava no alto continua lá. O Chromium
 * faria parte disso pela ancoragem de rolagem, que o Safari não tem.
 */
function useHold(ref) {
  useLayoutEffect(() => {
    const page = ref.current
    const story = page.querySelector(STAGES)
    let size = ''
    let held = null

    function find() {
      const high = window.innerHeight
      for (const el of page.querySelectorAll(LINES)) {
        const { top, bottom } = el.getBoundingClientRect()
        if (top >= 0) return { el, top, high }
        if (bottom > high && el.matches(STAGES)) return null
      }
      return null
    }

    // A história é medida em telas: o tamanho dela só muda com o da janela, e não com a barra do navegador.
    function follow() {
      const now = `${story.offsetWidth} ${story.offsetHeight}`
      if (held && now !== size) {
        const high = window.innerHeight
        // Perto do alto vale a distância em px; dali para baixo, a parte da tela.
        const top = held.top <= high / 2 ? held.top : (held.top / held.high) * high
        window.scrollBy(0, held.el.getBoundingClientRect().top - top)
      }
      size = now
      held = find()
    }

    const observer = new ResizeObserver(follow)
    observer.observe(story)
    window.addEventListener('scroll', follow, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', follow)
    }
  }, [ref])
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
  const page = useRef(null)
  const navigation = useNavigationType()
  const [last] = useState(() => lastVisit(navigation))
  const [marks, setMarks] = useState(() => marksFrom(last?.marks))
  const [treatment, setTreatment] = useState('botox')
  const points = useMemo(() => pointsOf(marks), [marks])
  const journey = useMemo(() => journeyOf(points, new Date()), [points])
  usePlace(last, marks)
  useHold(page)

  useEffect(() => {
    document.title = 'HOF PRO | Prontuário para harmonização facial'
  }, [])

  return (
    <div className="lp" ref={page}>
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
