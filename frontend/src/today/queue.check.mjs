// Confere a fila do dia: quem é o próximo, o estado de cada linha, o que falta antes de começar. Rode: node src/today/queue.check.mjs
import assert from 'node:assert/strict'
import { checklist, closedRun, daySentence, nowPosition, pickCurrent, pickItem, tasksOf, visitState } from './queue.js'

const at = (h, m = 0) => new Date(2026, 11, 23, h, m)
const visit = (id, h, status = 'agendado', over = {}) => ({
  id, starts_at: at(h).toISOString(), ends_at: at(h, 45).toISOString(), status, name: 'Ana', patient_id: id, overview: null, hidden: false, ...over,
})
const day = [visit(1, 9), visit(2, 11), visit(3, 14)]

// ---- quem é o próximo ----
assert.equal(pickCurrent(day, at(7)), 1, 'antes do primeiro')
assert.equal(pickCurrent(day, at(9, 20)), 1, 'durante')
assert.equal(pickCurrent(day, at(10)), 2, 'entre dois')
assert.equal(pickCurrent(day, at(16)), null, 'depois do último')
assert.equal(pickCurrent([], at(9)), null)
assert.equal(pickCurrent([visit(1, 9, 'realizado'), visit(2, 11)], at(9, 20)), 2, 'terminou antes da hora: já é o próximo')
assert.equal(pickCurrent([visit(1, 9, 'faltou'), visit(2, 11)], at(9, 5)), 2)

// ---- marca do agora ----
assert.equal(nowPosition(day, at(7)), 0)
assert.equal(nowPosition(day, at(9, 20)), 1)
assert.equal(nowPosition(day, at(16)), 3)

// ---- encerrados do começo do dia, recolhidos no celular ----
const closed = [visit(1, 8, 'realizado'), visit(2, 9, 'faltou'), visit(3, 11), visit(4, 14, 'realizado')]
assert.equal(closedRun(closed, '3'), 2)
assert.equal(closedRun(closed, '2'), 0, 'um deles está aberto na tela')
assert.equal(closedRun(closed.slice(1), '3'), 0, 'um só não compensa esconder')
assert.equal(closedRun(day, '1'), 0)

// ---- estado de cada linha ----
const state = (v, now) => visitState(v, now).text
assert.equal(state(visit(1, 9), at(8)), 'A confirmar')
assert.equal(state(visit(1, 9, 'confirmado'), at(8)), 'Confirmado')
assert.equal(state(visit(1, 9, 'confirmado'), at(9, 10)), 'Agora')
assert.equal(state(visit(1, 9, 'confirmado'), at(10)), 'Falta registrar')
assert.equal(state(visit(1, 9, 'realizado'), at(9, 10)), 'Realizado')
assert.equal(state(visit(1, 9, 'faltou'), at(10)), 'Faltou')

// ---- frase do dia ----
assert.equal(daySentence([], at(9)), 'Nenhum atendimento hoje.')
assert.equal(daySentence([visit(1, 14)], at(9)), '1 atendimento, às 14:00.')
assert.equal(daySentence(day, at(10)), '3 atendimentos, o próximo às 11:00.')
assert.equal(daySentence(day, at(11, 10)), '3 atendimentos, um deles agora.')
assert.equal(daySentence([visit(1, 9, 'realizado'), visit(2, 11, 'faltou')], at(16)), '2 atendimentos, todos encerrados.')
assert.equal(daySentence(day, at(16)), '3 atendimentos, 3 sem registro de como terminaram.')
assert.equal(daySentence([visit(1, 9, 'realizado'), visit(2, 11)], at(16)), '2 atendimentos, 1 sem registro de como terminou.')

// ---- o que cabe entre um atendimento e outro ----
const empty = {
  visits: [], next_day: null, reviews: [], returns: { count: 0, items: [] }, pending: { count: 0, items: [] },
  lots: { expired: [], expiring: [] }, open_balance: { cents: 0, budgets: 0, items: [] },
}
assert.deepEqual(tasksOf(empty, at(9)), [])
const full = {
  ...empty,
  next_day: { date: '2026-12-24', visits: [visit(8, 9), visit(9, 10, 'confirmado')] },
  reviews: [{ patient_id: 1 }], returns: { count: 3, items: [] }, pending: { count: 1, items: [] },
  lots: { expired: [{}], expiring: [{}, {}] }, open_balance: { cents: 123_456, budgets: 2, items: [] },
}
assert.deepEqual(
  tasksOf(full, at(9)).map((t) => [t.id, t.title, t.detail]),
  [
    ['confirmar', 'Confirmar amanhã', '1 de 2 sem confirmação'],
    ['revisoes', 'Revisão da toxina', '1 paciente'],
    ['retornos', 'Retornos vencidos', '3 pacientes'],
    ['pendencias', 'Pendências graves', '1 no prontuário'],
    ['lotes', 'Validade dos lotes', '1 vencido e 2 vencendo'],
    ['valores', 'Valores em aberto', 'R$ 1.234,56 em 2 orçamentos'],
  ],
)
const monday = { ...empty, next_day: { date: '2026-12-28', visits: [visit(8, 9)] } }
assert.equal(tasksOf(monday, at(9))[0].title, 'Confirmar segunda-feira')
const settled = { ...empty, next_day: { date: '2026-12-24', visits: [visit(8, 9, 'confirmado')] } }
assert.deepEqual(tasksOf(settled, at(9)), [], 'todos confirmados: nada a fazer')
assert.equal(tasksOf(settled, at(9), 'confirmar')[0].detail, 'Todos confirmados', 'a tarefa aberta não some debaixo de quem a terminou')
assert.deepEqual(tasksOf(empty, at(9), 'confirmar'), [])
assert.equal(tasksOf({ ...empty, lots: { expired: [], expiring: [{}] } }, at(9))[0].detail, '1 vencendo')

// ---- item aberto: o do endereço, senão o próximo atendimento, senão a primeira tarefa ----
const tasks = tasksOf(full, at(9))
assert.equal(pickItem('3', day, tasks, at(7)), '3')
assert.equal(pickItem('valores', day, tasks, at(7)), 'valores')
assert.equal(pickItem('999', day, tasks, at(7)), '1', 'item que não existe mais')
assert.equal(pickItem('nenhum', day, tasks, at(7)), null, 'fechado de propósito, no celular')
assert.equal(pickItem(null, day, tasks, at(16)), 'confirmar', 'dia encerrado')
assert.equal(pickItem(null, day, [], at(16)), '3', 'sem tarefas: o último atendimento')
assert.equal(pickItem(null, [], [], at(16)), null)

// ---- antes de começar ----
const base = {
  anamnesis: 'assinada', anamnesis_at: at(8).toISOString(), terms_missing: [], plan: { created_at: at(8).toISOString(), applied_at: null },
  open_events: 0, last_photo_at: at(8, 30).toISOString(),
}
const list = (over, extra) => checklist(visit(7, 9, 'agendado', { overview: { ...base, ...over }, ...extra }), at(9))
const texts = (rows) => rows.map((r) => `${r.done ? 'ok' : 'falta'}: ${r.text}`)
assert.deepEqual(checklist(visit(7, 9), at(9)), [], 'quem ainda não é paciente não tem prontuário')
assert.deepEqual(texts(list({})), ['ok: Anamnese assinada', 'ok: Termos assinados', 'ok: Plano de 23/12/2026 pronto', 'ok: Foto de hoje'])
const missing = list({
  anamnesis: 'ausente', terms_missing: ['Toxina botulínica', 'Preenchimento'], plan: { created_at: at(8).toISOString(), applied_at: null },
  last_photo_at: null, open_events: 2,
})
assert.deepEqual(texts(missing), [
  'falta: 2 intercorrências em acompanhamento',
  'falta: Anamnese não preenchida',
  'falta: Faltam os termos de toxina botulínica e preenchimento',
  'ok: Plano de 23/12/2026 pronto',
  'falta: Sem foto de hoje',
], 'a intercorrência aberta vem primeiro')
assert.deepEqual(missing.map((r) => r.to).filter(Boolean), [
  '/pacientes/7/intercorrencias', '/pacientes/7/anamnese', '/pacientes/7/prontuario', '/pacientes/7/evolucao',
])
assert.deepEqual(texts(list({ anamnesis: 'sem_assinatura', terms_missing: ['Toxina botulínica'] })).slice(0, 2), [
  'falta: Anamnese sem assinatura', 'falta: Falta o termo de toxina botulínica',
])
assert.equal(texts(list({ plan: null }))[1], 'falta: Nenhum plano ainda')
const applied = { created_at: at(8).toISOString(), applied_at: new Date(2026, 11, 9, 10).toISOString() }
assert.equal(texts(list({ plan: applied }))[2], 'falta: Último plano aplicado em 09/12/2026')
assert.equal(texts(list({ plan: { ...applied, applied_at: at(9).toISOString() } }))[2], 'ok: Plano aplicado hoje')
assert.deepEqual(
  texts(list({ plan: null, last_photo_at: null }, { hidden: true })), ['ok: Anamnese assinada'],
  'com dados ocultos o servidor não manda plano nem foto: não dá para dizer que faltam',
)

console.log('queue.check ok')
