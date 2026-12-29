// O mês dito em frases, para a tela Relatórios.
import { monthName } from '../components/months.js'
import { formatBRL } from '../finance/money.js'
import { regionLabel, treatmentOf, TREATMENTS } from '../planning/regions.js'

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`

/** "5 pacientes atendidos e 30 aplicações em dezembro, até hoje. 4 cadastros novos e R$ 4.390,00 recebidos." */
export function monthSentence({ month, current, patients, applications, newPatients, receivedCents }) {
  const when = `em ${monthName(month, current)}${month === current ? ', até hoje' : ''}`
  const main = applications
    ? `${count(patients, 'paciente atendido', 'pacientes atendidos')} e ${count(applications, 'aplicação', 'aplicações')} ${when}.`
    : `Nenhuma aplicação registrada ${when}.`
  const more = [
    newPatients > 0 && count(newPatients, 'cadastro novo', 'cadastros novos'),
    receivedCents > 0 && `${formatBRL(receivedCents)} recebidos`,
  ].filter(Boolean).join(' e ')
  const refunds = receivedCents < 0 ? `Os estornos passaram os recebimentos em ${formatBRL(-receivedCents)}.` : ''
  return [main, more && `${more}.`, refunds].filter(Boolean).join(' ')
}

const order = (treatment) => TREATMENTS.findIndex((t) => t.key === treatment)
const name = (treatment, middle) => {
  const { key, label } = treatmentOf(treatment)
  return middle && key !== 'botox' ? label.toLowerCase() : label
}

/** Uma linha por região, da mais aplicada para a menos: { region, label, total, parts: [{ treatment, text }] }. */
export function regionRows(regions) {
  const rows = new Map()
  for (const { region, treatment, applications } of regions) {
    const row = rows.get(region) ?? { region, label: regionLabel(region), total: 0, parts: [] }
    row.total += applications
    row.parts.push({ treatment, applications })
    rows.set(region, row)
  }
  return [...rows.values()]
    .map((row) => ({
      ...row,
      parts: row.parts
        .sort((a, b) => order(a.treatment) - order(b.treatment))
        .map(({ treatment, applications }) => ({ treatment, text: row.parts.length > 1 ? `${applications} de ${name(treatment, true)}` : name(treatment) })),
    }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'pt-BR'))
}
