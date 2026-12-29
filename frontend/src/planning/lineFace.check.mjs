// O rosto em traço precisa cair sobre a foto: confere as linhas contra os pontos que o MediaPipe achou nela.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { FEATURES, LINE_FACE, LINE_FACE_BOX, smooth } from './lineFace.js'

const face = JSON.parse(readFileSync(new URL('./fixtures/reference-face.json', import.meta.url)))
const px = (i) => [face.landmarks[i].x * face.width, face.landmarks[i].y * face.height]
assert.deepEqual(LINE_FACE_BOX, { width: face.width, height: face.height }, 'mesmo tamanho da foto')

const near = (feature, landmark, max) => {
  const [x, y] = px(landmark)
  const d = Math.min(...FEATURES[feature].map(([a, b]) => Math.hypot(a - x, b - y)))
  assert.ok(d <= max, `${feature} passa a ${d.toFixed(1)} px do ponto ${landmark}`)
}
// Cantos e meio dos olhos, comissuras, arco do cupido, base dos lábios e queixo.
for (const [feature, ...points] of [
  ['palpebra_d', 33, 133, 159], ['palpebra_e', 263, 362, 386], ['labio_sup', 61, 291, 0, 37, 267], ['labio_inf', 17, 61, 291], ['boca', 13, 61, 291],
]) for (const p of points) near(feature, p, 3)
for (const p of [152, 234, 454, 172, 397]) near('contorno', p, 12)

// Traçado: passa por todos os pontos, e canto não arredonda.
assert.equal(smooth([[0, 0], [10, 0]]), 'M0 0C1.7 0 8.3 0 10 0')
assert.match(smooth([[0, 0], [10, 10, 1], [20, 0]]), /C1.7 1.7 10 10 10 10C10 10 /)
assert.match(smooth([[0, 0], [10, 0], [10, 10]], true), /Z$/)

for (const { key, d } of LINE_FACE) assert.ok(!/NaN|undefined/.test(d), `${key} tem número inválido`)
assert.ok(LINE_FACE.filter((l) => l.mini).length < LINE_FACE.length / 1.5, 'o desenho pequeno tem menos linhas')
console.log('lineFace: ok')
