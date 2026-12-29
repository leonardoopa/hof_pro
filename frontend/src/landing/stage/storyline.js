// O roteiro da história presa: de onde a câmera olha em cada ponto da rolagem.
import { clamp01, ease, mix, span } from './timeline.js'

export const SCENES = [
  { id: 'inicio', length: 1 },
  { id: 'plano', length: 1.6 },
  { id: 'estoque', length: 1.4 },
  { id: 'termo', length: 1.4 },
  { id: 'orcamento', length: 1.4 },
  { id: 'retorno', length: 1.5 },
  { id: 'ficha', length: 1.9 },
]
export const TOTAL = SCENES.reduce((sum, s) => sum + s.length, 0)

// O lugar (fx, fy) da foto cai em (x, y) do palco.
const pose = (fx, fy, x, y, size, yaw = 0) => ({ fx, fy, x, y, size, yaw, pitch: 0 })

// Lugares da cabeça na foto, em fração: o alto do cabelo, o queixo e quanto da altura a largura dela ocupa.
const CROWN = 0.08
const CHIN = 0.877
const HEAD = 0.57

/**
 * Na abertura o rosto é tão grande quanto a tela deixa: do cabelo ao queixo entre `top` e `bottom`, com ar dos lados.
 * Ele se apoia em `bottom`; `lift` é a parte da altura que sobra que ele sobe.
 */
function portrait(top, bottom, ratio, breadth, lift = 0) {
  const size = Math.min((bottom - top) / (CHIN - CROWN), (breadth * ratio) / HEAD)
  return pose(0.496, CHIN, 0.5, bottom - lift * (bottom - top - size * (CHIN - CROWN)), size)
}

/** Na ficha o rosto divide a largura com duas peças: `tall` é a parte da altura da tela que sobra para ele (record.css). */
const centre = (tall, ratio) => pose(0.496, CHIN, 0.5, 0.845 - (1 - tall) * 0.35, (0.82 * tall) / Math.min(1, ratio / 1.6))

/** Janela estreita e deitada (celular virado): empilhado não cabe, e no plano o rosto fica ao lado do texto. */
export const isLying = (ratio) => ratio > 1

// wide: tela larga. narrow: até 900 px, com o mesmo yaw.
const SHOTS = {
  // Em tela larga e em pé (tablet grande) sobra altura, e o rosto vai para o meio dela.
  inicio: { wide: (f, { bottom, ratio }) => portrait(0.04, bottom, ratio, 0.37, 0.45 * span(1.25 - ratio, 0, 0.5)), narrow: (f, { top, bottom, ratio }) => portrait(top, bottom, ratio, 0.8), light: [-0.4, -0.5, 1], field: 1 },
  plano: { wide: () => pose(0.496, 0.5, 0.71, 0.465, 1.22, -0.24), narrow: (f, { ratio }) => (isLying(ratio) ? pose(0.496, 0.5, 0.75, 0.55, Math.min(0.95, ratio * 0.8)) : pose(0.496, 0.54, 0.5, 0.25, 0.55)), light: [-0.7, -0.3, 0.8], field: 0 },
  // A câmera pende para o último ponto sem levar a testa para trás do cabeçalho.
  estoque: { wide: (f) => pose(f.x, f.y, 0.26 + (f.x - 0.496) * 0.6, 0.21 + (f.y - 0.358) * 1.2, 1.3, 0.24), narrow: (f, { ratio }) => (isLying(ratio) ? pose(f.x, f.y, 0.78 + ((f.x - 0.496) * 0.74) / ratio, 0.56 + (f.y - 0.5) * 0.85, 0.85) : pose(f.x, f.y, 0.5 + (f.x - 0.496) * 0.6, 0.155 + (f.y - 0.358) * 0.56, 0.56)), light: [0.8, -0.3, 0.7], field: 0 },
  termo: { wide: () => pose(0.496, 0.45, 0.82, 0.44, 1.08, -0.22), narrow: (f, { ratio }) => (isLying(ratio) ? pose(0.496, 0.5, 0.78, 0.56, 0.85) : pose(0.496, 0.358, 0.5, 0.155, 0.56)), light: [-0.5, -0.5, 0.9], field: 0 },
  orcamento: { wide: () => pose(0.496, 0.5, 0.265, 0.53, 1.06), narrow: () => pose(0.496, 0.552, 0.4, 0.27, 0.4), light: [0, -0.3, 1], field: 0 },
  retorno: { wide: () => pose(0.496, 0.5, 0.71, 0.5, 1.2, -0.28), narrow: () => pose(0.496, 0.5, 0.5, 0.23, 0.39), light: [-1, -0.15, 0.5], sweep: [0.8, -0.25, 0.75], field: 0 },
  ficha: { wide: (f, { ratio }) => centre(Math.min(1, 0.85 * ratio), ratio), narrow: () => pose(0.496, 0.5, 0.5, 0.235, 0.41), light: [-0.2, -0.5, 1], field: 1 },
}

// Onde começa a malha, em fração da foto, e a altura da faixa que percorre o rosto.
const FACE_TOP = 0.308
const BAND = 0.35 * (CHIN - FACE_TOP)

const blend = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], t)]))
const mixList = (a, b, t) => a.map((v, i) => mix(v, b[i], t))

/** Câmera e luz de uma cena no instante `t`, sem contar a entrada vinda da anterior. */
function shot(id, t, narrow, focus, room) {
  const s = SHOTS[id]
  const at = s.wide(focus, room)
  // No celular muda o enquadramento, o giro é o mesmo.
  const view = narrow ? { ...s.narrow(focus, room), yaw: at.yaw } : at
  // Em tela mais quadrada o rosto encolhe, para não invadir a coluna do texto.
  if (!narrow && id !== 'inicio') view.size *= Math.min(1, room.ratio / 1.6)
  view.yaw += 0.05 * Math.sign(view.yaw) * span(t, 0.32, 1)
  return { pose: view, light: s.sweep ? mixList(s.light, s.sweep, span(t, 0.32, 0.8)) : s.light, field: s.field }
}

function visibility(i, t) {
  const rise = i === 0 ? 1 : span(t, 0.2, 0.36)
  if (i === SCENES.length - 1) return rise
  return rise * (1 - (i === 0 ? span(t, 0.55, 0.9) : span(t, 0.9, 1)))
}

/** A faixa da malha depois de andar `k` (0 a 1) do rosto. */
function band(alpha, k) {
  const from = mix(FACE_TOP - BAND, CHIN, k)
  return { alpha, from, to: from + BAND }
}
const mesh = (id, t) => band(id === 'plano' ? 0.7 * (1 - span(t, 0.75, 0.85)) : 0, span(t, 0.3, 0.75))

/** O instante do plano em que o meio da faixa passa pelo lugar: aí o ponto e a linha dele acendem, um lado antes do outro. */
export const scanAt = ({ x, y }) => mix(0.3, 0.7, span(y + BAND / 2, FACE_TOP, CHIN + BAND)) + 0.04 * (x - 0.3)

/** A chegada, de `k` 0 a 1: a luz vem de lado e sobe até a da cena, e a malha passa uma vez. */
export function opening(frame, k) {
  const rise = ease(span(k, 0, 0.75))
  const pass = span(k, 0.12, 0.85)
  return {
    ...frame,
    light: mixList([-1, 0.15, -0.1], frame.light, rise),
    lit: mix(0.9, frame.lit, rise),
    mesh: frame.mesh.alpha ? frame.mesh : band(0.6 * Math.sin(Math.PI * pass), pass),
  }
}

/**
 * Tudo o que o palco mostra no progresso `p` (0 a 1) da história. `top` e `bottom` são o vão que a
 * abertura deixa para o rosto, em fração da altura, e `ratio` é a largura do palco sobre a altura.
 */
export function frameAt(p, { narrow = false, still = false, focus = { x: 0.496, y: 0.45 }, top = 0.43, bottom = 0.86, ratio = narrow ? 0.6 : 1.6 } = {}) {
  const run = clamp01(p) * TOTAL
  const room = { top, bottom, ratio }
  const scenes = {}
  let index = 0
  let start = 0
  SCENES.forEach(({ id, length }, i) => {
    if (run >= start) index = i
    const t = clamp01((run - start) / length)
    scenes[id] = { t, on: 0 }
    start += length
  })
  const { id } = SCENES[index]
  const t = still ? 1 : scenes[id].t
  scenes[id] = { t, on: still ? 1 : visibility(index, t) }

  let { pose: view, light, field } = shot(id, t, narrow, focus, room)
  if (still) view = { ...view, yaw: 0, pitch: 0 }
  else if (index > 0) {
    // A câmera parte de onde a cena anterior parou.
    const before = shot(SCENES[index - 1].id, 1, narrow, focus, room)
    const k = ease(span(t, 0, 0.32))
    view = blend(before.pose, view, k)
    light = mixList(before.light, light, k)
    field = mix(before.field, field, k)
  }

  const net = mesh(id, t)
  if (still) net.alpha = 0
  return { scene: id, scenes, pose: view, light, lit: mix(0.45, 0.6, field), mesh: net, field }
}
