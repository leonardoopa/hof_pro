import assert from 'node:assert/strict'
import { defaultsText, dueParts, returnsSentence } from './due.js'

const late = (patient_id) => ({ patient_id, status: 'vencido' })
const soon = (patient_id) => ({ patient_id, status: 'proximo' })
const say = (...items) => returnsSentence(items, 30)

assert.equal(say(late(1), late(2), late(3), soon(4)), '3 pacientes com o retorno vencido e 1 que vence nos próximos 30 dias.')
assert.equal(say(late(1), soon(2), soon(3)), '1 paciente com o retorno vencido e 2 que vencem nos próximos 30 dias.')
assert.equal(say(late(1), late(2)), '2 pacientes com o retorno vencido.')
assert.equal(say(soon(1)), 'Nenhum retorno vencido e 1 que vence nos próximos 30 dias.')
assert.equal(say(soon(1), soon(2)), 'Nenhum retorno vencido e 2 que vencem nos próximos 30 dias.')
assert.equal(say(), 'Nenhum retorno vencido nem para vencer nos próximos 30 dias.')
// dois tratamentos vencidos no mesmo paciente: a frase bate com as linhas da lista e com o número do menu
assert.equal(say(late(1), late(1), late(2), soon(2)), '2 pacientes com 3 retornos vencidos e 1 que vence nos próximos 30 dias.')
assert.equal(say(late(1), late(1)), '1 paciente com 2 retornos vencidos.')

// o prazo em palavra e quantidade
assert.deepEqual(dueParts(31), ['Vencido há', '31 dias'])
assert.deepEqual(dueParts(1), ['Vencido há', '1 dia'])
assert.deepEqual(dueParts(0), ['Vence', 'hoje'])
assert.deepEqual(dueParts(-1), ['Vence', 'amanhã'])
assert.deepEqual(dueParts(-21), ['Vence em', '21 dias'])

assert.equal(
  defaultsText({ toxina: 120, bioestimulador: 180, preenchedor: 365, skinbooster: 90 }),
  '120 dias para toxina, 180 para bioestimulador, 365 para preenchedor e 90 para skinbooster',
)
console.log('due.check ok')
