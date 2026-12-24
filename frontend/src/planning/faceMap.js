// Pontos de um plano prontos para desenhar no rosto em traço (LineFace).
import { MODEL_TEMPLATE } from './modelFace.js'
import { assignSides } from './regions.js'

const TURN = Math.PI * (3 - Math.sqrt(5)) // ângulo áureo: pontos sem nome se espalham sem se alinhar
const SPREAD = 0.018

/**
 * Plano feito no rosto de referência usa a própria posição. Plano antigo, feito sobre a foto do paciente (photo_id), tem
 * a coordenada da foto dele: vale então a posição de referência do ponto ou, sem nome, o centro da região daquele lado.
 */
export function faceMapPoints(plan) {
  if (!plan) return []
  if (plan.photo_id == null) return used(plan.points).map(({ x, y, treatment, amount }) => ({ x, y, treatment, amount }))
  const unnamed = new Map()
  return used(assignSides(plan.points)).flatMap(({ region, side, point_key, treatment, amount }) => {
    const spots = MODEL_TEMPLATE.filter((p) => p.region === region && p.side === side)
    if (!spots.length) return []
    const named = spots.find((p) => p.point_key === point_key)
    if (named) return [{ x: named.x, y: named.y, treatment, amount }]
    const key = `${region}|${side}`
    const n = unnamed.get(key) ?? 0
    unnamed.set(key, n + 1)
    const r = n === 0 ? 0 : SPREAD * Math.sqrt(n)
    const mean = (axis) => spots.reduce((sum, p) => sum + p[axis], 0) / spots.length
    return [{ x: mean('x') + r * Math.cos(n * TURN), y: mean('y') + r * Math.sin(n * TURN), treatment, amount }]
  })
}

const used = (points) => points.filter((p) => p.amount > 0)
