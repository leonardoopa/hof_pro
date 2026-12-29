// O estoque sem tela: a frase do alto, a validade em palavras, a situação de cada lote, a busca e quem recebeu um lote.
// "Hoje" vem do servidor, em days_to_expire: é ele que diz se um lote venceu.
import { formatAmount, regionLabel, regionOf, REGIONS, round2 } from '../planning/regions.js'
import { fmtDate } from '../planning/technique.js'
import { ddmmyyyy, span } from '../today/dates.js'

export const count = (n, one, many) => `${n} ${n === 1 ? one : many}`
const hasBalance = (lot) => lot.balance > 0
const until = (days) => (days === 0 ? 'hoje' : days === 1 ? 'amanhã' : `em ${span(days)}`)

/** "vence em 17 dias, 10/01/2027" ou "venceu há 13 dias, 11/12/2026". */
export function validity({ expired, days_to_expire: days, expires_on: date }) {
  const when = expired ? `venceu ${days === -1 ? 'ontem' : `há ${span(-days)}`}` : `vence ${until(days)}`
  return `${when}, ${fmtDate(date)}`
}

/** "5 produtos e 8 lotes com saldo. 1 lote venceu com saldo e 1 vence em 17 dias." */
export function stockSentence({ products, lots, alerts: { expired, expiring, window_days: soon } }) {
  if (!products.length) return 'Nenhum produto no estoque ainda.'
  const active = new Set(products.filter((p) => p.active).map((p) => p.id))
  const stocked = lots.filter((l) => hasBalance(l) && active.has(l.product_id)).length
  const main = active.size
    ? `${count(active.size, 'produto', 'produtos')}${stocked ? ` e ${count(stocked, 'lote', 'lotes')} com saldo` : ', nenhum lote com saldo'}.`
    : `Nenhum produto em uso. ${count(products.length, 'está desativado', 'estão desativados')}.`

  const first = until(Math.min(...expiring.map((l) => l.days_to_expire)))
  const [one, many] = expired.length ? ['', ''] : ['lote ', 'lotes '] // a palavra já saiu na conta dos vencidos
  const near = [
    expired.length && `${count(expired.length, 'lote venceu', 'lotes venceram')} com saldo`,
    expiring.length && count(expiring.length, `${one}vence ${first}`, `${many}vencem em até ${soon} dias, o primeiro ${first}`),
  ].filter(Boolean).join(' e ')
  if (near) return `${main} ${near}.`
  return stocked ? `${main} Nenhum lote vence nos próximos ${soon} dias.` : main
}

/** Situação do lote. Sem saldo vem antes de vencido: não há mais o que usar. tone: ok, soon, expired, spent. */
export function lotState(lot, soon) {
  if (!hasBalance(lot)) return { tone: 'spent', text: 'Sem saldo' }
  if (lot.expired) return { tone: 'expired', text: 'Vencido' }
  if (lot.days_to_expire <= soon) return { tone: 'soon', text: 'Vence logo' }
  return { tone: 'ok', text: 'Válido' }
}

/** O verbo antes da quantidade: "sobram 2 ml", "sobra 1,5 ml". */
export const remains = (balance) => (balance < 2 ? 'sobra' : 'sobram')

/** Parte da entrada que ainda está no lote, de 0 a 1. Ajuste para mais não passa de 1. */
export const level = ({ balance, initial_quantity: entry }) => Math.min(1, entry > 0 ? balance / entry : 0)

/** Cada produto com os lotes dele e o saldo que dá para usar: lote vencido não soma. */
export const stockByProduct = (products, lots) =>
  products.map((product) => {
    const own = lots.filter((l) => l.product_id === product.id)
    return {
      product,
      label: `${product.brand} ${product.name}`,
      total: round2(own.reduce((sum, l) => sum + (l.expired ? 0 : l.balance), 0)),
      stocked: own.filter(hasBalance),
      empty: own.filter((l) => !hasBalance(l)),
    }
  })

const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Busca por nome do produto ou número do lote. O que não está no nome tem de estar no lote, e aí só ele aparece (byLot). */
export function findStock(groups, query) {
  const words = plain(query).split(/\s+/).filter(Boolean)
  return groups.flatMap((group) => {
    const name = plain(group.label)
    const rest = words.filter((word) => !name.includes(word))
    if (!rest.length) return [group]
    const found = (lot) => rest.every((word) => plain(lot.number).includes(word))
    const stocked = group.stocked.filter(found)
    const empty = group.empty.filter(found)
    return stocked.length + empty.length ? [{ ...group, stocked, empty, byLot: true }] : []
  })
}

const place = (key) => REGIONS.findIndex((r) => r.key === key)
const pointNames = (region, keys) =>
  Object.entries(regionOf(region)?.points ?? {})
    .filter(([key]) => keys.has(key))
    .map(([, name]) => name)

/** Quem recebeu o lote, uma linha por pessoa: o total e, em cada dia, quanto foi em cada região e em que pontos, na ordem do mapa. */
export function patientsOf(rows) {
  const people = new Map()
  for (const { patient_id: id, patient_name: name, patient_phone: phone, hidden, applied_at: at, region, point_key: point, amount, unit } of rows) {
    const person = people.get(id) ?? { id, name, phone, hidden, unit, total: 0, days: new Map() }
    const date = ddmmyyyy(at)
    const day = person.days.get(date) ?? new Map()
    const spot = day.get(region) ?? { amount: 0, points: new Set() }
    spot.points.add(point)
    day.set(region, { ...spot, amount: round2(spot.amount + amount) })
    person.days.set(date, day)
    person.total = round2(person.total + amount)
    people.set(id, person)
  }
  return [...people.values()].map((person) => ({
    ...person,
    days: [...person.days].map(([date, day]) => {
      const spots = [...day].sort(([a], [b]) => place(a) - place(b))
      return {
        date,
        regions: spots.map(([region, { amount }]) => `${regionLabel(region)} ${formatAmount(amount)} ${person.unit}`).join(', '),
        points: spots.flatMap(([region, { points }]) => pointNames(region, points)).join(', '),
      }
    }),
  }))
}
