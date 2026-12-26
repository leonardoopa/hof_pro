import { Check } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import LineFace from '../components/LineFace'
import { formatBRL } from '../finance/money'
import { MODEL_TEMPLATE } from '../planning/modelFace'
import { START, journeyOf, pointsOf, toggle } from './journey'
import Story from './story/Story'
import { ARE_EXAMPLES, TESTIMONIALS } from './testimonials'
import '../styles/landing.css'

const MONTHLY = 3990
const YEARLY = 39999
const PLACE = 'hofpro.landing'

const Create = ({ children = 'Criar conta', className = 'primary' }) => (
  <Link to="/cadastro" className={`btn ${className}`}>
    {children}
  </Link>
)

/**
 * O cabeçalho tem a cor da seção que passa logo abaixo dele (`data-tone`). Sobre o palco da história ele não tem fundo,
 * porque nada rola ali: `data-pinned`.
 */
function useTone(ref) {
  useLayoutEffect(() => {
    const top = ref.current
    const zones = [...document.querySelectorAll('main [data-tone]')]
    function read() {
      const edge = top.offsetHeight
      const zone = zones.findLast((el) => el.getBoundingClientRect().top <= edge) ?? zones[0]
      top.dataset.tone = zone.dataset.tone
      top.classList.toggle('violet', zone.dataset.tone === 'field')
      top.toggleAttribute('data-pinned', zone.matches('.lp-stage') && zone.getBoundingClientRect().top > -1)
    }
    // A história troca de cor no meio dela, um pouco depois da rolagem.
    const change = new MutationObserver(read)
    zones.forEach((el) => change.observe(el, { attributeFilter: ['data-tone'] }))
    window.addEventListener('scroll', read, { passive: true })
    window.addEventListener('resize', read)
    read()
    return () => {
      change.disconnect()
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

/** `opening`: a abertura da história está à vista, e a ação é a dela. */
function Header({ opening }) {
  const top = useRef(null)
  useTone(top)
  return (
    <header className="lp-top" ref={top}>
      <span className="logo">HOF</span>
      <nav aria-label="Página">
        <a href="#dia">O dia</a>
        <a href="#seguranca">Segurança</a>
        <a href="#preco">Preço</a>
        <a href="#duvidas">Dúvidas</a>
      </nav>
      <Link to="/cadastro" className="btn primary" style={opening ? { visibility: 'hidden' } : undefined}>
        Criar conta
      </Link>
      <Link to="/entrar" className="lp-enter">
        Entrar
      </Link>
    </header>
  )
}

/** Captura do sistema nos dois temas; o CSS mostra a do tema em uso, e o navegador só baixa a que aparece. */
function Screen({ name, alt, width, height, className = '' }) {
  return (
    <span className={`lp-screen ${className}`.trim()}>
      {['light', 'dark'].map((theme) => (
        <img key={theme} className={theme} src={`/landing/${name}-${theme}.webp`} alt={alt} width={width} height={height} loading="lazy" decoding="async" />
      ))}
    </span>
  )
}

const SAFETY = [
  ['Alerta sempre à vista', 'Alergia, gestação e anticoagulante aparecem em qualquer etapa da ficha, sem você procurar.'],
  ['Nada se apaga', 'Cada mudança na anamnese vira uma versão. Pagamento se estorna, paciente se arquiva.'],
  ['Antes e depois dentro da regra', 'A arte só é liberada com a autorização de imagem assinada, e sai com o seu nome e o seu CRO.'],
  ['Foto só com o seu acesso', 'Nenhuma foto tem endereço público. O alinhamento dos rostos roda no seu aparelho.'],
]

const INCLUDED = [
  'Pacientes, anamnese e termos assinados na tela',
  'Planejamento no rosto, com 20 regiões',
  'Estoque com lote, validade e rastreio',
  'Fotos de evolução e arte de antes e depois',
  'Agenda, retornos e confirmação pelo WhatsApp',
  'Orçamentos, pagamentos e relatórios',
]

const QUESTIONS = [
  ['Já posso usar?', 'Sim. O HOF PRO está em fase de testes, e o uso é grátis nesse período. Os preços desta página valem depois dela.'],
  ['É só para dentistas?', 'Por enquanto, sim. Ele foi feito para cirurgiões-dentistas com CRO que fazem harmonização facial.'],
  ['O sistema sugere dose ou conduta?', 'Não. Ele registra o que você decide e avisa o que falta ou pede atenção. A decisão clínica é sua.'],
  ['Funciona no celular?', 'Funciona no navegador do celular, do tablet e do computador, e dá para instalar na tela inicial. Precisa de internet.'],
  ['Ele manda mensagem para o paciente sozinho?', 'Não. O texto abre pronto no seu WhatsApp, e nada sai sem você tocar em enviar.'],
  ['Dá para conhecer sem cadastrar um paciente de verdade?', 'Dá. A conta nova oferece dados de demonstração, com pacientes fictícios.'],
]

const marksOf = (marks) =>
  marks.flatMap(([region, treatment]) => MODEL_TEMPLATE.filter((p) => p.region === region).slice(0, 2).map(({ x, y }) => ({ x, y, treatment })))

export default function LandingPage() {
  const [marks, setMarks] = useState(START)
  const [treatment, setTreatment] = useState('botox')
  const [opening, setOpening] = useState(true)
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
      <Header opening={opening} />

      <main id="conteudo" tabIndex={-1}>
        <Story
          points={points}
          journey={journey}
          treatment={treatment}
          onTreatment={setTreatment}
          onMark={(id) => setMarks((now) => toggle(now, id, treatment))}
          onScene={(scene) => setOpening(scene === 'inicio')}
        />

        <section className="lp-day" id="dia" data-tone="frame">
          <div className="lp-wrap">
            <h2>De manhã, o dia inteiro está numa tela só.</h2>
            <p>Quem vem, o que foi planejado, a alergia que importa e o que falta assinar antes de começar.</p>
          </div>
          <div className="lp-screens">
            <Screen name="hoje" width={2160} height={1350} alt="Tela Hoje: a fila de atendimentos do dia e, ao lado, a primeira paciente com o rosto, a alergia e o que falta antes de começar." />
            <Screen name="agenda" className="phone" width={780} height={1560} alt="Agenda do dia no celular, com os horários livres entre os atendimentos." />
          </div>
        </section>

        <section className="lp-safety" id="seguranca" data-tone="page">
          <div className="lp-wrap">
            <Screen name="oclusao" className="phone" width={780} height={1560} alt="Protocolo de oclusão vascular no celular: cronômetro e passos numerados." />
            <div>
              <h2>Suspeita de oclusão? O protocolo abre com um toque.</h2>
              <p>O cronômetro começa na hora, os passos vêm em letra grande e a conduta fica registrada na ficha, com região, ponto e lote.</p>
              <dl>
                {SAFETY.map(([term, text]) => (
                  <div key={term}>
                    <dt>{term}</dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {TESTIMONIALS.length > 0 && (
          <section className="lp-voices" aria-labelledby="vozes" data-tone="soft">
            <div className="lp-wrap">
              <h2 id="vozes">Quem usa conta</h2>
              {TESTIMONIALS.map((t) => (
                <figure key={t.name}>
                  <blockquote>{t.quote}</blockquote>
                  <figcaption>
                    <LineFace size="mini" points={marksOf(t.marks)} />
                    <span>
                      <b>{t.name}</b>
                      {t.place}
                    </span>
                  </figcaption>
                </figure>
              ))}
              {ARE_EXAMPLES && <p className="lp-note">Textos de exemplo. Esta seção não aparece na versão publicada.</p>}
            </div>
          </section>
        )}

        <section className="lp-price" id="preco" data-tone="page">
          <div className="lp-wrap">
            <h2>Um plano, com tudo dentro.</h2>
            <div className="lp-plans">
              <p>
                <b className="figure">{formatBRL(MONTHLY)}</b>
                <span>por mês</span>
              </p>
              <p>
                <b className="figure">{formatBRL(YEARLY)}</b>
                <span>
                  por ano. São {formatBRL(MONTHLY * 12 - YEARLY)} a menos que doze meses avulsos.
                </span>
              </p>
            </div>
            <ul className="lp-included">
              {INCLUDED.map((item) => (
                <li key={item}>
                  <Check size={18} aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
            <div className="lp-act">
              <Create />
              <span>Na fase de testes, você usa sem pagar.</span>
            </div>
          </div>
        </section>

        <section className="lp-faq" id="duvidas" data-tone="page">
          <div className="lp-wrap">
            <h2>Antes de criar a conta</h2>
            <div>
              {QUESTIONS.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-close violet" data-tone="field">
          <div className="lp-wrap">
            <div>
              <h2>Comece pelo próximo paciente.</h2>
              <Create />
            </div>
            <LineFace points={points} size="large" />
          </div>
        </section>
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
