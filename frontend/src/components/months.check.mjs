import assert from 'node:assert/strict'
import { askedMonth, monthName, monthShort, monthTitle, shiftMonth } from './months.js'

assert.equal(shiftMonth('2026-12', 1), '2027-01')
assert.equal(shiftMonth('2026-01', -1), '2025-12')
assert.equal(shiftMonth('2026-03', -14), '2025-01')

assert.equal(monthTitle('2026-12'), 'dezembro de 2026')
assert.equal(monthShort('2026-05'), 'mai')
assert.equal(monthName('2026-12', '2026-12'), 'dezembro')
assert.equal(monthName('2025-12', '2026-12'), 'dezembro de 2025', 'o ano aparece quando não é o atual')

// o mês do endereço: inválido ou no futuro vale o atual
assert.equal(askedMonth('2026-03', '2026-12'), '2026-03')
for (const bad of [null, '', '2026-13', '2026-00', '26-01', '2027-01', '1999-12', 'abc']) assert.equal(askedMonth(bad, '2026-12'), '2026-12', String(bad))
console.log('months.check ok')
