import assert from 'node:assert/strict'
import { monthSentence, regionRows } from './month.js'

const say = (over) => monthSentence({ month: '2026-11', current: '2026-12', patients: 5, applications: 30, newPatients: 4, receivedCents: 439_000, ...over })

assert.equal(say(), '5 pacientes atendidos e 30 aplicações em novembro. 4 cadastros novos e R$ 4.390,00 recebidos.')
assert.equal(say({ month: '2026-12' }), '5 pacientes atendidos e 30 aplicações em dezembro, até hoje. 4 cadastros novos e R$ 4.390,00 recebidos.')
assert.equal(say({ patients: 1, applications: 1, newPatients: 1, receivedCents: 0 }), '1 paciente atendido e 1 aplicação em novembro. 1 cadastro novo.')
assert.equal(say({ month: '2025-12', newPatients: 0 }), '5 pacientes atendidos e 30 aplicações em dezembro de 2025. R$ 4.390,00 recebidos.')
assert.equal(say({ patients: 0, applications: 0, newPatients: 0, receivedCents: 0 }), 'Nenhuma aplicação registrada em novembro.')
assert.equal(say({ month: '2026-12', patients: 0, applications: 0, newPatients: 2 }), 'Nenhuma aplicação registrada em dezembro, até hoje. 2 cadastros novos e R$ 4.390,00 recebidos.')
assert.equal(say({ newPatients: 0, receivedCents: -20_000 }), '5 pacientes atendidos e 30 aplicações em novembro. Os estornos passaram os recebimentos em R$ 200,00.')

// uma linha por região, da mais aplicada para a menos; com mais de um tratamento, cada um diz a sua parte
const rows = regionRows([
  { region: 'testa', treatment: 'botox', applications: 5 },
  { region: 'masseter', treatment: 'bioestimulador', applications: 1 },
  { region: 'masseter', treatment: 'botox', applications: 6 },
  { region: 'olheiras', treatment: 'preenchimento', applications: 5 },
])
assert.deepEqual(rows.map((r) => [r.region, r.label, r.total]), [['masseter', 'Masseter', 7], ['olheiras', 'Olheiras', 5], ['testa', 'Testa', 5]])
assert.deepEqual(rows[0].parts, [{ treatment: 'botox', text: '6 de Botox' }, { treatment: 'bioestimulador', text: '1 de bioestimulador' }])
assert.deepEqual(rows[1].parts, [{ treatment: 'preenchimento', text: 'Preenchimento' }])
assert.equal(regionRows([{ region: 'antiga', treatment: 'botox', applications: 2 }])[0].label, 'antiga')
console.log('month.check ok')
