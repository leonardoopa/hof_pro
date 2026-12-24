// O financeiro dito em frases, e as contas das linhas. Sem tela, para rodar no node (month.check.mjs).
import { monthName } from '../components/months.js'
import { formatBRL } from './money.js'

/** Valor dentro de uma frase: o "R$" não se separa do número na quebra de linha (nem a conta de orçamentos do nome). */
const brl = (cents) => formatBRL(cents).replace(' ', '\u00a0')

function received({ month, received_cents: cents, by_day: days }, current) {
  const name = `${monthName(month, current)}${month === current ? ', até hoje' : ''}`
  if (cents > 0) return `${brl(cents)} recebidos em ${name}.`
  if (!days.length) return `Nenhum pagamento em ${name}.`
  return cents ? `Em ${name}, os estornos passaram os pagamentos em ${brl(-cents)}.` : `Em ${name}, os estornos zeraram os pagamentos.`
}

/**
 * "R$ 4.395,00 recebidos em dezembro, até hoje. Faltam R$ 2.297,50 em 3 orçamentos aprovados."
 * `summary` é a resposta de /finance/summary. O que falta é sempre o saldo de hoje, mesmo num mês passado.
 */
export function monthSentence(summary, current) {
  const { month, by_day: days, open_cents: open, open_budgets: budgets, approved_budgets: approved } = summary
  if (!approved && !days.length) return 'Nada a receber ainda. Com o primeiro orçamento aprovado, os valores do mês aparecem aqui.'
  const owed = open > 0 ? `faltam ${brl(open)} em ${budgets}\u00a0${budgets === 1 ? 'orçamento aprovado' : 'orçamentos aprovados'}.` : 'não falta receber nada.'
  const now = month === current ? owed.charAt(0).toUpperCase() + owed.slice(1) : `Hoje ${owed}`
  return `${received(summary, current)} ${now}`
}

/** Quanto falta pagar de um orçamento. Nulo quando ele não foi aprovado: não há o que cobrar. */
export const owedOf = ({ status, balance_cents: cents }) => (status === 'aprovado' ? { paid: cents <= 0, cents } : null)

/** Linhas com a barra na medida da maior: size de 0 a 1; back marca o que voltou (estornos maiores que os pagamentos). */
export function barRows(rows) {
  const max = Math.max(...rows.map((r) => Math.abs(r.cents)), 1)
  return rows.map((r) => ({ ...r, size: Math.abs(r.cents) / max, back: r.cents < 0 }))
}
