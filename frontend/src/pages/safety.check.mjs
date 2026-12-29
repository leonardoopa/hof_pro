// Contas e textos da etapa Intercorrências: node src/pages/safety.check.mjs
import assert from 'node:assert/strict'
import { MODEL_TEMPLATE } from '../planning/modelFace.js'
import { anvisaText, applicationOption, elapsed, eventsSentence, factsOf, hyaluronidaseLots, onsetText, openFirst, regionMarks } from './safety.js'

const event = (over = {}) => ({
  id: 1, outcome: 'acompanhamento', region: '', point_key: '', lot_label: '', signs: [], description: '', conduct: '',
  hyaluronidase_label: '', hyaluronidase_amount: null, ...over,
})
const closed = (over) => event({ outcome: 'resolvido', ...over })

// Em aberto vem antes de resolvida; dentro de cada grupo vale a ordem recebida, da mais nova para a mais antiga.
const mixed = [closed({ id: 1 }), event({ id: 2 }), closed({ id: 3, outcome: 'sequela' }), event({ id: 4 })]
assert.deepEqual(openFirst(mixed).map((e) => e.id), [2, 4, 1, 3])
assert.deepEqual(mixed.map((e) => e.id), [1, 2, 3, 4], 'a lista recebida não muda')

assert.equal(eventsSentence([event()]), '1 intercorrência registrada, em acompanhamento.')
assert.equal(eventsSentence([closed()]), '1 intercorrência registrada, já resolvida.')
assert.equal(eventsSentence(mixed), '4 intercorrências registradas, 2 em acompanhamento.')
assert.equal(eventsSentence([closed(), closed()]), '2 intercorrências registradas, nenhuma em acompanhamento.')

// Quando começou: hoje e ontem se dizem assim ("há 1 dia" para o que foi há duas horas, antes da meia-noite, engana).
// Data futura (erro de digitação) não vira "há -2 dias".
const now = new Date(2026, 11, 24, 16, 0)
const onset = (...at) => onsetText(new Date(...at).toISOString(), now)
assert.equal(onset(2026, 11, 24, 14, 5), 'Começou hoje, às 14:05.')
assert.equal(onset(2026, 11, 23, 23, 50), 'Começou ontem, às 23:50.')
assert.equal(onset(2026, 11, 18, 9, 0), 'Começou há 6 dias, em 18/12/2026, às 09:00.')
assert.equal(onset(2026, 11, 26, 9, 0), 'Começou em 26/12/2026, às 09:00.')

// Marca no rosto: no ponto, quando ele tem nome; no meio da região, quando não tem.
const spot = (region, side, key) => MODEL_TEMPLATE.find((p) => p.region === region && p.side === side && p.point_key === key)
const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-9
const [dorsum, ...others] = regionMarks('nariz', 'dorso')
assert.ok(near(dorsum, spot('nariz', 'C', 'dorso')))
assert.equal(others.length, 0)
const [lips] = regionMarks('boca', '')
assert.ok(lips.x > 0.48 && lips.x < 0.51 && lips.y > 0.69 && lips.y < 0.73, 'meio da boca')
// O registro não guarda o lado: região dos dois lados sai marcada nos dois.
const malar = regionMarks('malar', 'lateral')
assert.equal(malar.length, 2)
assert.ok(near(malar[0], spot('malar', 'D', 'lateral')) && near(malar[1], spot('malar', 'E', 'lateral')))
assert.deepEqual(regionMarks('', ''), []) // sem região, sem rosto
assert.deepEqual(regionMarks('antiga', ''), []) // região que saiu do catálogo não quebra a tela

// O que se sabe da intercorrência, só o que foi preenchido.
assert.deepEqual(factsOf(event()), [])
assert.deepEqual(
  factsOf(event({
    region: 'nariz', point_key: 'dorso', lot_label: 'Marca Ácido hialurônico, lote F-77, validade 12/07/2027', signs: ['palidez', 'alteracao_visual'],
    description: 'Branqueamento.', conduct: 'Hialuronidase e calor.', hyaluronidase_label: 'Marca Hialuronidase, lote HY-1, validade 01/02/2027',
    hyaluronidase_amount: 1500,
  })),
  [
    ['Local', 'Nariz, Dorso'],
    ['Produto', 'Marca Ácido hialurônico, lote F-77, validade 12/07/2027'],
    ['Sinais', 'Palidez / branqueamento, Alteração visual'],
    ['Descrição', 'Branqueamento.'],
    ['Conduta', 'Hialuronidase e calor.'],
    ['Hialuronidase', '1.500 U, Marca Hialuronidase, lote HY-1, validade 01/02/2027'],
  ],
)
assert.deepEqual(factsOf(event({ region: 'malar' })), [['Local', 'Malar, lado não registrado']])

// Notificação à Anvisa: a data e o número são opcionais, cada um por si.
assert.equal(anvisaText({ anvisa_notified_on: null, anvisa_protocol: '' }), 'não registrada')
assert.equal(anvisaText({ anvisa_notified_on: '2026-12-22', anvisa_protocol: '' }), 'feita em 22/12/2026')
assert.equal(anvisaText({ anvisa_notified_on: '2026-12-22', anvisa_protocol: '2026.123' }), 'feita em 22/12/2026, protocolo 2026.123')
assert.equal(anvisaText({ anvisa_notified_on: null, anvisa_protocol: '2026.123' }), 'protocolo 2026.123')

// Cronômetro.
assert.equal(elapsed(0), '00:00')
assert.equal(elapsed(-500), '00:00')
assert.equal(elapsed(65_400), '01:05')
assert.equal(elapsed(3_725_000), '1:02:05')

// Opção da lista de aplicações do formulário.
const row = { applied_at: new Date(2026, 11, 9, 10, 0).toISOString(), region: 'nariz', point_key: 'dorso', product: 'Marca Volume', lot_number: 'F-77' }
assert.equal(applicationOption(row), '09/12/2026, Nariz (Dorso), Marca Volume, lote F-77')
assert.equal(applicationOption({ ...row, point_key: '' }), '09/12/2026, Nariz, Marca Volume, lote F-77')

// Hialuronidase: em U e dentro da validade. Toxina também é contada em U e não pode aparecer na lista.
const lot = (id, over) => ({ id, unit: 'U', product_kind: 'outro', expired: false, ...over })
assert.deepEqual(
  hyaluronidaseLots([lot(1), lot(2, { product_kind: 'toxina' }), lot(3, { expired: true }), lot(4, { unit: 'ml', product_kind: 'preenchedor' })]).map((l) => l.id),
  [1],
)

console.log('safety ok')
