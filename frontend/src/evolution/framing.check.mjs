// node src/evolution/framing.check.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { apply, eyeCenters } from './alignment.js'
import { FOCUS, compareView, placePair } from './framing.js'

// Quadros da arte e da comparação na tela: em pé para o rosto todo (nos Stories, quase quadrado), deitados para os terços.
const STANDING = [{ w: 538, h: 1138 }, { w: 538, h: 868 }, { w: 750, h: 620 }, { w: 1200, h: 1500 }]
const LYING = [{ w: 750, h: 620 }, { w: 750, h: 484 }, { w: 1500, h: 1000 }]
const PANELS = FOCUS.flatMap(({ key }) => (key === 'rosto' ? STANDING : LYING).map((panel) => ({ focus: key, panel })))

// As duas fotos no mesmo tamanho, na mesma posição e com os olhos no nível.
const face = JSON.parse(readFileSync(new URL('../planning/fixtures/reference-face.json', import.meta.url)))
const eyes = eyeCenters(face.landmarks, face.width, face.height)
const chin = { x: face.landmarks[152].x * face.width, y: face.landmarks[152].y * face.height }
const lips = { x: face.landmarks[0].x * face.width, y: face.landmarks[0].y * face.height }

/** A mesma foto dentro de um quadro maior, girada e ampliada: { w, h, eyes, at(ponto) }. */
function shot({ w, h, scale, turn, x, y }) {
  const [cos, sin] = [Math.cos(turn) * scale, Math.sin(turn) * scale]
  const m = [cos, sin, -sin, cos, x, y]
  return { w, h, eyes: { a: apply(m, eyes.a), b: apply(m, eyes.b) }, at: (p) => apply(m, p) }
}
const invert = ([a, b, c, d, e, f]) => {
  const k = a * d - b * c
  return [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k]
}
const corners = ({ w, h }) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: 0, y: h }, { x: w, y: h }]
const covers = (m, photo, panel) =>
  corners(panel).every((c) => {
    const p = apply(invert(m), c)
    return p.x >= -1 && p.y >= -1 && p.x <= photo.w + 1 && p.y <= photo.h + 1
  })
const near = (p, q, message) => assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 0.5, message)

const PAIRS = {
  'celular em pé': [
    shot({ w: 1500, h: 2000, scale: 1.5, turn: -0.06, x: 200, y: 420 }),
    shot({ w: 1500, h: 2000, scale: 1.7, turn: 0.04, x: 120, y: 260 }),
  ],
  'câmera do computador': [
    shot({ w: 1280, h: 720, scale: 0.75, turn: 0.02, x: 360, y: 20 }),
    shot({ w: 1920, h: 1440, scale: 1.4, turn: 0, x: 430, y: 90 }),
  ],
  'rosto perto da borda': [
    shot({ w: 1000, h: 1200, scale: 1.2, turn: 0, x: 10, y: -150 }),
    shot({ w: 1000, h: 1200, scale: 1, turn: 0.05, x: 200, y: 280 }),
  ],
}
for (const [name, [before, after]] of Object.entries(PAIRS)) {
  for (const { panel, focus } of PANELS) {
    const at = `${name}, ${panel.w}x${panel.h}, ${focus}`
    const { aligned, matrices } = placePair(before, after, panel, focus)
    assert.equal(aligned, true, at)
    const [right, left] = [apply(matrices[0], before.eyes.a), apply(matrices[0], before.eyes.b)]
    near(right, apply(matrices[1], after.eyes.a), `${at}: olho direito fora do lugar`)
    near(left, apply(matrices[1], after.eyes.b), `${at}: olho esquerdo fora do lugar`)
    assert.ok(Math.abs(left.y - right.y) < 0.5, `${at}: olhos fora do nível`)
    assert.ok(covers(matrices[0], before, panel) && covers(matrices[1], after, panel), `${at}: sobra quadro sem foto`)
  }
}

// Cada enquadramento mostra o que promete.
const [before, after] = PAIRS['celular em pé']
const SEEN = {
  rosto: [[eyes.a, eyes.b, chin], []],
  superior: [[eyes.a, eyes.b], [lips]],
  medio: [[eyes.a, eyes.b], [chin]],
  inferior: [[lips, chin], [eyes.a]],
}
for (const { panel, focus } of PANELS) {
  const { matrices } = placePair(before, after, panel, focus)
  const shows = (point) => {
    const p = apply(matrices[0], before.at(point))
    return p.x >= 0 && p.y >= 0 && p.x <= panel.w && p.y <= panel.h
  }
  const [inside, outside] = SEEN[focus]
  assert.ok(inside.every(shows) && !outside.some(shows), `recorte de ${focus} em ${panel.w}x${panel.h}`)
}

// Sem rosto detectado numa das duas: cada foto preenche o próprio quadro, sem fingir alinhamento.
const blind = { w: 800, h: 1000, eyes: null }
for (const pair of [[blind, after], [before, blind], [blind, blind]]) {
  const [panel] = STANDING
  const { aligned, matrices } = placePair(...pair, panel, 'rosto')
  assert.equal(aligned, false)
  assert.ok(covers(matrices[0], pair[0], panel) && covers(matrices[1], pair[1], panel))
}

// ---- comparação na tela ----
// Alinhada: o recorte escolhido, com os olhos das duas no mesmo lugar.
for (const { key: focus } of FOCUS) {
  const view = compareView(before, after, { align: true, focus })
  assert.equal(view.aligned, true)
  near(apply(view.matrices[0], before.eyes.a), apply(view.matrices[1], after.eyes.a), `comparação em ${focus}`)
  assert.ok(covers(view.matrices[0], before, view) && covers(view.matrices[1], after, view), `comparação em ${focus}: sobra quadro`)
}

// Sem alinhar, ou sem rosto detectado: a foto "antes" inteira, e a "depois" inteira dentro do mesmo quadro.
for (const [a, b, align] of [[before, after, false], [blind, after, true], [before, blind, true]]) {
  const { w, h, aligned, matrices } = compareView(a, b, { align, focus: 'superior' })
  assert.equal(aligned, false)
  assert.ok(Math.abs(w / h - a.w / a.h) < 0.01, 'o quadro tem a proporção da foto "antes"')
  near(apply(matrices[0], { x: a.w, y: a.h }), { x: w, y: h }, 'a foto "antes" aparece inteira')
  for (const c of corners(b)) {
    const p = apply(matrices[1], c)
    assert.ok(p.x >= -1 && p.y >= -1 && p.x <= w + 1 && p.y <= h + 1, 'a foto "depois" aparece inteira')
  }
}

// Rosto cortado na borda não enche recorte nenhum: a "antes" fica inteira e a "depois" se alinha por cima dela.
const cut = shot({ w: 700, h: 900, scale: 1, turn: 0, x: -300, y: 60 })
const edge = compareView(cut, after, { align: true, focus: 'rosto' })
assert.equal(edge.aligned, true)
near(apply(edge.matrices[0], cut.eyes.b), apply(edge.matrices[1], after.eyes.b), 'olhos no lugar com o rosto na borda')
near(apply(edge.matrices[0], { x: cut.w, y: cut.h }), { x: edge.w, y: edge.h }, 'foto da borda inteira')

console.log('framing.check ok')
