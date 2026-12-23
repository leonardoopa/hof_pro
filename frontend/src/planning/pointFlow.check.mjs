// Checks puros de pointFlow.js: o ponto que nasce do toque e a troca de tratamento.
import assert from 'node:assert/strict'
import { PENDING_COLOR, colorOf, hasPending, newPoint, nextLabel, withTreatment } from './pointFlow.js'
import { TREATMENTS, treatmentOf } from './regions.js'

const zone = { region: 'nariz', side: 'C' }

// Sem tratamento escolhido na sessão, o ponto nasce pendente, sem quantidade e sem nome.
assert.deepEqual(newPoint({ x: 0.4, y: 0.5, zone, nextTreatment: null }), {
  region: 'nariz',
  side: 'C',
  point_key: '',
  x: 0.4,
  y: 0.5,
  treatment: null,
  amount: 0,
  pending: true,
})

// Com tratamento escolhido, o ponto repete o tratamento com a dose inicial dele.
const botox = newPoint({ x: 0.1, y: 0.2, zone: { region: 'malar', side: 'E' }, nextTreatment: 'botox' })
assert.deepEqual(botox, { region: 'malar', side: 'E', point_key: '', x: 0.1, y: 0.2, treatment: 'botox', amount: 2, pending: false })
assert.equal(newPoint({ x: 0, y: 0, zone, nextTreatment: 'preenchimento' }).amount, 0.2)
assert.equal(newPoint({ x: 0, y: 0, zone, nextTreatment: 'preenchimento' }).pending, false)

// Escolher o tratamento do ponto pendente: dose inicial e deixa de ser pendente.
const pending = newPoint({ x: 0.4, y: 0.5, zone, nextTreatment: null })
assert.deepEqual(withTreatment(pending, 'botox'), { ...pending, treatment: 'botox', amount: 2, pending: false })

// Unidade muda (U -> ml): a quantidade vira a dose inicial do novo, nunca "6 ml" vindo de "6 U".
assert.equal(withTreatment({ treatment: 'botox', amount: 6 }, 'preenchimento').amount, 0.2)
assert.equal(withTreatment({ treatment: 'preenchimento', amount: 0.5 }, 'botox').amount, 2)
// Mesma unidade (ml -> ml): a quantidade fica.
assert.deepEqual(withTreatment({ treatment: 'preenchimento', amount: 0.5 }, 'skinbooster'), {
  treatment: 'skinbooster',
  amount: 0.5,
  pending: false,
})
// Não muda o ponto original.
const original = { treatment: 'botox', amount: 6 }
withTreatment(original, 'preenchimento')
assert.deepEqual(original, { treatment: 'botox', amount: 6 })

assert.equal(hasPending([]), false)
assert.equal(hasPending([botox, { treatment: 'preenchimento', amount: 0 }]), false)
assert.equal(hasPending([botox, pending]), true)

assert.equal(nextLabel('botox'), 'Próximos pontos: Botox 2 U')
assert.equal(nextLabel('preenchimento'), 'Próximos pontos: Preenchimento 0,2 ml')
assert.equal(nextLabel('bioestimulador'), 'Próximos pontos: Bioestimulador 0,5 ml')

// Pendente tem cor própria: não se confunde com nenhum tratamento (nem com "Outro").
for (const t of TREATMENTS) assert.notEqual(PENDING_COLOR.toLowerCase(), t.color.toLowerCase(), `cor do pendente igual à de ${t.label}`)
assert.equal(colorOf(pending), PENDING_COLOR)
assert.equal(colorOf(botox), treatmentOf('botox').color)
assert.equal(colorOf({ treatment: 'outro', amount: 0 }), treatmentOf('outro').color)

console.log('pointFlow.check: ok')
