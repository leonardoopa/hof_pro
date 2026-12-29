// Confere o catálogo e o template 2D versionados contra o que o HOF PRO gera hoje.
// Roda com: node tests/node/template.check.mjs  (ou make test-node)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { exportCatalog } from '../../scripts/export_catalog.mjs'
import { genTemplate2d } from '../../scripts/gen_template2d.mjs'
import { MODEL_TEMPLATE } from '../../vendor/hof_pro/modelFace.js'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const lerJson = (caminho) => JSON.parse(readFileSync(join(raiz, caminho), 'utf8'))
// O que vai para o disco passa por JSON; comparar a versão em memória do mesmo jeito.
const viaJson = (valor) => JSON.parse(JSON.stringify(valor))

let total = 0
function teste(nome, fn) {
  fn()
  total += 1
  console.log(`ok - ${nome}`)
}

const catalogo = lerJson('templates/catalog.json')
const template = lerJson('templates/canonical-2d.json')

teste('catálogo regerado é igual ao JSON versionado', () => {
  assert.deepEqual(viaJson(exportCatalog()), catalogo)
})

teste('template 2D regerado é igual ao JSON versionado', () => {
  assert.deepEqual(viaJson(genTemplate2d()), template)
})

teste('catálogo tem regiões na ordem do REGIONS, tratamentos e ganho de volume', () => {
  assert.equal(catalogo.regions.length, 19)
  assert.deepEqual(Object.keys(catalogo.regions[0]), ['key', 'label', 'group', 'bilateral', 'points'])
  assert.equal(catalogo.regions[0].key, 'testa')
  assert.deepEqual(
    catalogo.treatments.map((t) => t.key),
    ['botox', 'preenchimento', 'bioestimulador', 'skinbooster', 'outro'],
  )
  assert.deepEqual(Object.keys(catalogo.treatments[0]), ['key', 'label', 'unit', 'color'])
  assert.deepEqual(catalogo.volume_gain, { preenchimento: 1, bioestimulador: 0.6, skinbooster: 0.3, outro: 0.8 })
})

teste('template 2D tem 1000x1250, 75 pontos e 24 do lado D', () => {
  assert.equal(template.width, 1000)
  assert.equal(template.height, 1250)
  assert.equal(template.points.length, 75)
  assert.equal(template.points.filter((p) => p.side === 'D').length, 24)
  assert.deepEqual(Object.keys(template.points[0]), ['region', 'side', 'point_key', 'x', 'y'])
})

teste('template 2D casa com o MODEL_TEMPLATE do HOF PRO (região, lado, ponto)', () => {
  const chave = (p) => `${p.region}|${p.side}|${p.point_key}`
  assert.deepEqual(new Set(template.points.map(chave)), new Set(MODEL_TEMPLATE.map(chave)))
})

teste('frontal_lateral_d fica à esquerda da imagem (x < 0.5)', () => {
  const ponto = template.points.find((p) => p.region === 'testa' && p.point_key === 'frontal_lateral_d')
  assert.ok(ponto, 'frontal_lateral_d existe')
  assert.ok(ponto.x < 0.5, `x = ${ponto.x}`)
})

console.log(`${total} testes passaram`)
