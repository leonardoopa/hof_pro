// Confere o horário sugerido para um novo agendamento. Rode: node src/agenda/schedule.check.mjs
import assert from 'node:assert/strict'
import { nextSlot } from './schedule.js'

const slot = (h, m = 0) => {
  const { starts_at, ends_at } = nextSlot(new Date(2026, 11, 31, h, m))
  assert.equal(new Date(ends_at) - new Date(starts_at), 3_600_000)
  const s = new Date(starts_at)
  return `${s.getDate()}/${s.getMonth() + 1} ${s.getHours()}:${s.getMinutes()}`
}
assert.equal(slot(9, 40), '31/12 10:0')
assert.equal(slot(3), '31/12 7:0', 'antes de abrir')
assert.equal(slot(19, 59), '31/12 20:0')
assert.equal(slot(20), '1/1 8:0', 'fim do dia: amanhã cedo, e não um horário que já passou')
assert.equal(nextSlot(new Date(), 7).patient_id, 7)

console.log('schedule.check ok')
