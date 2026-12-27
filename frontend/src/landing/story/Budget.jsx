import { useRef } from 'react'
import { NARROW, useMedia } from '../../components/useMedia'
import { formatBRL } from '../../finance/money'
import { project } from '../portrait/geometry'
import { ease, span } from '../stage/timeline'
import { useFrame } from './frames'
import Scene from './Scene'
import './budget.css'

// As divisões dos terços, em fração da foto: raiz do cabelo, sobrancelhas, base do nariz e queixo.
const THIRDS = [0.228, 0.43, 0.655, 0.876]
const NAMES = ['Terço superior', 'Terço médio', 'Terço inferior']
const [LEFT, RIGHT] = [0.172, 0.82] // de um lado ao outro da cabeça, com uma folga
const STEPS = 16

const totalOf = (journey) => journey.reduce((sum, j) => sum + j.total, 0)

/** As regiões de um tratamento. `max` conta com o "e mais N", que ocupa o lugar de uma. */
function areasOf(areas, max) {
  if (areas.length <= max) return areas.join(', ')
  const shown = areas.slice(0, Math.max(1, max - 1))
  return `${shown.join(', ')} e mais ${areas.length - shown.length}`
}

/** As linhas dos terços, presas à pele: acompanham o relevo quando o rosto vira. */
function Thirds() {
  const lines = useRef(null)
  const names = useRef(null)
  const drawn = useRef('')
  useFrame((frame) => {
    const { scenes, pose, flat, width, height } = frame
    const now = [pose.x, pose.y, pose.size, pose.yaw, pose.pitch, width, height, flat].join()
    if (!scenes.orcamento.on || drawn.current === now) return
    drawn.current = now
    const ends = THIRDS.map((y, i) => {
      const at = Array.from({ length: STEPS + 1 }, (_, s) => project(LEFT + ((RIGHT - LEFT) * s) / STEPS, y, pose, frame, flat))
      lines.current.children[i].setAttribute('d', `M${at.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`)
      return at.at(-1)
    })
    NAMES.forEach((_, i) => {
      const [above, below] = [ends[i], ends[i + 1]]
      names.current.children[i].style.translate = `${Math.max(above.x, below.x).toFixed(1)}px calc(${((above.y + below.y) / 2).toFixed(1)}px - 50%)`
    })
  })
  return (
    <div className="lp-thirds" aria-hidden="true">
      <svg ref={lines}>
        {THIRDS.map((y, i) => (
          <path key={y} pathLength="1" style={{ '--i': i }} />
        ))}
      </svg>
      <div ref={names}>
        {NAMES.map((name, i) => (
          <span key={name} style={{ '--i': i }}>
            {name}
          </span>
        ))}
      </div>
    </div>
  )
}

/** O total corre com a rolagem; quem ouve a tela recebe só o valor final. */
function Total({ cents }) {
  const running = useRef(null)
  useFrame(({ scenes }) => {
    const now = formatBRL(Math.round((cents * ease(span(scenes.orcamento.t, 0.4, 0.75))) / 1000) * 1000)
    if (running.current.textContent !== now) running.current.textContent = now
  })
  const final = formatBRL(cents)
  return (
    <p className="lp-total" style={{ '--chars': final.length }}>
      <b className="figure">
        <span className="sr-only">Total: {final}</span>
        <span ref={running} aria-hidden="true" />
      </b>
      <span aria-hidden="true">Total</span>
      <span className="lp-note">Preços de exemplo. No sistema, valem os seus.</span>
    </p>
  )
}

export default function Budget({ journey }) {
  const narrow = useMedia(NARROW)
  return (
    <Scene
      id="orcamento"
      side="right"
      className="lp-budget"
      empty={!journey.length}
      title="O orçamento sai preenchido do plano."
      text="Os itens vêm com a sua tabela, por região ou por terço do rosto. Receba em partes e estorne quando precisar, sem apagar nada."
    >
      <Thirds />
      <ul>
        {journey.map((j, i) => (
          <li key={j.key} style={{ '--i': i }}>
            <i style={{ background: `var(--t-${j.key})` }} />
            <b>{j.label}</b>
            <span>{areasOf(j.areas, narrow ? 1 : 4)}</span>
            <span className="num">{formatBRL(j.total)}</span>
          </li>
        ))}
      </ul>
      <Total cents={totalOf(journey)} />
    </Scene>
  )
}
