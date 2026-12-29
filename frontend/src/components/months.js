// Mês como texto AAAA-MM: é o que vai no endereço e na API.
const first = (month) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1)

export function shiftMonth(month, n) {
  const d = first(month)
  d.setMonth(d.getMonth() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Mês pedido no endereço. Sem ele, ou quando não é um mês ou ainda não chegou, vale o atual. */
export const askedMonth = (value, current) => (/^2\d{3}-(0[1-9]|1[0-2])$/.test(value ?? '') && value <= current ? value : current)

/** "dezembro de 2026" */
export const monthTitle = (month) => first(month).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
/** "dez" */
export const monthShort = (month) => first(month).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
/** "dezembro", ou "dezembro de 2025" quando não é deste ano. */
export const monthName = (month, current) =>
  month.slice(0, 4) === current.slice(0, 4) ? first(month).toLocaleDateString('pt-BR', { month: 'long' }) : monthTitle(month)
