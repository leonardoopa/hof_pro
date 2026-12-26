// Gera src/landing/portrait/relief.js, o relevo do retrato da página pública: cd frontend && node scripts/face-relief.mjs
// O lugar de cada marco vem da foto (reference-face.json); a profundidade, do modelo canônico do MediaPipe
// (canonical-face.json). Onde não há marco (cabelo, orelhas, pescoço), a forma é a de um crânio e a de um pescoço.
import { readFileSync, writeFileSync } from 'node:fs'
import { FaceLandmarker } from '@mediapipe/tasks-vision'

const read = (name) => JSON.parse(readFileSync(new URL(`../src/planning/fixtures/${name}.json`, import.meta.url), 'utf8'))
const photo = read('reference-face')
const canonical = read('canonical-face').landmarks
const { width: W, height: H } = photo

const COLS = 64
const ROWS = 74
const UNIT = 26 // px da foto em cada unidade do modelo canônico
const MIN = -6
const MAX = 8

const marks = canonical.map(({ z }, i) => ({ x: photo.landmarks[i].x * W, y: photo.landmarks[i].y * H, z }))

const smoothstep = (from, to, v) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
const mix = (a, b, t) => a + (b - a) * t
const dome = (d2) => Math.sqrt(Math.max(0, 1 - d2))

function headAt(x, y) {
  const skull = -5 + 10.45 * dome(((x - 374) / 240) ** 2 + ((y - 415) / 352) ** 2)
  const neck = -1.7 + 1.7 * dome(((x - 374) / (200 + 0.6 * Math.max(0, y - 720))) ** 2)
  return mix(skull, neck, smoothstep(640, 710, y))
}

function depthAt(x, y) {
  let weights = 0
  let sum = 0
  let near = Infinity
  for (const mark of marks) {
    const d2 = (mark.x - x) ** 2 + (mark.y - y) ** 2
    const weight = Math.exp(-d2 / (2 * 15 * 15))
    near = Math.min(near, d2)
    weights += weight
    sum += weight * mark.z
  }
  const head = headAt(x, y)
  const away = smoothstep(8, 46, Math.sqrt(near))
  return away === 1 ? head : mix(sum / weights, head, away)
}

/** Uma passada 1-2-1 nos dois sentidos. */
function smooth(grid) {
  return grid.map((_, i) => {
    const row = Math.floor(i / (COLS + 1))
    const col = i % (COLS + 1)
    let sum = 0
    let weights = 0
    for (let r = Math.max(0, row - 1); r <= Math.min(ROWS, row + 1); r++) {
      for (let c = Math.max(0, col - 1); c <= Math.min(COLS, col + 1); c++) {
        const weight = (r === row ? 2 : 1) * (c === col ? 2 : 1)
        sum += weight * grid[r * (COLS + 1) + c]
        weights += weight
      }
    }
    return sum / weights
  })
}

const raw = Array.from({ length: (COLS + 1) * (ROWS + 1) }, (_, i) => depthAt(((i % (COLS + 1)) / COLS) * W, (Math.floor(i / (COLS + 1)) / ROWS) * H))
const bytes = smooth(smooth(raw)).map((z) => Math.round(((Math.min(MAX, Math.max(MIN, z)) - MIN) / (MAX - MIN)) * 255))

const edges = new Map()
for (const { start, end } of FaceLandmarker.FACE_LANDMARKS_TESSELATION) {
  const edge = [Math.min(start, end), Math.max(start, end)]
  edges.set(edge.join(), edge)
}

const landmarks = marks.map(({ x, y }) => [+(x / W).toFixed(4), +(y / H).toFixed(4)])

writeFileSync(
  new URL('../src/landing/portrait/relief.js', import.meta.url),
  `// Gerado por scripts/face-relief.mjs: não edite à mão. Para refazer: cd frontend && node scripts/face-relief.mjs
// A grade traz profundidades em 8 bits, de \`min\` a \`max\`, linha a linha, em unidades do modelo canônico (${UNIT} px da foto).
// Os marcos são [x, y] em fração da foto; as arestas, pares de marcos.
export const RELIEF = {
  cols: ${COLS},
  rows: ${ROWS},
  unit: ${UNIT},
  min: ${MIN},
  max: ${MAX},
  grid: '${Buffer.from(bytes).toString('base64')}',
  landmarks: ${JSON.stringify(landmarks)},
  edges: ${JSON.stringify([...edges.values()].flat())},
}
`,
)
console.log(`relevo: ${bytes.length} alturas, ${landmarks.length} marcos, ${edges.size} arestas`)
