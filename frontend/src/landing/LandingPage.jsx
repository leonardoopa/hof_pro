import { Check, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import LineFace from '../components/LineFace'
import { formatBRL } from '../finance/money'
import { MODEL_TEMPLATE } from '../planning/modelFace'
import { describeTotals, formatAmount, totalsOf } from '../planning/regions'
import FaceStage from './FaceStage'
import { START, journeyOf, pointsOf, toggle } from './journey'
import { ARE_EXAMPLES, TESTIMONIALS } from './testimonials'
import '../styles/landing.css'

const MONTHLY = 3990
const YEARLY = 39999

const longDate = (date) => date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
const monthOf = (date) => date.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' })

/** O que a etiqueta de cada tratamento diz sobre o rosto em cada etapa. Sem função, o rosto aparece limpo. */
const TAGS = {
  estoque: (item) => `Lote ${item.lot}`,
  termo: () => 'Termo assinado',
  orcamento: (item) => formatBRL(item.total),
  retorno: (item) => monthOf(item.back),
}

/** A etapa no meio da tela. No celular o rosto ocupa a metade de cima, por isso a linha de corte fica abaixo do meio. */
function useStep(ref) {
  const [step, setStep] = useState('inicio')
  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setStep(e.target.dataset.step)),
      { rootMargin: '-64% 0px -35% 0px' },
    )
    ref.current.querySelectorAll('[data-step]:not(.lp-stage)').forEach((el) => seen.observe(el))
    return () => seen.disconnect()
  }, [ref])
  return step
}

const Create = ({ children = 'Criar conta', className = 'primary' }) => (
  <Link to="/cadastro" className={`btn ${className}`}>
    {children}
  </Link>
)

function Step({ id, title, text, empty, children }) {
  return (
    <section className="lp-step" data-step={id} aria-labelledby={`etapa-${id}`}>
      <h2 id={`etapa-${id}`}>{title}</h2>
      <p>{text}</p>
      <div className="lp-paper">{empty ? <p className="lp-empty">Marque um ponto no rosto para ver esta etapa.</p> : children}</div>
    </section>
  )
}

function Journey({ points, journey }) {
  const empty = !points.length
  const risky = [...new Map(points.filter((p) => p.risk).map((p) => [p.region, p])).values()].at(-1)
  return (
    <div className="lp-sheet">
      <Step
        id="plano"
        empty={empty}
        title="Toque no rosto e o ponto está marcado."
        text="O ponto guarda região, tratamento e quantidade. Técnica, profundidade e lote entram no mesmo lugar."
      >
        <ul className="lp-lines">
          {points.map((p) => (
            <li key={p.id}>
              <i style={{ background: `var(--t-${p.treatment})` }} />
              <span>{p.name}</span>
              <span>{p.label}</span>
              <b className="num">
                {formatAmount(p.amount)} {p.unit}
              </b>
            </li>
          ))}
        </ul>
        <p className="lp-sum">
          {describeTotals(totalsOf(points))} em {totalsOf(points).areas} {totalsOf(points).areas === 1 ? 'região' : 'regiões'}
        </p>
        {risky && (
          <p className="lp-risk">
            <TriangleAlert size={18} aria-hidden="true" />
            <span>
              <b>{risky.name}.</b> {risky.risk}
            </span>
          </p>
        )}
      </Step>

      <Step
        id="estoque"
        empty={empty}
        title="O lote certo baixa do estoque."
        text="Ao marcar como aplicado, o saldo muda na hora. Lote vencido ou sem saldo é barrado antes. E, se um lote for recolhido, a lista de quem recebeu já está pronta."
      >
        <ul className="lp-stock">
          {journey.map((j) => (
            <li key={j.key}>
              <div>
                <strong>{j.product}</strong>
                <span>
                  Lote {j.lot}, vale até {j.expires}
                </span>
              </div>
              <p className="figure">
                <s>
                  <span className="sr-only">Saldo antes: </span>
                  {formatAmount(j.balance)}
                </s>{' '}
                <span className="sr-only">Saldo depois: </span>
                {formatAmount(j.left)} {j.unit}
              </p>
            </li>
          ))}
        </ul>
        <p className="lp-note">Lotes e saldos de exemplo.</p>
      </Step>

      <Step
        id="termo"
        empty={empty}
        title="Só aparece o termo que este plano pede."
        text="O paciente lê e assina na tela. Ficam registrados o texto assinado, a data, a hora e o IP."
      >
        <ul className="lp-terms">
          {journey.map((j) => (
            <li key={j.key}>
              <Check size={18} aria-hidden="true" />
              Termo de {j.term.toLowerCase()}
            </li>
          ))}
        </ul>
        <div className="lp-signature">
          <svg viewBox="0 0 420 110" role="img" aria-label="Assinatura de exemplo">
            <path pathLength="1" d="M22 74C40 20 66 8 62 40C58 72 34 92 40 74C48 50 82 48 88 62C92 74 74 82 78 68C82 54 100 54 104 64C108 74 116 72 122 56C126 46 132 50 130 62C128 74 140 74 148 58C154 48 162 52 158 64C156 74 168 72 176 60" />
            <path pathLength="1" d="M204 82C208 52 216 24 226 18C234 14 232 40 220 52C236 44 250 50 246 64C242 78 258 74 266 60C272 50 282 52 278 64C274 76 290 74 298 58C304 48 312 54 308 66C306 76 330 70 396 44" />
          </svg>
          <p>Clara Nunes (Demo)</p>
        </div>
      </Step>

      <Step
        id="orcamento"
        empty={empty}
        title="O orçamento sai preenchido do plano."
        text="Os itens vêm com a sua tabela, por região ou por terço do rosto. Receba em partes e estorne quando precisar, sem apagar nada."
      >
        <table className="lp-budget">
          <tbody>
            {journey.map((j) => (
              <tr key={j.key}>
                <th scope="row">
                  {j.label}
                  <span>{j.areas.join(', ')}</span>
                </th>
                <td className="num">{formatBRL(j.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td className="figure">{formatBRL(journey.reduce((sum, j) => sum + j.total, 0))}</td>
            </tr>
          </tfoot>
        </table>
        <p className="lp-note">Preços de exemplo. No sistema, valem os seus.</p>
      </Step>

      <Step
        id="retorno"
        empty={empty}
        title="E o retorno já tem data."
        text="Você define o prazo de cada produto. Quando chega a hora, a mensagem abre pronta no seu WhatsApp, e quem envia é você."
      >
        <ul className="lp-returns">
          {[...journey]
            .sort((a, b) => a.back - b.back)
            .map((j) => (
              <li key={j.key}>
                <span className="figure">{longDate(j.back)}</span>
                <span>{j.label}</span>
              </li>
            ))}
        </ul>
        <p className="lp-message">
          Olá, Clara! Tudo bem? Quando puder, podemos marcar uma avaliação de retorno. Me diga o melhor dia e horário para você.
        </p>
      </Step>
    </div>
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
  const story = useRef(null)
  const step = useStep(story)
  const points = useMemo(() => pointsOf(marks), [marks])
  const journey = useMemo(() => journeyOf(points, new Date()), [points])

  useEffect(() => {
    document.title = 'HOF PRO | Prontuário para harmonização facial'
  }, [])

  return (
    <div className="lp">
      <a className="lp-skip" href="#conteudo">
        Ir para o conteúdo
      </a>
      <header className="lp-top violet">
        <span className="logo">HOF</span>
        <nav aria-label="Página">
          <a href="#dia">O dia</a>
          <a href="#seguranca">Segurança</a>
          <a href="#preco">Preço</a>
          <a href="#duvidas">Dúvidas</a>
        </nav>
        <Link to="/entrar" className="lp-enter">
          Entrar
        </Link>
      </header>

      <main id="conteudo" tabIndex={-1}>
        <div className="lp-story" ref={story}>
          <section className="lp-hero violet" data-step="inicio">
            <h1>O prontuário da harmonização começa no rosto.</h1>
            <p>Marque o ponto uma vez. Ele vira baixa no estoque, termo para assinar, orçamento e data de retorno.</p>
            <div className="lp-act">
              <Create />
              <span>Grátis na fase de testes. Para cirurgiões-dentistas.</span>
            </div>
          </section>
          <FaceStage
            step={step}
            points={points}
            journey={journey}
            tag={TAGS[step]}
            treatment={treatment}
            onTreatment={setTreatment}
            onMark={(id) => setMarks((now) => toggle(now, id, treatment))}
          />
          <Journey points={points} journey={journey} />
        </div>

        <section className="lp-day" id="dia">
          <div className="lp-wrap">
            <h2>De manhã, o dia inteiro está numa tela só.</h2>
            <p>Quem vem, o que foi planejado, a alergia que importa e o que falta assinar antes de começar.</p>
          </div>
          <div className="lp-screens">
            <Screen name="hoje" width={2160} height={1350} alt="Tela Hoje: a fila de atendimentos do dia e, ao lado, a primeira paciente com o rosto, a alergia e o que falta antes de começar." />
            <Screen name="agenda" className="phone" width={780} height={1560} alt="Agenda do dia no celular, com os horários livres entre os atendimentos." />
          </div>
        </section>

        <section className="lp-safety" id="seguranca">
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
          <section className="lp-voices" aria-labelledby="vozes">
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

        <section className="lp-price" id="preco">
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

        <section className="lp-faq" id="duvidas">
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

        <section className="lp-close violet">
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
