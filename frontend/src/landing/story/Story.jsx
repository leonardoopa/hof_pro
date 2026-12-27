import './story.css' // antes das cenas, que mudam o que ela define
import { useLayoutEffect, useRef, useState } from 'react'
import { useMedia } from '../../components/useMedia'
import { formatAmount } from '../../planning/regions'
import { OPTIONS, SPOTS } from '../journey'
import Portrait from '../portrait/Portrait'
import { project } from '../portrait/geometry'
import { TOTAL, frameAt, isLying, opening, scanAt } from '../stage/storyline'
import { clamp01, ease, mix, span } from '../stage/timeline'
import { useStage } from '../stage/useStage'
import Budget from './Budget'
import { COMPACT, Frames } from './frames'
import Hero from './Hero'
import Plan from './Plan'
import Record from './Record'
import Return from './Return'
import Stock from './Stock'
import Term from './Term'

const REACH = 48 // px entre o toque e o lugar
const EYES = 0.49 // altura dos olhos na foto
const EARS = 0.281 // do eixo até a orelha, em fração da altura da foto
const CENTER = { x: 0.496, y: 0.45 }

const limit = (v, most) => Math.min(most, Math.max(-most, v))
const px = (v) => `${v.toFixed(1)}px`

/** Escreve no estilo só o que mudou: quase todo quadro repete quase todo valor. */
const written = new WeakMap()
function put(el, name, value) {
  if (!written.has(el)) written.set(el, {})
  const now = written.get(el)
  if (now[name] === value) return
  now[name] = value
  el.style.setProperty(name, value)
}

/** O lugar de repouso de um elemento no palco, sem contar transformações. */
function restOf(el, stage) {
  const box = { left: 0, top: 0, width: el.offsetWidth, height: el.offsetHeight }
  for (let at = el; at && at !== stage; at = at.offsetParent) {
    box.left += at.offsetLeft
    box.top += at.offsetTop
  }
  return box
}

/** O fio solto entre um ponto e a borda mais próxima de uma caixa: a do lado, ou a de cima quando ela está embaixo dele. */
function threadTo({ x, y }, box) {
  if (x < box.left || x > box.right) {
    const end = { x: x < box.left ? box.left : box.right, y: (box.top + box.bottom) / 2 }
    const bend = (end.x - x) * 0.45
    return `M${x} ${y}C${x + bend} ${y} ${end.x - bend} ${end.y} ${end.x} ${end.y}`
  }
  const end = { x: Math.min(Math.max(x, box.left + 24), box.right - 24), y: y < box.top ? box.top : box.bottom }
  const bend = (end.y - y) * 0.45
  return `M${x} ${y}C${x} ${y + bend} ${end.x} ${end.y - bend} ${end.x} ${end.y}`
}

/** A história presa: um palco com o retrato, os pontos e as cenas, conduzido pela rolagem. */
export default function Story({ points, journey, treatment, onTreatment, onMark }) {
  const wrap = useRef(null)
  const stage = useRef(null)
  const face = useRef(null)
  const portrait = useRef(null)
  const threads = useRef(null)
  const spots = useRef(null)
  const tray = useRef(null)
  const narrow = useMedia(COMPACT)
  const [frames] = useState(() => new Set())
  const [said, setSaid] = useState('')
  const [fresh, setFresh] = useState([])
  const parts = useRef({ scenes: [], copy: null })
  const rests = useRef({ size: '', boxes: new Map() })
  const last = points.at(-1) ?? CENTER
  const focus = useRef({ from: last, to: last, at: 0 })
  const shown = useRef({ scene: '', open: null, free: null, places: [] }) // o que o último desenho deixou na tela
  const filling = useRef('') // a cena em que a visitante estava sem nenhum ponto
  const { refresh } = useStage(wrap, draw, { pointer: true, intro: 2400 })

  // Pontos, tratamento ou largura mudaram: as medidas guardadas não valem mais, e o palco se redesenha.
  useLayoutEffect(() => {
    parts.current = {
      copy: stage.current.querySelector('.lp-hero .lp-act'),
      scenes: [...stage.current.querySelectorAll('[data-scene]')].map((el) => ({
        el,
        id: el.dataset.scene,
        tied: [...el.querySelectorAll('[data-thread]')],
        flying: [...el.querySelectorAll('[data-fly]')],
      })),
    }
    rests.current.boxes.clear()
    refresh()
  })
  useLayoutEffect(() => {
    let mounted = true
    document.fonts.ready.then(() => {
      if (!mounted) return
      rests.current.boxes.clear()
      refresh()
    })
    return () => {
      mounted = false
    }
  }, [refresh])

  const rest = (el) => {
    const { boxes } = rests.current
    if (!boxes.has(el)) boxes.set(el, restOf(el, stage.current))
    return boxes.get(el)
  }

  /** O último ponto marcado. Quando ele muda, a câmera vai até o novo em 400 ms, em vez de saltar. */
  function follow(still) {
    const now = focus.current
    const time = performance.now()
    const k = still ? 1 : ease(clamp01((time - now.at) / 400))
    const at = { x: mix(now.from.x, now.to.x, k), y: mix(now.from.y, now.to.y, k) }
    const moved = now.to.x !== last.x || now.to.y !== last.y
    if (moved) focus.current = { from: at, to: last, at: time }
    if (moved || k < 1) refresh()
    return at
  }

  function draw({ p, px: mx, py: my, intro, still, width, height }) {
    const size = { width, height }
    if (rests.current.size !== `${width} ${height}`) rests.current = { size: `${width} ${height}`, boxes: new Map() }
    const copy = rest(parts.current.copy)
    let frame = frameAt(p, {
      narrow,
      still,
      focus: follow(still),
      top: (copy.top + copy.height + 14) / height,
      bottom: (rest(tray.current).top - (narrow ? 10 : 12)) / height,
      ratio: width / height,
    })
    if (intro < 1) frame = opening(frame, intro)
    const { scene, scenes, field: violet } = frame
    const eyes = (frame.pose.y + (EYES - frame.pose.fy) * frame.pose.size) * height

    const pose = { ...frame.pose, yaw: limit(frame.pose.yaw + mx * 0.1, 0.35), pitch: limit(frame.pose.pitch + my * 0.05, 0.14) }
    portrait.current.render({ ...frame, pose, width, height })
    const { flat } = portrait.current
    if (flat) pose.yaw = pose.pitch = 0

    // A bandeja e os lugares livres existem na abertura e no plano; os pontos marcados, em todas as cenas.
    const { t } = scenes[scene]
    const open = scene === 'inicio' || (scene === 'plano' && still) ? 1 : scene === 'plano' ? 1 - span(t, 0.88, 0.97) : 0
    // Sem nenhum ponto, os lugares ficam abertos em qualquer cena, que se preenche à vista de quem toca. Eles só se
    // fecham quando ela sai, para quem marcou pelo teclado não perder o foco.
    if (!points.length) filling.current = scene
    else if (filling.current !== scene) filling.current = ''
    const kept = filling.current && (!points.length || still ? 1 : 1 - span(t, 0.9, 1))
    const free = Math.max(open, kept || 0)
    const awake = span(intro, 0.7, 1) // os pontos e a bandeja chegam depois da luz
    const el = stage.current
    put(el, '--intro', intro.toFixed(3))
    put(el, '--awake', awake.toFixed(3))
    put(el, '--open', open.toFixed(3))
    put(el, '--free', free.toFixed(3))
    put(el, '--aside', (scene === 'inicio' || (narrow && !isLying(width / height)) ? 0 : ease(span(t, 0, 0.32))).toFixed(3))
    put(el, '--dot', px(Math.min(22, Math.max(13, pose.size * height * 0.018))))
    if (scene === 'inicio') {
      put(el, '--eyes', px(eyes))
      put(el, '--ears', px(EARS * frame.pose.size * height))
    }
    put(el, '--field-on', violet.toFixed(3))
    if (shown.current.open !== open > 0) el.toggleAttribute('data-open', open > 0)
    if (shown.current.free !== free > 0) spots.current.inert = !free
    el.classList.toggle('violet', violet >= 0.5)
    el.dataset.pose = JSON.stringify(pose)

    const places = SPOTS.map((spot) => project(spot.x, spot.y, pose, size, flat))
    const marked = []
    SPOTS.forEach((spot, i) => {
      const button = spots.current.children[i]
      put(button, 'transform', `translate(${px(places[i].x)}, ${px(places[i].y)})`)
      put(button, 'opacity', span(places[i].y, 62, 84).toFixed(2)) // atrás do cabeçalho, o ponto some
      const point = points.find((item) => item.id === spot.id)
      if (!point) return
      marked.push({ ...places[i], treatment: point.treatment })
      const scan = scanAt(spot)
      const lit = scene === 'plano' && !still && !fresh.includes(spot.id) ? Math.max(1 - span(t, 0, 0.2), span(t, scan, scan + 0.05)) : 1
      put(button, '--go', (lit * awake).toFixed(3))
    })

    for (const { el: section, id } of parts.current.scenes) {
      put(section, '--t', scenes[id].t.toFixed(4))
      put(section, '--on', scenes[id].on.toFixed(3))
      section.toggleAttribute('data-seen', scenes[id].on >= 0.5)
    }
    const { tied = [], flying = [] } = parts.current.scenes.find((s) => s.id === scene)
    fly(flying, marked.length ? marked : [places[4]])
    tie(tied, marked, t, still)

    const info = { ...frame, pose, width, height, narrow, still, flat }
    frames.forEach((run) => run(info))

    // Com movimento reduzido a câmera corta de uma cena para a outra: o rosto reaparece em vez de pular.
    if (still && shown.current.scene !== scene) face.current.animate({ opacity: [0, 1] }, 300)
    shown.current = { scene, open: open > 0, free: free > 0, places }
  }

  /**
   * `data-fly`: a distância do repouso de cada peça até o ponto marcado mais perto dela, ou, em `data-fly="botox"`,
   * até o último daquele tratamento, de onde também sai o fio. Escrita antes de `tie`, que mede a peça já no lugar.
   */
  function fly(pieces, from) {
    for (const el of pieces) {
      const box = rest(el)
      const own = from.findLast((m) => m.treatment === el.dataset.fly)
      const ways = (own ? [own] : from).map(({ x, y }) => ({ x: x - box.left - box.width / 2, y: y - box.top - box.height / 2 }))
      const way = ways.reduce((a, b) => (Math.hypot(b.x, b.y) < Math.hypot(a.x, a.y) ? b : a))
      put(el, '--ox', px(way.x))
      put(el, '--oy', px(way.y))
    }
  }

  /** `data-thread`: um fio do último ponto de cada tratamento até o elemento, onde quer que ele esteja agora. */
  function tie(elements, marked, t, still) {
    const base = elements.length && stage.current.getBoundingClientRect()
    const boxes = elements.map((el) => el.getBoundingClientRect()) // todas antes de escrever: cada leitura depois custaria um layout
    ;[...threads.current.children].forEach((path, i) => {
      const el = elements[i]
      const from = el && marked.findLast((m) => m.treatment === el.dataset.thread)
      put(path, 'opacity', from ? (still ? 1 : 1 - span(t, 0.82, 0.9)).toFixed(3) : '0') // some antes da etiqueta, que ficaria transparente por cima dele
      if (!from) return
      const box = boxes[i]
      path.setAttribute('d', threadTo(from, { left: box.left - base.left, right: box.right - base.left, top: box.top - base.top, bottom: box.bottom - base.top }))
      put(path, 'stroke', `var(--t-${el.dataset.thread})`)
      put(path, 'stroke-dashoffset', (1 - span(t, 0.1, 0.4)).toFixed(3))
    })
  }

  function mark(spot) {
    const now = points.find((p) => p.id === spot.id)
    const option = OPTIONS.find((o) => o.key === treatment)
    setSaid(now?.treatment === treatment ? `${spot.name}: ponto retirado` : `${spot.name}: ${option.label}, ${formatAmount(option.initial)} ${option.unit}`)
    if (shown.current.scene === 'plano') setFresh((list) => [...new Set([...list, spot.id])])
    onMark(spot.id)
  }

  function tap(e) {
    const { free, places } = shown.current
    const target = e.target.closest('a, button')
    if (!free || (target && !spots.current.contains(target))) return
    // Pelo teclado o clique não tem lugar na tela: vale o botão em foco.
    if (target && e.detail === 0) return mark(SPOTS[[...spots.current.children].indexOf(target)])
    // No celular as áreas de 44 px se cruzam: vale o lugar mais perto do dedo, e não o botão de cima.
    const box = stage.current.getBoundingClientRect()
    const reach = places.map(({ x, y }) => Math.hypot(e.clientX - box.left - x, e.clientY - box.top - y))
    const nearest = Math.min(...reach)
    if (nearest <= REACH) mark(SPOTS[reach.indexOf(nearest)])
  }

  return (
    <Frames value={frames}>
      <div className="lp-story" ref={wrap} style={{ height: `${(TOTAL + 1) * 100}svh` }}>
        <div className="lp-stage violet" ref={stage} onClick={tap}>
          <div className="lp-field" />
          <Hero />
          <div className="lp-face" ref={face}>
            <Portrait ref={portrait} alt="Retrato de uma mulher, de frente" onReady={refresh} />
            <svg ref={threads} aria-hidden="true">
              {OPTIONS.map((o) => (
                <path key={o.key} pathLength="1" />
              ))}
            </svg>
          </div>
          <div className="lp-tray" ref={tray}>
            <p aria-live="polite">{said || 'Toque no rosto para marcar um ponto'}</p>
            <div className="lp-options violet" role="group" aria-label="Tratamento do próximo ponto">
              {OPTIONS.map((o) => (
                <button key={o.key} type="button" aria-pressed={treatment === o.key} onClick={() => onTreatment(o.key)}>
                  <i style={{ background: o.color }} />
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div className="lp-spots violet" ref={spots} role="group" aria-label="Pontos do rosto">
            {SPOTS.map((s) => {
              const point = points.find((p) => p.id === s.id)
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={Boolean(point)}
                  aria-label={point ? `${s.name}, ${point.label}` : s.name}
                  style={point && { color: `var(--t-${point.treatment})` }}
                >
                  <i key={point?.treatment} />
                </button>
              )
            })}
          </div>
          <Plan points={points} fresh={fresh} />
          <Stock journey={journey} />
          <Term journey={journey} />
          <Budget journey={journey} />
          <Return journey={journey} />
          <Record points={points} journey={journey} />
        </div>
      </div>
    </Frames>
  )
}
