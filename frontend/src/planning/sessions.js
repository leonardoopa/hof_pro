// Sessões anteriores do paciente: os planos salvos que não são o que está aberto.
import { onReference } from './faceMap.js'

const when = (plan) => plan.applied_at ?? plan.created_at

/** Da mais recente para a mais antiga. Plano sem ponto não tem o que mostrar nem o que reaproveitar. */
export const previousSessions = (plans, openId) =>
  plans.filter((p) => p.id !== openId && p.points.length > 0).sort((a, b) => new Date(when(b)) - new Date(when(a)))

export const sessionDay = (plan) => new Date(when(plan)).toLocaleDateString('pt-BR')
export const sessionState = (plan) => (plan.applied_at ? 'Aplicada' : 'Planejada, não aplicada')

/** Pontos para um rascunho a partir de uma sessão: tudo igual, menos o lote, que pode ter acabado ou vencido. */
export const draftFrom = (plan) =>
  onReference(plan).map(({ region, point_key, treatment, x, y, amount, technique, depth }) => ({
    region, point_key: point_key ?? '', treatment, x, y, amount, technique, depth, lot_id: null,
  }))
