import assert from 'node:assert/strict'
import { splitCare, summary } from './care.js'

const section = (treatment, items, title = `Após ${treatment}`) => ({ treatment, treatment_label: treatment, orientations: [{ id: 1, title, items }] })

// O que fazer em casa fica no tratamento; quando procurar o consultório sai de todos eles e vai para um lugar só.
const { care, warnings } = splitCare([
  section('botox', ['Evite deitar.', 'Entre em contato com o profissional caso note queda de pálpebra.']),
  section('preenchimento', ['Evite massagear.', 'Procure atendimento imediatamente se houver dor intensa.', 'Durma de barriga para cima.']),
])
assert.deepEqual(care, [
  { title: 'Após botox', items: ['Evite deitar.'] },
  { title: 'Após preenchimento', items: ['Evite massagear.', 'Durma de barriga para cima.'] },
])
assert.deepEqual(warnings, [
  { title: 'Após botox', items: ['Entre em contato com o profissional caso note queda de pálpebra.'] },
  { title: 'Após preenchimento', items: ['Procure atendimento imediatamente se houver dor intensa.'] },
])

// Só o começo da frase conta; e um texto só de avisos não deixa um título vazio para trás.
assert.deepEqual(splitCare([section('botox', ['Procure o profissional se notar nódulos.'])]).care, [])
assert.equal(splitCare([section('botox', ['Evite sol e procure sombra.'])]).warnings.length, 0)
// Dois textos do mesmo tratamento continuam dois.
const two = { treatment: 'botox', treatment_label: 'Botox', orientations: [{ id: 1, title: 'Hoje', items: ['A'] }, { id: 2, title: 'Amanhã', items: ['B'] }] }
assert.deepEqual(splitCare([two]).care.map((c) => c.title), ['Hoje', 'Amanhã'])

// Resumo: um tratamento por linha, na ordem do catálogo, com as regiões sem repetir e o total; ponto sem dose não conta.
const p = (region, treatment, amount) => ({ region, treatment, amount })
const rows = summary([p('malar', 'preenchimento', 0.8), p('testa', 'botox', 4), p('testa', 'botox', 3), p('glabela', 'botox', 5), p('boca', 'skinbooster', 0)])
assert.deepEqual(rows.map(({ label, regions, total }) => [label, regions, total]), [
  ['Botox', 'Testa e Glabela', '12\u00a0U'],
  ['Preenchimento', 'Malar', '0,8\u00a0ml'],
])
assert.deepEqual(summary([]), [])

console.log('care: ok')
