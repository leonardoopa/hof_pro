// Confere o índice por letra da lista de pacientes. Rode: node src/pages/patientIndex.check.mjs
import assert from 'node:assert/strict'
import { byLetter } from './patientIndex.js'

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

console.log('patientIndex.check ok')
