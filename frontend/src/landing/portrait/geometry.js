// A forma do retrato e a câmera que o enquadra. Lugares são frações da foto; profundidades, px da foto.
import { RELIEF } from './relief.js'

export const FACE = { width: 756, height: 870 }

// Em px da foto, menos `axisZ`, que é do modelo canônico. O vértice do renderer usa estes mesmos números.
export const LENS = { distance: 2600, axisY: 635, axisZ: -2, neckFrom: 700, neckTo: 860, neckTurn: 0.3 }

const { cols, rows, unit, min, max } = RELIEF
const { width: W, height: H } = FACE
const clamp = (v, from, to) => Math.min(to, Math.max(from, v))
const mix = (a, b, t) => a + (b - a) * t
const toDepth = (z) => (z - LENS.axisZ) * unit

const heights = Float32Array.from(atob(RELIEF.grid), (c) => toDepth(mix(min, max, c.charCodeAt(0) / 255)))
const at = (row, col) => clamp(row, 0, rows) * (cols + 1) + clamp(col, 0, cols)

/** O peso das quatro casas em volta de `t` numa curva B: em linha reta, o contorno do rosto virado mostraria quinas. */
const curve = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6]

function sample(field, x, y) {
  const col = clamp(x, 0, 1) * cols
  const row = clamp(y, 0, 1) * rows
  const [c, r] = [Math.floor(col), Math.floor(row)]
  const [across, down] = [curve(col - c), curve(row - r)]
  let sum = 0
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) sum += field[at(r + j - 1, c + i - 1)] * across[i] * down[j]
  return sum
}

/** Quanto o lugar da foto sai do eixo de giro, na direção de quem olha. */
export const depthAt = (x, y) => sample(heights, x, y)

/** O lugar depois do giro e da perspectiva, em px da foto a partir do centro dela. Sem giro, é o lugar na própria foto. */
function seen(x, y, { yaw, pitch }) {
  const depth = depthAt(x, y)
  const t = clamp((y * H - LENS.neckFrom) / (LENS.neckTo - LENS.neckFrom), 0, 1)
  const follow = mix(1, LENS.neckTurn, t * t * (3 - 2 * t))
  const [a, b] = [yaw * follow, pitch * follow]
  // A foto já tem perspectiva: desfeita aqui, ela volta igual quando o rosto está de frente.
  const flatten = 1 - depth / LENS.distance
  const axis = LENS.axisY - H / 2
  const px = (x - 0.5) * W * flatten
  const py = (y - 0.5) * H * flatten - axis
  const pz = depth * Math.cos(a) - px * Math.sin(a)
  const zoom = LENS.distance / (LENS.distance - (pz * Math.cos(b) - py * Math.sin(b)))
  return {
    x: (px * Math.cos(a) + depth * Math.sin(a)) * zoom,
    y: (py * Math.cos(b) + pz * Math.sin(b) + axis) * zoom,
  }
}

/** De px da foto para px do palco: o lugar `(fx, fy)` cai em `(x, y)` em qualquer ângulo. */
export function cameraOf(pose, stage) {
  const scale = (pose.size * stage.height) / H
  const focus = seen(pose.fx, pose.fy, pose)
  return { scale, left: pose.x * stage.width - focus.x * scale, top: pose.y * stage.height - focus.y * scale }
}

export function project(x, y, pose, stage, flat = false) {
  const view = flat ? { ...pose, yaw: 0, pitch: 0 } : pose
  const { scale, left, top } = cameraOf(view, stage)
  const point = seen(x, y, view)
  return { x: left + point.x * scale, y: top + point.y * scale }
}

/** O retângulo da foto no palco, sem relevo. */
export function boxOf(pose, stage) {
  const height = pose.size * stage.height
  const width = (height * W) / H
  return { left: pose.x * stage.width - pose.fx * width, top: pose.y * stage.height - pose.fy * height, width, height }
}

/** A inclinação da pele num sentido, com janela larga: a de perto mostraria os degraus dos 8 bits como facetas. */
function slopesOf(dr, dc, cell) {
  const cells = Array.from(heights, (_, i) => [Math.floor(i / (cols + 1)), i % (cols + 1)])
  const raw = cells.map(([r, c]) => (heights[at(r - 2 * dr, c - 2 * dc)] - heights[at(r + 2 * dr, c + 2 * dc)]) / (4 * cell))
  return cells.map(([r, c]) => {
    let [sum, weights] = [0, 0]
    for (let j = -2; j <= 2; j++) {
      for (let i = -2; i <= 2; i++) {
        const weight = Math.exp(-(i * i + j * j) / 3)
        sum += raw[at(r + j, c + i)] * weight
        weights += weight
      }
    }
    return sum / weights
  })
}

/** A pele, com dois vértices por casa da grade. `positions` traz x e y em fração da foto e a profundidade em px. */
function gridOf(across, down) {
  const [slopeX, slopeY] = [slopesOf(0, 1, W / cols), slopesOf(1, 0, H / rows)]
  const [positions, normals, indices] = [[], [], []]
  for (let r = 0; r <= down; r++) {
    for (let c = 0; c <= across; c++) {
      const [x, y] = [c / across, r / down]
      const [nx, ny] = [sample(slopeX, x, y), sample(slopeY, x, y)]
      const length = Math.hypot(nx, ny, 1)
      positions.push(x, y, depthAt(x, y))
      normals.push(nx / length, ny / length, 1 / length)
      if (r === down || c === across) continue
      const a = r * (across + 1) + c
      const b = a + across + 1
      indices.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  return { positions: Float32Array.from(positions), normals: Float32Array.from(normals), indices: Uint16Array.from(indices) }
}

export const GRID = gridOf(cols * 2, rows * 2)

/** Os marcos e as arestas do rosto, deitados na pele: na profundidade do próprio marco, a malha sairia do contorno no giro. */
export const MESH = {
  positions: Float32Array.from(RELIEF.landmarks.flatMap(([x, y]) => [x, y, depthAt(x, y)])),
  indices: Uint16Array.from(RELIEF.edges),
}
