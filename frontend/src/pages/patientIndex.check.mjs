// Confere o índice por letra da lista de pacientes. Rode: node src/pages/patientIndex.check.mjs
import assert from 'node:assert/strict'
import { byLetter, patientsSentence } from './patientIndex.js'

const p = (full_name, anonymized_at = null) => ({ full_name, anonymized_at })
const names = (list) => byLetter(list).map(([letter, rows]) => [letter, rows.map((r) => r.full_name)])

assert.deepEqual(byLetter([]), [])
assert.deepEqual(
  names([p('Zélia'), p('Álvaro'), p('ana Lima'), p('Bruna'), p('Paciente com dados ocultos #3', '2026-01-01'), p('Paula')]),
  [
    ['A', ['Álvaro', 'ana Lima']], // acento e minúscula não separam a letra
    ['B', ['Bruna']],
    ['P', ['Paula']],
    ['Z', ['Zélia']],
    ['#', ['Paciente com dados ocultos #3']], // oculto não entra no "P": vai para o fim
  ],
)
assert.deepEqual(names([p('  2ª ficha')]), [['#', ['  2ª ficha']]])

// a frase do alto: quantos são e quantos estão sem anamnese
const done = { anamnesis_done: 1 }
const open = { anamnesis_done: 0 }
assert.equal(patientsSentence([]), '')
assert.equal(patientsSentence([done]), '1 paciente, com anamnese.')
assert.equal(patientsSentence([open]), '1 paciente, sem anamnese.')
assert.equal(patientsSentence([done, done]), '2 pacientes, todos com anamnese.')
assert.equal(patientsSentence([done, open, open]), '3 pacientes, 2 sem anamnese.')
assert.equal(patientsSentence([open, open]), '2 pacientes, todos sem anamnese.')
assert.equal(patientsSentence([done], { archived: true }), '1 paciente arquivado.')
assert.equal(patientsSentence([done, open], { archived: true }), '2 pacientes arquivados.')
assert.equal(patientsSentence([open], { query: 'ana' }), '1 paciente encontrado.')
assert.equal(patientsSentence([open, done], { query: 'ana', archived: true }), '2 arquivados encontrados.')
assert.equal(patientsSentence([], { query: 'ana' }), '')

console.log('patientIndex.check ok')
