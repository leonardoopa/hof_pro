// A demonstração da página pública: os pontos que a visitante marca e o que eles viram em cada etapa.
// Lotes, saldos e preços são de exemplo. As quantidades são as iniciais do próprio planejamento (regions.js), não dose sugerida.
import { MODEL_TEMPLATE } from '../planning/modelFace.js'
import { TREATMENTS, regionOf, round2, treatmentOf } from '../planning/regions.js'

// Os lugares tocáveis: poucos e afastados, para o dedo acertar no celular.
const PLACES = [
  ['testa', 'C', 'frontal_lateral_d', 'Testa, lateral direita'],
  ['testa', 'C', 'frontal_medial_d', 'Testa, medial direita'],
  ['testa', 'C', 'frontal_medial_e', 'Testa, medial esquerda'],
  ['testa', 'C', 'frontal_lateral_e', 'Testa, lateral esquerda'],
  ['glabela', 'C', 'procero', 'Glabela, prócero'],
  ['periorbital', 'D', 'medio', 'Pé de galinha direito'],
  ['periorbital', 'E', 'medio', 'Pé de galinha esquerdo'],
  ['malar', 'D', 'medial', 'Malar medial direito'],
  ['malar', 'E', 'medial', 'Malar medial esquerdo'],
  ['nasolabial', 'D', 'sulco', 'Sulco nasolabial direito'],
  ['nasolabial', 'E', 'sulco', 'Sulco nasolabial esquerdo'],
  ['boca', 'C', 'vermelhao_superior', 'Vermelhão superior'],
  ['boca', 'C', 'vermelhao_inferior', 'Vermelhão inferior'],
  ['mandibula', 'D', 'corpo', 'Corpo mandibular direito'],
  ['mandibula', 'E', 'corpo', 'Corpo mandibular esquerdo'],
  ['mento', 'C', 'pogonio', 'Mento, pogônio'],
]

export const SPOTS = PLACES.map(([region, side, point, name]) => {
  const { x, y } = MODEL_TEMPLATE.find((p) => p.region === region && p.side === side && p.point_key === point)
  return { id: `${region}-${side}-${point}`, region, x, y, name }
})
const spotOf = (id) => SPOTS.find((s) => s.id === id)

/** O plano com que a página abre. */
export const START = [
  ['testa-C-frontal_medial_d', 'botox'],
  ['testa-C-frontal_medial_e', 'botox'],
  ['nasolabial-D-sulco', 'preenchimento'],
  ['nasolabial-E-sulco', 'preenchimento'],
].map(([id, treatment]) => ({ id, treatment }))

export const OPTIONS = TREATMENTS.filter((t) => t.key !== 'outro')

const STOCK = {
  botox: { product: 'Toxina botulínica', term: 'Toxina botulínica', lot: 'TX-2291', expires: '08/2027', balance: 100, days: 120, price: 45000 },
  preenchimento: { product: 'Ácido hialurônico', term: 'Preenchimento', lot: 'AH-0417', expires: '03/2028', balance: 5, days: 365, price: 120000 },
  bioestimulador: { product: 'Bioestimulador', term: 'Bioestimulador', lot: 'BE-1108', expires: '11/2027', balance: 10, days: 180, price: 160000 },
  skinbooster: { product: 'Skinbooster', term: 'Skinbooster', lot: 'SK-3350', expires: '06/2027', balance: 4, days: 90, price: 70000 },
}

/** Tocar marca; tocar de novo com o mesmo tratamento tira; com outro, troca. */
export function toggle(marks, id, treatment) {
  const now = marks.find((m) => m.id === id)
  if (!now) return [...marks, { id, treatment }]
  return now.treatment === treatment ? marks.filter((m) => m.id !== id) : marks.map((m) => (m.id === id ? { id, treatment } : m))
}

/** Os pontos guardados de uma visita. Se algum não existe mais ou veio estragado, vale o plano com que a página abre. */
export function marksFrom(saved) {
  const good = Array.isArray(saved) && saved.every((m) => spotOf(m?.id) && OPTIONS.some((o) => o.key === m.treatment))
  return good && new Set(saved.map((m) => m.id)).size === saved.length ? saved : START
}

/** Os pontos marcados com lugar, nome, quantidade e, no preenchedor, o aviso de risco da região. */
export const pointsOf = (marks) =>
  marks.map(({ id, treatment }) => {
    const { initial, unit, label } = treatmentOf(treatment)
    const spot = spotOf(id)
    return { ...spot, treatment, label, amount: initial, unit, risk: treatment === 'preenchimento' ? (regionOf(spot.region).risk ?? '') : '' }
  })

/** Um item por tratamento marcado: lote, saldo, preço (centavos) e data de retorno contada de `today`. */
export function journeyOf(points, today) {
  return OPTIONS.flatMap(({ key, label, unit, color }) => {
    const mine = points.filter((p) => p.treatment === key)
    if (!mine.length) return []
    const stock = STOCK[key]
    const amount = round2(mine.reduce((sum, p) => sum + p.amount, 0))
    const areas = [...new Set(mine.map((p) => p.region))]
    const back = new Date(today)
    back.setDate(back.getDate() + stock.days)
    return [{ key, label, unit, color, ...stock, amount, left: round2(stock.balance - amount), areas: areas.map((r) => regionOf(r).short ?? regionOf(r).label), total: stock.price * areas.length, back }]
  })
}

/** As primeiras linhas de uma lista e quantas ficaram de fora: "e mais N" ocupa o lugar de uma. */
export const rowsOf = (list, max) =>
  list.length <= max ? { shown: list, more: 0 } : { shown: list.slice(0, max - 1), more: list.length - max + 1 }
