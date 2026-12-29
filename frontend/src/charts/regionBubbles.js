// Aplicações por região como círculos no rosto de referência: um por região e tratamento, dividido entre os dois lados
// quando a região é bilateral (o registro da aplicação não guarda o lado).
import { MODEL_FACE, MODEL_TEMPLATE } from '../planning/modelFace.js'
import { bubbleRadius, settle } from './scale.js'

const { naturalWidth: W, naturalHeight: H } = MODEL_FACE

// região -> [{ side, x, y }]: o meio dos pontos sugeridos daquela região, em cada lado
const HOMES = new Map()
for (const { region, side } of MODEL_TEMPLATE) {
  const homes = HOMES.get(region) ?? []
  if (homes.some((h) => h.side === side)) continue
  const spots = MODEL_TEMPLATE.filter((p) => p.region === region && p.side === side)
  const mean = (axis) => spots.reduce((sum, p) => sum + p[axis], 0) / spots.length
  HOMES.set(region, [...homes, { side, x: mean('x') * W, y: mean('y') * H }])
}

/** [{ region, treatment, applications }] -> círculos { key, region, treatment, side, count, value, r, x, y, home }, os maiores antes. */
export function bubblesOf(rows) {
  const marks = rows.flatMap(({ region, treatment, applications }) => {
    const homes = HOMES.get(region) ?? []
    // o segundo tratamento da mesma região começa ao lado do primeiro, para fora do rosto
    const nth = rows.filter((r) => r.region === region).findIndex((r) => r.treatment === treatment)
    return homes.map(({ side, x, y }) => ({
      key: `${region}-${treatment}-${side}`, region, treatment, side, count: applications, value: applications / homes.length,
      home: { x, y }, x: x + nth * (side === 'D' ? -1 : 1), y,
    }))
  })
  const max = Math.max(0, ...marks.map((m) => m.value))
  // com muitos círculos, todos diminuem juntos para caber no rosto
  const largest = Math.min(56, 300 / Math.sqrt(Math.max(marks.length, 1)))
  const sized = marks.map((m) => ({ ...m, r: bubbleRadius(m.value, max, { smallest: Math.min(14, largest / 2), largest }) }))
  return settle(sized.filter((m) => m.r > 0)).sort((a, b) => b.r - a.r)
}
