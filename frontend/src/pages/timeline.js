// Funções puras do histórico do paciente. Verificação sem tela: node src/pages/timeline.check.mjs
import { CLINIC_TIME_ZONE, clinicToday } from '../planning/technique.js'
import { fromDay } from '../today/dates.js'

/** Junta os vizinhos de mesma chave, na ordem recebida: [{ key, items }]. */
function runs(list, keyOf) {
  const out = []
  for (const item of list) {
    const key = keyOf(item)
    if (out.at(-1)?.key !== key) out.push({ key, items: [] })
    out.at(-1).items.push(item)
  }
  return out
}

/** Dias (AAAA-MM-DD), no fuso da clínica: o que passou da meia-noite em UTC não vira o dia seguinte. */
export const groupByDay = (items) => runs(items, (item) => clinicToday(new Date(item.at)))

/** Meses (AAAA-MM) e, em cada um, os dias. */
export const groupByMonth = (items) => runs(groupByDay(items), (day) => day.key.slice(0, 7)).map(({ key, items: days }) => ({ key, days }))

/** "14:05", no fuso da clínica. */
export const timeOf = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: CLINIC_TIME_ZONE })

// Nome de cada tipo no filtro, na ordem dos botões.
const KIND_NAMES = [
  ['aplicacao', 'Aplicações'],
  ['foto', 'Fotos'],
  ['termo', 'Termos'],
  ['agendamento', 'Agendamentos'],
  ['plano', 'Planos'],
  ['intercorrencia', 'Intercorrências'],
  ['anamnese', 'Anamnese'],
  ['orcamento', 'Orçamentos'],
  ['pagamento', 'Pagamentos'],
]
const AT_A_GLANCE = 8 // até aqui a lista se lê de uma vez, sem filtro

/** Tipos que existem no histórico: [[chave, nome]]. Vazio quando filtrar não ajuda: poucos registros ou um tipo só. */
export function kindFilters(items) {
  const found = items.length > AT_A_GLANCE ? KIND_NAMES.filter(([key]) => items.some((item) => item.kind === key)) : []
  return found.length > 1 ? found : []
}

/** Tipo pedido no endereço (?tipo=foto), ou '' quando ele não tem botão: sem botão não haveria como voltar a ver tudo. */
export const askedKind = (value, items) => (kindFilters(items).some(([key]) => key === value) ? value : '')

/** O histórico em uma frase. cut: a lista parou no limite, então há registros mais antigos fora dela. */
export function historySentence(items, cut = false) {
  if (!items.length) return ''
  const day = clinicToday(new Date(items.at(-1).at))
  const first = fromDay(day).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
  if (items.length === 1) return `1 registro, em ${first}.`
  return cut ? `Os ${items.length} registros mais recentes, desde ${first}.` : `${items.length} registros, desde ${first}.`
}

// Aba do paciente (ou rota) de cada tipo de referência. A rastreabilidade das aplicações fica em "Prontuário / Termos".
const TAB_BY_REF = {
  plan: 'planejamento',
  application: 'prontuario',
  signature: 'prontuario',
  adverse_event: 'intercorrencias',
  photo: 'evolucao',
  anamnesis: 'anamnese',
}

/** Caminho para onde o item leva, ou null quando o tipo ainda não tem tela. */
export function itemPath(item, patientId) {
  const type = item.ref?.type
  if (type === 'appointment') return '/agenda'
  if (type === 'budget') return `/financeiro?orcamento=${item.ref.id}`
  return TAB_BY_REF[type] ? `/pacientes/${patientId}/${TAB_BY_REF[type]}` : null
}
