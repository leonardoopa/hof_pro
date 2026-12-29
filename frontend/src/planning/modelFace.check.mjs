// Verificação do rosto de referência (sem runner no projeto): npm test
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MODEL_FACE, MODEL_TEMPLATE } from './modelFace.js'
import { BILATERAL, REGIONS } from './regions.js'
import { buildTemplate } from './template.js'

// O retrato original (JPEG: o marcador SOF0/SOF2 traz altura e largura), de onde saíram os pontos.
const jpeg = readFileSync(new URL('./fixtures/reference-face.jpg', import.meta.url))
let i = 2
let size = null
while (i < jpeg.length) {
  assert.equal(jpeg[i], 0xff, 'marcador JPEG')
  const marker = jpeg[i + 1]
  const length = jpeg.readUInt16BE(i + 2)
  if (marker === 0xc0 || marker === 0xc2) {
    size = { height: jpeg.readUInt16BE(i + 5), width: jpeg.readUInt16BE(i + 7) }
    break
  }
  i += 2 + length
}
assert.deepEqual(size, { width: MODEL_FACE.naturalWidth, height: MODEL_FACE.naturalHeight })

// A imagem servida é o mesmo quadro com o fundo transparente (WebP: o bloco VP8X traz a transparência e o tamanho).
assert.equal(MODEL_FACE.src, '/reference-face.webp')
const webp = readFileSync(new URL(`../../public${MODEL_FACE.src}`, import.meta.url))
assert.equal(webp.toString('latin1', 8, 16), 'WEBPVP8X')
assert.ok(webp[20] & 0x10, 'fundo transparente: o rosto assenta no tema claro e no escuro')
assert.deepEqual({ width: webp.readUIntLE(24, 3) + 1, height: webp.readUIntLE(27, 3) + 1 }, size)
assert.equal(MODEL_FACE.isModel, true)

// Posições sugeridas: toda região do catálogo, nos lados certos, dentro da imagem, sem ponto repetido.
const seen = new Set()
for (const p of MODEL_TEMPLATE) {
  const region = REGIONS.find((r) => r.key === p.region)
  assert.ok(region, `${p.region}: região fora do catálogo`)
  assert.ok(Object.hasOwn(region.points, p.point_key), `${p.region}.${p.point_key}: ponto fora de regions.js`)
  assert.equal(p.side, BILATERAL.has(p.region) ? p.side : 'C', `${p.region}: lado`)
  assert.ok(['C', 'D', 'E'].includes(p.side))
  for (const c of [p.x, p.y]) assert.ok(c >= 0 && c <= 1, `${p.region}.${p.point_key}: coordenada ${c}`)
  const id = `${p.region}|${p.side}|${p.point_key}`
  assert.ok(!seen.has(id), `${id} repetido`)
  seen.add(id)
  if (p.side === 'D') assert.ok(p.x < 0.5, `${id}: lado direito do paciente fica à esquerda da foto`)
  if (p.side === 'E') assert.ok(p.x > 0.5, `${id}: lado esquerdo do paciente fica à direita da foto`)
}
for (const region of REGIONS) {
  for (const key of Object.keys(region.points)) {
    assert.ok(seen.has(`${region.key}|${region.bilateral ? 'D' : 'C'}|${key}`), `falta ${region.key}.${key}`)
  }
}
assert.equal(new Set(MODEL_TEMPLATE.map((p) => p.region)).size, REGIONS.length)

// O rosto é quase simétrico: cada ponto D tem o espelho E perto de 1 - x (tolerância de 3% da largura).
for (const p of MODEL_TEMPLATE.filter((q) => q.side === 'D')) {
  const mirror = MODEL_TEMPLATE.find((q) => q.region === p.region && q.side === 'E' && q.point_key === p.point_key)
  assert.ok(mirror, `${p.region}.${p.point_key}: sem espelho`)
  assert.ok(Math.abs(mirror.x - (1 - p.x)) < 0.03 && Math.abs(mirror.y - p.y) < 0.03, `${p.region}.${p.point_key}: espelho longe`)
}
// MODEL_TEMPLATE é a saída de buildTemplate no rosto de referência: fixtures/reference-face.json guarda os 478 pontos
// que o MediaPipe (faceLandmarks.js) detecta em fixtures/reference-face.jpg. Mudou o template? Gere as linhas de novo a
// partir de buildTemplate(face.landmarks, face.width, face.height), arredondadas em 4 casas.
const reference = JSON.parse(readFileSync(new URL('./fixtures/reference-face.json', import.meta.url), 'utf8'))
assert.deepEqual([reference.width, reference.height], [MODEL_FACE.naturalWidth, MODEL_FACE.naturalHeight])
const built = buildTemplate(reference.landmarks, reference.width, reference.height)
const idOf = (p) => `${p.region}|${p.side}|${p.point_key}`
assert.deepEqual(MODEL_TEMPLATE.map(idOf).sort(), built.map(idOf).sort(), 'MODEL_TEMPLATE e buildTemplate têm os mesmos pontos')
for (const p of MODEL_TEMPLATE) {
  const b = built.find((q) => idOf(q) === idOf(p))
  assert.ok(Math.abs(b.x - p.x) < 1e-4 && Math.abs(b.y - p.y) < 1e-4, `${idOf(p)}: gravado (${p.x}, ${p.y}), calculado (${b.x.toFixed(4)}, ${b.y.toFixed(4)})`)
}
console.log('modelFace.check ok')
