// Pontos de um plano no rosto de referência: para desenhar no rosto em traço (LineFace) e para reaproveitar uma sessão.
import { MODEL_TEMPLATE } from './modelFace.js'
import { assignSides } from './regions.js'

const TURN = Math.PI * (3 - Math.sqrt(5)) // ângulo áureo: pontos sem nome se espalham sem se alinhar
const SPREAD = 0.018

/**
 * Plano feito no rosto de referência usa a própria posição. Plano antigo, feito sobre a foto do paciente (photo_id), tem
 * a coordenada da foto dele: vale então a posição de referência do ponto ou, sem nome, o centro da região daquele lado.
 */
export function onReference({ photo_id, points }) {
  if (photo_id == null) return points
  const unnamed = new Map()
  return assignSides(points).flatMap((point) => {
    const spots = MODEL_TEMPLATE.filter((p) => p.region === point.region && p.side === point.side)
    if (!spots.length) return []
    const named = spots.find((p) => p.point_key === point.point_key)
    if (named) return [{ ...point, x: named.x, y: named.y }]
    const key = `${point.region}|${point.side}`
    const n = unnamed.get(key) ?? 0
    unnamed.set(key, n + 1)
    const r = n === 0 ? 0 : SPREAD * Math.sqrt(n)
    const mean = (axis) => spots.reduce((sum, p) => sum + p[axis], 0) / spots.length
    return [{ ...point, x: mean('x') + r * Math.cos(n * TURN), y: mean('y') + r * Math.sin(n * TURN) }]
  })
}

/** Só o que o desenho usa, e só os pontos com dose. */
export const faceMapPoints = (plan) =>
  plan ? onReference(plan).filter((p) => p.amount > 0).map(({ x, y, treatment, amount }) => ({ x, y, treatment, amount })) : []
