// Datas da fila do dia, no relógio do aparelho, como na agenda.
export const hhmm = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
export const ddmm = (iso) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
export const ddmmyyyy = (iso) => new Date(iso).toLocaleDateString('pt-BR')
/** "10 de dezembro de 2026" */
export const longDate = (iso) => new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
export const weekday = (value) => new Date(value).toLocaleDateString('pt-BR', { weekday: 'long' })
export const isSameDay = (iso, day) => new Date(iso).toDateString() === day.toDateString()

/** Dias de calendário entre dois momentos (o relógio de um horário de verão não conta). */
export function daysBetween(from, to) {
  const noon = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)
  return Math.round((noon(to) - noon(from)) / 86_400_000)
}

/** "2026-12-24" como dia do calendário: new Date() leria meia-noite em UTC, véspera no Brasil. */
export const fromDay = (day) => new Date(`${day}T12:00:00`)

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`

/** Tempo decorrido na unidade em que se fala dele: "16 dias", "3 meses", "2 anos". */
export function span(days) {
  if (days < 60) return count(days, 'dia', 'dias')
  const months = Math.round(days / 30.44)
  return months < 24 ? count(months, 'mês', 'meses') : count(Math.floor(months / 12), 'ano', 'anos')
}
