// Datas e estados da agenda, no relógio do aparelho.
export const STATUS = { agendado: 'Agendado', confirmado: 'Confirmado', realizado: 'Realizado', cancelado: 'Cancelado', faltou: 'Faltou' }

export const iso = (d) => d.toLocaleDateString('sv-SE')
export const hhmm = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** Horário sugerido para um novo agendamento: a próxima hora cheia, uma hora de duração. Depois das 20h, amanhã às 8h. */
export function nextSlot(now = new Date(), patientId = null) {
  const late = now.getHours() >= 20
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (late ? 1 : 0), late ? 8 : Math.max(7, now.getHours() + 1))
  return { patient_id: patientId, starts_at: start.toISOString(), ends_at: new Date(+start + 3_600_000).toISOString() }
}
