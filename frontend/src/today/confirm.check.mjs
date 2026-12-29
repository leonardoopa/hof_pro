// Confere as mensagens que saem pelo WhatsApp. Rode: node src/today/confirm.check.mjs
import assert from 'node:assert/strict'
import { confirmMessage, reviewMessage } from './confirm.js'

const today = new Date(2026, 11, 23, 8) // quarta-feira
const at = (day, h = 9) => new Date(2026, 11, day, h).toISOString()

assert.equal(
  confirmMessage({ name: 'Camila Fontes', starts_at: at(24) }, today),
  'Olá, Camila! Passando para confirmar seu horário amanhã, quinta-feira, 24/12, às 09:00. Posso contar com você?',
)
assert.match(confirmMessage({ name: 'Camila Fontes', starts_at: at(23, 14) }, today), /seu horário hoje, às 14:00\./)
assert.match(confirmMessage({ name: 'Camila Fontes', starts_at: at(28) }, today), /seu horário na segunda-feira, 28\/12, às 09:00\./)
assert.match(confirmMessage({ name: 'Camila Fontes', starts_at: at(26) }, today), /seu horário no sábado, 26\/12, às 09:00\./)
assert.match(confirmMessage({ name: '', starts_at: at(24) }, today), /^Olá! Passando/)
assert.match(confirmMessage({ name: '  maria  clara', starts_at: at(24) }, today), /^Olá, maria! Passando/)

// O que foi ou vai ser feito é dado de saúde: não sai em mensagem nenhuma.
const visit = { name: 'Camila', starts_at: at(24), kind: 'Toxina na glabela', notes: 'alergia a dipirona' }
assert.doesNotMatch(confirmMessage(visit, today), /toxina|glabela|dipirona/i)

assert.equal(
  reviewMessage({ name: 'Camila Fontes', applied_at: at(8) }),
  'Olá, Camila! Sua aplicação foi em 08/12. Queria marcar uma revisão rápida para avaliar o resultado. Qual dia e horário ficam bons para você?',
)
assert.doesNotMatch(reviewMessage({ name: 'Camila', applied_at: at(8) }), /toxina|botox/i)

console.log('confirm.check ok')
