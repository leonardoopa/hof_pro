// Confere o roteiro da história: node src/landing/stage/stage.check.mjs
import assert from 'node:assert/strict'
import { SCENES, TOTAL, frameAt, opening, scanAt } from './storyline.js'
import { clamp01, ease, mix, span } from './timeline.js'

assert.deepEqual([clamp01(-1), clamp01(2), span(5, 0, 10), span(-1, 0, 1), mix(2, 4, 0.5)], [0, 1, 0.5, 0, 3])
assert.deepEqual([ease(0), ease(0.5), ease(1)], [0, 0.5, 1])

const at = (id, t) => { let s = 0; for (const c of SCENES) { if (c.id === id) return (s + t * c.length) / TOTAL; s += c.length } }
assert.ok(Math.abs(TOTAL - 10.2) < 1e-9)
for (const narrow of [false, true]) for (const { id } of SCENES) {
  const f = frameAt(at(id, id === 'inicio' ? 0.2 : 0.6), { narrow })
  assert.equal(f.scene, id)
  assert.equal(f.scenes[id].on, 1)
  for (const other of SCENES) if (other.id !== id) assert.equal(f.scenes[other.id].on, 0)
}

// Nunca duas cenas legíveis ao mesmo tempo, e a câmera nunca salta.
for (const narrow of [false, true]) {
  let last = frameAt(0, { narrow })
  for (let i = 1; i <= 2000; i++) {
    const f = frameAt(i / 2000, { narrow })
    assert.ok(Object.values(f.scenes).filter((s) => s.on > 0.5).length <= 1)
    for (const key of ['x', 'y', 'size', 'yaw', 'pitch', 'fx', 'fy']) assert.ok(Math.abs(f.pose[key] - last.pose[key]) < 0.02, key)
    assert.ok(Math.abs(f.pose.yaw) <= 0.35 && Math.abs(f.pose.pitch) <= 0.14 && f.pose.size <= 1.45)
    assert.ok(Math.abs(f.field - last.field) < 0.05 && Math.abs(f.lit - last.lit) < 0.01)
    f.light.forEach((v, k) => assert.ok(Math.abs(v - last.light[k]) < 0.06, 'luz'))
    last = f
  }
}
assert.equal(frameAt(1, {}).scenes.ficha.on, 1) // a última cena sai rolando, não some
assert.equal(frameAt(0, {}).field, 1)
assert.equal(frameAt(at('termo', 0.6), {}).field, 0)
assert.equal(frameAt(1, {}).field, 1)

// O estoque enquadra o ponto pedido.
const stock = frameAt(at('estoque', 0.6), { focus: { x: 0.3, y: 0.7 } }).pose
assert.deepEqual([stock.fx, stock.fy], [0.3, 0.7])

// A malha só existe no plano e varre o rosto de cima a baixo.
const start = frameAt(at('plano', 0.3), {}).mesh
const end = frameAt(at('plano', 0.75), {}).mesh
assert.equal(start.alpha, 0.7)
assert.ok(start.to <= 0.309 && end.from >= 0.876)
assert.equal(frameAt(at('plano', 0.9), {}).mesh.alpha, 0)
for (const { id } of SCENES) if (id !== 'plano') assert.equal(frameAt(at(id, 0.5), {}).mesh.alpha, 0)

// Cada ponto acende com a malha em cima dele, de cima para baixo.
for (const y of [0.36, 0.5, 0.68, 0.84]) {
  const { mesh } = frameAt(at('plano', scanAt({ x: 0.5, y })), {})
  assert.ok(mesh.from < y && y < mesh.to, `malha em ${y}`)
}

// A abertura termina na própria cena e cabe no vão que o texto deixa.
const first = frameAt(0, { narrow: true, top: 0.5, bottom: 0.85, ratio: 0.6 })
assert.deepEqual([opening(first, 1).light, opening(first, 1).lit], [first.light, first.lit])
assert.ok(opening(first, 1).mesh.alpha < 1e-9 && opening(first, 0.5).mesh.alpha > 0.5)
assert.ok(Math.abs(first.pose.size * (0.877 - 0.08) - 0.35) < 1e-9)

// Movimento reduzido: rosto de frente, cena inteira pronta, sem malha.
const still = frameAt(at('estoque', 0.1), { still: true })
assert.deepEqual([still.scene, still.scenes.estoque.t, still.scenes.estoque.on, still.pose.yaw, still.pose.pitch, still.mesh.alpha], ['estoque', 1, 1, 0, 0, 0])
for (let i = 0; i <= 200; i++) assert.ok([0, 1].includes(frameAt(i / 200, { still: true }).field))
console.log('palco: ok')
