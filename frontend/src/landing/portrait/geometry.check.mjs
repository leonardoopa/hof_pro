// Confere o relevo e a câmera do retrato: node src/landing/portrait/geometry.check.mjs
import assert from 'node:assert/strict'
import { FACE, GRID, MESH, boxOf, depthAt, project } from './geometry.js'

const stage = { width: 1440, height: 900 }
const front = { fx: 0.496, fy: 0.5, x: 0.5, y: 0.5, size: 1, yaw: 0, pitch: 0 }
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

// O nariz sai mais que a bochecha, e ela mais que a orelha.
assert.ok(depthAt(0.498, 0.61) > depthAt(0.33, 0.6) && depthAt(0.33, 0.6) > depthAt(0.19, 0.56))

// O lugar enquadrado fica onde a câmera manda, em qualquer ângulo.
for (const [yaw, pitch] of [[0, 0], [0.35, 0], [-0.35, 0.14], [0.2, -0.14]]) {
  assert.ok(gap(project(front.fx, front.fy, { ...front, yaw, pitch }, stage), { x: 720, y: 450 }) < 0.01)
}

// Virar para a direita leva a ponta do nariz para a direita das orelhas; inclinar para baixo a leva para baixo delas.
const tip = (turn, axis) => {
  const [nose, right, left] = [[0.498, 0.61], [0.19, 0.56], [0.806, 0.56]].map(([x, y]) => project(x, y, { ...front, ...turn }, stage)[axis])
  return nose - (right + left) / 2
}
assert.ok(tip({ yaw: 0.3 }, 'x') > 30 && tip({ yaw: -0.3 }, 'x') < -30)
assert.ok(tip({ pitch: 0.14 }, 'y') > tip({}, 'y') && tip({}, 'y') > tip({ pitch: -0.14 }, 'y'))

// O pescoço acompanha menos que o rosto: ele quase não estreita quando a cabeça vira.
const narrowing = (y) => {
  const across = (yaw) => project(0.6, y, { ...front, yaw }, stage).x - project(0.4, y, { ...front, yaw }, stage).x
  return across(0.35) / across(0)
}
assert.ok(narrowing(0.98) > 0.98 && narrowing(0.3) < 0.96)

// Virado, o contorno do pescoço desce da mandíbula sem quina: a borda anda quase igual de cima a baixo.
const drift = [0.79, 0.82, 0.85, 0.88].map((y) => project(0.302, y, { ...front, yaw: 0.3 }, stage).x - project(0.302, y, front, stage).x)
assert.ok(Math.max(...drift) - Math.min(...drift) < 20, `pescoço: ${drift.map(Math.round)}`)

// Sem relevo, a conta é a do retângulo da foto.
const box = boxOf(front, stage)
assert.ok(gap(project(0, 0, front, stage, true), { x: box.left, y: box.top }) < 0.01)
assert.ok(gap(project(1, 1, front, stage, true), { x: box.left + box.width, y: box.top + box.height }) < 0.01)
assert.equal(box.height, 900)
assert.deepEqual(boxOf({ ...front, yaw: 0.3, pitch: 0.1 }, stage), box)

// De frente o relevo cai em cima da foto: trocar uma pelo outro não mexe o rosto.
for (const [x, y] of [[0.19, 0.56], [0.498, 0.63], [0.4, 0.73], [0.5, 0.1], [0.5, 0.98]]) {
  assert.ok(gap(project(x, y, front, stage), project(x, y, front, stage, true)) < 0.01)
}

// As malhas são inteiras e cabem no índice de 16 bits.
for (const { positions, indices } of [GRID, MESH]) {
  const count = positions.length / 3
  assert.ok(count < 65536 && indices.every((i) => i < count) && positions.every(Number.isFinite))
}
assert.equal(GRID.normals.length, GRID.positions.length)
assert.equal(MESH.positions.length, 468 * 3)
for (let i = 0; i < GRID.normals.length; i += 3) assert.ok(Math.abs(Math.hypot(...GRID.normals.slice(i, i + 3)) - 1) < 1e-3)
assert.deepEqual(FACE, { width: 756, height: 870 })
console.log('retrato: ok')
