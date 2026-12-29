// Os retornos em palavras, para a tela Retornos.
import { dueLabel } from './message.js'

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`

/** "3 pacientes com o retorno vencido e 1 que vence nos próximos 30 dias." Cada item da lista é um tratamento de um paciente. */
export function returnsSentence(items, days) {
  const overdue = items.filter((i) => i.status === 'vencido')
  const soon = items.length - overdue.length
  const within = `nos próximos ${days} dias`
  if (!items.length) return `Nenhum retorno vencido nem para vencer ${within}.`
  const people = new Set(overdue.map((i) => i.patient_id)).size
  const what = people === overdue.length ? 'o retorno vencido' : `${overdue.length} retornos vencidos`
  const late = people ? `${count(people, 'paciente', 'pacientes')} com ${what}` : 'Nenhum retorno vencido'
  return soon ? `${late} e ${count(soon, 'que vence', 'que vencem')} ${within}.` : `${late}.`
}

/** O prazo em duas partes, para a quantidade ficar maior que a palavra: ['Vencido há', '31 dias'], ['Vence', 'hoje']. */
export function dueParts(daysOverdue) {
  const label = dueLabel(daysOverdue)
  const at = label.search(/\d|hoje|amanhã/)
  return [label.slice(0, at).trim(), label.slice(at)]
}

/** "120 dias para toxina, 180 para bioestimulador e 365 para preenchedor", na ordem em que o servidor manda. */
export const defaultsText = (defaults) =>
  new Intl.ListFormat('pt-BR').format(Object.entries(defaults).map(([kind, days], i) => `${days}${i ? '' : ' dias'} para ${kind}`))
