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

// wide: tela larga. narrow: até 900 px, com o mesmo yaw.
const SHOTS = {
  inicio: { wide: () => pose(0.496, 1, 0.5, 1, 0.93), narrow: () => pose(0.496, 1, 0.5, 0.93, 0.6), light: [-0.4, -0.5, 1], field: 1 },
  plano: { wide: () => pose(0.496, 0.5, 0.7, 0.5, 1.4, -0.24), narrow: () => pose(0.496, 0.46, 0.5, 0.29, 0.72), light: [-0.7, -0.3, 0.8], field: 0 },
  estoque: { wide: (f) => pose(f.x, f.y, 0.29, 0.46, 1.45, 0.24), narrow: (f) => pose(f.x, f.y, 0.5, 0.28, 0.8), light: [0.8, -0.3, 0.7], field: 0 },
  termo: { wide: () => pose(0.496, 0.45, 0.71, 0.45, 1.05, -0.16), narrow: () => pose(0.496, 0.42, 0.5, 0.27, 0.6), light: [-0.2, -0.6, 1], field: 0 },
  orcamento: { wide: () => pose(0.496, 0.5, 0.28, 0.52, 1.12), narrow: () => pose(0.496, 0.5, 0.5, 0.3, 0.58), light: [0, -0.3, 1], field: 0 },
  retorno: { wide: () => pose(0.496, 0.5, 0.71, 0.5, 1.2, -0.28), narrow: () => pose(0.496, 0.46, 0.5, 0.28, 0.66), light: [-0.9, -0.2, 0.6], sweep: [0.9, -0.2, 0.6], field: 0 },
  ficha: { wide: () => pose(0.496, 1, 0.5, 1.02, 0.84), narrow: () => pose(0.496, 0.5, 0.5, 0.3, 0.52), light: [-0.2, -0.5, 1], field: 1 },
}

// Altura do rosto de referência, em fração da foto, e a faixa da malha que o percorre.
const FACE_TOP = 0.308
const CHIN = 0.877
const BAND = 0.35 * (CHIN - FACE_TOP)

const blend = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], t)]))
const mixList = (a, b, t) => a.map((v, i) => mix(v, b[i], t))

/** Câmera e luz de uma cena no instante `t`, sem contar a entrada vinda da anterior. */
function shot(id, t, narrow, focus) {
  const s = SHOTS[id]
  const at = s.wide(focus)
  // No celular muda o enquadramento, o giro é o mesmo.
  const view = narrow ? { ...s.narrow(focus), yaw: at.yaw } : at
  view.yaw += 0.05 * Math.sign(view.yaw) * span(t, 0.32, 1)
  return { pose: view, light: s.sweep ? mixList(s.light, s.sweep, span(t, 0.32, 0.8)) : s.light, field: s.field }
}

function visibility(i, t) {
  const rise = i === 0 ? 1 : span(t, 0.2, 0.36)
  if (i === SCENES.length - 1) return rise
  return rise * (1 - (i === 0 ? span(t, 0.55, 0.9) : span(t, 0.9, 1)))
}

function mesh(id, t) {
  const from = mix(FACE_TOP - BAND, CHIN, span(t, 0.3, 0.75))
  return { alpha: id === 'plano' ? 0.7 * (1 - span(t, 0.75, 0.85)) : 0, from, to: from + BAND }
}

/** Tudo o que o palco mostra no progresso `p` (0 a 1) da história. */
export function frameAt(p, { narrow = false, still = false, focus = { x: 0.496, y: 0.45 } } = {}) {
  const run = clamp01(p) * TOTAL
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

  let { pose: view, light, field } = shot(id, t, narrow, focus)
  if (still) view = { ...view, yaw: 0, pitch: 0 }
  else if (index > 0) {
    // A câmera parte de onde a cena anterior parou.
    const before = shot(SCENES[index - 1].id, 1, narrow, focus)
    const k = ease(span(t, 0, 0.32))
    view = blend(before.pose, view, k)
    light = mixList(before.light, light, k)
    field = mix(before.field, field, k)
  }

  const net = mesh(id, t)
  if (still) net.alpha = 0
  return { scene: id, scenes, pose: view, light, lit: mix(0.45, 0.6, field), mesh: net, field }
}
