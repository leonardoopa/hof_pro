// Contas da agenda, sem tela: a semana, a grade de horas, o lugar de cada agendamento e o horário livre. No relógio do aparelho.
import { hhmm, isSameDay } from '../today/dates.js'
import { visitState } from '../today/queue.js'

const HOUR = 3_600_000
const HALF = HOUR / 2
const OPEN = { from: 7, to: 21 } // grade padrão, em horas; estica se houver agendamento fora dela
const OFFER = { from: 8, to: 20 } // entre estas horas a agenda oferece horário livre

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

const hourAt = (day, hour) => +new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour)
const nextHalf = (now) => Math.ceil(now / HALF) * HALF
/** [começo, fim] de quem ocupa a agenda, em ordem. */
const busyOf = (items) => items.filter(active).map((a) => [+new Date(a.starts_at), +new Date(a.ends_at)]).sort((a, b) => a[0] - b[0])

/** Horário livre a partir de um ponto do dia: uma hora, ou até o próximo agendamento. Dentro de um ocupado, começa no fim dele. */
export function slotAt(start, items) {
  const busy = busyOf(items)
  let from = +start
  for (const [begin, end] of busy) if (begin <= from && from < end) from = end
  const next = busy.find(([begin]) => begin > from)?.[0] ?? Infinity
  return { starts_at: new Date(from).toISOString(), ends_at: new Date(Math.min(from + HOUR, next)).toISOString() }
}

/** Primeiro horário livre do dia, com meia hora ou mais, entre 8h e 20h. No dia de hoje, só do agora em diante. */
export function firstFree(day, items, now) {
  const [opening, closing] = [hourAt(day, OFFER.from), hourAt(day, OFFER.to)]
  let from = isSameDay(now, day) ? Math.max(opening, nextHalf(now)) : opening
  while (from < closing) {
    const slot = slotAt(new Date(from), items)
    if (new Date(slot.ends_at) - new Date(slot.starts_at) >= HALF) return slot
    from = +new Date(slot.ends_at)
  }
  return slotAt(new Date(from), items)
}

/** Trechos livres do dia, de meia hora ou mais: [{ from, to }]. Hoje, da próxima meia hora em diante; dia que passou não tem. */
export function freeOf(day, items, now) {
  if (addDays(day, 1) <= now) return []
  const closing = hourAt(day, OFFER.to)
  let from = Math.max(hourAt(day, OFFER.from), nextHalf(now))
  const out = []
  for (const [begin, end] of [...busyOf(items), [closing, closing]]) {
    const to = Math.min(begin, closing)
    if (to - from >= HALF) out.push({ from: new Date(from), to: new Date(to) })
    from = Math.max(from, end)
  }
  return out
}

/** O dia em ordem: { kind: 'visit', item }, { kind: 'free', from, to } e, hoje, { kind: 'now' }. No mesmo minuto, quem começou
    vem antes da marca do agora, e ela antes do que está livre. */
export function dayRows(day, items, now) {
  const order = { visit: 0, now: 1, free: 2 }
  return [
    ...items.map((item) => ({ kind: 'visit', at: +new Date(item.starts_at), item })),
    ...freeOf(day, items, now).map((gap) => ({ kind: 'free', at: +gap.from, ...gap })),
    ...(isSameDay(now, day) ? [{ kind: 'now', at: +now }] : []),
  ].sort((a, b) => a.at - b.at || order[a.kind] - order[b.kind])
}

/** Inícios livres ("09:30") em que cabem `minutes`: o começo de cada trecho livre e as meias horas dele. */
export function startsOf(day, items, now, minutes) {
  const out = []
  for (const { from, to } of freeOf(day, items, now)) {
    for (let start = +from; start + minutes * 60_000 <= +to; start = (Math.floor(start / HALF) + 1) * HALF) out.push(hhmm(start))
  }
  return out
}

/** 90 -> "1 h 30". O espaço não quebra: o número não se separa da unidade. */
export function durationText(minutes) {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60]
  return (hours ? `${hours} h${rest ? ` ${rest}` : ''}` : `${rest} min`).replaceAll(' ', '\u00a0')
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
