import { useRef } from 'react'
import { ease, mix, span } from '../stage/timeline'
import { useStage } from '../stage/useStage'
import Screen from './Screen'
import './day.css'

// A captura da tela Hoje, em pixels dela. As medidas abaixo são lugares nela: [x, y, largura, altura].
const WIDTH = 2160
const HEIGHT = 1350
const DENSEST = 0.65 // px de tela por px da captura: 1,3 vez a densidade dela num monitor 2x

const BEATS = [
  { text: 'Quem vem, em ordem.', piece: [390, 385, 624, 600] },
  { text: 'A alergia aparece antes de a pessoa sentar.', piece: [1056, 52, 800, 324] },
  { text: 'O que falta assinar, com o atalho ao lado.', piece: [1056, 368, 517, 344] },
]
const TAG = [1086, 302, 220, 47] // a etiqueta da alergia
const UNDER_TAG = [1080, 295, 233, 61]

// O lugar `at` da captura cabe na janela `wide` ou `narrow` do palco (em fração dele, até 1440 px), inclinado por `tilt` (graus).
// A câmera chega em `from`, fica até `to` e nesse tempo ainda vira `drift` graus.
const SHOTS = [
  { from: 0, to: 0.05, at: [0, 0, WIDTH, HEIGHT], wide: [0.2, 0.4, 1.02, 1.1], narrow: [-0.35, 0.14, 1.75, 0.62], tilt: [58, 0, -26], drift: 0 },
  { from: 0.2, to: 0.32, at: BEATS[0].piece, wide: [0.42, 0.12, 0.92, 0.92], narrow: [0.05, 0.12, 0.95, 0.66], tilt: [16, 24, -5], drift: 5 },
  { from: 0.42, to: 0.54, at: BEATS[1].piece, wide: [0.06, 0.1, 0.6, 0.72], narrow: [0.05, 0.12, 0.95, 0.66], tilt: [3, 20, -4], drift: 5 },
  { from: 0.63, to: 0.75, at: BEATS[2].piece, wide: [0.08, 0.2, 0.54, 0.84], narrow: [0.05, 0.12, 0.95, 0.66], tilt: [-14, 22, 4], drift: 5 },
  { from: 0.9, to: 1, at: [0, 0, WIDTH, HEIGHT], wide: [0.05, 0.13, 0.78, 0.95], narrow: [0.05, 0.12, 0.95, 0.46], tilt: [0, 0, 0], drift: 0 },
]

function cameraOf(shot, p, narrow, width, height) {
  const [x, y, w, h] = shot.at
  const [left, top, right, bottom] = narrow ? shot.narrow : shot.wide
  const column = Math.min(width, 1440) // a largura do .lp-wrap, para a tela não se afastar do texto
  const most = narrow ? DENSEST : Math.min(DENSEST, (column * 0.975) / WIDTH)
  return {
    x: width / 2 + ((left + right) / 2 - 0.5) * column,
    y: ((top + bottom) / 2) * height,
    scale: Math.min(most, ((right - left) * column) / w, ((bottom - top) * height) / h) / DENSEST,
    fx: -(x + w / 2) * DENSEST,
    fy: -(y + h / 2) * DENSEST,
    rx: shot.tilt[0],
    ry: shot.tilt[1] + shot.drift * (span(p, shot.from, shot.to) - 0.5),
    rz: shot.tilt[2],
  }
}

function camera(p, narrow, width, height) {
  const next = SHOTS.findIndex((s) => p <= s.to)
  const to = cameraOf(SHOTS[next], p, narrow, width, height)
  if (next === 0) return to
  const from = cameraOf(SHOTS[next - 1], p, narrow, width, height)
  const t = ease(span(p, SHOTS[next - 1].to, SHOTS[next].from))
  return Object.fromEntries(Object.keys(to).map((key) => [key, mix(from[key], to[key], t)]))
}

const place = ([x, y, w, h], beat) => ({
  '--on': `var(--beat-${beat}, 0)`,
  left: `${(x / WIDTH) * 100}%`,
  top: `${(y / HEIGHT) * 100}%`,
  width: `${(w / WIDTH) * 100}%`,
  height: `${(h / HEIGHT) * 100}%`,
})

/** Um recorte da captura, no lugar exato dela, que se solta da tela. */
function Piece({ at, beat, className = '' }) {
  const [x, y, w] = at
  const inside = { '--full': `${(WIDTH / w) * 100}%`, '--dx': `${(-x / w) * 100}%`, '--dy': `${(-y / w) * 100}%` }
  return (
    <span className={`lp-today-piece ${className}`.trim()} style={{ ...place(at, beat), ...inside }}>
      <span>
        <Screen name="hoje" alt="" width={WIDTH} height={HEIGHT} />
      </span>
    </span>
  )
}

export default function Day() {
  const wrap = useRef(null)
  const stage = useRef(null)

  useStage(wrap, ({ p, still, width, height }) => {
    if (still) return // o CSS mostra tudo parado
    const c = camera(p, matchMedia('(max-width: 900px)').matches, width, height)
    const set = (name, value) => stage.current.style.setProperty(name, value)
    set(
      '--camera',
      `translate3d(${c.x}px, ${c.y}px, 0) rotateX(${c.rx}deg) rotateY(${c.ry}deg) rotateZ(${c.rz}deg) scale(${c.scale}) translate(${c.fx}px, ${c.fy}px)`,
    )
    const on = BEATS.map((_, i) => {
      const { from, to } = SHOTS[i + 1]
      return ease(span(p, from - 0.03, from + 0.02)) * (1 - ease(span(p, to - 0.03, to + 0.01)))
    })
    on.forEach((v, i) => set(`--beat-${i}`, v))
    set('--veil', Math.max(...on))
    set('--title', 1 - span(p, 0.05, 0.13))
    set('--phone', ease(span(p, 0.82, 0.96)))
  })

  return (
    <section className="lp-today" id="dia" data-tone="frame" aria-labelledby="dia-titulo" ref={wrap}>
      <div className="lp-today-stage" ref={stage}>
        <h2 id="dia-titulo">De manhã, o dia inteiro está numa tela só.</h2>
        <div className="lp-today-screen">
          <Screen
            name="hoje"
            width={WIDTH}
            height={HEIGHT}
            alt="Tela Hoje: a fila de atendimentos do dia e, ao lado, a primeira paciente com o rosto, a alergia e o que falta antes de começar."
          />
          <div className="lp-today-pieces" aria-hidden="true">
            <i className="lp-today-veil" />
            {BEATS.map(({ text, piece }, i) => (
              <Piece key={text} at={piece} beat={i} />
            ))}
            {/* A etiqueta da alergia sai do recorte dela, e o lugar de onde saiu fica vazio. */}
            <i className="lp-today-gap" style={place(UNDER_TAG, 1)} />
            <Piece at={TAG} beat={1} className="tag" />
          </div>
        </div>
        <ul className="lp-today-beats">
          {BEATS.map(({ text }, i) => (
            <li key={text} style={{ '--on': `var(--beat-${i}, 0)` }}>
              {text}
            </li>
          ))}
        </ul>
        <Screen name="agenda" className="phone lp-today-phone" width={640} height={1280} alt="Agenda do dia no celular, com os horários livres entre os atendimentos." />
      </div>
    </section>
  )
}
