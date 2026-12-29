// Verificação das frases do financeiro: node src/finance/month.check.mjs
import assert from 'node:assert/strict'
import { barRows, monthSentence, owedOf } from './month.js'

const nb = '\u00a0' // o "R$" não se separa do valor na quebra de linha
const summary = (over) => ({
  month: '2026-12', received_cents: 439_500, open_cents: 229_750, open_budgets: 3, approved_budgets: 5,
  by_day: [{ date: '2026-12-08', received_cents: 439_500 }], ...over,
})
const say = (over) => monthSentence(summary(over), '2026-12')
const none = { received_cents: 0, by_day: [] }

assert.equal(say(), `R$${nb}4.395,00 recebidos em dezembro, até hoje. Faltam R$${nb}2.297,50 em 3${nb}orçamentos aprovados.`)
assert.equal(say({ open_cents: 80_000, open_budgets: 1 }), `R$${nb}4.395,00 recebidos em dezembro, até hoje. Faltam R$${nb}800,00 em 1${nb}orçamento aprovado.`)
assert.equal(say({ open_cents: 0, open_budgets: 0 }), `R$${nb}4.395,00 recebidos em dezembro, até hoje. Não falta receber nada.`)

// o que falta é o saldo de hoje: num mês passado a frase diz isso
assert.equal(say({ month: '2026-11' }), `R$${nb}4.395,00 recebidos em novembro. Hoje faltam R$${nb}2.297,50 em 3${nb}orçamentos aprovados.`)
assert.equal(say({ month: '2025-12', open_cents: 0, open_budgets: 0 }), `R$${nb}4.395,00 recebidos em dezembro de 2025. Hoje não falta receber nada.`)

// mês sem pagamento
assert.equal(say(none), `Nenhum pagamento em dezembro, até hoje. Faltam R$${nb}2.297,50 em 3${nb}orçamentos aprovados.`)
assert.equal(say({ ...none, month: '2026-10' }), `Nenhum pagamento em outubro. Hoje faltam R$${nb}2.297,50 em 3${nb}orçamentos aprovados.`)

// estorno conta no mês em que foi feito: pode zerar ou passar o que entrou
assert.equal(say({ received_cents: 0 }), `Em dezembro, até hoje, os estornos zeraram os pagamentos. Faltam R$${nb}2.297,50 em 3${nb}orçamentos aprovados.`)
assert.equal(say({ month: '2026-11', received_cents: -20_000 }), `Em novembro, os estornos passaram os pagamentos em R$${nb}200,00. Hoje faltam R$${nb}2.297,50 em 3${nb}orçamentos aprovados.`)

// conta vazia: nada aprovado e nada recebido
assert.equal(
  say({ ...none, open_cents: 0, open_budgets: 0, approved_budgets: 0 }),
  'Nada a receber ainda. Com o primeiro orçamento aprovado, os valores do mês aparecem aqui.',
)
// aprovado e depois cancelado: o que entrou no mês continua dito
assert.equal(say({ received_cents: 5_000, open_cents: 0, open_budgets: 0, approved_budgets: 0 }), `R$${nb}50,00 recebidos em dezembro, até hoje. Não falta receber nada.`)

// à direita de cada orçamento: quanto falta, "Quitado", ou nada quando ele não foi aprovado
assert.deepEqual(owedOf({ status: 'aprovado', balance_cents: 80_000 }), { paid: false, cents: 80_000 })
assert.deepEqual(owedOf({ status: 'aprovado', balance_cents: 0 }), { paid: true, cents: 0 })
for (const status of ['rascunho', 'recusado', 'cancelado']) assert.equal(owedOf({ status, balance_cents: 80_000 }), null)

// linhas com barra: a maior vale a largura toda; o que é negativo mede pelo tamanho e fica marcado
assert.deepEqual(
  barRows([{ key: 'pix', cents: 50_000 }, { key: 'credito', cents: -25_000 }, { key: 'boleto', cents: 0 }]),
  [{ key: 'pix', cents: 50_000, size: 1, back: false }, { key: 'credito', cents: -25_000, size: 0.5, back: true }, { key: 'boleto', cents: 0, size: 0, back: false }],
)
assert.deepEqual(barRows([{ key: 'open', cents: 0 }]), [{ key: 'open', cents: 0, size: 0, back: false }])
assert.deepEqual(barRows([]), [])
console.log('month.check ok')
