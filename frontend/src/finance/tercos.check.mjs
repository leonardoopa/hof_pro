// Verificação da sugestão de terço completo (sem runner no projeto): node src/finance/tercos.check.mjs
import assert from 'node:assert/strict'
import { REGIONS } from '../planning/regions.js'
import { THIRD_LABEL, applyThird, suggestThirds, undoThird } from './tercos.js'

assert.deepEqual(THIRD_LABEL, { superior: 'Terço superior completo', medio: 'Terço médio completo', inferior: 'Terço inferior completo' })

// Linhas como o modal do orçamento as guarda: quantidade e preço em texto, origem nas colunas treatment/region/group.
const line = (key, region, quantity, extra = {}) => ({
  key,
  id: key,
  description: `Botox — ${region}`,
  quantity,
  unit: 'U',
  price: '25,00',
  treatment: 'botox',
  region,
  group: '',
  ...extra,
})
const plan = [line(1, 'testa', '10'), line(2, 'glabela', '20'), line(3, 'periorbital', '12')]
const upper = { id: 9, name: 'Botox — Terço superior completo', treatment: 'botox', region: null, pricing: 'terco', group: 'superior', unit_price_cents: 120000, active: true }
const perUnit = { id: 8, name: 'Botox', treatment: 'botox', region: null, pricing: 'unidade', group: null, unit_price_cents: 2500, active: true }
const prices = [perUnit, upper]

// testa 10 U + glabela 20 U + periorbital 12 U a R$ 25/U = R$ 1.050; terço superior completo R$ 1.200
const [s, ...rest] = suggestThirds(plan, prices, REGIONS)
assert.equal(rest.length, 0)
assert.deepEqual(s, { treatment: 'botox', group: 'superior', label: 'Terço superior completo', priceCents: 120000, replacedCents: 105000, rowKeys: [1, 2, 3] })

// uma região só: nada a sugerir (duas linhas da mesma região também não)
assert.deepEqual(suggestThirds([line(2, 'glabela', '20')], prices, REGIONS), [])
assert.deepEqual(suggestThirds([line(2, 'glabela', '20'), line(4, 'glabela', '5')], prices, REGIONS), [])
// preço de terço inativo, preço por unidade ou de outro tratamento não sugerem
assert.deepEqual(suggestThirds(plan, [perUnit, { ...upper, active: false }], REGIONS), [])
assert.deepEqual(suggestThirds(plan, [perUnit], REGIONS), [])
assert.deepEqual(suggestThirds(plan, [{ ...upper, treatment: 'preenchimento' }], REGIONS), [])
// regiões de outro terço não contam para este
assert.deepEqual(suggestThirds([line(1, 'testa', '10'), line(5, 'malar', '4')], prices, REGIONS), [])
// duas regiões já bastam
assert.deepEqual(suggestThirds(plan.slice(0, 2), prices, REGIONS)[0].rowKeys, [1, 2])

// linha manual (sem treatment), mesmo com a descrição igual, não conta
const manual = { key: 7, id: null, description: 'Botox — Testa', quantity: '10', unit: 'U', price: '25,00', treatment: '', region: '', group: '' }
assert.deepEqual(suggestThirds([manual, line(2, 'glabela', '20')], prices, REGIONS), [])
const withManual = suggestThirds([manual, ...plan], prices, REGIONS)
assert.deepEqual([withManual[0].rowKeys, withManual[0].replacedCents], [[1, 2, 3], 105000])

// linha editada à mão (quantidade, descrição) continua contando, com o valor novo
const edited = [line(1, 'testa', '16', { description: 'Toxina testa' }), line(2, 'glabela', '20'), line(3, 'periorbital', '12')]
assert.equal(suggestThirds(edited, prices, REGIONS)[0].replacedCents, 120000)
// quantidade ou preço inválidos (em edição) somam zero, sem NaN
assert.equal(suggestThirds([line(1, 'testa', 'x'), line(2, 'glabela', '20')], prices, REGIONS)[0].replacedCents, 50000)

// trocar: a linha de terço completo entra na posição da primeira e as outras linhas ficam onde estavam
const other = { key: 6, id: 6, description: 'Preenchimento — Malar', quantity: '1', unit: 'ml', price: '900,00', treatment: 'preenchimento', region: 'malar', group: '' }
const before = [other, line(1, 'testa', '10'), manual, line(2, 'glabela', '20'), line(3, 'periorbital', '12')]
const sb = suggestThirds(before, prices, REGIONS)[0]
const after = applyThird(before, sb, 'Botox')
assert.equal(after.length, 3)
assert.deepEqual(after[0], other)
assert.deepEqual(after[2], manual)
const pkg = after[1]
assert.deepEqual(
  { description: pkg.description, quantity: pkg.quantity, unit: pkg.unit, price: pkg.price, treatment: pkg.treatment, region: pkg.region, group: pkg.group, id: pkg.id },
  { description: 'Botox — Terço superior completo', quantity: '1', unit: 'terço', price: '1.200,00', treatment: 'botox', region: '', group: 'superior', id: null },
)
assert.ok(!before.some((r) => r.key === pkg.key), 'a linha nova tem chave própria')
assert.equal(before.length, 5, 'applyThird não muda as linhas recebidas')

// depois de trocar, não sugere de novo (nem se voltar uma linha avulsa do mesmo terço)
assert.deepEqual(suggestThirds(after, prices, REGIONS), [])
assert.deepEqual(suggestThirds([...after, line(10, 'temporas', '4'), line(11, 'testa', '2')], prices, REGIONS), [])

// desfazer devolve as linhas exatas
assert.deepEqual(undoThird(after, before), before)
assert.notEqual(undoThird(after, before), before)
assert.deepEqual(suggestThirds(undoThird(after, before), prices, REGIONS), [sb])

// dois terços no mesmo orçamento: uma sugestão por (tratamento, terço), na ordem das linhas
const lower = { ...upper, id: 10, group: 'inferior', unit_price_cents: 80000 }
const both = [line(20, 'mento', '4'), ...plan, line(21, 'masseter', '30')]
assert.deepEqual(
  suggestThirds(both, [upper, lower], REGIONS).map((x) => [x.group, x.rowKeys, x.replacedCents]),
  [['inferior', [20, 21], 85000], ['superior', [1, 2, 3], 105000]],
)

console.log('tercos.check ok')
