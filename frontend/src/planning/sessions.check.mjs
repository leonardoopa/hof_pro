import assert from 'node:assert/strict'
import { MODEL_TEMPLATE } from './modelFace.js'
import { draftFrom, previousSessions, sessionDay, sessionState } from './sessions.js'

const point = (over) => ({
  region: 'malar', treatment: 'preenchimento', x: 0.31, y: 0.52, amount: 0.5, point_key: '', technique: 'bolus', depth: 'subcutaneo', lot_id: 4, unit: 'ml', ...over,
})
const plan = (id, over) => ({ id, title: '', photo_id: null, created_at: '2026-10-01T13:00:00Z', applied_at: null, points: [point()], ...over })

// O plano aberto não é sessão anterior; a mais recente vem primeiro, pela data em que foi feita ou, sem aplicação, criada.
const plans = [
  plan(3, { created_at: '2026-12-01T13:00:00Z' }),
  plan(2, { created_at: '2026-08-01T13:00:00Z', applied_at: '2026-12-10T13:00:00Z' }),
  plan(1, { created_at: '2026-06-01T13:00:00Z', applied_at: '2026-06-02T13:00:00Z' }),
]
assert.deepEqual(previousSessions(plans, 3).map((p) => p.id), [2, 1])
assert.deepEqual(previousSessions(plans, null).map((p) => p.id), [2, 3, 1])
assert.deepEqual(previousSessions([plan(9)], 9), [])

// Sessão sem nenhum ponto não tem o que mostrar nem o que reaproveitar.
assert.deepEqual(previousSessions([plan(5, { points: [] }), plan(4)], null).map((p) => p.id), [4])

assert.equal(sessionDay(plans[1]), '10/12/2026')
assert.equal(sessionDay(plans[0]), '01/12/2026')
assert.equal(sessionState(plans[1]), 'Aplicada')
assert.equal(sessionState(plans[0]), 'Planejada, não aplicada')

// Rascunho a partir de uma sessão: mesmos pontos, técnica e plano; nenhum lote, porque a caixa de antes pode ter acabado.
assert.deepEqual(draftFrom(plan(2, { points: [point()] })), [
  { region: 'malar', point_key: '', treatment: 'preenchimento', x: 0.31, y: 0.52, amount: 0.5, technique: 'bolus', depth: 'subcutaneo', lot_id: null },
])

// Plano antigo, feito sobre a foto: os pontos vêm para o lugar deles no rosto de referência.
const old = plan(1, { photo_id: 7, points: [point({ region: 'mento', point_key: 'pogonio', x: 0.52, y: 0.9 }), point({ point_key: 'lateral', x: 0.7 })] })
const target = MODEL_TEMPLATE.find((p) => p.region === 'malar' && p.side === 'E' && p.point_key === 'lateral')
assert.deepEqual([draftFrom(old)[1].x, draftFrom(old)[1].y], [target.x, target.y])
assert.equal(draftFrom(old)[1].technique, 'bolus')

console.log('sessions: ok')
