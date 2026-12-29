// node src/inventory/stock.check.mjs
import assert from 'node:assert/strict'
import { findStock, level, lotState, patientsOf, remains, stockByProduct, stockSentence, validity } from './stock.js'

let id = 0
const product = (name, over) => ({ id: ++id, brand: 'Marca A', name, kind: 'toxina', unit: 'U', active: true, ...over })
const lot = (owner, number, balance, days = 200, over) => ({
  id: ++id, product_id: owner.id, number, unit: owner.unit, initial_quantity: 100, balance, days_to_expire: days, expired: days < 0, expires_on: '2027-01-10', ...over,
})
const alertsOf = (lots) => {
  const near = lots.filter((l) => l.balance > 0 && l.days_to_expire <= 30)
  return { expired: near.filter((l) => l.expired), expiring: near.filter((l) => !l.expired), window_days: 30 }
}
const say = (products, lots) => stockSentence({ products, lots, alerts: alertsOf(lots) })

// ---- o estoque em uma frase ----
const five = Array.from({ length: 5 }, (_, i) => product(`Produto ${i}`))
const plenty = five.flatMap((p) => [lot(p, 'A', 10), lot(p, 'B', 4)]).slice(0, 6)
const [a, b] = five
assert.equal(say(five, [...plenty, lot(a, 'V', 2, -13), lot(b, 'P', 3, 17)]), '5 produtos e 8 lotes com saldo. 1 lote venceu com saldo e 1 vence em 17 dias.')
assert.equal(say([a], [lot(a, 'A', 10)]), '1 produto e 1 lote com saldo. Nenhum lote vence nos próximos 30 dias.')
assert.equal(say([a], [lot(a, 'A', 10, 0)]), '1 produto e 1 lote com saldo. 1 lote vence hoje.')
assert.equal(say([a], [lot(a, 'A', 10, 1)]), '1 produto e 1 lote com saldo. 1 lote vence amanhã.')
assert.equal(say([a], [lot(a, 'A', 10, 5), lot(a, 'B', 10, 28)]), '1 produto e 2 lotes com saldo. 2 lotes vencem em até 30 dias, o primeiro em 5 dias.')
assert.equal(say([a], [lot(a, 'A', 1, -2), lot(a, 'B', 1, -1)]), '1 produto e 2 lotes com saldo. 2 lotes venceram com saldo.')
assert.equal(
  say([a], [lot(a, 'A', 1, -2), lot(a, 'B', 1, -1), lot(a, 'C', 1, 0), lot(a, 'D', 1, 9)]),
  '1 produto e 4 lotes com saldo. 2 lotes venceram com saldo e 2 vencem em até 30 dias, o primeiro hoje.',
)
// lote sem saldo não conta, nem para dizer que venceu
assert.equal(say([a, b], [lot(a, 'A', 0, -40)]), '2 produtos, nenhum lote com saldo.')
assert.equal(say([], []), 'Nenhum produto no estoque ainda.')
// produto desativado sai da conta; lote vencido dele ainda pede ação
const off = product('Antigo', { active: false })
assert.equal(say([a, off], [lot(a, 'A', 1), lot(off, 'X', 9)]), '1 produto e 1 lote com saldo. Nenhum lote vence nos próximos 30 dias.')
assert.equal(say([a, off], [lot(a, 'A', 1), lot(off, 'X', 9, -1)]), '1 produto e 1 lote com saldo. 1 lote venceu com saldo.')
assert.equal(say([off], []), 'Nenhum produto em uso. 1 está desativado.')
assert.equal(say([off, product('Outro', { active: false })], []), 'Nenhum produto em uso. 2 estão desativados.')

// ---- validade em palavras, com a data ----
const due = (days, expires_on) => validity({ days_to_expire: days, expired: days < 0, expires_on })
assert.equal(due(17, '2027-01-10'), 'vence em 17 dias, 10/01/2027')
assert.equal(due(260, '2027-09-10'), 'vence em 9 meses, 10/09/2027')
assert.equal(due(0, '2026-12-24'), 'vence hoje, 24/12/2026')
assert.equal(due(1, '2026-12-25'), 'vence amanhã, 25/12/2026')
assert.equal(due(-1, '2026-12-23'), 'venceu ontem, 23/12/2026')
assert.equal(due(-13, '2026-12-11'), 'venceu há 13 dias, 11/12/2026')

// ---- situação: sem saldo vem antes de vencido, porque não há mais o que usar ----
const state = (balance, days) => lotState(lot(a, 'A', balance, days), 30)
assert.deepEqual(state(5, 31), { tone: 'ok', text: 'Válido' })
assert.deepEqual(state(5, 30), { tone: 'soon', text: 'Vence logo' })
assert.deepEqual(state(5, 0), { tone: 'soon', text: 'Vence logo' })
assert.deepEqual(state(5, -1), { tone: 'expired', text: 'Vencido' })
assert.deepEqual(state(0, -1), { tone: 'spent', text: 'Sem saldo' })

// ---- quanto sobra ----
assert.deepEqual([0.5, 1, 1.5, 2, 62].map(remains), ['sobra', 'sobra', 'sobra', 'sobram', 'sobram'])
assert.equal(level({ balance: 3, initial_quantity: 10 }), 0.3)
assert.equal(level({ balance: 12, initial_quantity: 10 }), 1) // ajuste para mais não passa da barra
assert.equal(level({ balance: 0, initial_quantity: 10 }), 0)

// ---- cada produto com o saldo que dá para usar ----
const ml = product('Ácido hialurônico', { brand: 'Marca B', kind: 'preenchedor', unit: 'ml' })
const lots = [lot(ml, 'AH-9', 2, -13), lot(ml, 'AH-10', 0.1, 17), lot(ml, 'AH-11', 0.2, 90), lot(ml, 'AH-0', 0, 90), lot(a, 'TX-1', 62)]
const [, group] = stockByProduct([a, ml], lots)
assert.equal(group.label, 'Marca B Ácido hialurônico')
assert.equal(group.total, 0.3) // o vencido não soma, e a conta não ganha casa decimal
assert.deepEqual(group.stocked.map((l) => l.number), ['AH-9', 'AH-10', 'AH-11'])
assert.deepEqual(group.empty.map((l) => l.number), ['AH-0'])

// ---- busca por nome do produto ou número do lote ----
const groups = stockByProduct([a, ml], lots)
const find = (query) => findStock(groups, query).map((g) => [g.product.id, ...g.stocked.map((l) => l.number), ...g.empty.map((l) => l.number)])
assert.deepEqual(find('acido HIAL'), [[ml.id, 'AH-9', 'AH-10', 'AH-11', 'AH-0']]) // sem acento e sem maiúscula
assert.deepEqual(find('ah-1'), [[ml.id, 'AH-10', 'AH-11']]) // só os lotes achados
assert.deepEqual(find('marca b ah-0'), [[ml.id, 'AH-0']]) // nome e lote juntos; lote sem saldo também se acha
assert.equal(findStock(groups, 'ah-0')[0].byLot, true)
assert.equal(findStock(groups, 'marca b')[0].byLot, undefined)
assert.deepEqual(find('zzz'), [])
assert.equal(find('  ').length, 2)

// ---- quem recebeu o lote: uma linha por pessoa ----
const row = (patient_id, applied_at, region, amount, over) => ({ patient_id, patient_name: `Paciente ${patient_id}`, patient_phone: '', hidden: false, applied_at, region, point_key: '', amount, unit: 'U', ...over })
const people = patientsOf([
  row(1, '2026-12-20T15:00:00Z', 'glabela', 5, { point_key: 'procero' }),
  row(1, '2026-12-20T15:00:00Z', 'testa', 4, { point_key: 'frontal_central' }),
  row(1, '2026-12-20T15:00:00Z', 'testa', 1.5, { point_key: 'frontal_medial_d' }),
  row(1, '2026-12-20T15:00:00Z', 'testa', 1, { point_key: 'frontal_central' }),
  row(2, '2026-12-01T15:00:00Z', 'nariz', 0.1, { hidden: true }),
  row(1, '2026-08-10T15:00:00Z', 'testa', 3),
])
assert.deepEqual(people.map((p) => [p.name, p.hidden, p.total]), [['Paciente 1', false, 14.5], ['Paciente 2', true, 0.1]])
// regiões e pontos saem na ordem do mapa do rosto, não na ordem em que o servidor mandou
assert.deepEqual(people[0].days, [
  { date: '20/12/2026', regions: 'Testa 6,5 U, Glabela 5 U', points: 'Frontal medial D, Frontal central, Prócero' },
  { date: '10/08/2026', regions: 'Testa 3 U', points: '' }, // ponto livre, sem nome no modelo
])

console.log('stock.check ok')
