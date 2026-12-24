// Contas da agenda, sem tela: a semana, a grade de horas, o lugar de cada agendamento e o horário livre. No relógio do aparelho.
import { isSameDay } from '../today/dates.js'
import { visitState } from '../today/queue.js'

const HOUR = 3_600_000
const HALF = HOUR / 2
const OPEN = { from: 7, to: 21 } // grade padrão, em horas; estica se houver agendamento fora dela

const hourOf = (d) => d.getHours() + d.getMinutes() / 60
const active = (a) => a.status !== 'cancelado'

export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

/** Os sete dias da semana, de segunda a domingo. */
export const weekOf = (day) => Array.from({ length: 7 }, (_, i) => addDays(day, i - ((day.getDay() + 6) % 7)))

const yearOf = (day, now) => (day.getFullYear() === now.getFullYear() ? '' : ` de ${day.getFullYear()}`)

/** "21 a 27 de dezembro". O ano só aparece quando não é o atual. */
export function weekTitle(days, now) {
  const [first, last] = [days[0], days.at(-1)]
  const month = (d) => d.toLocaleDateString('pt-BR', { month: 'long' })
  const start = first.getMonth() === last.getMonth() ? first.getDate() : `${first.getDate()} de ${month(first)}`
  return `${start} a ${last.getDate()} de ${month(last)}${yearOf(last, now)}`
}

/** "quinta-feira, 24 de dezembro". */
export const dayTitle = (day, now) => `${day.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}${yearOf(day, now)}`

const endHour = (a) => (isSameDay(a.ends_at, new Date(a.starts_at)) ? hourOf(new Date(a.ends_at)) : 24)

/** Horas mostradas: { from: 7, to: 21 }, ou mais, para nenhum agendamento ficar de fora. */
export function hoursOf(items) {
  let { from, to } = OPEN
  for (const a of items) {
    from = Math.min(from, new Date(a.starts_at).getHours())
    to = Math.max(to, Math.ceil(endHour(a)))
  }
  return { from, to }
}

/** Lugar na coluna do dia, em horas a partir do começo da grade. */
export function place(a, from) {
  const start = hourOf(new Date(a.starts_at))
  return { top: start - from, span: endHour(a) - start }
}

/** Altura da linha do agora, em horas a partir do começo da grade. Nulo fora dela. */
export function nowOffset(now, { from, to }) {
  const hour = hourOf(now)
  return hour >= from && hour <= to ? hour - from : null
}

/** id -> { lane, lanes }: quem se sobrepõe (um cancelado à mostra) divide a largura, para ninguém ficar escondido. */
export function lanesOf(items) {
  const out = new Map()
  let group = []
  let groupEnd = 0
  const flush = () => {
    const lanes = Math.max(...group.map((g) => g.lane + 1))
    for (const g of group) out.set(g.id, { lane: g.lane, lanes })
    group = []
  }
  for (const a of [...items].sort((x, y) => new Date(x.starts_at) - new Date(y.starts_at) || x.id - y.id)) {
    const [start, end] = [+new Date(a.starts_at), +new Date(a.ends_at)]
    if (group.length && start >= groupEnd) flush()
    const taken = new Set(group.filter((g) => g.end > start).map((g) => g.lane))
    let lane = 0
    while (taken.has(lane)) lane += 1
    group.push({ id: a.id, lane, end })
    groupEnd = group.length === 1 ? end : Math.max(groupEnd, end)
  }
  if (group.length) flush()
  return out
}

/** Horário livre a partir de um ponto do dia: uma hora, ou até o próximo agendamento. Dentro de um ocupado, começa no fim dele. */
export function slotAt(start, items) {
  const busy = items.filter(active).map((a) => [+new Date(a.starts_at), +new Date(a.ends_at)]).sort((a, b) => a[0] - b[0])
  let from = +start
  for (const [begin, end] of busy) if (begin <= from && from < end) from = end
  const next = busy.find(([begin]) => begin > from)?.[0] ?? Infinity
  return { starts_at: new Date(from).toISOString(), ends_at: new Date(Math.min(from + HOUR, next)).toISOString() }
}

/** Primeiro horário livre do dia, com meia hora ou mais, entre 8h e 20h. No dia de hoje, só do agora em diante. */
export function firstFree(day, items, now) {
  const opening = +addDays(day, 0) + 8 * HOUR
  const closing = opening + 12 * HOUR
  let from = isSameDay(now, day) ? Math.max(opening, Math.ceil(now / HALF) * HALF) : opening
  while (from < closing) {
    const slot = slotAt(new Date(from), items)
    if (new Date(slot.ends_at) - new Date(slot.starts_at) >= HALF) return slot
    from = +new Date(slot.ends_at)
  }
  return slotAt(new Date(from), items)
}

/** Estado de um agendamento, com as palavras da tela Hoje. tone: done, off, todo, now, ok, wait, canceled. */
export const stateOf = (a, now) => (active(a) ? visitState(a, now) : { tone: 'canceled', text: 'Cancelado' })

/** O período numa frase: "14 atendimentos, 6 a confirmar e 1 sem registro." */
export function agendaSentence(items, now) {
  const list = items.filter(active)
  if (!list.length) return 'Nenhum atendimento.'
  const count = (tone) => list.filter((a) => stateOf(a, now).tone === tone).length
  const [waiting, open] = [count('wait'), count('todo')]
  if (list.length === 1) return `1 atendimento${waiting ? ', a confirmar' : open ? ', sem registro' : ''}.`
  const rest = [waiting && `${waiting} a confirmar`, open && `${open} sem registro`].filter(Boolean).join(' e ')
  return `${list.length} atendimentos${rest && `, ${rest}`}.`
}
