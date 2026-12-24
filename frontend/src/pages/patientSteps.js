// Etapas da ficha, na ordem do atendimento, e o estado de cada uma a partir da visão geral (/patients/{id}/overview).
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
