// Datas da fila do dia, no relógio do aparelho, como na agenda.
export const hhmm = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
export const ddmm = (iso) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
export const ddmmyyyy = (iso) => new Date(iso).toLocaleDateString('pt-BR')
export const weekday = (value) => new Date(value).toLocaleDateString('pt-BR', { weekday: 'long' })
export const isSameDay = (iso, day) => new Date(iso).toDateString() === day.toDateString()

/** Dias de calendário entre dois momentos (o relógio de um horário de verão não conta). */
export function daysBetween(from, to) {
  const noon = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)
  return Math.round((noon(to) - noon(from)) / 86_400_000)
}

/** "2026-12-24" como dia do calendário: new Date() leria meia-noite em UTC, véspera no Brasil. */
export const fromDay = (day) => new Date(`${day}T12:00:00`)
