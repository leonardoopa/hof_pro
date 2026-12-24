// Situação de cada termo e os dias da rastreabilidade, em frases. Verificação: node src/pages/consentTerms.check.mjs
import { byTreatment, formatAmount, REGIONS } from '../planning/regions.js'
import { ddmmyyyy, hhmm } from '../today/dates.js'

const list = new Intl.ListFormat('pt-BR')
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`

/** "18/12/2026, 22:15" */
export const stamp = (iso) => `${ddmmyyyy(iso)}, ${hhmm(iso)}`
/** Começo do código de verificação, para ler e comparar; quem chama põe o inteiro no title. */
export const shortCode = (hash) => hash.slice(0, 12)

const ORDER = ['falta', 'revogado', 'anterior', 'assinado']

function rowOf(term, signatures) {
  const mine = signatures.filter((s) => s.kind === term.kind)
  const valid = mine.filter((s) => !s.revoked_at)
  const current = valid.find((s) => s.version === term.version)
  if (current) return { term, state: 'assinado', signature: current }
  // A autorização de imagem vale até ser revogada, mesmo que o texto tenha mudado depois.
  if (valid.length) return { term, state: term.kind === 'uso_imagem' ? 'assinado' : 'anterior', signature: valid[0] }
  return mine.length ? { term, state: 'revogado', signature: mine[0] } : { term, state: 'falta' }
}

/** Uma linha por termo, o que falta primeiro: { term, state: 'falta' | 'revogado' | 'anterior' | 'assinado', signature }. */
export const termRows = (terms, signatures) =>
  terms.map((term) => rowOf(term, signatures)).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state))

export function statusText({ term, state, signature }) {
  if (state === 'falta') return term.kind === 'uso_imagem' ? 'Sem autorização' : 'Falta assinar'
  if (state === 'revogado') return `Autorização revogada em ${stamp(signature.revoked_at)}`
  const at = stamp(signature.signed_at)
  if (state === 'anterior') return `Assinado na versão ${signature.version}, em ${at}. O texto já está na versão ${term.version}.`
  return `Assinado em ${at}${signature.version === term.version ? '' : `, na versão ${signature.version}`}`
}

/** "Falta assinar 1 dos 2 termos do plano mais recente." */
export function termsSentence(rows) {
  const total = rows.length
  const missing = rows.filter((r) => r.state === 'falta').length
  const older = rows.filter((r) => r.state === 'anterior').length
  const plan = 'do plano mais recente'
  if (missing) {
    const which = total === 1 ? 'o termo' : missing === total ? `os ${total} termos` : `${missing} dos ${total} termos`
    return `Falta assinar ${which} ${plan}.`
  }
  if (total === 1) return `O termo ${plan} está assinado${older ? ', numa versão anterior do texto' : ''}.`
  return `Os ${total} termos ${plan} estão assinados${older ? `, ${older} deles numa versão anterior do texto` : ''}.`
}

const place = (region) => REGIONS.findIndex((r) => r.key === region)

/** Um bloco por dia, na ordem em que a API manda (o mais novo primeiro): { day, text, rows }, com as regiões de cima para baixo. */
export function traceDays(rows) {
  const days = new Map()
  for (const row of rows) {
    const day = ddmmyyyy(row.applied_at)
    days.set(day, [...(days.get(day) ?? []), row])
  }
  return [...days].map(([day, uses]) => {
    const doses = byTreatment(uses).map(
      ({ key, label, unit, amount }) => `${formatAmount(amount)} ${unit} de ${key === 'botox' ? label : label.toLowerCase()}`,
    )
    const times = [...new Set(uses.map((r) => hhmm(r.applied_at)))].sort()
    return {
      day,
      text: `${list.format(doses)} em ${count(uses.length, 'aplicação', 'aplicações')}, às ${list.format(times)}`,
      rows: [...uses].sort((a, b) => place(a.region) - place(b.region) || a.id - b.id),
    }
  })
}
