// Contas da ficha completa: node src/record/record.check.mjs
import assert from 'node:assert/strict'
import { allPoints, answerRows, pointGroups, sessionsSentence } from './record.js'

const point = (over = {}) => ({
  region: 'glabela', point_key: '', treatment: 'botox', technique: 'bolus', depth: 'intramuscular', amount: 4, unit: 'U',
  product: 'Marca Toxina', anvisa_registration: '123', lot_number: 'TX9', lot_expires_on: '2027-03-31', ...over,
})
const session = (points, { at = '2026-12-10T15:00:00Z', xs = [], map = true } = {}) => ({
  at, points, map: map ? { photo_id: null, points: points.map((p, i) => ({ ...p, x: xs[i] ?? 0.5, y: 0.4 })) } : null,
})
const rows = (...args) => pointGroups(session(...args)).flatMap((g) => g.rows)
const source = 'Marca Toxina, lote TX9, validade 31/03/2027, registro Anvisa 123'

// Pontos da mesma região, técnica e lote: uma linha, com a dose de cada um e a soma.
const named = rows([point({ point_key: 'procero' }), point({ point_key: 'corrugador_medial_d', amount: 3 })])
assert.deepEqual(named, [
  { region: 'Glabela', detail: 'Prócero 4\u00a0U, Corrugador medial D 3\u00a0U', technique: 'Bolus, intramuscular', amount: '7\u00a0U', source },
])

// Ponto sem nome: quantos e de quanto. Um só não repete a dose que já está na coluna.
assert.equal(rows([point({ amount: 2 }), point({ amount: 2 }), point({ amount: 2 })])[0].detail, '3 pontos de 2\u00a0U')
assert.equal(rows([point(), point(), point({ amount: 2.5 })])[0].detail, '3 pontos de 4, 4 e 2,5\u00a0U')
assert.equal(rows([point({ point_key: 'procero' }), point({ amount: 2 })])[0].detail, 'Prócero 4\u00a0U, 1 ponto de 2\u00a0U')
assert.equal(rows([point()])[0].detail, '1 ponto')
assert.equal(rows([point({ point_key: 'procero' })])[0].detail, 'Prócero')

// Região dos dois lados se separa pelo lado do paciente; sem o mapa (dados ocultos) não há como saber o lado.
const masseter = [point({ region: 'masseter' }), point({ region: 'masseter' }), point({ region: 'masseter', amount: 6 })]
assert.deepEqual(rows(masseter, { xs: [0.2, 0.22, 0.8] }).map((r) => [r.region, r.amount]), [
  ['Masseter, lado direito', '8\u00a0U'], ['Masseter, lado esquerdo', '6\u00a0U'],
])
assert.deepEqual(rows(masseter, { map: false }).map((r) => [r.region, r.amount]), [['Masseter', '14\u00a0U']])

// Com um lote só no tratamento, ele é dito uma vez, no grupo; com mais de um, cada linha diz o seu, e a falta aparece.
const [same] = pointGroups(session([point(), point({ region: 'testa' })]))
assert.deepEqual([same.source, same.rows.length], [source, 2])
const none = { product: '', lot_number: '', lot_expires_on: null, anvisa_registration: '' }
const [several] = pointGroups(session([point(), point({ lot_number: 'TX10', anvisa_registration: '' }), point(none)]))
assert.equal(several.source, null)
assert.deepEqual(several.rows.map((r) => r.source), [source, 'Marca Toxina, lote TX10, validade 31/03/2027', ''])
assert.equal(pointGroups(session([point(none), point(none)]))[0].source, '')

assert.equal(rows([point({ technique: '', depth: '' })])[0].technique, '')
assert.equal(rows([point({ technique: '', depth: 'subdermico' })])[0].technique, 'Subdérmico')

// Um grupo por tratamento, na ordem do catálogo, com o total de cada um.
const mixed = pointGroups(session([point({ region: 'malar', treatment: 'preenchimento', unit: 'ml', amount: 0.8 }), point(), point({ amount: 0.1 + 0.2 })]))
assert.deepEqual(mixed.map((g) => [g.label, g.total, g.rows.length]), [['Botox', '4,3\u00a0U', 1], ['Preenchimento', '0,8\u00a0ml', 1]])

// Anamnese: o que a pessoa contou vem primeiro, com a resposta; os "não" ficam juntos, sem sumir nenhum.
const answer = (question_text, over) => ({ question_text, question_kind: 'sim_nao', answer: null, detail: '', choices: [], ...over })
assert.deepEqual(
  answerRows([
    answer('Fumante?', { answer: false }),
    answer('Alergias?', { answer: true, detail: 'Dipirona' }),
    answer('Queixa?', { question_kind: 'texto', detail: 'Linhas na testa' }),
    answer('Pele?', { question_kind: 'escolha_multipla', choices: ['Seca', 'Sensível'] }),
    answer('Gestante?', { answer: false }),
  ]),
  { told: [['Alergias?', 'Sim: Dipirona'], ['Queixa?', 'Linhas na testa'], ['Pele?', 'Seca, Sensível']], denied: ['Fumante?', 'Gestante?'] },
)
assert.deepEqual(answerRows([answer('Alergias?', { answer: true })]).told, [['Alergias?', 'Sim']])

// O histórico em uma frase.
const first = session([point({ amount: 20 })], { at: '2024-03-12T15:00:00Z' })
const last = session([point({ amount: 18 }), point({ region: 'malar', treatment: 'preenchimento', unit: 'ml', amount: 3.4 })])
assert.equal(sessionsSentence([]), 'Nenhuma aplicação registrada.')
assert.equal(sessionsSentence([first]), '1 sessão, em 12 de março de 2024: 20\u00a0U de Botox.')
assert.equal(
  sessionsSentence([first, last]),
  '2 sessões, de 12 de março de 2024 a 10 de dezembro de 2026: 38\u00a0U de Botox e 3,4\u00a0ml de preenchimento.',
)
assert.equal(sessionsSentence([last, { ...last }]).slice(0, 37), '2 sessões, em 10 de dezembro de 2026:')

// O rosto do alto da ficha junta os pontos de todas as sessões que têm mapa.
assert.equal(allPoints([first, last, session([point()], { map: false })]).length, 3)

console.log('record: ok')
