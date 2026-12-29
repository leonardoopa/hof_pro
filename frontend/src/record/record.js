// Contas e textos da ficha completa. Verificação: node src/record/record.check.mjs
import { faceMapPoints } from '../planning/faceMap.js'
import { SIDE_LABEL, assignSides, byTreatment, formatAmount, pointLabel, regionLabel, round2, treatmentOf } from '../planning/regions.js'
import { DEPTHS, TECHNIQUES, fmtDate } from '../planning/technique.js'
import { longDate } from '../today/dates.js'

const list = new Intl.ListFormat('pt-BR')
const nameIn = (options, key) => options.find((o) => o.key === key)?.label ?? ''
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`
const dose = (n, unit) => `${formatAmount(n)}\u00a0${unit}` // o número não se separa da unidade na quebra de linha

/** "Prócero 4 U, 2 pontos de 3 U": a dose de cada ponto. Com um ponto só, a dose já está na coluna ao lado. */
function detailOf(points, unit) {
  if (points.length === 1) return points[0].name || '1 ponto'
  const loose = points.filter((p) => !p.name).map((p) => formatAmount(p.amount))
  const same = new Set(loose).size === 1
  return [
    ...points.filter((p) => p.name).map((p) => `${p.name} ${dose(p.amount, unit)}`),
    ...(loose.length ? [`${count(loose.length, 'ponto', 'pontos')} de ${same ? loose[0] : list.format(loose)}\u00a0${unit}`] : []),
  ].join(', ')
}

const techniqueOf = ({ technique, depth }) => {
  const parts = [nameIn(TECHNIQUES, technique), nameIn(DEPTHS, depth)].filter(Boolean)
  return parts.map((text, i) => (i ? text.toLowerCase() : text)).join(', ')
}

/** Produto, lote, validade e registro; "" quando o ponto não tem lote. */
const sourceOf = ({ product, lot_number, lot_expires_on, anvisa_registration }) =>
  lot_number &&
  [product, `lote ${lot_number}`, `validade ${fmtDate(lot_expires_on)}`, anvisa_registration && `registro Anvisa ${anvisa_registration}`]
    .filter(Boolean)
    .join(', ')

/**
 * Tabela de uma sessão: um grupo por tratamento e, dentro dele, uma linha por região, lado, técnica e lote, com a dose de
 * cada ponto. O lado vem do mapa; sem mapa (dados ocultos) a região fica inteira. source do grupo é o lote comum a todas
 * as linhas; null quando elas têm lotes diferentes, e aí cada linha diz o seu.
 */
export function pointGroups({ points, map }) {
  const sides = map ? assignSides(map.points).map((p) => p.side) : []
  const lines = new Map()
  points.forEach((p, i) => {
    const side = SIDE_LABEL[sides[i]] ?? ''
    const key = JSON.stringify([p.treatment, p.region, side, p.technique, p.depth, p.product, p.lot_number])
    const line = lines.get(key) ?? { ...p, side, all: [] }
    line.all.push({ name: pointLabel(p.region, p.point_key), amount: p.amount })
    lines.set(key, line)
  })
  return byTreatment(points).map(({ key, label, color, unit, amount }) => {
    const rows = [...lines.values()]
      .filter((line) => treatmentOf(line.treatment).key === key)
      .map((line) => ({
        region: regionLabel(line.region) + (line.side && `, ${line.side.toLowerCase()}`),
        detail: detailOf(line.all, line.unit),
        technique: techniqueOf(line),
        amount: dose(round2(line.all.reduce((sum, p) => sum + p.amount, 0)), line.unit),
        source: sourceOf(line),
      }))
    const source = rows.every((row) => row.source === rows[0].source) ? rows[0].source : null
    return { key, label, color, total: dose(amount, unit), source, rows }
  })
}

/** Respostas da anamnese: o que a pessoa contou, com a resposta, e as perguntas a que respondeu "não". */
export function answerRows(answers) {
  const told = []
  const denied = []
  for (const a of answers) {
    if (a.question_kind === 'sim_nao' && a.answer === false) denied.push(a.question_text)
    else if (a.answer) told.push([a.question_text, a.detail ? `Sim: ${a.detail}` : 'Sim'])
    else told.push([a.question_text, a.detail || a.choices.join(', ') || 'Sem resposta'])
  }
  return { told, denied }
}

/** "2 sessões, de 12 de março de 2024 a 10 de dezembro de 2026: 38 U de Botox e 3,4 ml de preenchimento." */
export function sessionsSentence(sessions) {
  if (!sessions.length) return 'Nenhuma aplicação registrada.'
  const [first, last] = [longDate(sessions[0].at), longDate(sessions.at(-1).at)]
  const doses = byTreatment(sessions.flatMap((s) => s.points)).map(
    ({ key, label, unit, amount }) => `${dose(amount, unit)} de ${key === 'botox' ? label : label.toLowerCase()}`,
  )
  const when = first === last ? `em ${first}` : `de ${first} a ${last}`
  return `${count(sessions.length, 'sessão', 'sessões')}, ${when}: ${list.format(doses)}.`
}

/** Pontos de todas as sessões que têm mapa, para o rosto do alto da ficha. */
export const allPoints = (sessions) => sessions.flatMap((s) => faceMapPoints(s.map))
