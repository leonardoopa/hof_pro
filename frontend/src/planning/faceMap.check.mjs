import assert from 'node:assert/strict'
import { faceMapPoints } from './faceMap.js'
import { MODEL_TEMPLATE } from './modelFace.js'
import { byTreatment } from './regions.js'

const point = (over) => ({ region: 'malar', treatment: 'preenchimento', x: 0.1, y: 0.2, amount: 0.5, point_key: 'lateral', ...over })
const ref = (region, side, key) => MODEL_TEMPLATE.find((p) => p.region === region && p.side === side && p.point_key === key)

// Plano feito no rosto de referência: a posição já é a do desenho.
assert.deepEqual(faceMapPoints({ photo_id: null, points: [point()] }), [{ x: 0.1, y: 0.2, treatment: 'preenchimento', amount: 0.5 }])

// Plano antigo, sobre a foto do paciente: a coordenada é da foto dele, então vale a posição de referência do ponto.
const mid = [point({ region: 'mento', point_key: 'pogonio', x: 0.52, y: 0.9 })]
const right = faceMapPoints({ photo_id: 7, points: [...mid, point({ x: 0.3 })] })[1]
assert.equal(right.x, ref('malar', 'D', 'lateral').x)
const left = faceMapPoints({ photo_id: 7, points: [...mid, point({ x: 0.7 })] })[1]
assert.equal(left.x, ref('malar', 'E', 'lateral').x)

// Ponto adicionado à mão não tem nome: cai no centro da região, do lado certo.
const free = faceMapPoints({ photo_id: 7, points: [...mid, point({ x: 0.7, point_key: '' })] })[1]
const pair = [ref('malar', 'E', 'lateral'), ref('malar', 'E', 'medial')]
assert.ok(Math.abs(free.x - (pair[0].x + pair[1].x) / 2) < 1e-9)

// Dois pontos à mão na mesma região não ficam um em cima do outro.
const twins = faceMapPoints({ photo_id: 7, points: [...mid, point({ x: 0.7, point_key: '' }), point({ x: 0.72, point_key: '' })] }).slice(1)
assert.ok(Math.hypot(twins[0].x - twins[1].x, twins[0].y - twins[1].y) > 0.01)

// Sem quantidade não há aplicação; sem plano não há ponto; região que saiu do catálogo não quebra o desenho.
assert.deepEqual(faceMapPoints({ photo_id: null, points: [point({ amount: 0 })] }), [])
assert.deepEqual(faceMapPoints(null), [])
assert.deepEqual(faceMapPoints({ photo_id: 7, points: [point({ region: 'antiga' })] }), [])
// Legenda do mapa: soma por tratamento, na ordem de sempre, sem os zerados.
const legend = byTreatment([
  point({ amount: 0.1 }), point({ treatment: 'botox', amount: 4 }), point({ amount: 0.2 }), point({ treatment: 'botox', amount: 2.5 }),
  point({ treatment: 'skinbooster', amount: 0 }),
])
assert.deepEqual(legend.map((t) => [t.label, t.amount, t.unit]), [['Botox', 6.5, 'U'], ['Preenchimento', 0.3, 'ml']])
assert.deepEqual(byTreatment([]), [])

console.log('faceMap: ok')
