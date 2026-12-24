// Textos da folha de orientações. Verificação: node src/guidance/care.check.mjs
import { byTreatment, formatAmount, regionLabel } from '../planning/regions.js'

const list = new Intl.ListFormat('pt-BR')
const isWarning = (text) => /^(procure|entre em contato)\b/i.test(text)

/**
 * Separa o que a pessoa faz em casa do que a faz procurar o consultório, sem mudar nenhuma palavra: os avisos de todos os
 * tratamentos vão para um lugar só, em vez de ficarem no fim de cada lista.
 */
export function splitCare(sections) {
  const texts = sections.flatMap((s) => s.orientations)
  const pick = (keep) => texts.map(({ title, items }) => ({ title, items: items.filter(keep) })).filter(({ items }) => items.length)
  return { care: pick((text) => !isWarning(text)), warnings: pick(isWarning) }
}

/** Uma linha por tratamento com dose: regiões, sem repetir, e o total. */
export const summary = (points) =>
  byTreatment(points).map(({ key, label, color, unit, amount }) => ({
    key,
    label,
    color,
    regions: list.format(new Set(points.filter((p) => p.treatment === key && p.amount > 0).map((p) => regionLabel(p.region)))),
    total: `${formatAmount(amount)}\u00a0${unit}`,
  }))
