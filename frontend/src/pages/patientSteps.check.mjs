// Confere o estado mostrado em cada etapa da ficha. Rode: node src/pages/patientSteps.check.mjs
import assert from 'node:assert/strict'
import { nextStep, STEPS, stepNotes, stepStates } from './patientSteps.js'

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

// Entrada da ficha no celular: toda etapa diz como está, e a primeira que falta é o próximo passo.
const seen = { ...base, anamnesis_at: null, photos: 0, last_photo_at: null }
const notes = (over, hidden) => stepNotes({ ...seen, ...over }, hidden)
assert.deepEqual(Object.keys(notes({})), STEPS.map((s) => s.to), 'nenhuma etapa fica sem texto')
assert.equal(notes({}).planejamento, 'nenhum plano ainda')
assert.equal(notes({ plan: { applied_at: null, created_at: '2026-12-20T15:00:00Z' } }).planejamento, 'plano de 20/12/2026, por aplicar')
assert.equal(notes({ plan: { applied_at: '2026-12-09T15:00:00Z', created_at: '2026-12-01T15:00:00Z' } }).planejamento, 'aplicado em 09/12/2026')
assert.equal(notes({ anamnesis: 'assinada', anamnesis_at: '2026-12-23T15:00:00Z' }).anamnese, 'assinada em 23/12/2026')
assert.equal(notes({ photos: 1, last_photo_at: '2026-12-22T15:00:00Z' }).evolucao, '1 foto, de 22/12/2026')
assert.equal(notes({ photos: 8, last_photo_at: '2026-12-22T15:00:00Z' }).evolucao, '8 fotos, a última de 22/12/2026')
assert.equal(notes({}).evolucao, 'nenhuma foto ainda')
assert.equal(notes({ open_events: 2 }).intercorrencias, '2 em acompanhamento')
// com os dados ocultos o plano e as fotos não vêm: não dá para dizer que faltam
assert.deepEqual([notes({}, true).planejamento, notes({}, true).evolucao], ['dados ocultos', 'dados ocultos'])

const next = (over, hidden) => nextStep({ ...seen, ...over }, hidden)
assert.equal(next({}), 'anamnese')
assert.equal(next({ anamnesis: 'sem_assinatura' }), 'anamnese')
assert.equal(next({ anamnesis: 'assinada' }), 'planejamento')
assert.equal(next({ anamnesis: 'assinada' }, true), null)
assert.equal(next({ anamnesis: 'assinada', plan, terms_missing: ['a'] }), 'prontuario')
assert.equal(next({ anamnesis: 'assinada', plan }), 'planejamento', 'plano pronto espera a aplicação')
assert.equal(next({ anamnesis: 'assinada', plan: { applied_at: '2026-12-09T15:00:00Z' } }), null)
assert.equal(next({ open_events: 1 }), 'intercorrencias', 'quem está em acompanhamento vem antes de tudo')
assert.equal(nextStep(null), null)

console.log('patientSteps.check ok')
