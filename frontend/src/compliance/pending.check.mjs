import assert from 'node:assert/strict'
import { byPatient, pendingSentence } from './pending.js'

const say = (alta, media, baixa) => pendingSentence({ alta, media, baixa })
assert.equal(say(4, 1, 3), '4 pendências de prioridade alta, 1 média e 3 baixas.')
assert.equal(say(1, 0, 0), '1 pendência de prioridade alta.')
assert.equal(say(2, 2, 0), '2 pendências de prioridade alta e 2 médias.')
assert.equal(say(0, 2, 1), '2 pendências de prioridade média e 1 baixa.')
assert.equal(say(0, 1, 0), '1 pendência de prioridade média.')
assert.equal(say(0, 0, 3), '3 pendências de prioridade baixa.')
assert.equal(say(0, 0, 0), 'Tudo em dia!')

// um grupo por paciente, na ordem em que cada um aparece; dois pacientes com dados ocultos têm o mesmo nome e não se juntam
const item = (patient_id, patient_name, code) => ({ patient_id, patient_name, code })
const groups = byPatient([
  item(7, 'Dados ocultos', 'sem_termo'),
  item(9, 'Dados ocultos', 'sem_termo'),
  item(3, 'Maria Souza', 'sem_anamnese'),
  item(5, 'Maria Souza', 'sem_termo'),
  item(3, 'Maria Souza', 'sem_termo'),
])
assert.deepEqual(groups.map((g) => [g.patient_id, g.patient_name, g.items.map((i) => i.code)]), [
  [7, 'Dados ocultos', ['sem_termo']],
  [9, 'Dados ocultos', ['sem_termo']],
  [3, 'Maria Souza', ['sem_anamnese', 'sem_termo']],
  [5, 'Maria Souza', ['sem_termo']],
])
assert.deepEqual(byPatient([]), [])
console.log('pending.check ok')
