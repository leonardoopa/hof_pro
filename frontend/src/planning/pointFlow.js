// Ponto criado pelo toque na região ampliada. Sem tratamento escolhido na sessão, nasce pendente: sem tratamento e
// sem quantidade, e o plano não salva até a profissional escolher. Depois, cada toque repete o último tratamento.
import { formatAmount, treatmentOf } from './regions.js'

/** Cor do ponto pendente (neutra), no rosto, na lista e no painel. */
export const PENDING_COLOR = '#8b8696'

export function newPoint({ x, y, zone, nextTreatment }) {
  const base = { region: zone.region, side: zone.side, point_key: '', x, y }
  if (!nextTreatment) return { ...base, treatment: null, amount: 0, pending: true }
  return { ...base, treatment: nextTreatment, amount: treatmentOf(nextTreatment).initial, pending: false }
}

/** Troca o tratamento do ponto. Entre unidades diferentes (U e ml) a quantidade vira a dose inicial do novo. */
export function withTreatment(point, key) {
  const keep = !point.pending && point.treatment && treatmentOf(point.treatment).unit === treatmentOf(key).unit
  return { ...point, treatment: key, amount: keep ? point.amount : treatmentOf(key).initial, pending: false }
}

export const hasPending = (points) => points.some((p) => p.pending)

export function nextLabel(key) {
  const t = treatmentOf(key)
  return `Próximos pontos: ${t.label} ${formatAmount(t.initial)} ${t.unit}`
}
