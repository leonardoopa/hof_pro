// Confere o estado mostrado em cada etapa da ficha. Rode: node src/pages/patientSteps.check.mjs
import assert from 'node:assert/strict'
import { stepStates } from './patientSteps.js'

const base = { anamnesis: 'ausente', terms_missing: [], plan: null, open_events: 0 }
const states = (over) => stepStates({ ...base, ...over })

assert.deepEqual(stepStates(null), {}, 'enquanto carrega, nenhuma etapa promete nada')
assert.deepEqual(states({}), { anamnese: { level: 'todo', text: 'não preenchida' } })
assert.deepEqual(states({ anamnesis: 'sem_assinatura' }).anamnese, { level: 'todo', text: 'falta assinar' })
assert.deepEqual(states({ anamnesis: 'assinada' }).anamnese, { level: 'done', text: 'assinada' })

const plan = { applied_at: null }
assert.deepEqual(states({ plan, terms_missing: ['Toxina botulínica'] }).prontuario, { level: 'todo', text: '1 termo a assinar' })
assert.deepEqual(states({ plan, terms_missing: ['a', 'b'] }).prontuario, { level: 'todo', text: '2 termos a assinar' })
assert.deepEqual(states({ plan }).prontuario, { level: 'done', text: 'termos assinados' })
assert.equal(states({ terms_missing: [] }).prontuario, undefined, 'sem plano não há termo a cobrar')

assert.equal(states({ plan }).planejamento, undefined, 'rascunho não é etapa concluída')
assert.deepEqual(states({ plan: { applied_at: '2026-12-01T10:00:00Z' } }).planejamento, { level: 'done', text: 'aplicado' })
assert.deepEqual(states({ open_events: 1 }).intercorrencias, { level: 'todo', text: '1 em acompanhamento' })

console.log('patientSteps.check ok')
