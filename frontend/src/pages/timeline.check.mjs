// Verificação do histórico do paciente (sem runner no projeto): node src/pages/timeline.check.mjs
import assert from 'node:assert/strict'
import { askedKind, groupByDay, groupByMonth, historySentence, itemPath, kindFilters, timeOf } from './timeline.js'

const item = (at, kind = 'plano', ref = { type: 'plan', id: 1 }) => ({ at, kind, title: kind, detail: '', ref })
const kinds = (list) => list.map((i) => i.kind)

// Mês e dia valem no fuso da clínica (UTC-3), não no UTC: 1º de dezembro 01:00Z ainda é 30 de novembro à noite em São Paulo.
assert.equal(groupByDay([item('2026-12-01T01:00:00Z')])[0].key, '2026-11-30')
assert.equal(groupByDay([item('2026-12-01T03:00:00Z')])[0].key, '2026-12-01')
assert.equal(groupByDay([item('2026-01-15T12:00:00.123456Z')])[0].key, '2026-01-15')

// Mês, dia uma vez só e os registros do dia, na ordem recebida (do mais novo para o mais antigo), sem perder nenhum.
const items = [
  item('2026-12-02T15:00:00Z', 'agendamento'),
  item('2026-12-01T01:00:00Z', 'aplicacao'),
  item('2026-11-30T12:00:00Z', 'termo'),
  item('2026-11-02T12:00:00Z', 'foto'),
  item('2025-12-31T12:00:00Z', 'anamnese'),
]
assert.deepEqual(
  groupByMonth(items).map((m) => [m.key, m.days.map((d) => [d.key, kinds(d.items)])]),
  [
    ['2026-12', [['2026-12-02', ['agendamento']]]],
    ['2026-11', [['2026-11-30', ['aplicacao', 'termo']], ['2026-11-02', ['foto']]]],
    ['2025-12', [['2025-12-31', ['anamnese']]]],
  ],
)
assert.deepEqual(groupByMonth([]), [])

// Hora no fuso da clínica.
assert.equal(timeOf('2026-11-20T17:05:00Z'), '14:05')
assert.equal(timeOf('2026-12-01T01:00:00Z'), '22:00')

// Filtro: só com mais de 8 registros e só os tipos que existem, sempre na mesma ordem.
const many = (n, ...rest) => [...Array.from({ length: n }, () => item('2026-12-02T15:00:00Z', 'termo')), ...rest]
const photo = item('2026-12-02T15:00:00Z', 'foto')
assert.deepEqual(kindFilters(many(7, photo)), [])
assert.deepEqual(kindFilters(many(8, photo)), [['foto', 'Fotos'], ['termo', 'Termos']])
assert.deepEqual(kindFilters(many(9)), [], 'com um tipo só não há o que filtrar')

// O tipo do endereço só vale quando tem botão: sem botão não haveria como voltar a ver tudo.
assert.equal(askedKind('foto', many(8, photo)), 'foto')
assert.equal(askedKind('foto', many(7, photo)), '')
assert.equal(askedKind('plano', many(8, photo)), '')
assert.equal(askedKind(null, many(8, photo)), '')

// O histórico em uma frase. Lista cortada no limite não é o histórico inteiro, e a frase diz.
assert.equal(historySentence([]), '')
assert.equal(historySentence([items[4]]), '1 registro, em 31 de dezembro de 2025.')
assert.equal(historySentence(items), '5 registros, desde 31 de dezembro de 2025.')
assert.equal(historySentence(items, true), 'Os 5 registros mais recentes, desde 31 de dezembro de 2025.')

// Cada referência leva à aba certa do paciente (ou à agenda, que não é do paciente).
const at = (type) => itemPath({ ref: { type, id: 7 } }, 42)
assert.equal(at('plan'), '/pacientes/42/planejamento')
assert.equal(at('application'), '/pacientes/42/prontuario')
assert.equal(at('signature'), '/pacientes/42/prontuario')
assert.equal(at('adverse_event'), '/pacientes/42/intercorrencias')
assert.equal(at('photo'), '/pacientes/42/evolucao')
assert.equal(at('anamnesis'), '/pacientes/42/anamnese')
assert.equal(at('appointment'), '/agenda')
assert.equal(at('budget'), '/financeiro?orcamento=7')
assert.equal(at('desconhecido'), null) // tipo sem tela: o item aparece, sem link
assert.equal(itemPath({ ref: null }, 42), null)

console.log('timeline ok')
