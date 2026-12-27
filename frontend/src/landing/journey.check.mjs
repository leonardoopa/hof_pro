// Confere a demonstração da página pública: node src/landing/journey.check.mjs
import assert from 'node:assert/strict'
import { OPTIONS, SPOTS, START, journeyOf, marksFrom, pointsOf, rowsOf, toggle } from './journey.js'

assert.equal(new Set(SPOTS.map((s) => s.id)).size, SPOTS.length, 'lugares sem repetição')
assert.equal(new Set(SPOTS.map((s) => s.name)).size, SPOTS.length, 'cada lugar tem nome próprio')
for (const { id } of START) assert.ok(SPOTS.some((s) => s.id === id), id)

// Marcar, trocar o tratamento e tirar.
const [{ id }] = SPOTS
const one = toggle([], id, 'botox')
assert.deepEqual(one, [{ id, treatment: 'botox' }])
assert.deepEqual(toggle(one, id, 'preenchimento'), [{ id, treatment: 'preenchimento' }])
assert.deepEqual(toggle(one, id, 'botox'), [])

// O que a sessão guardou volta igual; dado velho ou estragado volta ao plano da chegada.
assert.deepEqual(marksFrom(one), one)
assert.deepEqual(marksFrom([]), [])
for (const bad of [undefined, null, 5000, 'x', {}, [null], [{ id }], [{ id: 'nariz', treatment: 'botox' }], [{ id, treatment: 'outro' }], [...one, ...one]]) assert.equal(marksFrom(bad), START)

// O mesmo ponto vira saldo, preço e data.
const [toxin, filler] = journeyOf(pointsOf(START), new Date(2026, 0, 1))
assert.deepEqual([toxin.amount, toxin.left, toxin.total], [4, 96, 45000])
assert.deepEqual([filler.amount, filler.left, filler.total], [0.4, 4.6, 120000])
assert.equal(toxin.back.toDateString(), new Date(2026, 4, 1).toDateString())
assert.deepEqual(journeyOf([], new Date()), [])

// Com tudo marcado, nenhum saldo fica negativo, e só o preenchedor traz aviso de risco.
for (const { key } of OPTIONS) {
  const all = pointsOf(SPOTS.map((s) => ({ id: s.id, treatment: key })))
  assert.ok(journeyOf(all, new Date())[0].left >= 0, key)
  assert.equal(all.some((p) => p.risk), key === 'preenchimento')
}

// Lista longa: a linha "e mais N" ocupa o lugar de uma.
assert.deepEqual(rowsOf([1, 2, 3], 3), { shown: [1, 2, 3], more: 0 })
assert.deepEqual(rowsOf([1, 2, 3, 4], 3), { shown: [1, 2], more: 2 })
console.log('landing: ok')
