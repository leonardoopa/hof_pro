// Confere a idade pelo dia local. Rode: node src/pages/age.check.mjs
process.env.TZ = 'America/Sao_Paulo' // o erro antigo só aparece a oeste de Greenwich
import assert from 'node:assert/strict'

const { ageFrom } = await import('./age.js')

assert.equal(ageFrom('1990-05-10', new Date(2026, 4, 9, 23, 0)), 35, 'na véspera ainda não fez aniversário')
assert.equal(ageFrom('1990-05-10', new Date(2026, 4, 10, 0, 1)), 36, 'no dia já conta')
assert.equal(ageFrom('1990-12-31', new Date(2026, 0, 1)), 35)
assert.equal(ageFrom('2000-02-29', new Date(2026, 1, 28)), 25)
assert.equal(ageFrom('2000-02-29', new Date(2026, 2, 1)), 26)
assert.equal(ageFrom(null), null)
assert.equal(ageFrom(''), null)

console.log('age.check ok')
