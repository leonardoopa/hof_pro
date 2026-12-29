// node src/today/dates.check.mjs
import assert from 'node:assert/strict'
import { daysBetween, fromDay, span } from './dates.js'

const at = (day, time = '12:00') => new Date(`${day}T${time}:00`)
assert.equal(daysBetween(at('2026-12-08', '23:50'), at('2026-12-09', '00:10')), 1) // conta o dia, não as horas
assert.equal(daysBetween(at('2026-12-08', '08:00'), at('2026-12-08', '19:00')), 0)
assert.equal(daysBetween(at('2026-12-24'), at('2026-12-08')), -16)
assert.equal(fromDay('2026-12-24').getDate(), 24)

// Tempo entre duas datas, na unidade em que se fala dele.
assert.equal(span(1), '1 dia')
assert.equal(span(16), '16 dias')
assert.equal(span(59), '59 dias')
assert.equal(span(61), '2 meses')
assert.equal(span(182), '6 meses')
assert.equal(span(365), '12 meses')
assert.equal(span(700), '23 meses')
assert.equal(span(731), '2 anos')
assert.equal(span(1200), '3 anos')

console.log('dates.check ok')
