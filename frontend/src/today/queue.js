// A fila do dia, sem tela: quem é o próximo, como está cada linha e o que falta antes de começar.
import { formatBRL } from '../finance/money.js'
import { daysBetween, ddmmyyyy, fromDay, hhmm, isSameDay, weekday } from './dates.js'

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
const isClosed = (visit) => visit.status === 'realizado' || visit.status === 'faltou'
const hasEnded = (visit, now) => new Date(visit.ends_at) <= now
const hasStarted = (visit, now) => new Date(visit.starts_at) <= now

const currentOf = (visits, now) => visits.find((v) => !isClosed(v) && !hasEnded(v, now)) ?? null

/** Quem está em atendimento ou é o próximo. Nulo quando o dia acabou. */
export const pickCurrent = (visits, now) => currentOf(visits, now)?.id ?? null

/** Quantos atendimentos ficam acima da marca do agora. */
export const nowPosition = (visits, now) => visits.filter((v) => hasStarted(v, now)).length

/** Quantos atendimentos encerrados abrem o dia e podem ficar recolhidos. Zero se for um só ou se um deles está aberto na tela. */
export function closedRun(visits, selected) {
  const firstOpen = visits.findIndex((v) => !isClosed(v))
  const run = firstOpen < 0 ? visits : visits.slice(0, firstOpen)
  return run.length > 1 && !run.some((v) => String(v.id) === selected) ? run.length : 0
}

/** Estado de uma linha. tone: done, off, todo, now, ok, wait. */
export function visitState(visit, now) {
  if (visit.status === 'realizado') return { tone: 'done', text: 'Realizado' }
  if (visit.status === 'faltou') return { tone: 'off', text: 'Faltou' }
  if (hasEnded(visit, now)) return { tone: 'todo', text: 'Falta registrar' }
  if (hasStarted(visit, now)) return { tone: 'now', text: 'Agora' }
  return visit.status === 'confirmado' ? { tone: 'ok', text: 'Confirmado' } : { tone: 'wait', text: 'A confirmar' }
}

/** O dia numa frase. */
export function daySentence(visits, now) {
  if (!visits.length) return 'Nenhum atendimento hoje.'
  const total = plural(visits.length, 'atendimento', 'atendimentos')
  const current = currentOf(visits, now)
  if (current && hasStarted(current, now)) return `${total}, ${visits.length === 1 ? 'agora' : 'um deles agora'}.`
  if (current) return `${total}, ${visits.length === 1 ? '' : 'o próximo '}às ${hhmm(current.starts_at)}.`
  const open = visits.filter((v) => !isClosed(v)).length
  if (open) return `${total}, ${open} sem registro de como ${open === 1 ? 'terminou' : 'terminaram'}.`
  return `${total}, ${visits.length === 1 ? 'encerrado' : 'todos encerrados'}.`
}

/** O que cabe entre um atendimento e outro. Só entra o que tem algo a fazer, ou a confirmação que está aberta na tela. */
export function tasksOf(data, now, asked) {
  const { next_day: next, reviews, returns, pending, lots, open_balance: open } = data
  const waiting = next?.visits.filter((v) => v.status === 'agendado').length ?? 0
  const tomorrow = next && daysBetween(now, fromDay(next.date)) === 1
  const lotsText = [
    lots.expired.length && plural(lots.expired.length, 'vencido', 'vencidos'),
    lots.expiring.length && `${lots.expiring.length} vencendo`,
  ].filter(Boolean).join(' e ')
  return [
    next && (waiting || asked === 'confirmar') && {
      id: 'confirmar',
      title: `Confirmar ${tomorrow ? 'amanhã' : weekday(fromDay(next.date))}`,
      detail: waiting ? `${waiting} de ${next.visits.length} sem confirmação` : 'Todos confirmados',
    },
    reviews.length && { id: 'revisoes', title: 'Revisão da toxina', detail: plural(reviews.length, 'paciente', 'pacientes') },
    returns.count && { id: 'retornos', title: 'Retornos vencidos', detail: plural(returns.count, 'paciente', 'pacientes') },
    pending.count && { id: 'pendencias', title: 'Pendências graves', detail: `${pending.count} no prontuário` },
    lotsText && { id: 'lotes', title: 'Validade dos lotes', detail: lotsText },
    open.budgets && { id: 'valores', title: 'Valores em aberto', detail: `${formatBRL(open.cents)} em ${plural(open.budgets, 'orçamento', 'orçamentos')}` },
  ].filter(Boolean)
}

/** Item aberto na tela: o do endereço, se ainda existe; senão o próximo atendimento; senão a primeira tarefa. */
export function pickItem(asked, visits, tasks, now) {
  if (asked === 'nenhum') return null
  const ids = [...visits.map((v) => String(v.id)), ...tasks.map((t) => t.id)]
  if (ids.includes(asked)) return asked
  const current = pickCurrent(visits, now)
  return current != null ? String(current) : (tasks[0]?.id ?? ids.at(-1) ?? null)
}

const termList = (labels) => new Intl.ListFormat('pt-BR').format(labels.map((l) => l.charAt(0).toLowerCase() + l.slice(1)))

/** Antes de começar: [{ done, text, action, to }]. Com dados ocultos o plano e as fotos não vêm: não dá para dizer que faltam. */
export function checklist({ overview, patient_id: id, hidden }, now) {
  if (!overview) return []
  const { anamnesis, terms_missing: terms, plan, last_photo_at: photoAt, open_events: events } = overview
  const ok = (text) => ({ done: true, text })
  const todo = (text, action, step) => ({ done: false, text, action, to: `/pacientes/${id}/${step}` })

  const rows = []
  if (events) rows.push(todo(`${plural(events, 'intercorrência', 'intercorrências')} em acompanhamento`, 'Acompanhar', 'intercorrencias'))
  if (anamnesis === 'assinada') rows.push(ok('Anamnese assinada'))
  else if (anamnesis === 'sem_assinatura') rows.push(todo('Anamnese sem assinatura', 'Assinar', 'anamnese'))
  else rows.push(todo('Anamnese não preenchida', 'Preencher', 'anamnese'))
  if (terms.length) rows.push(todo(`${terms.length === 1 ? 'Falta o termo' : 'Faltam os termos'} de ${termList(terms)}`, 'Assinar', 'prontuario'))
  else if (plan) rows.push(ok('Termos assinados'))
  if (!hidden) {
    if (!plan) rows.push(todo('Nenhum plano ainda', 'Planejar', 'planejamento'))
    else if (!plan.applied_at) rows.push(ok(`Plano de ${ddmmyyyy(plan.created_at)} pronto`))
    else if (isSameDay(plan.applied_at, now)) rows.push(ok('Plano aplicado hoje'))
    else rows.push(todo(`Último plano aplicado em ${ddmmyyyy(plan.applied_at)}`, 'Planejar', 'planejamento'))
    rows.push(photoAt && isSameDay(photoAt, now) ? ok('Foto de hoje') : todo('Sem foto de hoje', 'Fotografar', 'evolucao'))
  }
  return rows
}
