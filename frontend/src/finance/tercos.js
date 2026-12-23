// Preço fechado por terço completo: sugestão de trocar as linhas por unidade de um terço por uma linha só.
// Usa só as colunas de origem da linha (treatment/region/group), nunca a descrição, que pode ser editada.
// Sem dependências de React, para rodar no node (tercos.check.mjs).
import { centsToInput, lineTotalCents, parseBRL, parseQty } from './money.js'

export const THIRD_LABEL = { superior: 'Terço superior completo', medio: 'Terço médio completo', inferior: 'Terço inferior completo' }
export const THIRD_UNIT = 'terço'

/** Total da linha em centavos; quantidade ou preço inválidos (em edição) valem zero. */
const rowCents = (row) => {
  const qty = parseQty(row.quantity)
  const price = parseBRL(row.price)
  return qty > 0 && price !== null ? lineTotalCents(qty, price) : 0
}

/**
 * Uma sugestão por (tratamento, terço) com preço de terço completo ativo e linhas do plano desse tratamento em 2 ou
 * mais regiões distintas do terço, se o orçamento ainda não tem a linha de terço completo do par. Linha manual (sem
 * `treatment`) não conta. Ordem: a da primeira linha que seria trocada.
 */
export function suggestThirds(rows, prices, regions) {
  const groupOf = new Map(regions.map((r) => [r.key, r.group]))
  const out = []
  const seen = new Set()
  for (const p of prices) {
    if (!p.active || p.pricing !== 'terco' || !THIRD_LABEL[p.group]) continue
    const pair = `${p.treatment}:${p.group}`
    if (seen.has(pair)) continue
    seen.add(pair)
    if (rows.some((r) => r.treatment === p.treatment && r.group === p.group)) continue // já trocado
    const matched = rows.filter((r) => r.treatment === p.treatment && !r.group && r.region && groupOf.get(r.region) === p.group)
    if (new Set(matched.map((r) => r.region)).size < 2) continue
    out.push({
      treatment: p.treatment,
      group: p.group,
      label: THIRD_LABEL[p.group],
      priceCents: p.unit_price_cents,
      replacedCents: matched.reduce((sum, r) => sum + rowCents(r), 0),
      rowKeys: matched.map((r) => r.key),
      first: rows.indexOf(matched[0]),
    })
  }
  return out.sort((a, b) => a.first - b.first).map(({ first, ...s }) => s)
}

/** Tira as linhas da sugestão e põe a linha de terço completo na posição da primeira. Não muda `rows`. */
export function applyThird(rows, suggestion, treatmentLabel) {
  const keys = new Set(suggestion.rowKeys)
  const at = rows.findIndex((r) => keys.has(r.key))
  const third = {
    key: `terco-${suggestion.treatment}-${suggestion.group}`,
    id: null,
    description: `${treatmentLabel} — ${suggestion.label}`,
    quantity: '1',
    unit: THIRD_UNIT,
    price: centsToInput(suggestion.priceCents),
    treatment: suggestion.treatment,
    region: '',
    group: suggestion.group,
  }
  return rows.flatMap((r, n) => (n === at ? [third] : keys.has(r.key) ? [] : [r]))
}

/** Volta às linhas de antes da troca, exatamente como estavam (cópia). */
export const undoThird = (rows, previousRows) => previousRows.map((r) => ({ ...r }))
