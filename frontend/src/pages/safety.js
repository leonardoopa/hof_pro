// Contas e textos da etapa Intercorrências. Verificação sem tela: node src/pages/safety.check.mjs
import { MODEL_TEMPLATE } from '../planning/modelFace.js'
import { BILATERAL, formatAmount, pointLabel, regionLabel } from '../planning/regions.js'
import { fmtDate } from '../planning/technique.js'
import { daysBetween, ddmmyyyy, hhmm, span } from '../today/dates.js'
import { SIGNS, labelIn } from './adverseEvents.js'

const isOpen = (event) => event.outcome === 'acompanhamento'

/** Em aberto antes de resolvida; dentro de cada grupo fica a ordem da API, da mais nova para a mais antiga. */
export const openFirst = (events) => [...events].sort((a, b) => isOpen(b) - isOpen(a))

export function eventsSentence(events) {
  const open = events.filter(isOpen).length
  if (events.length === 1) return `1 intercorrência registrada, ${open ? 'em acompanhamento' : 'já resolvida'}.`
  return `${events.length} intercorrências registradas, ${open || 'nenhuma'} em acompanhamento.`
}

/** "Começou hoje, às 14:05.", "Começou há 6 dias, em 18/12/2026, às 09:00." */
export function onsetText(iso, now) {
  const days = daysBetween(new Date(iso), now)
  if (days === 0 || days === 1) return `Começou ${days ? 'ontem' : 'hoje'}, às ${hhmm(iso)}.`
  return `Começou ${days > 0 ? `há ${span(days)}, ` : ''}em ${ddmmyyyy(iso)}, às ${hhmm(iso)}.`
}

const mean = (spots, axis) => spots.reduce((sum, p) => sum + p[axis], 0) / spots.length

/**
 * Onde marcar a intercorrência no rosto de referência: no ponto, quando ele tem nome, ou no meio da região. O registro
 * não guarda o lado, então região dos dois lados sai marcada nos dois. Sem região não há marca.
 */
export function regionMarks(region, pointKey) {
  return ['D', 'C', 'E'].flatMap((side) => {
    const spots = MODEL_TEMPLATE.filter((p) => p.region === region && p.side === side)
    const named = spots.filter((p) => p.point_key === pointKey)
    const from = named.length ? named : spots
    return from.length ? [{ x: mean(from, 'x'), y: mean(from, 'y') }] : []
  })
}

export const placeOf = ({ region, point_key }) =>
  region && [regionLabel(region), pointLabel(region, point_key), BILATERAL.has(region) && 'lado não registrado'].filter(Boolean).join(', ')

/** O que se sabe da intercorrência, na ordem de leitura e sem os campos vazios: [[nome, texto]]. */
export const factsOf = (event) =>
  [
    ['Local', placeOf(event)],
    ['Produto', event.lot_label],
    ['Sinais', event.signs.map((key) => labelIn(SIGNS, key)).join(', ')],
    ['Descrição', event.description],
    ['Conduta', event.conduct],
    ['Hialuronidase', event.hyaluronidase_label && `${formatAmount(event.hyaluronidase_amount)} U, ${event.hyaluronidase_label}`],
  ].filter(([, text]) => text)

export function anvisaText({ anvisa_notified_on: on, anvisa_protocol: protocol }) {
  return [on && `feita em ${fmtDate(on)}`, protocol && `protocolo ${protocol}`].filter(Boolean).join(', ') || 'não registrada'
}

/** Milissegundos no formato do cronômetro: "01:05", e "1:02:05" depois de uma hora. */
export function elapsed(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const two = (n) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  return `${h ? `${h}:` : ''}${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`
}

/** Opção da lista de aplicações do formulário. */
export function applicationOption(row) {
  const point = pointLabel(row.region, row.point_key)
  return `${ddmmyyyy(row.applied_at)}, ${regionLabel(row.region)}${point ? ` (${point})` : ''}, ${row.product}, lote ${row.lot_number}`
}

/** Lotes que podem ser de hialuronidase: em U e dentro da validade. A toxina também é contada em U e fica de fora. */
export const hyaluronidaseLots = (lots) => lots.filter((lot) => lot.unit === 'U' && lot.product_kind !== 'toxina' && !lot.expired)
