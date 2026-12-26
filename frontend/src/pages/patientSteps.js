// Etapas da ficha, na ordem do atendimento, e o estado de cada uma a partir da visão geral (/patients/{id}/overview).
import { ddmmyyyy } from '../today/dates.js'

export const STEPS = [
  { to: 'anamnese', label: 'Anamnese' },
  { to: 'prontuario', label: 'Prontuário / Termos' },
  { to: 'planejamento', label: 'Planejamento' },
  { to: 'evolucao', label: 'Evolução' },
  { to: 'resumo', label: 'Resumo e Orientações' },
  { to: 'intercorrencias', label: 'Intercorrências' },
  { to: 'historico', label: 'Histórico' },
]

const done = (text) => ({ level: 'done', text })
const todo = (text) => ({ level: 'todo', text })

const ANAMNESIS = { ausente: todo('não preenchida'), sem_assinatura: todo('falta assinar'), assinada: done('assinada') }

/** { etapa: { level: 'done' | 'todo', text } }. Etapa sem estado a dizer fica de fora. */
export function stepStates(overview) {
  if (!overview) return {}
  const { anamnesis, terms_missing: terms, plan, open_events: events } = overview
  const states = { anamnese: ANAMNESIS[anamnesis] }
  if (terms.length) states.prontuario = todo(`${terms.length} ${terms.length === 1 ? 'termo' : 'termos'} a assinar`)
  else if (plan) states.prontuario = done('termos assinados')
  if (plan?.applied_at) states.planejamento = done('aplicado')
  if (events) states.intercorrencias = todo(`${events} em acompanhamento`)
  return states
}

/** { etapa: texto }: como está cada uma, para a entrada da ficha no celular. `hidden`: paciente com dados ocultos, de quem o
    plano e as fotos não vêm. */
export function stepNotes(overview, hidden) {
  if (!overview) return {}
  const { anamnesis, anamnesis_at: signedAt, plan, photos, last_photo_at: photoAt } = overview
  const states = stepStates(overview)
  const planned = !plan ? 'nenhum plano ainda' : plan.applied_at ? `aplicado em ${ddmmyyyy(plan.applied_at)}` : `plano de ${ddmmyyyy(plan.created_at)}, por aplicar`
  const pictures = !photos ? 'nenhuma foto ainda' : photos === 1 ? `1 foto, de ${ddmmyyyy(photoAt)}` : `${photos} fotos, a última de ${ddmmyyyy(photoAt)}`
  return {
    anamnese: anamnesis === 'assinada' && signedAt ? `assinada em ${ddmmyyyy(signedAt)}` : states.anamnese.text,
    prontuario: states.prontuario?.text ?? 'nenhum termo a assinar',
    planejamento: hidden ? 'dados ocultos' : planned,
    evolucao: hidden ? 'dados ocultos' : pictures,
    resumo: 'para imprimir ou enviar',
    intercorrencias: states.intercorrencias?.text ?? 'nenhuma em acompanhamento',
    historico: 'tudo o que foi feito, por data',
  }
}

/** Etapa que pede atenção primeiro, ou nulo: quem está em acompanhamento, depois a primeira que falta. */
export function nextStep(overview, hidden) {
  if (!overview) return null
  const states = stepStates(overview)
  if (states.intercorrencias) return 'intercorrencias'
  if (states.anamnese.level === 'todo') return 'anamnese'
  if (states.prontuario?.level === 'todo') return 'prontuario'
  return hidden || overview.plan?.applied_at ? null : 'planejamento'
}
