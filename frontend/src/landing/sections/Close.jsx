import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Portrait from '../portrait/Portrait'
import { project } from '../portrait/geometry'
import { ease, mix, span } from '../stage/timeline'
import { useStage } from '../stage/useStage'
import './close.css'

const CROWN = 0.078 // onde a cabeça começa, em fração da foto
const TURN = 0.16 // com mais giro e luz de lado, o contorno do queixo e do pescoço aparece recortado
const DAWN = [-0.6, -0.1, 0.9] // luz mais baixa e de lado
const DAY = [-0.4, -0.5, 1] // a mesma da abertura

/** O segundo WebGL só nasce quando a seção está a uma tela de distância. */
function useNear(ref) {
  const [near, setNear] = useState(false)
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setNear(true)
      seen.disconnect()
    }, { rootMargin: '100% 0px' })
    seen.observe(ref.current)
    return () => seen.disconnect()
  }, [ref])
  return near
}

/** Onde a foto cabe: `.lp-finale-face`, em close.css, vai do alto da cabeça à base da foto. */
function frameOf(box, width, height) {
  const size = Math.min(box.offsetHeight / (1 - CROWN), 1.45 * width) / height
  return { y: (box.offsetTop + box.offsetHeight) / height, size }
}

export default function Close({ points }) {
  const section = useRef(null)
  const face = useRef(null)
  const portrait = useRef(null)
  const dots = useRef(null)
  const near = useNear(section)

  function draw({ p, still, width, height }) {
    if (!portrait.current) return
    const k = still ? 1 : ease(span(p, 0, 0.8))
    const pose = { fx: 0.496, fy: 1, x: 0.5, ...frameOf(face.current, width, height), yaw: mix(TURN, 0, k), pitch: mix(0.03, 0, k) }
    const light = DAWN.map((from, i) => mix(from, DAY[i], k))
    portrait.current.render({ pose, light, lit: 0.6, mesh: { alpha: 0, from: 0, to: 0 }, width, height })
    points.forEach((point, i) => {
      const { x, y } = project(point.x, point.y, pose, { width, height }, portrait.current.flat)
      const from = 0.4 + (0.35 * i) / points.length
      const { style } = dots.current.children[i]
      style.translate = `${x}px ${y}px`
      style.opacity = still ? 1 : span(p, from, from + 0.15)
    })
  }

  const { refresh } = useStage(section, draw)
  useLayoutEffect(refresh, [refresh, near, points])
  useEffect(() => {
    document.fonts.ready.then(refresh) // na tela em pé, a altura do título muda o tamanho do rosto
  }, [refresh])

  return (
    <section className="lp-finale violet" data-tone="field" aria-labelledby="fecho-titulo" ref={section}>
      <div className="lp-finale-stage">
        {near && <Portrait ref={portrait} onReady={refresh} />}
        <div className="lp-finale-dots" ref={dots} aria-hidden="true">
          {points.map(({ id, treatment }) => (
            <i key={id} style={{ background: `var(--t-${treatment})` }} />
          ))}
        </div>
        <h2 id="fecho-titulo">
          <span>Comece pelo</span> <span>próximo paciente.</span>
        </h2>
        <div className="lp-finale-face" ref={face} />
        <Link to="/cadastro" className="btn primary">
          Criar conta
        </Link>
      </div>
    </section>
  )
}
